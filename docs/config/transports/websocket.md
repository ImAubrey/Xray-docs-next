# WebSocket

使用标准的 WebSocket 来传输数据。

WebSocket 连接可以被其它 HTTP 服务器（如 Nginx）分流，也可以被 VLESS fallbacks path 分流。

`security` 可以是 `none` 或 `tls`。使用 TLS 且未填写 `tlsSettings.alpn` 时，客户端只请求 ALPN `http/1.1`。

::: danger
**推荐换用 [XHTTP](/config/transports/xhttp.md)，以避免 WebSocket “ALPN 是 http/1.1” 等显著流量特征。** 使用 WebSocket 时，Acore 加载配置会输出弃用警告。
:::

::: tip
服务端默认使用连接的对端地址作为来源地址（启用 PROXY protocol 时为其中携带的地址）。配置 [`sockopt.trustedXForwardedFor`](/config/transport.md#sockoptobject) 后，请求带有其中列出的任一请求头时，采用 `X-Forwarded-For` 中的第一个地址覆写来源地址，优先级高于 PROXY protocol；未配置时忽略 `X-Forwarded-For` 并记录日志。
:::

## WebSocketObject

`WebSocketObject` 对应传输配置的 `wsSettings` 项。

```json
{
  "acceptProxyProtocol": false,
  "path": "/",
  "host": "example.com",
  "headers": {
    "key": "value"
  },
  "heartbeatPeriod": 10
}
```

> `acceptProxyProtocol`: true | false

仅用于 inbound，指示是否接收 PROXY protocol。

[PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt) 专用于传递请求的真实来源 IP 和端口，**若你不了解它，请先忽略该项**。

常见的反代软件（如 HAProxy、Nginx）都可以配置发送它，VLESS fallbacks xver 也可以发送它。

填写 `true` 时，最底层 TCP 连接建立后，请求方必须先发送 PROXY protocol v1 或 v2，否则连接会被关闭。该项与 `sockopt.acceptProxyProtocol` 任一为 `true` 即启用。

> `path`: string

WebSocket 所使用的 HTTP 协议路径，默认值为 `"/"`，不以 `/` 开头时自动补上。服务端要求路径完全一致，否则返回 404。

如果客户端路径中包含 `ed` 参数(如 `/mypath?ed=2560`)，将会启用 `Early Data` 以降低延迟：`ed` 参数会从实际请求路径中去掉，首包长度不超过该值时，首包数据经 base64url 编码后放在升级请求的 `Sec-WebSocket-Protocol` 头中发送；首包超过该值时不使用 Early Data。推荐值为 2560。该值过大时请求头可能超出服务端（请求头上限 8192 字节）或中间设备的限制，遇到兼容性问题时请调低。

启用 [AXPath](/config/transports/axpath.md) 时不使用 Early Data。

> `host`: string

WebSocket 的 HTTP 请求中所发送的 Host，默认值为空。

客户端发送的 Host 优先级为 `host` > `tlsSettings.serverName` > 出站地址。在 `headers` 中写 `Host` 已弃用：加载时会输出警告，`host` 为空时用它填充 `host`，并从 `headers` 中删除。

服务端填写后校验客户端请求的 Host 是否一致（不区分大小写，忽略端口），不一致时返回 404；留空则不校验。

> `headers`: map \{string: string\}

仅客户端，自定义 HTTP 头，一个键值对，每个键表示一个 HTTP 头的名称，对应的值是字符串。

默认值为空。

> `heartbeatPeriod`: int

单位秒，每隔该时长发送一个 Ping 帧保活连接。不指定或指定为 `0` 时不发送。

## Browser Dialer

使用浏览器处理 TLS，详见 [Browser Dialer](/config/features/browser_dialer.md)。启用 AXPath 时不经过浏览器。
