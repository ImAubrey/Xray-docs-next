# HTTPUpgrade

一个实现了类似于 WebSocket 进行 HTTP 1.1 升级请求和响应的协议，这使得它可以像 WebSocket 一样可以被CDN或者Nginx进行反代，但无需实现 WebSocket 协议的其他部分，所以具有更高的效率。
其设计不推荐单独使用，而是和TLS等安全协议一起工作。

`security` 可以是 `none` 或 `tls`。使用 TLS 且未填写 `tlsSettings.alpn` 时，客户端只请求 ALPN `http/1.1`。

::: danger
**推荐换用 [XHTTP](/config/transports/xhttp.md)，以避免 HTTPUpgrade “ALPN 是 http/1.1” 等显著流量特征。** 使用 HTTPUpgrade 时，Acore 加载配置会输出弃用警告。
:::

::: tip
服务端默认使用连接的对端地址作为来源地址。配置 [`sockopt.trustedXForwardedFor`](/config/transport.md#sockoptobject) 后，请求带有其中列出的任一请求头时，采用 `X-Forwarded-For` 中的第一个地址；未配置时忽略 `X-Forwarded-For` 并记录日志。
:::

## HttpUpgradeObject

`HttpUpgradeObject` 对应传输配置的 `httpupgradeSettings` 项。

```json
{
  "acceptProxyProtocol": false,
  "path": "/",
  "host": "example.com",
  "headers": {
    "key": "value"
  }
}
```

> `acceptProxyProtocol`: true | false

仅用于 inbound，指示是否接收 PROXY protocol。

[PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt) 专用于传递请求的真实来源 IP 和端口，**若你不了解它，请先忽略该项**。

常见的反代软件（如 HAProxy、Nginx）都可以配置发送它，VLESS fallbacks xver 也可以发送它。

填写 `true` 时，最底层 TCP 连接建立后，请求方必须先发送 PROXY protocol v1 或 v2，否则连接会被关闭。该项与 `sockopt.acceptProxyProtocol` 任一为 `true` 即启用。

> `path`: string

HTTPUpgrade 所使用的 HTTP 协议路径，默认值为 `"/"`，不以 `/` 开头时自动补上。服务端要求路径完全一致。

如果客户端路径中包含 `ed` 参数（如 `/mypath?ed=2560`），将会启用 `Early Data` 以降低延迟：`ed` 参数会从实际请求路径中去掉，客户端发出升级请求后不等待服务端的 101 响应，首包数据紧跟在请求之后发送。这里 `ed` 只要不为 `0` 即生效，具体数值不起作用。

启用 [AXPath](/config/transports/axpath.md) 时不使用 Early Data。

> `host`: string

HTTPUpgrade 的HTTP请求中所发送的host，默认值为空。

客户端发送的 Host 优先级为 `host` > `tlsSettings.serverName` > 出站地址。

服务端填写后校验客户端请求的 Host 是否一致（不区分大小写，忽略端口）；留空则不校验。

> `headers`: map \{string: string\}

仅客户端，自定义 HTTP 头，一个键值对，每个键表示一个 HTTP 头的名称，对应的值是字符串。不能包含 `Host`，否则配置报错；请使用 `host` 字段。

默认值为空。
