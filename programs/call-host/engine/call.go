package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/pion/interceptor"
	"github.com/pion/rtcp"
	"github.com/pion/webrtc/v4"
)

// Passes everyone's voices and pictures on, answering the requests of Cloudflare's Realtime SFU
// that the room makes (worker/realtime-sfu.ts), so the room and people's browsers need no other
// way to use it. It opens nothing it passes on: devices lock their frames first.

type desc struct {
	Type string `json:"type"`
	SDP  string `json:"sdp"`
}
type trackIn struct {
	Location  string `json:"location,omitempty"`
	Mid       string `json:"mid,omitempty"`
	TrackName string `json:"trackName,omitempty"`
	SessionID string `json:"sessionId,omitempty"`
}
type trackOut struct {
	Mid       string `json:"mid,omitempty"`
	TrackName string `json:"trackName,omitempty"`
	SessionID string `json:"sessionId,omitempty"`
	ErrorCode string `json:"errorCode,omitempty"`
}
type body struct {
	SessionDescription *desc     `json:"sessionDescription,omitempty"`
	Tracks             []trackIn `json:"tracks,omitempty"`
}
type answer struct {
	SessionID                      string     `json:"sessionId,omitempty"`
	SessionDescription             *desc      `json:"sessionDescription,omitempty"`
	RequiresImmediateRenegotiation bool       `json:"requiresImmediateRenegotiation,omitempty"`
	Tracks                         []trackOut `json:"tracks,omitempty"`
	ErrorCode                      string     `json:"errorCode,omitempty"`
}

// One microphone, camera or screen of one person's, as it is passed on.
type source struct {
	local   *webrtc.TrackLocalStaticRTP
	ssrc    atomic.Uint32 // 0 until it has sent something
	pc      *webrtc.PeerConnection
	lastPLI atomic.Int64
}

// A key picture, at most two a second for each camera.
func (s *source) keyframe() {
	now := time.Now().UnixMilli()
	last := s.lastPLI.Load()
	if now-last < 500 || !s.lastPLI.CompareAndSwap(last, now) {
		return
	}
	_ = s.pc.WriteRTCP([]rtcp.Packet{&rtcp.PictureLossIndication{MediaSSRC: s.ssrc.Load()}})
}

type session struct {
	id      string
	pc      *webrtc.PeerConnection
	step    sync.Mutex // one offer and answer at a time
	mu      sync.Mutex
	names   map[string]string // track name -> mid
	sources map[string]*source
	senders map[string]*webrtc.RTPSender // mid -> what is sent to this device
	made    time.Time
}

// The room asks again for a track that had no source in this long; it gives up on an answer
// after ANSWER_MS (src/lib/core/sync/call-host.ts).
const sourceWait = 3 * time.Second

type call struct {
	api     *webrtc.API
	outside map[string]string // how outsiders reach us: the router's open port, what STUN saw
	mu      sync.Mutex
	all     map[string]*session
}

func newCall(se webrtc.SettingEngine) (*call, error) {
	m := &webrtc.MediaEngine{}
	if err := m.RegisterDefaultCodecs(); err != nil {
		return nil, err
	}
	ir := &interceptor.Registry{}
	if err := webrtc.RegisterDefaultInterceptors(m, ir); err != nil {
		return nil, err
	}
	api := webrtc.NewAPI(webrtc.WithMediaEngine(m), webrtc.WithInterceptorRegistry(ir), webrtc.WithSettingEngine(se))
	return &call{api: api, outside: map[string]string{}, all: map[string]*session{}}, nil
}

