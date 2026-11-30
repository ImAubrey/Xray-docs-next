# XHTTP

XHTTP（旧名 SplitHTTP）把代理数据装进普通的 HTTP 请求和响应：下行是一个持续的响应体，上行按模式拆成多个 POST，或放进一个流式 POST。它可以走 HTTP/1.1、HTTP/2 和 HTTP/3，可以经过 CDN 和 Nginx、Caddy 等反向代理，也可以让上行和下行经过不同的线路（`downloadSettings`）。

XHTTP 由上游 XTLS/Xray-core 设计，设计思路见上游讨论 [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113)。Acore 的 XHTTP 与上游 Xray-core 线协议兼容；本页按 Acore 的实现说明字段和行为。

`network` 取值 `xhttp`（别名 `splithttp`），配置项为 `xhttpSettings`（别名 `splithttpSettings`，两者同时出现时使用 `xhttpSettings`）。

```json
{
  "network": "xhttp",
  "security": "tls",
  "tlsSettings": {
    "serverName": "example.com"
  },
  "xhttpSettings": {
    "host": "example.com",
    "path": "/assets",
    "mode": "auto"
  }
}
```

`security` 可以是 `none`、`tls` 或 `reality`。

## 模式

> `mode`: "auto" | "packet-up" | "stream-up" | "stream-one"

| 模式 | 上行 | 下行 |
| --- | --- | --- |
| `packet-up` | 多个 POST，路径为 `<path>/<会话 ID>/<序号>`，每个 POST 打包一批待发数据，服务端按序号重排 | GET `<path>/<会话 ID>` 的流式响应 |
| `stream-up` | 一个长时间不结束的流式 POST，路径为 `<path>/<会话 ID>` | GET `<path>/<会话 ID>` 的流式响应 |
| `stream-one` | 同一个 POST `<path>` 的请求体 | 该 POST 的响应体 |

- `packet-up` 只需要普通的请求与流式响应，对中间设备要求最低。
- `stream-up` 与 `stream-one` 需要整条链路支持流式请求体，通常使用 HTTP/2 或 HTTP/3。
- `stream-one` 不能与 `downloadSettings` 一起使用。

`auto` 为默认值：

- 客户端：使用 REALITY 时选 `stream-one`（同时配置了 `downloadSettings` 时选 `stream-up`），其余情况选 `packet-up`。
- 服务端：接受所有模式。服务端设为某个具体模式时，其他模式的上行请求返回 400；其中 `stream-up` 也接受 `stream-one`。

## HTTP 版本

客户端按安全层选择 HTTP 版本：

- REALITY：HTTP/2。
- 无安全层：HTTP/1.1（明文，通常用于连接本机或内网的反向代理）。
- TLS：`tlsSettings.alpn` 恰好为 `["http/1.1"]` 时用 HTTP/1.1；恰好为 `["h3"]` 时用 HTTP/3（经 QUIC，走 UDP）；其他情况（包括省略 `alpn`）用 HTTP/2。

服务端：

- `tlsSettings.alpn` 恰好为 `["h3"]` 时，只在 UDP 上监听 HTTP/3。
- 其他情况在 TCP（或 Unix 域套接字）上监听：有 TLS 时提供 HTTP/1.1 和 HTTP/2，没有 TLS 时提供明文 HTTP/1.1 和 h2c，便于放在反向代理后面。

使用 HTTP/1.1 时，下行 GET 和流式 POST 每个请求单独建立一条连接（不使用 keep-alive）；`packet-up` 的上行 POST 在客户端自己的连接池中复用连接。

## XHTTPObject

`XHTTPObject` 对应传输配置的 `xhttpSettings` 项。范围类字段可以写整数或 `"最小-最大"` 字符串，使用时在范围内随机取值。

