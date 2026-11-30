# Acore Outbound Protocols

Acore supports the following outbound protocols. `protocol` values are case-insensitive, and aliases on the same line are fully equivalent:

- [Blackhole](/en/config/outbounds/blackhole.md): `blackhole`, alias `block`
- [DNS](/en/config/outbounds/dns.md): `dns`
- [Freedom (fragment, noises)](/en/config/outbounds/freedom.md): `freedom`, alias `direct`
- [HTTP](/en/config/outbounds/http.md): `http`
- [Loopback](/en/config/outbounds/loopback.md): `loopback`
- [Shadowsocks](/en/config/outbounds/shadowsocks.md): `shadowsocks`
- [Socks](/en/config/outbounds/socks.md): `socks`
- [Trojan](/en/config/outbounds/trojan.md): `trojan`
- [VLESS (XTLS Vision Seed)](/en/config/outbounds/vless.md): `vless`
- [VMess](/en/config/outbounds/vmess.md): `vmess`
- [WireGuard](/en/config/outbounds/wireguard.md): `wireguard`
- [Hysteria](/en/config/outbounds/hysteria.md): `hysteria`, aliases `hysteria2`, `hy2`

::: tip Single-server form
For HTTP, Socks, Shadowsocks, Trojan, VLESS, and VMess outbounds, the flat form used throughout this documentation is recommended (`address`, `port`, and so on written directly in `settings`). The legacy `servers` / `vnext` array form is still parsed, but it may contain only one server, and that server may have at most one user (exactly one for VLESS and VMess). If you need several servers, write several outbounds and use a routing balancer.
:::
