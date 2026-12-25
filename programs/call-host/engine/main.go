// The engine of the program that carries a room's call on the Storyteller's own computer (plan
// M197). The window (../app) starts it, tells it what to do in lines of JSON on its input, and
// hears what happens in lines of JSON on its output. It ends when its input does, so it never
// outlives the window.
//
// It dials out to the room (room.go) and answers what the room would ask our call service
// (call.go), so nothing on a home network has to accept a web connection. Voices and pictures go
// straight between here and people's devices, locked with keys it never gets.
package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"io"
	"log"
	"os"
	"sync"
	"time"
)

// What the window asks for.
type command struct {
	Do   string `json:"do"` // host, stop, awake or speed
	Site string `json:"site"`
	Code string `json:"code"`
	Key  string `json:"key"`
	On   bool   `json:"on"`
}

// What the window hears. Only the fields of its `Type` are there.
type event struct {
	Type   string   `json:"type"`             // status, figures, speed or awake
	Status string   `json:"status,omitempty"` // of status: one of the constants below
	Code   string   `json:"code,omitempty"`
	Game   string   `json:"game,omitempty"`
	People []person `json:"people,omitempty"`
	Up     float64  `json:"up"` // Mbps: of figures what is sent now, of speed what there is; 0 not known
	On     bool     `json:"on"`
}

const (
	idle       = "idle"       // no game asked for a call here
	connecting = "connecting" // to the room, for the first time or again
	connected  = "connected"  // to the room, whose call is still on our servers
	hosting    = "hosting"    // the room's call runs here
	ended      = "ended"      // the room let it go
	outdated   = "outdated"   // the room needs a newer program
)

type person struct {
	Name  string `json:"name"`
	Relay bool   `json:"relay"`
}

// Writes events a line at a time, from any goroutine.
type window struct {
	mu  sync.Mutex
	out *json.Encoder
}

func (w *window) tell(e event) {
	w.mu.Lock()
	defer w.mu.Unlock()
	_ = w.out.Encode(e)
}

func main() {
	port := flag.Int("port", 0, "UDP port (0: any)")
	alone := flag.Bool("alone", false, "tests: talk to this computer only, and leave the router and sleep alone")
	flag.Parse()
	log.SetFlags(log.Ltime | log.Lmicroseconds)
	w := &window{out: json.NewEncoder(os.Stdout)}
	h, err := newHost(w, *port, *alone)
	if err != nil {
		log.Fatalf("no network: %v", err)
	}
	defer h.stop()
	go h.figures(time.Second)
	run(os.Stdin, h)
}

// Does what each line of `in` says until there are no more.
func run(in io.Reader, h *host) {
	lines := bufio.NewScanner(in)
	for lines.Scan() {
		var c command
		if json.Unmarshal(lines.Bytes(), &c) != nil {
			continue
		}
		switch c.Do {
		case "host":
			h.start(c.Site, c.Code, c.Key)
		case "stop":
			h.stop()
		case "awake":
			h.setAwake(c.On)
		case "speed":
			go h.testUpload(c.Site)
		}
	}
}
