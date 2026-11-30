# Advanced Documentation

**This section collects advanced Acore usage notes. If you are already familiar with the basics of Acore, the material here will help you get more out of it.**

[Server-side three-component design](./three-stage-relay.md)

Use XBoard Admin to configure Inbound, Distributor, and Landing, choose link encryption, and verify deployment.

[Introduction to Transparent Proxy](/en/document/level-2/transparent_proxy/transparent_proxy) by <img src="https://avatars2.githubusercontent.com/u/57820613?s=32" width="32" height="32" alt="a"/> [@kirin](https://github.com/kirin10000)

An introductory chapter on transparent proxying, including Acore's optional eBPF TProxy fast path.

[Transparent Proxy (TProxy) Configuration Tutorial](/en/document/level-2/tproxy) by <img src="https://avatars2.githubusercontent.com/u/41363844?s=32" width="32" height="32" alt="a"/> [@BioniCosmos](https://github.com/BioniCosmos)

A complete tutorial on configuring a transparent proxy (TProxy) with Acore.

[TProxy Transparent Proxy (IPv4 and IPv6) Configuration Tutorial](/en/document/level-2/tproxy_ipv4_and_ipv6) by <img src="https://avatars.githubusercontent.com/u/110686480?s=32" width="32" height="32" alt="a"/> [@SQLimit](https://github.com/SQLimit)

A TProxy transparent proxy (IPv4 and IPv6) configuration tutorial based on Acore.

[Using Nginx or HAProxy to Build TLS Tunnels to Hide Fingerprints](/en/document/level-2/nginx_or_haproxy_tls_tunnel) by <img src="https://avatars.githubusercontent.com/u/110686480?s=32" width="32" height="32" alt="a"/> [@SQLimit](https://github.com/SQLimit)

Using Nginx or HAProxy on both ends to build a TLS tunnel for fingerprint hiding.

[[Transparent Proxy] Bypassing Acore Traffic via GID](/en/document/level-2/iptables_gid) by <img src="https://avatars2.githubusercontent.com/u/57820613?s=32" width="32" height="32" alt="a"/> [@kirin](https://github.com/kirin10000)

A way to exclude Acore's own traffic by group ID in transparent proxies implemented with iptables/nftables.

[Directing Specific Traffic to Specific Exits via Acore for Global Routing "Traffic Splitting"](/en/document/level-2/redirect) by <img src="https://avatars.githubusercontent.com/u/28607089?s=32" width="32" height="32" alt="a"/> [@Zzz3m](https://github.com/Zzz3m)

Achieving "traffic splitting" based on fwmark, sendThrough, or sockopt.interface.

[Enhancing Proxy Security via Cloudflare Warp](/en/document/level-2/warp) by <img src="https://avatars.githubusercontent.com/u/1588741?s=32" width="32" height="32" alt="a"/> [@yuhan6665](https://github.com/yuhan6665)

How to use the WireGuard outbound: server-side traffic splitting and client-side proxy chaining.

[Acore Traffic Statistics](/en/document/level-2/traffic_stats) by <img src="https://avatars.githubusercontent.com/u/1588741?s=32" width="32" height="32" alt="a"/> [@yuhan6665](https://github.com/yuhan6665)

Querying traffic statistics with `acore api`, with a processing script and usage of the Metrics HTTP endpoint.
