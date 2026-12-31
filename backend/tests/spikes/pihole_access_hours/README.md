# Spike: access hours on a real Pi-hole (FTL)

Question: can Janus suspend only the Internet of a device, also of a guest without a reserved address, by rewriting
its `dhcp-host` line, and when does the device notice?

## Result (Pi-hole FTL 6.9.1, 2026-12-31): yes, at the next lease renewal

- `mac,set:guest,set:lanonly,hostname,lease` keeps the guest in the `tag:guest` range and answers without a router.
- A connected client keeps the router until it renews, exactly at half the lease; the renewal then carries no router.
  With a 24 h lease that is up to 12 h, with 1 h up to 30 min. Neither dnsmasq nor Janus can make it renew earlier.
- Every changed line makes FTL reload; changes sent together share one restart, about 0.1 s without DNS answers.

`./run.sh` (about 75 s) starts a throwaway Pi-hole and one client on an isolated bridge and removes them on exit. It
never contacts another Pi-hole. The quarantine and guest ranges are the ones of `../dnsmasq_guest`.