// Answers one ask of the room.
func (c *call) handle(path string, raw json.RawMessage) (int, answer) {
	var b body
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &b); err != nil {
			return 400, answer{ErrorCode: "bad_request"}
		}
	}
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) == 2 && parts[0] == "sessions" && parts[1] == "new" {
		x, err := c.open()
		if err != nil {
			return bad("session", err)
		}
		return 201, answer{SessionID: x.id}
	}
	if len(parts) < 3 || parts[0] != "sessions" {
		return 404, answer{ErrorCode: "not_found"}
	}
	x := c.find(parts[1])
	if x == nil {
		return 410, answer{ErrorCode: "session_error"}
	}
	switch strings.Join(parts[2:], "/") {
	case "tracks/new":
		return c.tracksNew(x, b)
	case "renegotiate":
		return x.renegotiate(b)
	case "tracks/close":
		return x.closeTracks(b)
	}
	return 404, answer{ErrorCode: "not_found"}
}

func (c *call) open() (*session, error) {
	pc, err := c.api.NewPeerConnection(webrtc.Configuration{BundlePolicy: webrtc.BundlePolicyMaxBundle})
	if err != nil {
		return nil, err
	}
	x := &session{id: uuid.NewString(), pc: pc, names: map[string]string{}, sources: map[string]*source{},
		senders: map[string]*webrtc.RTPSender{}, made: time.Now()}
	pc.OnTrack(func(t *webrtc.TrackRemote, r *webrtc.RTPReceiver) { x.receive(t, r) })
	pc.OnConnectionStateChange(func(st webrtc.PeerConnectionState) {
		we, they := x.route()
		log.Printf("person %s: %s (we: %s, they: %s)", x.id[:4], st, we, they)
		if st == webrtc.PeerConnectionStateFailed || st == webrtc.PeerConnectionStateClosed {
			c.mu.Lock()
			delete(c.all, x.id)
			c.mu.Unlock()
			go pc.Close()
		}
	})
	c.mu.Lock()
	c.all[x.id] = x
	c.mu.Unlock()
	return x, nil
}

// How this person and this computer reach each other: directly, or their end through our relay.
func (x *session) route() (we, they webrtc.ICECandidateType) {
	if p := x.pair(); p != nil {
		return p.Local.Typ, p.Remote.Typ
	}
	return
}

// Whether this person is on this computer or its own network, so what they get takes no internet.
func (x *session) near() bool {
	p := x.pair()
	if p == nil || p.Remote.Typ == webrtc.ICECandidateTypeRelay {
		return false
	}
	at := net.ParseIP(p.Remote.Address)
	return at != nil && (at.IsPrivate() || at.IsLoopback() || at.IsLinkLocalUnicast())
}

func (x *session) pair() *webrtc.ICECandidatePair {
	for _, tr := range x.pc.GetTransceivers() {
		var d *webrtc.DTLSTransport
		if tr.Receiver() != nil && tr.Receiver().Transport() != nil {
			d = tr.Receiver().Transport()
		} else if tr.Sender() != nil {
			d = tr.Sender().Transport()
		}
		if d == nil {
			continue
		}
		if p, err := d.ICETransport().GetSelectedCandidatePair(); err == nil && p != nil {
			return p
		}
	}
	return nil
}

func (x *session) receive(t *webrtc.TrackRemote, r *webrtc.RTPReceiver) {
	mid := ""
	for _, tr := range x.pc.GetTransceivers() {
		if tr.Receiver() == r {
			mid = tr.Mid()
		}
	}
	src := x.source(mid, t.Codec().RTPCodecCapability)
	if src == nil {
		return
	}
	src.ssrc.Store(uint32(t.SSRC()))
	for {
		p, _, err := t.ReadRTP()
		if err != nil {
			return
		}
		// The sender's header extension ids are its own; the others' offers number theirs apart.
		p.Extension, p.Extensions = false, nil
		if err := src.local.WriteRTP(p); err != nil && !errors.Is(err, io.ErrClosedPipe) {
			log.Printf("send: %v", err)
		}
	}
}

