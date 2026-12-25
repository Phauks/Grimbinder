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
)

// A router keeps the port open this long, so one left behind by a crash closes by itself.
const portLease = 2 * time.Hour

const portName = "Game call"

// Asks the home router to open UDP `port` to this computer, in the two ways routers offer.
// Returns the address people outside reach it at.
func openPort(ctx context.Context, port int) (string, error) {
	seconds := int(portLease / time.Second)
	if c := pmp(); c != nil {
		if m, err := c.AddPortMapping("udp", port, port, seconds); err == nil {
			if a, err := c.GetExternalAddress(); err == nil {
				return publicAddress(net.IP(a.ExternalIPAddress[:]).String(), int(m.MappedExternalPort))
			}
		}
	}
	ctx, stop := context.WithTimeout(ctx, 4*time.Second)
	defer stop()
	for _, r := range upnpRouters(ctx) {
		if err := r.AddPortMappingCtx(ctx, "", uint16(port), "UDP", uint16(port), r.LocalAddr().String(), true, portName, uint32(seconds)); err != nil {
			continue
		}
		if ip, err := r.GetExternalIPAddressCtx(ctx); err == nil {
			return publicAddress(ip, port)
		}
	}
	return "", errors.New("it has no such service, or it is switched off")
}

func closePort(port int) {
	if c := pmp(); c != nil {
		_, _ = c.AddPortMapping("udp", port, 0, 0)
	}
	ctx, stop := context.WithTimeout(context.Background(), 4*time.Second)
	defer stop()
	for _, r := range upnpRouters(ctx) {
		_ = r.DeletePortMappingCtx(ctx, "", uint16(port), "UDP")
	}
}

func pmp() *natpmp.Client {
	gw, err := gateway.DiscoverGateway()
	if err != nil {
		return nil
	}
	return natpmp.NewClientWithTimeout(gw, 1500*time.Millisecond)
}

type upnpRouter interface {
	AddPortMappingCtx(ctx context.Context, host string, ext uint16, proto string, in uint16, client string, on bool, desc string, lease uint32) error
	DeletePortMappingCtx(ctx context.Context, host string, ext uint16, proto string) error
	GetExternalIPAddressCtx(ctx context.Context) (string, error)
	LocalAddr() net.IP
}

func upnpRouters(ctx context.Context) (found []upnpRouter) {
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
	return found
}

// The address, when people outside can really reach it: a router can be behind another one, or
// share its address with an internet provider's other customers (100.64.0.0/10, RFC 6598).
func publicAddress(ip string, port int) (string, error) {
	a := net.ParseIP(ip)
	_, shared, _ := net.ParseCIDR("100.64.0.0/10")
	if a == nil || a.IsPrivate() || a.IsUnspecified() || shared.Contains(a) {
		return "", fmt.Errorf("the router is itself behind another network (%s)", ip)
	}
	return net.JoinHostPort(ip, fmt.Sprint(port)), nil
}
