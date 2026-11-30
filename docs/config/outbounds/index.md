# Acore 出站协议列表

Acore 支持以下出站协议。`protocol` 取值不区分大小写，同一行的别名完全等价：

- [Blackhole](/config/outbounds/blackhole.md)：`blackhole`，别名 `block`
- [DNS](/config/outbounds/dns.md)：`dns`
- [Freedom (fragment, noises)](/config/outbounds/freedom.md)：`freedom`，别名 `direct`
- [HTTP](/config/outbounds/http.md)：`http`
- [Loopback](/config/outbounds/loopback.md)：`loopback`
- [Shadowsocks](/config/outbounds/shadowsocks.md)：`shadowsocks`
- [Socks](/config/outbounds/socks.md)：`socks`
- [Trojan](/config/outbounds/trojan.md)：`trojan`
- [VLESS (XTLS Vision Seed)](/config/outbounds/vless.md)：`vless`
- [VMess](/config/outbounds/vmess.md)：`vmess`
- [WireGuard](/config/outbounds/wireguard.md)：`wireguard`
- [Hysteria](/config/outbounds/hysteria.md)：`hysteria`，别名 `hysteria2`、`hy2`

::: tip 单服务器写法
HTTP、Socks、Shadowsocks、Trojan、VLESS、VMess 出站推荐使用本文档中的扁平写法（`address`、`port` 等直接写在 `settings` 中）。旧的 `servers` / `vnext` 数组写法仍可解析，但只能包含一个服务器，且该服务器最多一个用户（VLESS、VMess 必须恰好一个）；需要多个服务器时，请写多个出站并使用路由的负载均衡。
:::