```json
{
  "host": "example.com",
  "path": "/yourpath",
  "mode": "auto",
  "headers": {
    "key": "value"
  },
  "xPaddingBytes": "100-1000",
  "noGRPCHeader": false,
  "noSSEHeader": false,
  "scMaxEachPostBytes": 1000000,
  "scMinPostsIntervalMs": 30,
  "scMaxBufferedPosts": 30,
  "scStreamUpServerSecs": "20-80",
  "xmux": {
    "maxConcurrency": 0,
    "maxConnections": 6,
    "cMaxReuseTimes": 0,
    "hMaxRequestTimes": "600-900",
    "hMaxReusableSecs": "1800-3000",
    "hKeepAlivePeriod": 0
  },
  "downloadSettings": {},
  "extra": {}
}
```

> `host`: string

客户端发送的 Host（HTTP/2、HTTP/3 中为 `:authority`）。优先级为 `host` > `tlsSettings.serverName` 或 `realitySettings.serverName` > 出站地址。

服务端填写后校验请求的 Host（不区分大小写，忽略端口），不一致时返回 404；留空则不校验。

> `path`: string

请求路径，默认为 `/`。路径会被规范为以 `/` 开头、以 `/` 结尾（`/yourpath` 实际为 `/yourpath/`），会话 ID 和序号接在其后。服务端按前缀匹配，不匹配时返回 404。

客户端的 `path` 可以带查询串（如 `/yourpath?key=value`），查询串会附加在每个请求上。

> `mode`: string

