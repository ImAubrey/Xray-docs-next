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

旧加密方式的名称不区分大小写，也接受 `aead_aes_128_gcm` 这类写法；2022 加密方式必须按上面的小写名称书写。

Shadowsocks 2022 新协议格式提升了性能并带有完整的重放保护，解决了旧协议的以下安全问题：

- [Shadowsocks AEAD 加密方式设计存在严重漏洞，无法保证通信内容的可靠性](https://github.com/shadowsocks/shadowsocks-org/issues/183)
- 原有 TCP 重放过滤器误报率随时间增加
- 没有 UDP 重放保护
- 可用于主动探测的 TCP 行为

::: danger
"none" 不加密方式下流量将明文传输。为确保安全性, 不要在公共网络上使用。
:::

## InboundConfigurationObject

```json
{
  "settings": {
    "network": "tcp,udp",
    "method": "aes-256-gcm",
    "password": "114514",
    "ivCheck": false,
    "level": 0,
    "clients": [
      {
        "password": "1919810",
        "method": "aes-128-gcm",
        "userTag": "customer:alice"
      }
    ]
  }
}
```

> `network`: "tcp" | "udp" | "tcp,udp"

服务端端口**监听**的网络类型。默认值为 `"tcp"`。

注意，这只是监听，主要影响并控制 shadowsocks 的原生 UDP 传输，设置为 `"tcp"` 不代表入站会拒绝代理 UDP 的请求。UDP 代理请求仍可以被 shadowsocks 出站的 uot 或者 mux.cool 等包装到 TCP 报文中发送到服务端，不受此选项控制。

> `method`: string

加密方式，可选项见上。未写 `clients` 时必填。

> `password`: string

未写 `clients` 时必填；使用 Shadowsocks 2022 多用户时为服务端密钥（见 [ClientObject](#clientobject)）。

- Shadowsocks 2022

使用与 WireGuard 类似的预共享密钥作为密码（base64 编码）。

使用 `openssl rand -base64 <长度>` 以生成与 shadowsocks-rust 兼容的密钥，长度取决于所使用的加密方法。

| 加密方法                      | 密钥长度 |
| ----------------------------- | -------: |
| 2022-blake3-aes-128-gcm       |       16 |
| 2022-blake3-aes-256-gcm       |       32 |
| 2022-blake3-chacha20-poly1305 |       32 |

在 Go 实现中，32 字节密钥始终工作（比要求更长的密钥会被派生为所需长度）。

- 其他加密方法

任意字符串。 不限制密码长度，但短密码会更可能被破解，建议使用 16 字符或更长的密码。

> `ivCheck`: bool

仅对 Shadowsocks 旧协议（非 2022）有意义，对 `clients` 中的所有用户生效。启用后，会对 AEAD 的 IV 做去重检查（防重放），检测到重复 IV 时会拒绝连接。

::: warning
该检查基于 Bloom filter，可能出现误判（false positive）。更推荐直接使用 Shadowsocks 2022。
:::

> `level`: number

单用户模式（未写 `clients`）下的用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。
`level` 的值, 对应 [policy](/config/policy.md#levelpolicyobject) 中 `level` 的值。 如不指定, 默认为 0。Shadowsocks 2022 单用户模式忽略此项。

> `email`: string

Acore 忽略入站 `settings` 中的 `email`，并在启动日志中给出警告：它无法区分不同用户。需要按用户分流或统计时，请在 `clients` 中为每个用户写 `userTag`。单用户模式下用户标识为 `<入站tag>:client:<指纹>`。

> `clients`: \[ [ClientObject](#clientobject) \]

多用户列表，见下。

## ClientObject

```json
{
  "password": "1919810",
  "method": "aes-256-gcm",
  "level": 0,
  "userTag": "customer:alice"
}
```

当存在此选项时，代表启用多用户模式。不同的用户必须使用不同的凭据：旧协议下“加密方式 + 密码”相同、2022 下密钥相同时启动报错。

**旧协议（`settings.method` 不是 2022 方法）**：每个用户必须写自己的 `"method"` 与 `"password"`，此时 InboundConfigurationObject 中的 `method`、`password` 被忽略。多用户只支持 AEAD 方法（aes-128-gcm、aes-256-gcm、chacha20-poly1305、xchacha20-poly1305），不支持 `none`。

**Shadowsocks 2022（`settings.method` 为 2022 方法）**：

- 多用户只支持 `2022-blake3-aes-128-gcm`、`2022-blake3-aes-256-gcm`，不支持 `2022-blake3-chacha20-poly1305`；
- 出于安全考量，用户不能设置 `"method"`（写了会报错），统一使用 InboundConfigurationObject 中的 `method`；
- 用户的 `password` 是该用户的密钥，`settings.password` 是服务端密钥。SS2022 不会像旧 SS 一样忽略上层 `"password"`，客户端的正确密码写法应为 `ServerPassword:UserPassword`，如：`"password": "114514:1919810"`。

> `password`: string

用户密码（旧协议）或用户密钥（2022），必填。

> `method`: string

用户的加密方式，仅旧协议多用户时使用且必填。

> `level`: number

用户等级，含义与上文相同。默认 0。

> `userTag`: string

该用户的标识，路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)）。可选；不填写时为 `<入站tag>:client:<指纹>`。`email` 是它的兼容别名，两者同时写时必须相同。格式限制见 [入站协议列表](/config/inbounds/)。

> `address`: address

> `port`: number

仅用于 Shadowsocks 2022 中继模式。当第一个用户写了 `address` 时，入站作为 SS2022 中继服务端运行：按用户密钥识别连接后，将其转发到该用户的 `address:port`（下一跳 Shadowsocks 2022 服务端），此时所有用户都必须写 `address`。中继模式下忽略用户的 `level`。
