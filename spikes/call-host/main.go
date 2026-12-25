// Trial: a program on the host's computer that carries a room's call, in place of Cloudflare's
// Realtime SFU. It dials OUT to the room server and answers its requests there, so nothing on the
// host's network has to accept a web connection; voices and pictures go straight to and from
// people's browsers over WebRTC.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"
	"github.com/pion/ice/v4"
	"github.com/pion/webrtc/v4"
)

func logf(f string, a ...any) {
	fmt.Fprintf(os.Stderr, time.Now().Format("15:04:05.000 ")+f+"\n", a...)
}

// Counts what crosses the one UDP socket, with 28 bytes of IP and UDP header a packet.
type counted struct {
	net.PacketConn
	in, out, pin, pout atomic.Int64
}

func (c *counted) ReadFrom(b []byte) (int, net.Addr, error) {
	n, a, err := c.PacketConn.ReadFrom(b)
	c.in.Add(int64(n) + 28)
	c.pin.Add(1)
	return n, a, err
}
func (c *counted) WriteTo(b []byte, a net.Addr) (int, error) {
	n, err := c.PacketConn.WriteTo(b, a)
	c.out.Add(int64(n) + 28)
	c.pout.Add(1)
	return n, err
}

type ask struct {
	Type   string          `json:"type"`
	ID     int             `json:"id"`
	Method string          `json:"method"`
	Path   string          `json:"path"`
	Body   json.RawMessage `json:"body,omitempty"`
}
type reply struct {
	Type   string `json:"type"`
	ID     int    `json:"id"`
	Status int    `json:"status"`
	Body   answer `json:"body"`
}

func (s *sfu) handle(path string, raw json.RawMessage) (int, answer) {
	var b body
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &b); err != nil {
			return 400, answer{ErrorCode: "bad_request"}
		}
	}
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) == 2 && parts[0] == "sessions" && parts[1] == "new" {
		x, err := s.open()
		if err != nil {
			return bad("session", err)
		}
		return 201, answer{SessionID: x.id}
	}
	if len(parts) < 3 || parts[0] != "sessions" {
		return 404, answer{ErrorCode: "not_found"}
	}
	x := s.find(parts[1])
	if x == nil {
		return 410, answer{ErrorCode: "session_error"}
	}
	switch strings.Join(parts[2:], "/") {
	case "tracks/new":
		return s.tracksNew(x, b)
	case "renegotiate":
		return x.renegotiate(b)
	case "tracks/close":
		return x.closeTracks(b)
	}
	return 404, answer{ErrorCode: "not_found"}
}