见 [模式](#模式)。不支持的取值会使配置报错。

> `headers`: map \{string: string\}

仅客户端。自定义 HTTP 请求头。不能包含 `Host`，否则配置报错；请使用 `host` 字段。

> `xPaddingBytes`: int | string

填充长度范围，默认为 `"100-1000"`。

客户端在每个请求的 `Referer` 头中携带一个随机长度的 `x_padding` 参数；服务端在响应头 `X-Padding` 中放入随机长度的填充，并检查请求的填充长度是否落在自己的范围内，不在范围内时返回 400。因此服务端的范围必须覆盖客户端的范围。

填充不能关闭：填写时范围的下限和上限都必须大于 0，否则配置报错。

> `noGRPCHeader`: true | false

仅客户端。`stream-up` 和 `stream-one` 的 POST 默认带 `Content-Type: application/grpc`，设为 `true` 时不发送该头。默认值为 `false`。

> `noSSEHeader`: true | false

仅服务端。下行响应默认带 `Content-Type: text/event-stream`，设为 `true` 时不发送该头。无论该项如何，下行响应都带 `X-Accel-Buffering: no` 和 `Cache-Control: no-store`，提示中间的代理和 CDN 不要缓冲或缓存。默认值为 `false`。

> `scMaxEachPostBytes`: int | string

`packet-up` 模式下单个 POST 的最大字节数，默认为 `1000000`。

客户端为每个代理连接在范围内随机取一个上限。客户端范围的下限必须大于 `8192`：加载配置时不检查这一点，填得过小会使客户端在建立 `packet-up` 连接时崩溃。服务端拒绝超过范围上限的 POST（返回 413），因此服务端的值应不小于客户端的值。

> `scMinPostsIntervalMs`: int | string

仅客户端，`packet-up` 模式。相邻两个 POST 之间的最小间隔（毫秒），默认为 `30`。

> `scMaxBufferedPosts`: int

仅服务端，`packet-up` 模式。每个会话最多缓存的乱序 POST 数，默认为 `30`。超过时该会话报错断开。

> `scStreamUpServerSecs`: int | string

仅服务端，`stream-up` 模式。服务端在上行 POST 的响应中每隔该范围内的随机秒数写入一段填充，防止中间设备因长时间没有响应数据而断开上行请求。默认为 `"20-80"`，填写负数（如 `-1`）则不发送。只对在 `Referer` 中携带填充的请求生效。

> `xmux`: [XmuxObject](#xmuxobject)

仅客户端。控制代理连接如何复用底层 HTTP 连接。

> `downloadSettings`: [StreamSettingsObject](/config/transport.md#streamsettingsobject)

仅客户端。让下行请求使用另一套传输设置，例如经过另一个 CDN、另一个地址或另一种安全层。

它是一个完整的 `streamSettings`：必须填写 `address` 和 `port`，`network` 必须为 `xhttp`。其中的 `xhttpSettings`（`host`、`path`、`xmux` 等）独立生效，不继承上行的设置，`path` 要与服务端一致；下行始终是 GET，其 `mode` 不起作用。上行和下行通过同一个会话 ID 关联，所以两路请求最终必须到达同一个 Acore 入站。`stream-one` 模式下不能使用。

上行 `sockopt.penetrate` 为 `true` 时，下行沿用上行的 `sockopt`。

```json
{
  "downloadSettings": {
    "address": "download.example.com",
    "port": 443,
    "network": "xhttp",
    "security": "tls",
    "tlsSettings": {
      "serverName": "download.example.com"
    },
    "xhttpSettings": {
      "path": "/yourpath"
    }
  }
}
```

> `extra`: XHTTPObject

一个 XHTTPObject。填写后，`host`、`path`、`mode` 取外层的值（`extra` 中的这三项被忽略），其余字段全部从 `extra` 中读取：外层的其他字段即使 `extra` 中没有写也会被忽略。适合把高级参数整体打包分享。

### XmuxObject

`xmux` 省略、写成 `{}` 或所有子项都为 `0` 时使用默认值：`maxConnections` 为 `6`，`hMaxRequestTimes` 为 `"600-900"`，`hMaxReusableSecs` 为 `"1800-3000"`。只要有一个子项不为 `0`，就不再套用默认值，未填写的子项都为 `0`，表示不限制。

> `maxConcurrency`: int | string

每条底层连接上同时承载的代理连接数上限，达到后新建底层连接。`0` 表示不限制。

> `maxConnections`: int | string

底层连接数上限。未达到上限时，每个新的代理连接都新建一条底层连接；达到后在现有连接中随机复用。`0` 表示不限制。不能与 `maxConcurrency` 同时设置，否则配置报错。

> `cMaxReuseTimes`: int | string

一条底层连接最多分配给多少个代理连接，之后不再分配新的代理连接。`0` 表示不限制。

> `hMaxRequestTimes`: int | string

一条底层连接最多发出的 HTTP 请求数（`packet-up` 的每个 POST 都计入），达到后不再分配。`0` 表示不限制。

> `hMaxReusableSecs`: int | string

一条底层连接创建后可被分配的时长（秒），超过后不再分配。`0` 表示不限制。

以上条件触发后，底层连接不再分配给新的代理连接（`packet-up` 后续的 POST 也改用其他底层连接），其上已有的请求继续进行，全部结束后关闭。

> `hKeepAlivePeriod`: int

HTTP/2 与 HTTP/3 连接的保活间隔（秒）。`0` 使用默认值（HTTP/2 为 45 秒，HTTP/3 为 10 秒），负数表示关闭保活。

## 其他行为

- 服务端在收到某个会话的第一个请求后，最多等待 30 秒下行 GET 到达，超时丢弃该会话。
- 来源地址：服务端默认使用连接的对端地址。放在反向代理或 CDN 后面时，可以配置 [`sockopt.trustedXForwardedFor`](/config/transport.md#sockoptobject) 列出若干请求头名称，请求带有其中任一请求头时，采用 `X-Forwarded-For` 中的第一个地址；未配置时忽略 `X-Forwarded-For` 并记录日志。
- 需要接收 PROXY protocol 时，在入站的 `sockopt` 中设置 `acceptProxyProtocol`。
- 配置了 [Browser Dialer](/config/features/browser_dialer.md) 时，客户端的 XHTTP 请求交给浏览器发出；使用 REALITY 时不经过浏览器。
- XHTTP 不能作为 [AXPath](/config/transports/axpath.md) 的子流承载。
