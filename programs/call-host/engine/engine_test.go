package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/pion/rtp"
	"github.com/pion/webrtc/v4"
)

// A room as the engine sees it: takes its socket and asks things of it.
type room struct {
	t       *testing.T
	site    *httptest.Server
	program chan *websocket.Conn
	refuse  chan int // answers the next connection with this status instead
	mu      sync.Mutex
	next    int
}

func newRoom(t *testing.T) *room {
	r := &room{t: t, program: make(chan *websocket.Conn, 4), refuse: make(chan int, 4)}
	r.site = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, q *http.Request) {
		if q.URL.Path == "/api/speed" {
			_, _ = io.Copy(io.Discard, q.Body)
			return
		}
		if q.URL.Path != "/api/room/670214/call-host" || q.Header.Get("Authorization") != "Bearer the-key" || q.Header.Get("Call-Host-Format") != format {
			w.WriteHeader(403)
			return
		}
		select {
		case status := <-r.refuse:
			w.WriteHeader(status)
			return
		default:
		}
		c, err := websocket.Accept(w, q, nil)
		if err != nil {
			return
		}
		c.SetReadLimit(1 << 20)
		r.program <- c
		<-q.Context().Done()
	}))
	t.Cleanup(r.site.CloseClientConnections)
	return r
}

func (r *room) comes() *websocket.Conn {
	r.t.Helper()
	select {
	case c := <-r.program:
		return c
	case <-time.After(8 * time.Second):
		r.t.Fatal("the program never came")
		return nil
	}
}

func (r *room) ask(c *websocket.Conn, path string, b any) (int, answer) {
	r.t.Helper()
	r.mu.Lock()
	defer r.mu.Unlock()
	r.next++
	raw, _ := json.Marshal(b)
	out, _ := json.Marshal(roomSays{Type: "ask", ID: r.next, Path: path, Body: raw})
	ctx, stop := context.WithTimeout(context.Background(), 8*time.Second)
	defer stop()
	if err := c.Write(ctx, websocket.MessageText, out); err != nil {
		r.t.Fatal(err)
	}
	for {
		_, raw, err := c.Read(ctx)
		if err != nil {
			r.t.Fatal(err)
		}
		var a said
		if _ = json.Unmarshal(raw, &a); a.Type == "answer" && a.ID == r.next {
			return a.Status, a.Body
		}
	}
}

// The engine with a window that keeps what it hears.
type program struct {
	t    *testing.T
	do   io.WriteCloser
	mu   sync.Mutex
	said []event
	host *host
}

func newProgram(t *testing.T) *program {
	out, w := io.Pipe()
	in, do := io.Pipe()
	h, err := newHost(&window{out: json.NewEncoder(w)}, 0, true)
	if err != nil {
		t.Fatal(err)
	}
	p := &program{t: t, do: do, host: h}
	go run(in, h)
	go func() {
		for d := json.NewDecoder(out); ; {
			var e event
			if d.Decode(&e) != nil {
				return
			}
			p.mu.Lock()
			p.said = append(p.said, e)
			p.mu.Unlock()
		}
	}()
	t.Cleanup(func() { do.Close(); h.stop() })
	return p
}

func (p *program) tell(c command) {
	b, _ := json.Marshal(c)
	_, _ = p.do.Write(append(b, '\n'))
}

func (p *program) hears(what string, is func(event) bool) event {
	p.t.Helper()
	for until := time.Now().Add(8 * time.Second); time.Now().Before(until); time.Sleep(10 * time.Millisecond) {
		p.mu.Lock()
		for i, e := range p.said {
			if is(e) {
				p.said = p.said[i+1:]
				p.mu.Unlock()
				return e
			}
		}
		p.mu.Unlock()
	}
	p.t.Fatalf("never heard: %s", what)
	return event{}
}

func (p *program) status(want string) {
	p.t.Helper()
	p.hears("status "+want, func(e event) bool { return e.Type == "status" && e.Status == want })
}

func (p *program) hosts(r *room) *websocket.Conn {
	p.t.Helper()
	p.tell(command{Do: "host", Site: r.site.URL, Code: "670214", Key: "the-key"})
	p.status(connected)
	return r.comes()
}

// Someone's browser, with a microphone that is silent until it speaks.
type device struct {
	pc    *webrtc.PeerConnection
	mic   *webrtc.TrackLocalStaticRTP
	id    string
	heard chan string
}