func main() {
	link := flag.String("link", "", "ws(s)://site/api/room/<code>/call-host, with -key")
	key := flag.String("key", "", "the one-time key the game shows")
	listen := flag.String("listen", "", "also answer Cloudflare's own HTTP paths here (tests)")
	stun := flag.String("stun", "stun.cloudflare.com:3478", "")
	port := flag.Int("port", 0, "UDP port (0: any)")
	upnp := flag.Bool("upnp", true, "ask the router to open the port")
	loop := flag.Bool("loopback", false, "")
	public := flag.String("public", "", "public ip:port, if the router's port is open already")
	stats := flag.Bool("stats", false, "")
	check := flag.Bool("check", false, "only report on this computer's connection")
	servers := flag.String("stuns", "stun.cloudflare.com:3478,stun.l.google.com:19302,stun1.l.google.com:19302", "asked by -check")
	flag.Parse()

	udp, err := net.ListenUDP("udp4", &net.UDPAddr{Port: *port})
	if err != nil {
		logf("no UDP: %v", err)
		os.Exit(1)
	}
	_ = udp.SetReadBuffer(4 << 20)
	_ = udp.SetWriteBuffer(4 << 20)
	sock := &counted{PacketConn: udp}
	local := udp.LocalAddr().(*net.UDPAddr).Port

	if *check {
		report(strings.Split(*servers, ","))
		return
	}
	awake, err := keepAwake()
	logf("keeping this computer awake: %s", said(err))
	defer awake()

	if *upnp && *public == "" {
		if p, err := openPort(local); err == nil {
			*public = p
			logf("the router opened a port: %s", p)
		} else {
			logf("the router opened no port (%v)", err)
		}
	}
	se := webrtc.SettingEngine{}
	mux := ice.NewUniversalUDPMuxDefault(ice.UniversalUDPMuxParams{UDPConn: sock, XORMappedAddrCacheTTL: 10 * time.Second})
	se.SetICEUDPMux(mux.UDPMuxDefault)
	se.SetNetworkTypes([]webrtc.NetworkType{webrtc.NetworkTypeUDP4})
	se.SetIncludeLoopbackCandidate(*loop)
	se.SetICEMulticastDNSMode(ice.MulticastDNSModeDisabled)
	se.SetICETimeouts(5*time.Second, 15*time.Second, 2*time.Second)
	s, err := newSFU(se)
	if err != nil {
		panic(err)
	}
	if *public != "" {
		s.setOutside("open", *public)
	}
	if a, err := net.ResolveUDPAddr("udp4", *stun); err == nil && *stun != "" {
		// Our address as the outside sees it, through the same socket; asked again to keep it open.
		ask := func() {
			if x, err := mux.GetXORMappedAddr(a, 3*time.Second); err == nil {
				s.setOutside("stun", fmt.Sprintf("%s:%d", x.IP, x.Port))
			} else {
				logf("no answer about our outside address: %v", err)
			}
		}
		ask()
		go func() {
			for range time.Tick(20 * time.Second) {
				ask()
			}
		}()
	}
	if *stats {
		go func() {
			var i, o, pi, po int64
			cpu := cpuSeconds()
			for range time.Tick(5 * time.Second) {
				a, b, c, d, e := sock.in.Load(), sock.out.Load(), sock.pin.Load(), sock.pout.Load(), cpuSeconds()
				logf("STATS people=%d down=%.2fMbps up=%.2fMbps in=%d/s out=%d/s cpu=%.3f mem=%dMB", s.people(),
					float64(a-i)*8/5e6, float64(b-o)*8/5e6, (c-pi)/5, (d-po)/5, (e-cpu)/5, memMB())
				i, o, pi, po, cpu = a, b, c, d, e
			}
		}()
	}
	if *listen != "" {
		go func() {
			logf("%v", http.ListenAndServe(*listen, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				var raw json.RawMessage
				_ = json.NewDecoder(r.Body).Decode(&raw)
				path := r.URL.Path
				if i := strings.Index(path, "/sessions/"); i >= 0 {
					path = path[i:]
				}
				status, a := s.handle(path, raw)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(status)
				_ = json.NewEncoder(w).Encode(a)
			})))
		}()
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if *link == "" {
		<-ctx.Done()
		return
	}
	for ctx.Err() == nil {
		err := s.serve(ctx, *link, *key)
		if ctx.Err() != nil || websocket.CloseStatus(err) == 4403 {
			logf("done: %v", err)
			return
		}
		logf("lost the game's server (%v), trying again", err)
		time.Sleep(2 * time.Second)
	}
}

func (s *sfu) serve(ctx context.Context, link, key string) error {
	c, _, err := websocket.Dial(ctx, link, &websocket.DialOptions{HTTPHeader: http.Header{"Authorization": {"Bearer " + key}, "Call-Host-Format": {"1"}}})
	if err != nil {
		return err
	}
	defer c.Close(websocket.StatusNormalClosure, "closing")
	c.SetReadLimit(4 << 20)
	logf("connected to the game")
	go func() { // told at once when the person closes the program
		<-ctx.Done()
		c.Close(websocket.StatusNormalClosure, "closing")
	}()
	go func() {
		for range time.Tick(2 * time.Second) {
			if c.Write(ctx, websocket.MessageText, []byte(`{"type":"beat"}`)) != nil {
				return
			}
		}
	}()
	for {
		_, raw, err := c.Read(ctx)
		if err != nil {
			return err
		}
		var q ask
		if json.Unmarshal(raw, &q) != nil || q.Type != "ask" {
			continue
		}
		go func() {
			status, a := s.handle(q.Path, q.Body)
			out, _ := json.Marshal(reply{"answer", q.ID, status, a})
			_ = c.Write(ctx, websocket.MessageText, out)
		}()
	}
}

func said(err error) string {
	if err != nil {
		return err.Error()
	}
	return "yes"
}
