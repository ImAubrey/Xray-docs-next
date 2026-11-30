# Shadowsocks

[Shadowsocks](https://zh.wikipedia.org/wiki/Shadowsocks) 协议，兼容大部分其它版本的实现。

目前兼容性如下：

- 支持 TCP 和 UDP 数据包转发，其中 UDP 可选择性关闭；
- 推荐的加密方式：
  - 2022-blake3-aes-128-gcm
  - 2022-blake3-aes-256-gcm
  - 2022-blake3-chacha20-poly1305
- 其他加密方式
  - aes-256-gcm
  - aes-128-gcm
  - chacha20-poly1305 或称 chacha20-ietf-poly1305
  - xchacha20-poly1305 或称 xchacha20-ietf-poly1305
  - none 或 plain

Shadowsocks 2022 新协议格式提升了性能并带有完整的重放保护，解决了旧协议的以下安全问题：

- [Shadowsocks AEAD 加密方式设计存在严重漏洞，无法保证通信内容的可靠性](https://github.com/shadowsocks/shadowsocks-org/issues/183)
- 原有 TCP 重放过滤器误报率随时间增加
- 没有 UDP 重放保护
- 可用于主动探测的 TCP 行为

::: danger
"none" 不加密方式下流量将明文传输。为确保安全性, 不要在公共网络上使用。
:::

## OutboundConfigurationObject

```json
{
  "email": "love@example.com",
  "address": "127.0.0.1",
  "port": 1234,
  "method": "加密方式",
  "password": "密码",
  "ivCheck": false,
  "uot": true,
  "uotVersion": 2,
  "level": 0
}
```

> `email`: string

邮件地址，可选，用于标识用户。仅旧协议（非 2022）使用。

> `address`: address

Shadowsocks 服务端地址，支持 IPv4、IPv6 和域名。必填。

> `port`: number

Shadowsocks 服务端端口。必填。

> `method`: string

Shadowsocks 加密方式，必填。旧加密方式的名称不区分大小写；2022 加密方式必须按上面的小写名称书写。

> `password`: string

Shadowsocks 认证密码，必填。

- Shadowsocks 2022

使用与 WireGuard 类似的预共享密钥作为密码（base64 编码）。服务端为多用户时，写成 `服务端密钥:用户密钥`。

使用 `openssl rand -base64 <长度>` 以生成与 shadowsocks-rust 兼容的密钥，长度取决于所使用的加密方法。

| 加密方法                      | 密钥长度 |
| ----------------------------- | -------: |
| 2022-blake3-aes-128-gcm       |       16 |
| 2022-blake3-aes-256-gcm       |       32 |
| 2022-blake3-chacha20-poly1305 |       32 |

在 Go 实现中，32 字节密钥始终工作（比要求更长的密钥会被派生为所需长度）。

- 其他加密方法

任意字符串。不限制密码长度，但短密码会更可能被破解，建议使用 16 字符或更长的密码。

> `ivCheck`: bool

仅对 Shadowsocks 旧协议（非 2022）有意义。启用后，会对 AEAD 的 IV 做去重检查（防重放），检测到重复 IV 时可能拒绝连接。

::: warning
该检查基于 Bloom filter，可能出现误判（false positive）。更推荐直接使用 Shadowsocks 2022。
:::

> `uot`: bool

启用`udp over tcp`。仅对 Shadowsocks 2022 加密方式生效，旧加密方式会忽略此项。

> `uotVersion`: number

`UDP over TCP` 的实现版本。

当前可选值：`1`, `2`。不填写或为 `0` 时使用 `2`。

> `level`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。仅旧协议（非 2022）使用。

`level` 的值, 对应 [policy](/config/policy.md#policyobject) 中 `level` 的值。 如不指定, 默认为 0。
