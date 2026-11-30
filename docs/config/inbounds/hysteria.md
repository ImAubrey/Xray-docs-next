# Hysteria

Hysteria 2 协议的服务端实现。`protocol` 写 `"hysteria"`、`"hysteria2"` 或 `"hy2"` 均可，三者等价。

与 [Hysteria 出站](/config/outbounds/hysteria.md) 一样，Acore 把 Hysteria 拆成两部分：入站 `settings` 只负责用户，QUIC 传输、带宽、混淆、伪装等都在底层传输的 [hysteriaSettings](/config/transports/hysteria.md) 中配置。因此该入站必须同时设置 `streamSettings.network` 为 `"hysteria"`，并使用 TLS。

::: danger
Acore 启动时不检查这一点：`streamSettings.network` 不是 `"hysteria"`（例如省略 `streamSettings`，默认 RAW）时配置照样能加载，但用户认证只在 Hysteria 传输中进行，此时该入站不做任何认证，任何连入者都能使用它代理。
:::

## 示例

```json
{
  "inbounds": [
    {
      "tag": "hy2-in",
      "listen": "0.0.0.0",
      "port": 443,
      "protocol": "hysteria",
      "settings": {
        "version": 2,
        "clients": [
          {
            "auth": "5783a3e7-e373-51cd-8642-c83782b807c5",
            "level": 0,
            "email": "alice"
          }
        ]
      },
      "streamSettings": {
        "network": "hysteria",
        "security": "tls",
        "tlsSettings": {
          "alpn": ["h3"],
          "certificates": [
            {
              "certificateFile": "/home/<user>/acore_cert/acore.crt",
              "keyFile": "/home/<user>/acore_cert/acore.key"
            }
          ]
        },
        "hysteriaSettings": {
          "version": 2
        }
      }
    }
  ]
}
```

Hysteria 基于 QUIC，实际监听的是 UDP 端口。`listen` 必须是 IP 地址（或省略），不能是域名或 Unix domain socket；v2026.11.25 起也可以写 IP 数组或网卡名，见 [入站代理](/config/inbound.md)。

服务端 `tlsSettings.alpn` 应设为 `["h3"]`：Hysteria 客户端只提供 `h3`，而未设置时服务端 TLS 默认 ALPN 为 `h2`、`http/1.1`，两者没有交集会导致握手失败。

## InboundConfigurationObject

```json
{
  "version": 2,
  "clients": [
    {
      "auth": "password",
      "level": 0,
      "email": "alice"
    }
  ]
}
```

> `version`: number

Hysteria 版本，写 `2`。入站 `settings` 不校验该值；`hysteriaSettings.version` 必须为 `2`。

> `clients`: \[ [ClientObject](#clientobject) \]

用户列表。`clients` 非空时按用户的 `auth` 认证客户端（此时忽略 `hysteriaSettings.auth`）；为空时改用 `hysteriaSettings.auth` 作为唯一的共享密码。两者都没有配置时入站可以启动，但所有客户端都无法通过认证。

### ClientObject

> `auth`: string

该用户的认证密码，客户端在 `hysteriaSettings.auth` 中填写同样的值。

若 `auth` 是一个合法的 UUID，它的第 7、8 个字节会作为路由条件 [`vlessRoute`](/config/routing.md#ruleobject) 的数据，用法与 VLESS 相同。

> `level`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。默认 0。

> `email`: string

用户标识，用于路由规则的 `user` 条件、日志与统计。同一入站内不能重复，否则启动失败。Hysteria 入站目前不支持 `userTag` 字段（写了会被忽略），也不会自动生成默认标识；不写 `email` 时该用户没有用户标识。

## 服务端相关的 hysteriaSettings

以下 [hysteriaSettings](/config/transports/hysteria.md) 字段在服务端有特别含义：

- `auth`：`clients` 为空时的共享密码。
- `up` / `down`：服务端的发送上限与愿意接收的速率上限。客户端请求的接收速率与服务端 `up` 取较小者作为服务端发送方向的 Brutal 速率；都为 0 时使用 BBR。`down` 为 0 时向客户端声明不限制（`auto`）。
- `obfs` / `obfsPassword`：Salamander 混淆，`obfs` 只能为 `"salamander"`，两端需一致。
- `masquerade`：未通过认证的 HTTP/3 请求交给伪装处理。`type` 为 `""` 或 `"404"`（默认，返回 404）、`"file"`（`dir` 指定静态目录）、`"proxy"`（反代到 `url`，可选 `rewriteHost`、`insecure`）、`"string"`（返回 `content`，可选 `headers`、`statusCode`）；其他取值启动报错。
- `udpIdleTimeout`：UDP 会话空闲超时（秒），范围 2~600，默认 60。
- `maxIncomingStreams`：单连接允许的最大并发流数，至少 8，默认 1024。
