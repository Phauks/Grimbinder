package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/coder/websocket"
)

// Goes up with CALL_HOST_FORMAT in src/lib/core/sync/call-host.ts, which says what these are.
const format = "1"
const beatEvery = 2 * time.Second

// What the room says: an ask, who is in the call, that the call went elsewhere, or that it wants
// the upload tested again.
type roomSays struct {
	Type   string            `json:"type"`
	ID     int               `json:"id"`
	Path   string            `json:"path"`
	Body   json.RawMessage   `json:"body"`
	Game   string            `json:"game"`
	People map[string]string `json:"people"` // names, by the ids open() gave
}

type said struct {
	Type   string `json:"type"`
	ID     int    `json:"id"`
	Status int    `json:"status"`
	Body   answer `json:"body"`
}

// How much this computer can send, in Mbps; 0 when it can't be told.
type upload struct {
	Type string  `json:"type"`
	Up   float64 `json:"up"`
}

// How many people in the call take none of this computer's internet. Only the number, never who.
type near struct {
	Type  string `json:"type"`
	Count int    `json:"count"`
}

var roomCode = regexp.MustCompile(`^[0-9A-Za-z]{4,12}$`)

// Where the room `code` listens for its program. The link that opened the program could come from
// any web page, so main's caller checks `site`; here it only has to be safe to send the key to.
func roomLink(site, code string) (string, error) {
	u, err := url.Parse(site)
	if err != nil {
		return "", err
	}
	here := u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"
	if u.Host == "" || !roomCode.MatchString(code) || u.Scheme != "https" && !(here && u.Scheme == "http") {
		return "", fmt.Errorf("%q, room %q", site, code)
	}
	return "ws" + strings.TrimPrefix(u.Scheme, "http") + "://" + u.Host + "/api/room/" + code + "/call-host", nil
}

// Stays with the room through drops until `ctx` ends or the room is done with this computer.
// Returns the status that leaves.
func (h *host) follow(ctx context.Context, link, code, key string) string {
	for tries := 0; ; tries++ {
		h.w.tell(event{Type: "status", Status: connecting, Code: code})
		c, r, err := websocket.Dial(ctx, link, &websocket.DialOptions{HTTPHeader: http.Header{
			"Authorization": {"Bearer " + key}, "Call-Host-Format": {format}}})
		if err == nil {
			tries = 0
			h.w.tell(event{Type: "status", Status: connected, Code: code})
			err = h.serve(ctx, c, code)
			if websocket.CloseStatus(err) == 4403 {
				return ended
			}
		} else if r != nil {
			switch r.StatusCode {
			case http.StatusUpgradeRequired:
				return outdated
			case http.StatusBadRequest, http.StatusForbidden, http.StatusNotFound:
				return ended
			}
		}
		if ctx.Err() != nil {
			return idle
		}
		log.Printf("lost the room, trying again: %v", err)
		wait := 2 * time.Second
		if tries > 15 {
			wait = 15 * time.Second
		}
		select {
		case <-ctx.Done():
			return idle
		case <-time.After(wait):
		}
	}
}

var errSlept = errors.New("this computer slept")

// Answers the room on `c` until it closes.
func (h *host) serve(ctx context.Context, c *websocket.Conn, code string) error {
	defer c.CloseNow()
	h.setRoom(c)
	defer h.setRoom(nil)
	c.SetReadLimit(4 << 20)
	here, drop := context.WithCancelCause(context.Background())
	defer drop(nil)
	go func() {
		beat := time.NewTicker(beatEvery)
		defer beat.Stop()
		last := time.Now().Round(0) // the clock on the wall, which goes on while a computer sleeps
		for {
			select {
			case <-here.Done():
				return
			case <-ctx.Done():
				// Told at once when the person closes the program, not found out by its silence.
				_ = c.Close(websocket.StatusNormalClosure, "closing")
				drop(ctx.Err())
				return
			case <-beat.C:
			}
			now := time.Now().Round(0)
			if now.Sub(last) > 3*beatEvery {
				drop(errSlept) // the room gave up on this connection long ago
				return
			}
			last = now
			soon, stop := context.WithTimeout(here, 2*beatEvery)
			err := c.Write(soon, websocket.MessageText, []byte(`{"type":"beat"}`))
			stop()
			if err != nil {
				drop(err)
				return
			}
		}
	}()
	carries := false
	for {
		_, raw, err := c.Read(here)
		if err != nil {
			return err
		}
		var q roomSays
		if json.Unmarshal(raw, &q) != nil {
			continue
		}
		// It asks nothing of a program that doesn't have the call yet.
		if !carries && (q.Type == "ask" || q.Type == "people") {
			carries = true
			h.w.tell(event{Type: "status", Status: hosting, Code: code})
		}
		switch q.Type {
		case "speed":
			go h.testUpload("")
		case "idle":
			// The call went to another computer or our servers, and this one is still offered.
			carries = false
			h.call.end()
			h.mu.Lock()
			h.game = roomSays{}
			h.near = 0 // the room forgot it with the call
			h.mu.Unlock()
			h.w.tell(event{Type: "status", Status: connected, Code: code})
		case "people":
			h.mu.Lock()
			h.game = q
			h.mu.Unlock()
		case "ask":
			go func() {
				status, a := h.call.handle(q.Path, q.Body)
				out, _ := json.Marshal(said{"answer", q.ID, status, a})
				_ = c.Write(here, websocket.MessageText, out)
			}()
		}
	}
}