func joins(r *room, c *websocket.Conn) *device {
	r.t.Helper()
	_, a := r.ask(c, "/sessions/new", nil)
	se := webrtc.SettingEngine{}
	se.SetIncludeLoopbackCandidate(true)
	pc, err := webrtc.NewAPI(webrtc.WithSettingEngine(se)).NewPeerConnection(webrtc.Configuration{})
	if err != nil {
		r.t.Fatal(err)
	}
	r.t.Cleanup(func() { pc.Close() })
	d := &device{pc: pc, id: a.SessionID, heard: make(chan string, 100)}
	d.mic, _ = webrtc.NewTrackLocalStaticRTP(webrtc.RTPCodecCapability{MimeType: webrtc.MimeTypeOpus, ClockRate: 48000, Channels: 2}, "mic", "me")
	tr, err := pc.AddTransceiverFromTrack(d.mic, webrtc.RTPTransceiverInit{Direction: webrtc.RTPTransceiverDirectionSendonly})
	if err != nil {
		r.t.Fatal(err)
	}
	pc.OnTrack(func(t *webrtc.TrackRemote, _ *webrtc.RTPReceiver) {
		for {
			p, _, err := t.ReadRTP()
			if err != nil {
				return
			}
			select {
			case d.heard <- string(p.Payload):
			default:
			}
		}
	})
	offer, _ := pc.CreateOffer(nil)
	<-gathered(pc, offer)
	status, a := r.ask(c, "/sessions/"+d.id+"/tracks/new", body{
		SessionDescription: &desc{"offer", pc.LocalDescription().SDP},
		Tracks:             []trackIn{{Location: "local", Mid: tr.Mid(), TrackName: "mic"}}})
	if status != 200 || a.SessionDescription == nil {
		r.t.Fatalf("no answer to the offer: %d %+v", status, a)
	}
	if err := pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeAnswer, SDP: a.SessionDescription.SDP}); err != nil {
		r.t.Fatal(err)
	}
	return d
}

func gathered(pc *webrtc.PeerConnection, d webrtc.SessionDescription) <-chan struct{} {
	done := webrtc.GatheringCompletePromise(pc)
	_ = pc.SetLocalDescription(d)
	return done
}

// Gives `d` the voice of `from`, and returns where on its connection it is.
func (d *device) hears(r *room, c *websocket.Conn, from *device) string {
	r.t.Helper()
	status, a := r.ask(c, "/sessions/"+d.id+"/tracks/new", body{Tracks: []trackIn{{Location: "remote", SessionID: from.id, TrackName: "mic"}}})
	if status != 200 || a.SessionDescription == nil || a.Tracks[0].ErrorCode != "" {
		r.t.Fatalf("no voice: %d %+v", status, a)
	}
	_ = d.pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeOffer, SDP: a.SessionDescription.SDP})
	mine, _ := d.pc.CreateAnswer(nil)
	<-gathered(d.pc, mine)
	if status, a := r.ask(c, "/sessions/"+d.id+"/renegotiate", body{SessionDescription: &desc{"answer", d.pc.LocalDescription().SDP}}); status != 200 {
		r.t.Fatalf("answer refused: %d %+v", status, a)
	}
	return a.Tracks[0].Mid
}

// Speaks until `stop` closes.
func (d *device) speaks(words string, stop <-chan struct{}) {
	for n := uint16(0); ; n++ {
		select {
		case <-stop:
			return
		case <-time.After(20 * time.Millisecond):
		}
		_ = d.mic.WriteRTP(&rtp.Packet{Header: rtp.Header{Version: 2, SequenceNumber: n, Timestamp: uint32(n) * 960}, Payload: []byte(words)})
	}
}

func TestPassesOnAVoiceThatWasSilentAtFirst(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	c := p.hosts(r)
	ann, ben := joins(r, c), joins(r, c)
	from := time.Now()
	mid := ben.hears(r, c, ann)
	if took := time.Since(from); took > time.Second {
		t.Errorf("waited %s for a silent microphone", took)
	}
	quiet := make(chan struct{})
	defer close(quiet)
	go ann.speaks("locked", quiet)
	select {
	case got := <-ben.heard:
		if got != "locked" {
			t.Errorf("heard %q", got)
		}
	case <-time.After(8 * time.Second):
		t.Fatal("heard nothing")
	}

	// A private talk ends when the room says so, whatever the device does.
	r.ask(c, "/sessions/"+ben.id+"/tracks/close", body{Tracks: []trackIn{{Mid: mid}}})
	time.Sleep(200 * time.Millisecond)
	for len(ben.heard) > 0 {
		<-ben.heard
	}
	time.Sleep(300 * time.Millisecond)
	if len(ben.heard) > 0 {
		t.Error("still hears a voice the room took away")
	}

	out, _ := json.Marshal(roomSays{Type: "people", Game: "Trouble Brewing", People: map[string]string{ann.id: "Ann", ben.id: "Ben"}})
	_ = c.Write(context.Background(), websocket.MessageText, out)
	go p.host.figures(50 * time.Millisecond)
	e := p.hears("both people", func(e event) bool { return len(e.People) == 2 && e.Game != "" && e.Up > 0 })
	if e.People[0].Name != "Ann" || e.People[1].Name != "Ben" || e.People[0].Relay {
		t.Errorf("figures: %+v", e)
	}
}

