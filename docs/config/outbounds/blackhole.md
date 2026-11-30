# Blackhole

Blackhole（黑洞）是一个出站数据协议，它会阻碍所有数据的出站，配合 [路由配置](/config/routing.md) 一起使用，可以达到禁止访问某些网站的效果。`protocol` 写 `"blackhole"` 或 `"block"` 均可。

## OutboundConfigurationObject

```json
{
  "response": {
    "type": "none"
  }
}
```

> `response`: [ResponseObject](#responseobject) | \[ [ResponseObject](#responseobject) \]

配置黑洞的响应数据。

Blackhole 会在收到待转发数据之后，发送指定的响应数据，然后关闭连接，待转发的数据将被丢弃。
如不指定此项，Blackhole 将直接关闭连接。

写成数组时可以按协议选择不同的响应，见 [按协议选择多个响应](#按协议选择多个响应)。

### ResponseObject

```json
{
  "type": "none"
}
```

写了 `response` 对象时，必须给出 `type`、`tcp`、`udp`、`payload` 之一，否则配置报错。

> `type`: "none" | "http" | "http-XXX" | "tls" | "tls-XX" | "icmp" | ...

响应类型（不区分大小写）：

- `"none"`：直接关闭连接。
- `"http"`：发回一个简单的 HTTP 403 响应，然后关闭连接。
- `"http-XXX"`：返回自定义 HTTP 状态码，如 `http-200` / `http-301` / `http-404`。
- `"tls"`：发送一个 TLS Alert（fatal，默认 `handshake_failure`）。
- `"tls-XX"`：发送指定 TLS Alert 码，如 `tls-40` / `tls-70`。
- `"icmp"`：只对 ICMP Echo Request 回应 Echo Reply，需要同时写 `icmp: "echo-request"`；`"icmp-echo-request"`（以及 `icmp-echo`、`echo-request`）是不需要再写选择器的简写。见 [ICMP Echo 响应](#icmp-echo-响应)。
- `"udp"`：兼容写法，表示 UDP 响应；仍需同时写 `udp` 或 `payload` 给出负载，否则配置报错。

> `tcp`: string

TCP 响应的规范写法，取值与上面 `type` 的 TCP 类取值相同，例如 `{ "tcp": "tls-70" }`。同时写 `tcp` 和 `type` 时以 `tcp` 为准；`tcp` 不能与 `udp`/`payload` 同时出现。

> `udp`: string

> `payload`: string

UDP 响应：在关闭链路前写出一段原始 UDP 负载。写了其中之一即视为 UDP 响应，不需要 `type`；两者不能同时写。

- `payload`：十六进制字符串，可带 `0x` 前缀，允许空格和 `:` 分隔，例如 `"0x0102ff"`；位数必须为偶数且不能为空。
- `udp`：同样可以写十六进制负载，另外接受两个别名：`"quic-transport-close"`（或 `transport-close`、`0x1c`）写出单字节 `0x1c`，`"quic-application-close"`（或 `application-close`、`0x1d`）写出单字节 `0x1d`。

::: warning
这两个 QUIC 别名只写出 `CONNECTION_CLOSE` 帧类型字节，不是完整、受保护的 QUIC 包，浏览器不会因此回退到 TCP。要让 HTTP/3 快速回退，请在包过滤层用 ICMP 目的不可达/端口不可达拒绝 UDP 流量。
:::

> `redirect_url`: string

仅用于 `http-301` 和 `http-302`：写入响应头 `Location` 的跳转地址。`url`、`location` 是兼容别名。

- 仅在 `301/302` 且 URL 非空时写入 `Location`。
- URL 包含换行（CR/LF）时会被忽略（防止响应头注入）。
- `type: "http"` 固定返回 403，不支持跳转地址。

> `icmp`: "echo-request"

ICMP 响应的选择器，目前只支持 `echo-request`（也接受 `echo`、`request`）。`icmp_type`、`icmpType`、`request`、`request_type`、`requestType` 是该字段的别名。

> `delay`: string

ICMP Echo Reply 的延迟，可省略（默认为零）。使用 Go duration 写法，例如 `1s`、`1ms`、`500us`；负值或无单位的非零数值会被拒绝。

常见 TLS Alert 码：

- `40`：handshake_failure
- `70`：protocol_version
- `80`：internal_error
- `112`：unrecognized_name
- `116`：certificate_required

`http-204` 有专门的处理：Blackhole 回复 204 后短暂保持连接，同一连接上随后到达的请求会继续得到 204，空闲约 300 毫秒后关闭。

示例：

```json
{
  "response": {
    "type": "http-451"
  }
}
```

```json
{
  "response": {
    "type": "http-302",
    "redirect_url": "https://example.com/path?a=1&b=2"
  }
}
```

```json
{
  "response": {
    "tcp": "tls-70"
  }
}
```

```json
{
  "response": {
    "payload": "0x0102ff"
  }
}
```

### ICMP Echo 响应

ICMP 默认仍会被静默丢弃。仅当路由网络为 `icmp`、目标出站为该
Blackhole 且显式启用以下响应时，ICMPv4 type 8 / ICMPv6 type 128
才会分别得到 type 0 / type 129 回复（保留原请求的标识符、序号和负载，并重新计算校验和）；其他 ICMP 类型继续静默丢弃：

```json
{
  "response": {
    "type": "icmp",
    "icmp": "echo-request",
    "delay": "1ms"
  }
}
```

进入路由的 ICMP 流量来自 `network` 含 `icmp` 的 [Tunnel 入站](/config/inbounds/tunnel.md)。[TUN 入站](/config/inbounds/tun.md) 在本地直接回应 Echo Request，不会把 ICMP 交给路由。

### 按协议选择多个响应

`response` 也可以使用数组。数组中的每一项都必须显式设置唯一的 `proto`；
原有单对象格式保持兼容且不要求 `proto`：

```json
{
  "response": [
    { "proto": "http", "type": "http-204" },
    { "proto": "tls", "type": "tls-40" },
    { "proto": "icmp", "type": "icmp", "icmp": "echo-request", "delay": "1ms" },
    { "proto": "udp", "udp": "quic-application-close" },
    { "proto": "tcp", "type": "none" }
  ]
}
```

运行时优先匹配嗅探到的应用协议，然后使用 `tcp`、`udp` 或 `icmp` 网络协议
作为回退。`http` 同时匹配 `http1` 和 `http2`，但显式的 `http1`/`http2`
项优先。应用协议匹配依赖嗅探元数据；没有任何匹配项时保持静默丢弃。
空数组、缺少 `proto`、非法 `proto`（忽略大小写后必须以字母或数字开头，只能包含字母、数字和 `-_.+`，最长 64 字符）以及忽略大小写后重复的 `proto` 会被拒绝。
