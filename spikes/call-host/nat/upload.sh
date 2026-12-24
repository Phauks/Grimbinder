#!/bin/bash
# upload.sh <mbit> <args for load>: 13 people outside, the host behind a router with that upload
R=$1; shift
ip netns exec rh2 tc qdisc replace dev wh2 root tbf rate ${R}mbit burst 32k latency 150ms
ip netns exec dh2 /tmp/ch/callhost -port 9900 -upnp=false -stun "" -public 203.0.113.12:9900 -listen 192.168.12.10:9811 -stats 2>/tmp/ch/up.log & P=$!
sleep .5
ip netns exec rh2 nft add rule ip n incoming tcp dport 9811 dnat to 192.168.12.10
echo -n "upload limit $R Mbps: "; ip netns exec net timeout 45 /tmp/ch/load -base http://203.0.113.12:9811/apps/x -secs 10 "$@" 2>&1 | grep -v mDNS
kill $P; wait $P 2>/dev/null; ip netns exec rh2 tc qdisc del dev wh2 root
