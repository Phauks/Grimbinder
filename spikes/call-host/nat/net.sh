#!/bin/bash
# A small internet in network namespaces: one outside server, home routers of each common kind.
# usage: net.sh up|down
set -e
RT="h1 h2 h3 p1 p2 p3 p4"
if [ "$1" = down ]; then for n in net $(for r in $RT; do echo r$r d$r; done) dlan rcg; do ip netns del $n 2>/dev/null || true; done; exit; fi
ip netns add net; ip -n net link set lo up
ip -n net link add br0 type bridge; ip -n net link set br0 up
ip -n net addr add 203.0.113.1/24 dev br0; ip -n net addr add 203.0.113.2/24 dev br0
i=10
router() { # name uplink-ns uplink-bridge wan-ip gw nat-rule
  local r=r$1 d=d$1; i=$((i+1))
  ip netns add $r; ip netns add $d
  ip link add w$1 type veth peer name u$1; ip link set w$1 netns $r; ip link set u$1 netns $2
  ip -n $2 link set u$1 master $3 up
  ip -n $r addr add $4/24 dev w$1; ip -n $r link set w$1 up; ip -n $r link set lo up
  [ "$5" = - ] || ip -n $r route add default via $5
  ip -n $r link add lan0 type bridge; ip -n $r link set lan0 up; ip -n $r addr add 192.168.$i.1/24 dev lan0
  ip link add l$1 type veth peer name e$1; ip link set l$1 netns $r; ip link set e$1 netns $d
  ip -n $r link set l$1 master lan0 up
  ip -n $d addr add 192.168.$i.10/24 dev e$1; ip -n $d link set e$1 up; ip -n $d link set lo up
  ip -n $d route add default via 192.168.$i.1
  ip netns exec $r sysctl -qw net.ipv4.ip_forward=1
  ip netns exec $r nft -f - <<N
table ip n {
 chain outgoing { type nat hook postrouting priority 100; oifname "w$1" $6; }
 chain incoming { type nat hook prerouting priority -100; $7 }
 chain own { type filter hook input priority 0; policy accept; ct state established,related accept; iifname "w$1" drop; }
 chain through { type filter hook forward priority 0; policy drop; $8 ct state established,related accept; ct status dnat accept; iifname "lan0" accept; }
}
N
}
M="masquerade"; S="masquerade fully-random"
router h1 net br0 203.0.113.11 - "$M" "" ""                                                   # host: usual router, no open port
router h2 net br0 203.0.113.12 - "$M" "iifname \"wh2\" udp dport 9900 dnat to 192.168.12.10;" "" # host: port opened
router h3 net br0 203.0.113.13 - "$S" "" ""                                                   # host: new outside port each time
router p1 net br0 203.0.113.14 - "$M" "" ""                                                   # player: usual home router
router p2 net br0 203.0.113.15 - "$S" "" ""                                                   # player: new port each time (many mobile and office networks)
router p3 net br0 203.0.113.16 - "$M" "" "meta l4proto udp drop;"                             # player: network that blocks UDP
router p4 rp1 lan0 192.168.14.50 192.168.14.1 "$M" "" ""                                      # player: router behind a router
# player in the same home as host h1
ip netns add dlan; ip link add llan type veth peer name elan; ip link set llan netns rh1; ip link set elan netns dlan
ip -n rh1 link set llan master lan0 up; ip -n dlan addr add 192.168.11.20/24 dev elan; ip -n dlan link set elan up; ip -n dlan link set lo up; ip -n dlan route add default via 192.168.11.1
echo ok
