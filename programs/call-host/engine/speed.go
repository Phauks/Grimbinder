package main

import (
	"bytes"
	"crypto/rand"
	"net/http"
	"time"
)

// How fast this computer sends to our servers, in Mbps, as Test speed in the app measures it
// (src/lib/core/sync/speed-test.ts): more bytes only while a step is over too soon to tell.
// 0 when it can't be told.
func uploadSpeed(site string) (speed float64) {
	if _, err := roomLink(site, "0000"); err != nil {
		return 0
	}
	web := http.Client{Timeout: 30 * time.Second}
	for _, size := range []int{100_000, 1_000_000, 8_000_000} {
		b := make([]byte, size)
		_, _ = rand.Read(b)
		from := time.Now()
		r, err := web.Post(site+"/api/speed", "application/octet-stream", bytes.NewReader(b))
		if err != nil {
			return speed
		}
		r.Body.Close()
		if r.StatusCode != http.StatusOK {
			return speed
		}
		took := time.Since(from)
		speed = float64(size) * 8 / 1e6 / took.Seconds()
		if took > 400*time.Millisecond {
			break
		}
	}
	return speed
}
