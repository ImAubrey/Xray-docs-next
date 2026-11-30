# Acore Inbound Protocols

Acore supports the following inbound protocols. `protocol` values are case-insensitive, and aliases on the same line are fully equivalent:

- [Tunnel](/en/config/inbounds/tunnel.md): `tunnel`, alias `dokodemo-door`
- [HTTP](/en/config/inbounds/http.md): `http`
- [Shadowsocks](/en/config/inbounds/shadowsocks.md): `shadowsocks`
- [Socks](/en/config/inbounds/socks.md): `socks`, alias `mixed` (the same port accepts both SOCKS4/4a/5 and HTTP proxy requests)
- [Trojan](/en/config/inbounds/trojan.md): `trojan`
- [VLESS (XTLS Vision Seed)](/en/config/inbounds/vless.md): `vless`
- [VMess](/en/config/inbounds/vmess.md): `vmess`
- [WireGuard](/en/config/inbounds/wireguard.md): `wireguard`
- [Hysteria](/en/config/inbounds/hysteria.md): `hysteria`, aliases `hysteria2`, `hy2`
- [TUN](/en/config/inbounds/tun.md): `tun`

::: tip User identifier (userTag)
The `clients` of VLESS, VMess, Trojan, and Shadowsocks, the `accounts` of SOCKS and HTTP, and the `peers` of WireGuard can all set `userTag`. The `user` condition of a routing rule matches against it (see [Routing](/en/config/routing.md#ruleobject)). The legacy field `email` is still accepted as a compatibility alias of `userTag` (except for WireGuard); if both are set, they must be identical after trimming leading and trailing whitespace.

When `userTag` is omitted, Acore generates a stable default identifier once the inbound `tag` is known (if the inbound has no `tag`, the prefix is `inbound`). The default never contains a password, UUID, or full public key:

- VLESS, VMess, Trojan, Shadowsocks: `<inbound tag>:client:<fingerprint>`
- SOCKS, HTTP: `<inbound tag>:account:<username>`
- WireGuard: `<inbound tag>:peer:<public key fingerprint>`

The fingerprint is derived from the credentials, so changing a password or UUID changes the default identifier; set `userTag` explicitly if you need a fixed routing identity. After trimming leading and trailing whitespace, `userTag` may be at most 256 bytes, must be valid UTF-8, and must not contain control characters. The [Hysteria inbound](/en/config/inbounds/hysteria.md) does not support `userTag` and has no default identifier; its user identifier can only be set with `email`. For the design notes, see [USER_ROUTING.md](https://github.com/ImAubrey/acore/blob/main/docs/design/USER_ROUTING.md).
:::
