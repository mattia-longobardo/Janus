#!/bin/sh
[ -n "$ip" ] && ip addr add "$ip/24" dev eth0 2>/dev/null
echo "$(date +%T) $1 ip=$ip router=${router:-NONE} lease=$lease"
