#!/usr/bin/env bash
# Throwaway Pi-hole on an isolated bridge: LAN-only tag on guests without an address, renew behaviour, write cost.
set -u
cd "$(dirname "$0")" || exit 1
NET=janus-ftl-spike; S=janus-ftl-spike-server; IP=10.99.0.2; G=02:00:5e:00:53:01; A=02:00:5e:00:53:03
cleanup(){ docker rm -f $S janus-ftl-spike-c >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; }
trap cleanup EXIT; cleanup
docker network create --subnet 10.99.0.0/24 $NET >/dev/null
docker run -d --name $S --network $NET --ip $IP --cap-add NET_ADMIN --cap-add NET_RAW \
 -e FTLCONF_webserver_api_password=test -e FTLCONF_dhcp_active=true -e FTLCONF_dhcp_start=10.99.0.240 -e FTLCONF_dhcp_end=10.99.0.254 \
 -e FTLCONF_dhcp_router=10.99.0.1 -e FTLCONF_dhcp_leaseTime=2m -e FTLCONF_dns_listeningMode=all -e FTLCONF_dns_upstreams=127.0.0.1#5353 \
 -e 'FTLCONF_misc_dnsmasq_lines=dhcp-option=tag:!known,option:router;dhcp-option=tag:lanonly,option:router;dhcp-range=tag:guest,10.99.0.200,10.99.0.229,2m' \
 pihole/pihole:latest >/dev/null
api(){ docker exec $S curl -s -m 10 -w ' [%{http_code} %{time_total}s]' -X "$1" -H "X-FTL-SID: $SID" "http://127.0.0.1$2"; echo; }
for _ in $(seq 60); do SID=$(docker exec $S curl -s -X POST -d '{"password":"test"}' http://127.0.0.1/api/auth 2>/dev/null | jq -r '.session.sid // empty'); [ -n "$SID" ] && break; sleep 1; done
docker exec $S pihole-FTL --version
enc(){ jq -rn --arg v "$1" '$v|@uri'; }
HOOK='case "$1" in bound|renew) echo "$1 ip=$ip router=${router:-NONE} lease=$lease";; esac'
lease(){ docker run --rm --name janus-ftl-spike-c --network $NET --mac-address $1 --cap-add NET_ADMIN --cap-add NET_RAW alpine:3 sh -c "printf '#!/bin/sh\n%s\n' '$HOOK' >/tmp/h; chmod +x /tmp/h; timeout ${2:-15} udhcpc -i eth0 -f ${3--n -q} -s /tmp/h 2>/dev/null | grep ip="; }
sleep 3
g_full="$G,set:guest,g1,2m"; g_lan="$G,set:guest,set:lanonly,g1,2m"

g_full="$G,set:guest,g1,2m"; g_lan="$G,set:guest,set:lanonly,g1,2m"
api PUT "/api/config/dhcp/hosts/$(enc "$g_full")"; sleep 4
docker run -d --name janus-ftl-spike-c --network $NET --mac-address $G --cap-add NET_ADMIN --cap-add NET_RAW -v "$PWD/hook.sh:/h:ro" alpine:3 udhcpc -i eth0 -f -s /h >/dev/null
sleep 3; date -u +"%T swapping"
( n=0; for _ in $(seq 60); do docker exec $S dig +time=1 +tries=1 +short @127.0.0.1 pi.hole >/dev/null 2>&1 || n=$((n+1)); sleep .1; done; echo "dns probe failures in ~6-10s: $n/60" ) &
api DELETE "/api/config/dhcp/hosts/$(enc "$g_full")"; api PUT "/api/config/dhcp/hosts/$(enc "$g_lan")"
sleep 64; docker logs janus-ftl-spike-c 2>&1 | grep -E "ip=|renew|lease"; wait
docker exec $S sh -c 'grep -E "DHCP(REQUEST|ACK|NAK|DISCOVER)" /var/log/pihole/pihole.log | tail -12'
