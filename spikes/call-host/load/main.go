// Fake people for a 13-person call through the program, sending what our app's cameras and
// microphones were measured to send (memory: video-cost-plan, call-video-codec, room-pro-hd):
// small face 34 kbps quiet and 55 talking, large 265, HD 635, voice 42 talking and 3.5 quiet, all
// with network overhead. Each person shows one other face big. It speaks the program's HTTP paths.
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"math/rand"
	"net/http"
	"sort"
	"sync"
	"sync/atomic"
	"time"

	"github.com/pion/ice/v4"
	"github.com/pion/interceptor"
	"github.com/pion/rtp"
	"github.com/pion/webrtc/v4"
)

var base = flag.String("base", "http://127.0.0.1:9801/apps/x", "")

type m = map[string]any

func call(method, path string, in any) m {
	b, _ := json.Marshal(in)
	r, _ := http.NewRequest(method, *base+path, bytes.NewReader(b))
	resp, err := http.DefaultClient.Do(r)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	out := m{}
	_ = json.NewDecoder(resp.Body).Decode(&out)
	return out
}

type person struct {
	id     string
	pc     *webrtc.PeerConnection
	tracks map[string]*webrtc.TrackLocalStaticRTP
	mids   map[string]string
}

var got, gotPk, sent, sentPk, lost atomic.Int64
var lagMu sync.Mutex
var lags []float64

