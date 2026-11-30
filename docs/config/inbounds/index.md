# Acore 入站协议列表

Acore 支持以下入站协议。`protocol` 取值不区分大小写，同一行的别名完全等价：

- [Tunnel](/config/inbounds/tunnel.md)：`tunnel`，别名 `dokodemo-door`
- [HTTP](/config/inbounds/http.md)：`http`
- [Shadowsocks](/config/inbounds/shadowsocks.md)：`shadowsocks`
- [Socks](/config/inbounds/socks.md)：`socks`，别名 `mixed`（同一端口同时接受 SOCKS4/4a/5 与 HTTP 代理）
- [Trojan](/config/inbounds/trojan.md)：`trojan`
- [VLESS (XTLS Vision Seed)](/config/inbounds/vless.md)：`vless`
- [VMess](/config/inbounds/vmess.md)：`vmess`
- [WireGuard](/config/inbounds/wireguard.md)：`wireguard`
- [Hysteria](/config/inbounds/hysteria.md)：`hysteria`，别名 `hysteria2`、`hy2`
- [TUN](/config/inbounds/tun.md)：`tun`

::: tip 用户标识（userTag）
VLESS、VMess、Trojan、Shadowsocks 的 `clients`，SOCKS、HTTP 的 `accounts`，以及 WireGuard 的 `peers` 都可以写 `userTag`。路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)）。旧字段 `email` 仍作为 `userTag` 的兼容别名（WireGuard 除外）；两者同时写时去掉首尾空白后必须相同。

未写 `userTag` 时，Acore 在得知入站 `tag` 后生成稳定的默认标识（入站没有 `tag` 时前缀为 `inbound`），不含密码、UUID 或完整公钥：

- VLESS、VMess、Trojan、Shadowsocks：`<入站tag>:client:<指纹>`
- SOCKS、HTTP：`<入站tag>:account:<用户名>`
- WireGuard：`<入站tag>:peer:<公钥指纹>`

指纹由凭据计算，更换密码或 UUID 会改变默认标识；需要固定路由身份时请显式写 `userTag`。`userTag` 去掉首尾空白后最长 256 字节，必须是合法 UTF-8，不能含控制字符。[Hysteria 入站](/config/inbounds/hysteria.md) 不支持 `userTag`，也没有默认标识，用户标识只能写 `email`。设计说明见 [USER_ROUTING.md](https://github.com/ImAubrey/acore/blob/main/docs/design/USER_ROUTING.md)。
:::
