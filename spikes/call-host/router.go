package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"time"

	"github.com/huin/goupnp/dcps/internetgateway2"
	"github.com/jackpal/gateway"
	natpmp "github.com/jackpal/go-nat-pmp"
	"github.com/pion/stun/v3"
)

// Asks the home router to open `port` for the time the program runs, in the two ways routers offer.
func openPort(port int) (string, error) {
	if gw, err := gateway.DiscoverGateway(); err == nil {
		c := natpmp.NewClientWithTimeout(gw, 1500*time.Millisecond)
		if m, err := c.AddPortMapping("udp", port, port, 4*3600); err == nil {
			if a, err := c.GetExternalAddress(); err == nil {
				ip := net.IP(a.ExternalIPAddress[:])
				return checkPublic(ip.String(), int(m.MappedExternalPort))
			}
		}
	}
	ctx, stop := context.WithTimeout(context.Background(), 4*time.Second)
	defer stop()
	type igd interface {
		AddPortMappingCtx(ctx context.Context, host string, ext uint16, proto string, in uint16, client string, on bool, desc string, lease uint32) error
		GetExternalIPAddressCtx(ctx context.Context) (string, error)
		LocalAddr() net.IP
	}
	found := []igd{}
	if cs, _, err := internetgateway2.NewWANIPConnection1ClientsCtx(ctx); err == nil {
		for _, c := range cs {
			found = append(found, c)
		}
	}
	if cs, _, err := internetgateway2.NewWANPPPConnection1ClientsCtx(ctx); err == nil {
		for _, c := range cs {
			found = append(found, c)
		}
	}
	for _, c := range found {
		if err := c.AddPortMappingCtx(ctx, "", uint16(port), "UDP", uint16(port), c.LocalAddr().String(), true, "Game call host (trial)", 4*3600); err != nil {
			continue
		}
		if ip, err := c.GetExternalIPAddressCtx(ctx); err == nil {
			return checkPublic(ip, port)
		}
	}
	return "", errors.New("it has no such service, or it is switched off")
}

func checkPublic(ip string, port int) (string, error) {
	a := net.ParseIP(ip)
	_, shared, _ := net.ParseCIDR("100.64.0.0/10")
	if a == nil || a.IsPrivate() || shared.Contains(a) {
		return "", fmt.Errorf("the router is itself behind another network (%s)", ip)
	}
	return fmt.Sprintf("%s:%d", ip, port), nil
}

// What this connection is like for hosting: does the router give one outside port whoever we talk
// to (players can reach us), or a new one each time (many can't)?
func report(int) {
	c, err := net.ListenUDP("udp4", nil)
	if err != nil {
		fmt.Println("UDP is not available:", err)
		return
	}
	seen := map[string]bool{}
	for _, host := range []string{"stun.cloudflare.com:3478", "stun.l.google.com:19302", "stun1.l.google.com:19302"} {
		a, err := net.ResolveUDPAddr("udp4", host)
		if err != nil {
			continue
		}
		m := stun.MustBuild(stun.TransactionID, stun.BindingRequest)
		_, _ = c.WriteTo(m.Raw, a)
		_ = c.SetReadDeadline(time.Now().Add(2 * time.Second))
		b := make([]byte, 1500)
		n, _, err := c.ReadFrom(b)
		if err != nil {
			continue
		}
		r := &stun.Message{Raw: b[:n]}
		var x stun.XORMappedAddress
		if r.Decode() == nil && x.GetFrom(r) == nil {
			seen[fmt.Sprint(x.Port)] = true
		}
	}
	switch len(seen) {
	case 0:
		fmt.Println("Direct calls: blocked. This network lets no call traffic (UDP) out.")
	case 1:
		fmt.Println("Direct calls: good. The router keeps one outside port.")
	default:
		fmt.Println("Direct calls: hard. The router gives a new outside port each time.")
	}
	if _, err := openPort(c.LocalAddr().(*net.UDPAddr).Port); err != nil {
		fmt.Println("Opening a port by itself: no,", err)
	} else {
		fmt.Println("Opening a port by itself: yes.")
	}
	off, err := keepAwake()
	fmt.Println("Keeping this computer awake:", said(err))
	off()
}
