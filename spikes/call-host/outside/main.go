// The outside world for the router tests: STUN and TURN, and a stand-in for the room server that
// passes requests to whichever program has dialled in (/host/<name>), as worker/call-host.ts does.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/pion/turn/v4"
)

type host struct {
	c    *websocket.Conn
	mu   sync.Mutex
	next int
	wait map[int]chan json.RawMessage
}

func main() {
	const ip = "203.0.113.1"
	gen := &turn.RelayAddressGeneratorStatic{RelayAddress: net.ParseIP(ip), Address: ip}
	cfg := turn.ServerConfig{Realm: "x", AuthHandler: func(u, r string, _ net.Addr) ([]byte, bool) { return turn.GenerateAuthKey(u, r, "p"), true }}
	for _, a := range []string{ip, "203.0.113.2"} {
		p, err := net.ListenPacket("udp4", a+":3478")
		if err != nil {
			panic(err)
		}
		cfg.PacketConnConfigs = append(cfg.PacketConnConfigs, turn.PacketConnConfig{PacketConn: p, RelayAddressGenerator: gen})
	}
	l, _ := net.Listen("tcp4", ip+":3478")
	cfg.ListenerConfigs = []turn.ListenerConfig{{Listener: l, RelayAddressGenerator: gen}}
	if _, err := turn.NewServer(cfg); err != nil {
		panic(err)
	}
	hosts := map[string]*host{}
	panic(http.ListenAndServe(ip+":9000", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := strings.SplitN(strings.Trim(r.URL.Path, "/"), "/", 3)
		if p[0] == "host" {
			c, err := websocket.Accept(w, r, nil)
			if err != nil {
				return
			}
			c.SetReadLimit(4 << 20)
			h := &host{c: c, wait: map[int]chan json.RawMessage{}}
			hosts[p[1]] = h
			for {
				_, raw, err := c.Read(context.Background())
				if err != nil {
					return
				}
				var m struct {
					ID   int             `json:"id"`
					Body json.RawMessage `json:"body"`
				}
				_ = json.Unmarshal(raw, &m)
				h.mu.Lock()
				if ch := h.wait[m.ID]; ch != nil {
					ch <- m.Body
				}
				h.mu.Unlock()
			}
		}
		if p[0] == "apps" && len(p) == 3 {
			h := hosts[p[1]]
			if h == nil {
				http.Error(w, "{}", 503)
				return
			}
			raw, _ := io.ReadAll(r.Body)
			if len(raw) == 0 {
				raw = []byte("{}")
			}
			h.mu.Lock()
			h.next++
			id, ch := h.next, make(chan json.RawMessage, 1)
			h.wait[id] = ch
			h.mu.Unlock()
			_ = h.c.Write(context.Background(), websocket.MessageText, []byte(fmt.Sprintf(`{"id":%d,"method":%q,"path":"/%s","body":%s}`, id, r.Method, p[2], raw)))
			select {
			case b := <-ch:
				_, _ = w.Write(b)
			case <-time.After(8 * time.Second):
				http.Error(w, "{}", 504)
			}
			return
		}
		fmt.Fprint(w, "<!doctype html><title>x</title>")
	})))
}