func TestSaysHowManyAreNear(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	c := p.hosts(r)
	joins(r, c)
	joins(r, c)
	go p.host.figures(50 * time.Millisecond)
	soon, stop := context.WithTimeout(context.Background(), 8*time.Second)
	defer stop()
	for {
		_, raw, err := c.Read(soon)
		if err != nil {
			t.Fatalf("never said that both are on this computer: %v", err)
		}
		var said near
		if json.Unmarshal(raw, &said) == nil && said.Type == "near" && said.Count == 2 {
			return
		}
	}
}

func TestAnswersForWhatIsNotThere(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	c := p.hosts(r)
	if status, a := r.ask(c, "/sessions/nobody/tracks/new", body{}); status != 410 || a.ErrorCode != "session_error" {
		t.Errorf("a session that ended: %d %+v", status, a)
	}
	ann := joins(r, c)
	from := time.Now()
	_, a := r.ask(c, "/sessions/"+ann.id+"/tracks/new", body{Tracks: []trackIn{
		{Location: "remote", SessionID: ann.id, TrackName: "camera"}, {Location: "remote", SessionID: ann.id, TrackName: "screen"}}})
	if len(a.Tracks) != 2 || a.Tracks[0].ErrorCode != "empty_track_error" {
		t.Errorf("a camera that never started: %+v", a)
	}
	if took := time.Since(from); took > sourceWait+time.Second {
		t.Errorf("waited %s, once for each", took)
	}
}

func TestTellsTheRoomItsUploadBeforeItHasTheCall(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	c := p.hosts(r)
	says := func() float64 {
		t.Helper()
		ctx, stop := context.WithTimeout(context.Background(), 8*time.Second)
		defer stop()
		for {
			_, raw, err := c.Read(ctx)
			if err != nil {
				t.Fatal(err)
			}
			var u upload
			if _ = json.Unmarshal(raw, &u); u.Type == "speed" {
				return u.Up
			}
		}
	}
	_ = c.Write(context.Background(), websocket.MessageText, []byte(`{"type":"speed"}`))
	if up := says(); up <= 0 {
		t.Errorf("%v Mbps", up)
	}
	p.hears("the test", func(e event) bool { return e.Type == "speed" && e.Up > 0 })
	_ = c.Close(4408, "Silent")
	c = r.comes()
	if up := says(); up <= 0 { // known already
		t.Errorf("%v Mbps after coming back", up)
	}
	r.ask(c, "/sessions/new", nil)
	p.status(hosting)
}

func TestComesBackAfterADropAndStopsWhenLetGo(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	c := p.hosts(r)
	r.refuse <- 503 // closed for maintenance
	_ = c.Close(4408, "Silent")
	p.status(connecting)
	p.status(connecting)
	p.status(connected)
	_ = r.comes().Close(4403, "Another key was made")
	p.status(ended)
}

func TestSaysWhenItIsTooOldOrTheRoomIsGone(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	r.refuse <- 426
	p.tell(command{Do: "host", Site: r.site.URL, Code: "670214", Key: "the-key"})
	p.status(outdated)
	p.tell(command{Do: "host", Site: r.site.URL, Code: "670214", Key: "another"})
	p.status(ended)
}

func TestLeavesAtOnceWhenAsked(t *testing.T) {
	r, p := newRoom(t), newProgram(t)
	c := p.hosts(r)
	p.tell(command{Do: "stop"})
	ctx, stop := context.WithTimeout(context.Background(), time.Second)
	defer stop()
	for {
		if _, _, err := c.Read(ctx); err != nil {
			if websocket.CloseStatus(err) != websocket.StatusNormalClosure {
				t.Errorf("the room heard: %v", err)
			}
			break
		}
	}
	p.status(idle)
}

func TestSendsItsKeyOnlyToARoom(t *testing.T) {
	for _, bad := range [][2]string{{"http://example.com", "670214"}, {"https://example.com", "../admin"}, {"ftp://localhost", "670214"}, {"", "670214"}} {
		if link, err := roomLink(bad[0], bad[1]); err == nil {
			t.Errorf("%v: %s", bad, link)
		}
	}
	if link, _ := roomLink("https://example.com", "670214"); link != "wss://example.com/api/room/670214/call-host" {
		t.Error(link)
	}
}

func TestMeasuresUpload(t *testing.T) {
	taken := 0
	site := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, q *http.Request) {
		if !strings.HasSuffix(q.URL.Path, "/api/speed") {
			w.WriteHeader(404)
			return
		}
		n, _ := io.Copy(io.Discard, q.Body)
		taken += int(n)
	}))
	defer site.Close()
	if speed := uploadSpeed(site.URL); speed <= 0 || taken < 100_000 {
		t.Errorf("%v Mbps from %d bytes", speed, taken)
	}
	if speed := uploadSpeed("http://example.com"); speed != 0 {
		t.Errorf("%v Mbps from a site that isn't ours", speed)
	}
}
