package main

import (
	"context"
	"encoding/json"
	"log"
	"net"
	"sync"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"
	"github.com/pion/ice/v4"
	"github.com/pion/webrtc/v4"
)

// Asked what our address looks like from outside; the one people's browsers ask too.
const stunServer = "stun.cloudflare.com:3478"

// This computer as the place of a call: its one UDP socket, its router's port, and the room.
type host struct {
	w     *window
	alone bool
	sock  *counted
	mux   *ice.UniversalUDPMuxDefault
	call  *call

	mu     sync.Mutex
	leave  func() // ends the connection to the room; nil when there is none
	awake  bool   // the person wants the computer kept awake during a call
	asleep func() // lets it sleep again; nil while it may
	game   roomSays
	room   *websocket.Conn // the room's socket while there is one
	site   string          // whose servers the upload is tested to
	up     *float64        // Mbps this computer can send, once tested
	near   int             // how many people on our own network the room last heard of
}

// Counts what goes out of the one UDP socket, with 28 bytes of IP and UDP header a packet.
type counted struct {
	net.PacketConn
	out atomic.Int64
}

func (c *counted) WriteTo(b []byte, a net.Addr) (int, error) {
	n, err := c.PacketConn.WriteTo(b, a)
	c.out.Add(int64(n) + 28)
	return n, err
}

func newHost(w *window, port int, alone bool) (*host, error) {
	udp, err := net.ListenUDP("udp4", &net.UDPAddr{Port: port})
	if err != nil {
		return nil, err
	}
	// A whole call comes through this one socket, in bursts of large pictures.
	_ = udp.SetReadBuffer(4 << 20)
	_ = udp.SetWriteBuffer(4 << 20)
	sock := &counted{PacketConn: udp}
	mux := ice.NewUniversalUDPMuxDefault(ice.UniversalUDPMuxParams{UDPConn: sock, XORMappedAddrCacheTTL: 10 * time.Second})
	se := webrtc.SettingEngine{}
	se.SetICEUDPMux(mux.UDPMuxDefault)
	se.SetNetworkTypes([]webrtc.NetworkType{webrtc.NetworkTypeUDP4})
	se.SetIncludeLoopbackCandidate(alone)
	se.SetICEMulticastDNSMode(ice.MulticastDNSModeDisabled)
	se.SetICETimeouts(5*time.Second, 15*time.Second, 2*time.Second)
	c, err := newCall(se)
	if err != nil {
		return nil, err
	}
	return &host{w: w, alone: alone, sock: sock, mux: mux, call: c, awake: true}, nil
}

// Carries the call of the room `code`, in place of any other.
func (h *host) start(site, code, key string) {
	h.stop()
	link, err := roomLink(site, code)
	if err != nil {
		log.Printf("not a room of ours: %v", err)
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	gone := make(chan struct{})
	h.mu.Lock()
	h.leave = func() { cancel(); <-gone }
	h.game = roomSays{}
	h.site = site
	h.stayAwake()
	h.mu.Unlock()
	if !h.alone {
		go h.beReachable(ctx)
	}
	go func() {
		defer close(gone)
		last := h.follow(ctx, link, code, key)
		h.call.end()
		h.w.tell(event{Type: "status", Status: last, Code: code})
		if ctx.Err() == nil { // the room ended it: nobody else lets the computer sleep
			h.mu.Lock()
			h.letSleep()
			h.mu.Unlock()
		}
	}()
}

// Leaves the room, which moves the call to our servers at once.
func (h *host) stop() {
	h.mu.Lock()
	leave := h.leave
	h.leave = nil
	h.letSleep()
	h.mu.Unlock()
	if leave != nil {
		leave()
	}
}

// The room's socket came (`c`) or went (nil); a new one hears of the upload at once.
func (h *host) setRoom(c *websocket.Conn) {
	h.mu.Lock()
	h.room = c
	h.near = 0
	h.mu.Unlock()
	if c != nil {
		h.sayUpload()
	}
}

// Measures how much this computer can send to `site`, or to the site of the last time, and tells
// the window and the room.
func (h *host) testUpload(site string) {
	h.mu.Lock()
	if site != "" {
		h.site = site
	}
	site = h.site
	h.mu.Unlock()
	up := uploadSpeed(site)
	h.w.tell(event{Type: "speed", Up: up})
	h.mu.Lock()
	h.up = &up
	h.mu.Unlock()
	h.sayUpload()
}

func (h *host) sayUpload() {
	h.mu.Lock()
	c, up := h.room, h.up
	h.mu.Unlock()
	if c == nil || up == nil {
		return
	}
	soon, stop := context.WithTimeout(context.Background(), beatEvery)
	defer stop()
	out, _ := json.Marshal(upload{"speed", *up})
	_ = c.Write(soon, websocket.MessageText, out)
}

// Tells the room how many people are on this computer's own network, when that changed.
func (h *host) sayNear(count int) {
	h.mu.Lock()
	c := h.room
	same := count == h.near
	h.mu.Unlock()
	if c == nil || same {
		return
	}
	soon, stop := context.WithTimeout(context.Background(), beatEvery)
	defer stop()
	out, _ := json.Marshal(near{"near", count})
	if c.Write(soon, websocket.MessageText, out) != nil {
		return
	}
	h.mu.Lock()
	if h.room == c {
		h.near = count
	}
	h.mu.Unlock()
}

func (h *host) setAwake(on bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.awake = on
	if h.letSleep(); h.leave != nil {
		h.stayAwake()
	}
}

// With h.mu held, as letSleep.
func (h *host) stayAwake() {
	if !h.awake || h.alone || h.asleep != nil {
		return
	}
	undo, err := keepAwake()
	if err != nil {
		log.Printf("can't keep this computer awake: %v", err)
	}
	h.asleep = undo
	h.w.tell(event{Type: "awake", On: err == nil})
}

func (h *host) letSleep() {
	if h.asleep != nil {
		h.asleep()
		h.asleep = nil
	}
}

// Finds the addresses people can reach this computer at, until the call ends: the port its router
// opens for it, and the one it already looks like from outside, asked again to keep that open.
func (h *host) beReachable(ctx context.Context) {
	port := h.sock.LocalAddr().(*net.UDPAddr).Port
	go func() {
		for {
			at, err := openPort(ctx, port)
			if err != nil {
				log.Printf("the router opened no port: %v", err)
				return
			}
			h.call.setOutside("open", at)
			select {
			case <-ctx.Done():
				closePort(port)
				return
			case <-time.After(portLease / 2):
			}
		}
	}()
	for {
		if a, err := net.ResolveUDPAddr("udp4", stunServer); err != nil {
			log.Printf("no address for %s: %v", stunServer, err)
		} else if x, err := h.mux.GetXORMappedAddr(a, 3*time.Second); err != nil {
			log.Printf("no answer about our outside address: %v", err)
		} else {
			h.call.setOutside("stun", x.String())
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(20 * time.Second):
		}
	}
}

// Tells the window who is in the call and how much goes out, every `each`.
func (h *host) figures(each time.Duration) {
	was, then := h.sock.out.Load(), time.Now()
	for range time.Tick(each) {
		out, now := h.sock.out.Load(), time.Now()
		h.mu.Lock()
		game := h.game
		h.mu.Unlock()
		h.w.tell(event{
			Type:   "figures",
			Game:   game.Game,
			People: h.call.people(game.People),
			Up:     float64(out-was) * 8 / 1e6 / now.Sub(then).Seconds(),
		})
		h.sayNear(h.call.near())
		was, then = out, now
	}
}