// What `mid` of this person's is passed on through, made the first time it is asked for.
func (x *session) source(mid string, codec webrtc.RTPCodecCapability) *source {
	x.mu.Lock()
	defer x.mu.Unlock()
	if src := x.sources[mid]; src != nil {
		return src
	}
	local, err := webrtc.NewTrackLocalStaticRTP(codec, uuid.NewString(), uuid.NewString())
	if err != nil {
		return nil
	}
	x.sources[mid] = &source{local: local, pc: x.pc}
	return x.sources[mid]
}

// A microphone's source before it has sent anything: people join muted, and everyone would wait
// for each of them. A voice is always Opus; what a camera sends is known only once it does.
func (x *session) voice(mid string) *source {
	for _, tr := range x.pc.GetTransceivers() {
		if mid == "" || tr.Mid() != mid || tr.Kind() != webrtc.RTPCodecTypeAudio || tr.Receiver() == nil {
			continue
		}
		for _, k := range tr.Receiver().GetParameters().Codecs {
			if strings.EqualFold(k.MimeType, webrtc.MimeTypeOpus) {
				return x.source(mid, k.RTPCodecCapability)
			}
		}
	}
	return nil
}

func (c *call) find(id string) *session {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.all[id]
}

// The source of a track the room names; waits for a camera that is just starting until `until`.
func (c *call) sourceOf(t trackIn, until time.Time) *source {
	for {
		x := c.find(t.SessionID)
		if x == nil {
			return nil
		}
		x.mu.Lock()
		mid := x.names[t.TrackName]
		src := x.sources[mid]
		x.mu.Unlock()
		if src == nil {
			src = x.voice(mid)
		}
		if src != nil || time.Now().After(until) {
			return src
		}
		time.Sleep(25 * time.Millisecond)
	}
}

func (c *call) describe(x *session, d webrtc.SessionDescription) (*desc, error) {
	done := webrtc.GatheringCompletePromise(x.pc)
	if err := x.pc.SetLocalDescription(d); err != nil {
		return nil, err
	}
	<-done
	l := x.pc.LocalDescription()
	return &desc{Type: l.Type.String(), SDP: c.reachable(l.SDP)}, nil
}

func (c *call) tracksNew(x *session, b body) (int, answer) {
	x.step.Lock()
	defer x.step.Unlock()
	out := answer{}
	var pulls []trackIn
	x.mu.Lock()
	for _, t := range b.Tracks {
		if t.Location == "local" {
			x.names[t.TrackName] = t.Mid
			out.Tracks = append(out.Tracks, trackOut{Mid: t.Mid, TrackName: t.TrackName})
		} else {
			pulls = append(pulls, t)
		}
	}
	x.mu.Unlock()
	if b.SessionDescription != nil {
		if err := x.pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeOffer, SDP: b.SessionDescription.SDP}); err != nil {
			return bad("offer", err)
		}
		a, err := x.pc.CreateAnswer(nil)
		if err != nil {
			return bad("answer", err)
		}
		if out.SessionDescription, err = c.describe(x, a); err != nil {
			return bad("answer", err)
		}
		return 200, out
	}
	if len(pulls) == 0 {
		return 200, out
	}
	added := []*webrtc.RTPTransceiver{}
	at := []int{}
	until := time.Now().Add(sourceWait)
	for _, t := range pulls {
		o := trackOut{TrackName: t.TrackName, SessionID: t.SessionID}
		src := c.sourceOf(t, until)
		if src == nil {
			o.ErrorCode = "empty_track_error"
			out.Tracks = append(out.Tracks, o)
			continue
		}
		tr, err := x.pc.AddTransceiverFromTrack(src.local, webrtc.RTPTransceiverInit{Direction: webrtc.RTPTransceiverDirectionSendonly})
		if err != nil {
			return bad("add", err)
		}
		go func() {
			for {
				ps, _, err := tr.Sender().ReadRTCP()
				if err != nil {
					return
				}
				for _, p := range ps {
					switch p.(type) {
					case *rtcp.PictureLossIndication, *rtcp.FullIntraRequest:
						src.keyframe()
					}
				}
			}
		}()
		added, at = append(added, tr), append(at, len(out.Tracks))
		out.Tracks = append(out.Tracks, o)
	}
	if len(added) == 0 {
		return 200, out
	}
	offer, err := x.pc.CreateOffer(nil)
	if err != nil {
		return bad("offer", err)
	}
	if out.SessionDescription, err = c.describe(x, offer); err != nil {
		return bad("offer", err)
	}
	x.mu.Lock()
	for i, tr := range added {
		out.Tracks[at[i]].Mid = tr.Mid()
		x.senders[tr.Mid()] = tr.Sender()
	}
	x.mu.Unlock()
	out.RequiresImmediateRenegotiation = true
	return 200, out
}

