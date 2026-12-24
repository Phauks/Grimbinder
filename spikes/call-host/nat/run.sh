#!/bin/bash
cd "$(dirname "$0")"
pkill -f /tmp/ch/outside; sleep .2
ip netns exec net /tmp/ch/outside >/tmp/ch/outside.log 2>&1 & O=$!
sleep .5; PS="$O"
host() { ip netns exec d$1 /tmp/ch/callhost -port 9900 -upnp=false -stun 203.0.113.1:3478 -link ws://203.0.113.1:9000/host/$1 $2 $3 >/tmp/ch/$1.log 2>&1 & PS="$PS $!"; }
host h1; host h2 -public 203.0.113.12:9900; host h3; sleep 1.5
[ -n "$ONLY" ] || ip netns exec dp1 node player.mjs usual h1 h2 h3 & A=$!
[ -n "$ONLY" ] || ip netns exec dp2 node player.mjs new-ports h1 h2 h3 & B=$!
ip netns exec dp3 node player.mjs udp-blocked h1 h2 h3 & C=$!
[ -n "$ONLY" ] || ip netns exec dp4 node player.mjs two-routers h1 h2 h3 & D=$!
[ -n "$ONLY" ] || ip netns exec dlan node player.mjs same-home h1 & E=$!
wait $A $B $C $D $E
[ -n "$CHECK" ] && for d in dh1 dh3 dp3; do echo "check on $d:"; ip netns exec $d timeout 20 /tmp/ch/callhost -check -stuns 203.0.113.1:3478,203.0.113.2:3478; done
kill $PS; true
