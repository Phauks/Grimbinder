package main

import (
	"errors"
	"fmt"
	"io"
	"net"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/pion/interceptor"
	"github.com/pion/rtcp"
	"github.com/pion/webrtc/v4"
)

// A stand-in for Cloudflare's Realtime SFU: the same four requests, so the room server uses it
// through the same class (worker/realtime-sfu.ts) and people's browsers need no change.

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

type source struct {
	local   *webrtc.TrackLocalStaticRTP
	ssrc    webrtc.SSRC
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
	_ = s.pc.WriteRTCP([]rtcp.Packet{&rtcp.PictureLossIndication{MediaSSRC: uint32(s.ssrc)}})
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

type sfu struct {
	api     *webrtc.API
	outside map[string]string // how outsiders reach us: the router's open port, what STUN saw
	mu      sync.Mutex
	all     map[string]*session
}

func newSFU(se webrtc.SettingEngine) (*sfu, error) {
	m := &webrtc.MediaEngine{}
	if err := m.RegisterDefaultCodecs(); err != nil {
		return nil, err
	}
	ir := &interceptor.Registry{}
	if err := webrtc.RegisterDefaultInterceptors(m, ir); err != nil {
		return nil, err
	}
	api := webrtc.NewAPI(webrtc.WithMediaEngine(m), webrtc.WithInterceptorRegistry(ir), webrtc.WithSettingEngine(se))
	return &sfu{api: api, outside: map[string]string{}, all: map[string]*session{}}, nil
}

func (s *sfu) open() (*session, error) {
	pc, err := s.api.NewPeerConnection(webrtc.Configuration{BundlePolicy: webrtc.BundlePolicyMaxBundle})
	if err != nil {
		return nil, err
	}
	x := &session{id: uuid.NewString(), pc: pc, names: map[string]string{}, sources: map[string]*source{},
		senders: map[string]*webrtc.RTPSender{}, made: time.Now()}
	pc.OnTrack(func(t *webrtc.TrackRemote, r *webrtc.RTPReceiver) { x.receive(t, r) })
	pc.OnConnectionStateChange(func(st webrtc.PeerConnectionState) {
		logf("person %s: %s%s", x.id[:4], st, x.route())
		if st == webrtc.PeerConnectionStateFailed || st == webrtc.PeerConnectionStateClosed {
			s.mu.Lock()
			delete(s.all, x.id)
			s.mu.Unlock()
			go pc.Close()
		}
	})
	s.mu.Lock()
	s.all[x.id] = x
	s.mu.Unlock()
	return x, nil
}

// How this person reached the program: direct, or through a relay.
func (x *session) route() string {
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
			return fmt.Sprintf(" (we: %s, they: %s)", p.Local.Typ, p.Remote.Typ)
		}
	}
	return ""
}

func (x *session) receive(t *webrtc.TrackRemote, r *webrtc.RTPReceiver) {
	mid := ""
	for _, tr := range x.pc.GetTransceivers() {
		if tr.Receiver() == r {
			mid = tr.Mid()
		}
	}
	local, err := webrtc.NewTrackLocalStaticRTP(t.Codec().RTPCodecCapability, uuid.NewString(), uuid.NewString())
	if err != nil {
		return
	}
	src := &source{local: local, ssrc: t.SSRC(), pc: x.pc}
	x.mu.Lock()
	x.sources[mid] = src
	x.mu.Unlock()
	for {
		p, _, err := t.ReadRTP()
		if err != nil {
			return
		}
		// The sender's header extension ids are its own; the others' offers number theirs apart.
		p.Extension, p.Extensions = false, nil
		if err := local.WriteRTP(p); err != nil && !errors.Is(err, io.ErrClosedPipe) {
			logf("send: %v", err)
		}
	}
}

func (s *sfu) find(id string) *session {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.all[id]
}

func (s *sfu) sourceOf(t trackIn) *source {
	for until := time.Now().Add(4 * time.Second); time.Now().Before(until); time.Sleep(25 * time.Millisecond) {
		x := s.find(t.SessionID)
		if x == nil {
			return nil
		}
		x.mu.Lock()
		src := x.sources[x.names[t.TrackName]]
		x.mu.Unlock()
		if src != nil {
			return src
		}
	}
	return nil
}

func (s *sfu) describe(x *session, d webrtc.SessionDescription) (*desc, error) {
	done := webrtc.GatheringCompletePromise(x.pc)
	if err := x.pc.SetLocalDescription(d); err != nil {
		return nil, err
	}
	<-done
	l := x.pc.LocalDescription()
	return &desc{Type: l.Type.String(), SDP: s.reachable(l.SDP)}, nil
}

func (s *sfu) tracksNew(x *session, b body) (int, answer) {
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
		if out.SessionDescription, err = s.describe(x, a); err != nil {
			return bad("answer", err)
		}
		return 200, out
	}
	if len(pulls) == 0 {
		return 200, out
	}
	added := []*webrtc.RTPTransceiver{}
	at := []int{}
	for _, t := range pulls {
		o := trackOut{TrackName: t.TrackName, SessionID: t.SessionID}
		src := s.sourceOf(t)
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
	if out.SessionDescription, err = s.describe(x, offer); err != nil {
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
	logf("%s: %v", what, err)
	return 500, answer{ErrorCode: what + "_error"}
}

// Bytes and packets sent and received by everyone's connections, as they cross the network.
func (s *sfu) people() (n int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, x := range s.all {
		if x.pc.ConnectionState() == webrtc.PeerConnectionStateConnected {
			n++
		}
	}
	return
}

func (s *sfu) setOutside(how, at string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.outside[how] != at {
		logf("our outside address (%s) is %s", how, at)
	}
	s.outside[how] = at
}

// Adds our outside addresses to what a browser is told. The same socket answers on all of them.
func (s *sfu) reachable(sdp string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	lines, seen := "", map[string]bool{}
	for how, at := range s.outside {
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