func (x *session) renegotiate(b body) (int, answer) {
	x.step.Lock()
	defer x.step.Unlock()
	if b.SessionDescription == nil {
		return 400, answer{ErrorCode: "no_answer"}
	}
	if err := x.pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeAnswer, SDP: b.SessionDescription.SDP}); err != nil {
		return bad("renegotiate", err)
	}
	return 200, answer{}
}

// Stops at once, without asking the device: a private talk ends when the room says so.
func (x *session) closeTracks(b body) (int, answer) {
	out := answer{}
	x.mu.Lock()
	defer x.mu.Unlock()
	for _, t := range b.Tracks {
		if snd := x.senders[t.Mid]; snd != nil {
			_ = snd.ReplaceTrack(nil)
			delete(x.senders, t.Mid)
		}
		out.Tracks = append(out.Tracks, trackOut{Mid: t.Mid})
	}
	return 200, out
}

func bad(what string, err error) (int, answer) {
	log.Printf("%s: %v", what, err)
	return 500, answer{ErrorCode: what + "_error"}
}

// Everyone connected, in the order they came, with the names the room gave.
func (c *call) people(names map[string]string) []person {
	c.mu.Lock()
	all := make([]*session, 0, len(c.all))
	for _, x := range c.all {
		all = append(all, x)
	}
	c.mu.Unlock()
	slices.SortFunc(all, func(a, b *session) int { return a.made.Compare(b.made) })
	out := []person{}
	for _, x := range all {
		if x.pc.ConnectionState() == webrtc.PeerConnectionStateConnected {
			_, they := x.route()
			out = append(out, person{Name: names[x.id], Relay: they == webrtc.ICECandidateTypeRelay})
		}
	}
	return out
}

// How many people connected now are near.
func (c *call) near() (count int) {
	c.mu.Lock()
	all := make([]*session, 0, len(c.all))
	for _, x := range c.all {
		all = append(all, x)
	}
	c.mu.Unlock()
	for _, x := range all {
		if x.pc.ConnectionState() == webrtc.PeerConnectionStateConnected && x.near() {
			count++
		}
	}
	return
}

// Hangs up on everyone: the call has moved to our servers.
func (c *call) end() {
	c.mu.Lock()
	all := c.all
	c.all = map[string]*session{}
	c.mu.Unlock()
	for _, x := range all {
		_ = x.pc.Close()
	}
}

func (c *call) setOutside(how, at string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.outside[how] != at {
		log.Printf("our outside address (%s) is %s", how, at)
	}
	c.outside[how] = at
}

// Adds our outside addresses to what a browser is told. The same socket answers on all of them.
func (c *call) reachable(sdp string) string {
	c.mu.Lock()
	defer c.mu.Unlock()
	lines, seen := "", map[string]bool{}
	for how, at := range c.outside {
		h, p, err := net.SplitHostPort(at)
		if err != nil || seen[at] {
			continue
		}
		seen[at] = true
		lines += fmt.Sprintf("a=candidate:%s 1 udp 1694498815 %s %s typ srflx raddr 0.0.0.0 rport 0\r\n", how, h, p)
	}
	// Bundled, so only the first part's addresses count.
	return strings.Replace(sdp, "a=end-of-candidates\r\n", lines+"a=end-of-candidates\r\n", 1)
}