func main() {
	people := flag.Int("people", 13, "")
	hd := flag.Bool("hd", false, "")
	big := flag.Bool("big", true, "each person shows one face big")
	talk := flag.Int("talk", 2, "")
	secs := flag.Int("secs", 15, "")
	flag.Parse()
	me := &webrtc.MediaEngine{}
	_ = me.RegisterDefaultCodecs()
	ir := &interceptor.Registry{}
	_ = webrtc.RegisterDefaultInterceptors(me, ir)
	se := webrtc.SettingEngine{}
	se.SetIncludeLoopbackCandidate(true)
	se.SetICEMulticastDNSMode(ice.MulticastDNSModeDisabled)
	se.SetNetworkTypes([]webrtc.NetworkType{webrtc.NetworkTypeUDP4})
	api := webrtc.NewAPI(webrtc.WithMediaEngine(me), webrtc.WithInterceptorRegistry(ir), webrtc.WithSettingEngine(se))

	all := make([]*person, *people)
	var wg sync.WaitGroup
	for i := range all {
		wg.Add(1)
		go func() {
			defer wg.Done()
			p := &person{tracks: map[string]*webrtc.TrackLocalStaticRTP{}, mids: map[string]string{}}
			all[i] = p
			p.pc, _ = api.NewPeerConnection(webrtc.Configuration{BundlePolicy: webrtc.BundlePolicyMaxBundle})
			p.pc.OnTrack(func(t *webrtc.TrackRemote, _ *webrtc.RTPReceiver) {
				var last uint16
				first := true
				for {
					k, _, err := t.ReadRTP()
					if err != nil {
						return
					}
					got.Add(int64(len(k.Payload) + 12 + 38))
					gotPk.Add(1)
					if !first {
						if d := k.SequenceNumber - last; d > 1 && d < 1000 {
							lost.Add(int64(d - 1))
						}
					}
					first, last = false, k.SequenceNumber
					if len(k.Payload) >= 9 {
						var ns int64
						for _, b := range k.Payload[1:9] {
							ns = ns<<8 | int64(b)
						}
						if rand.Intn(20) == 0 {
							lagMu.Lock()
							lags = append(lags, float64(time.Now().UnixNano()-ns)/1e6)
							lagMu.Unlock()
						}
					}
				}
			})
			order := []string{"mic", "cam", "cam-large"}
			trs := map[string]*webrtc.RTPTransceiver{}
			for _, n := range order {
				c := webrtc.RTPCodecCapability{MimeType: webrtc.MimeTypeVP9, ClockRate: 90000, SDPFmtpLine: "profile-id=0"}
				if n == "mic" {
					c = webrtc.RTPCodecCapability{MimeType: webrtc.MimeTypeOpus, ClockRate: 48000, Channels: 2}
				}
				t, err := webrtc.NewTrackLocalStaticRTP(c, n, fmt.Sprint(i))
				if err != nil {
					panic(err)
				}
				tr, err := p.pc.AddTransceiverFromTrack(t, webrtc.RTPTransceiverInit{Direction: webrtc.RTPTransceiverDirectionSendonly})
				if err != nil {
					panic(err)
				}
				p.tracks[n], trs[n] = t, tr
			}
			p.id = call("POST", "/sessions/new", nil)["sessionId"].(string)
			o, _ := p.pc.CreateOffer(nil)
			done := webrtc.GatheringCompletePromise(p.pc)
			_ = p.pc.SetLocalDescription(o)
			<-done
			loc := []m{}
			for _, n := range order {
				loc = append(loc, m{"location": "local", "mid": trs[n].Mid(), "trackName": n})
			}
			a := call("POST", "/sessions/"+p.id+"/tracks/new", m{"sessionDescription": m{"type": "offer", "sdp": p.pc.LocalDescription().SDP}, "tracks": loc})
			if err := p.pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeAnswer, SDP: a["sessionDescription"].(m)["sdp"].(string)}); err != nil {
				panic(err)
			}
			for p.pc.ConnectionState() != webrtc.PeerConnectionStateConnected {
				time.Sleep(20 * time.Millisecond)
			}
			talking := i < *talk
			small, large := 34.0, 265.0
			if talking {
				small = 55
			}
			if *hd {
				large = 635
			}
			go send(p.tracks["cam"], small, 6+6*b2i(talking), 90000, 1100)
			if *big {
				go send(p.tracks["cam-large"], large, 15+15*b2i(*hd), 90000, 1100)
			}
			if talking {
				go send(p.tracks["mic"], 42, 50, 48000, 1100)
			} else {
				go send(p.tracks["mic"], 3.5, 2.5, 48000, 1100)
			}
		}()
	}
	wg.Wait()
	for i, p := range all {
		wg.Add(1)
		go func() {
			defer wg.Done()
			pull := []m{}
			for j, q := range all {
				if i == j {
					continue
				}
				cam := "cam"
				if *big && j == (i+1)%len(all) {
					cam = "cam-large"
				}
				pull = append(pull, m{"location": "remote", "sessionId": q.id, "trackName": "mic"}, m{"location": "remote", "sessionId": q.id, "trackName": cam})
			}
			r := call("POST", "/sessions/"+p.id+"/tracks/new", m{"tracks": pull})
			for _, t := range r["tracks"].([]any) {
				if e := t.(m)["errorCode"]; e != nil {
					fmt.Println("track", e)
				}
			}
			if err := p.pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeOffer, SDP: r["sessionDescription"].(m)["sdp"].(string)}); err != nil {
				panic(err)
			}
			a, _ := p.pc.CreateAnswer(nil)
			_ = p.pc.SetLocalDescription(a)
			call("PUT", "/sessions/"+p.id+"/renegotiate", m{"sessionDescription": m{"type": "answer", "sdp": p.pc.LocalDescription().SDP}})
		}()
	}
	wg.Wait()
	time.Sleep(3 * time.Second)
	lagMu.Lock()
	lags = nil
	lagMu.Unlock()
	g, k, s, sp, l := got.Load(), gotPk.Load(), sent.Load(), sentPk.Load(), lost.Load()
	time.Sleep(time.Duration(*secs) * time.Second)
	d := float64(*secs)
	lagMu.Lock()
	sort.Float64s(lags)
	n := len(lags)
	fmt.Printf("people=%d hd=%v big=%v | host upload %.1f Mbps (%.0f packets/s) | host download %.2f Mbps (%.0f/s) | gaps %.2f%% | delay typical %.0f ms, slowest 1 in 100 %.0f ms\n",
		*people, *hd, *big, float64(got.Load()-g)*8/d/1e6, float64(gotPk.Load()-k)/d, float64(sent.Load()-s)*8/d/1e6, float64(sentPk.Load()-sp)/d,
		100*float64(lost.Load()-l)/float64(gotPk.Load()-k+1), lags[n/2], lags[n*99/100])
}

func b2i(b bool) float64 {
	if b {
		return 1
	}
	return 0
}

// Sends kbps on the wire at fps, in packets of at most mtu, each carrying when it left.
func send(t *webrtc.TrackLocalStaticRTP, kbps, fps, clock float64, mtu int) {
	per := kbps * 1000 / 8 / fps
	seq, ts := uint16(rand.Uint32()), rand.Uint32()
	time.Sleep(time.Duration(rand.Float64() * 1e9 / fps))
	for range time.Tick(time.Duration(1e9 / fps)) {
		ts += uint32(clock / fps)
		left := per
		for left > 1 {
			n := max(12, min(int(left)-50, mtu))
			left -= float64(n + 50)
			b := make([]byte, n)
			ns := time.Now().UnixNano()
			for i := 0; i < 8; i++ {
				b[1+i] = byte(ns >> (56 - 8*i))
			}
			seq++
			_ = t.WriteRTP(&rtp.Packet{Header: rtp.Header{Version: 2, SequenceNumber: seq, Timestamp: ts, Marker: left <= 1}, Payload: b})
			sent.Add(int64(n + 50))
			sentPk.Add(1)
		}
	}
}
