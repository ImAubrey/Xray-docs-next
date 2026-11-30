# WebSocket

Uses standard WebSocket to transport data.

WebSocket connections can be routed by other HTTP servers (such as Nginx) or by VLESS fallbacks path.

`security` can be `none` or `tls`. When TLS is used and `tlsSettings.alpn` is not set, the client requests only the ALPN `http/1.1`.

::: danger
**It is recommended to switch to [XHTTP](/en/config/transports/xhttp.md) to avoid significant traffic characteristics like WebSocket "ALPN is http/1.1".** When WebSocket is used, Acore prints a deprecation warning while loading the configuration.
:::

::: tip
By default, the server uses the peer address of the connection as the source address (or the address carried in the PROXY protocol header when PROXY protocol is enabled). When [`sockopt.trustedXForwardedFor`](/en/config/transport.md#sockoptobject) is configured and a request carries one of the headers listed there, the first address in `X-Forwarded-For` overwrites the source address, taking precedence over the PROXY protocol; when it is not configured, `X-Forwarded-For` is ignored and logged.
:::

## WebSocketObject

`WebSocketObject` corresponds to the `wsSettings` item in the transport configuration.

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

Only used for inbound, indicating whether to receive PROXY protocol.

[PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt) is specifically used to pass the real source IP and port of the request. **If you don't understand it, please ignore this item.**

Common reverse proxy software (such as HAProxy, Nginx) can be configured to send it, and VLESS fallbacks xver can also send it.

When set to `true`, after the underlying TCP connection is established, the requester must send PROXY protocol v1 or v2 first; otherwise, the connection will be closed. It is enabled when either this item or `sockopt.acceptProxyProtocol` is `true`.

> `path`: string

The HTTP protocol path used by WebSocket. The default value is `"/"`; a leading `/` is added automatically if missing. The server requires an exact path match and returns 404 otherwise.

If the client path contains the `ed` parameter (e.g., `/mypath?ed=2560`), `Early Data` is enabled to reduce latency: the `ed` parameter is removed from the actual request path, and when the first packet is no longer than this value, it is base64url-encoded and sent in the `Sec-WebSocket-Protocol` header of the upgrade request; a longer first packet does not use Early Data. The recommended value is 2560. If the value is too large, the request header may exceed the limit of the server (8192 bytes of request headers) or of middleboxes; lower it if you run into compatibility issues.

Early Data is not used when [AXPath](/en/config/transports/axpath.md) is enabled.

> `host`: string

The Host sent in the WebSocket HTTP request. Default value is empty.

Client priority for the Host it sends: `host` > `tlsSettings.serverName` > outbound address. Setting `Host` in `headers` is deprecated: a warning is printed at load time, and if `host` is empty it is filled from that header, which is then removed from `headers`.

When set on the server, the server checks that the Host of the client request matches (case-insensitive, port ignored) and returns 404 if it does not; when empty, it is not checked.

> `headers`: map \{string: string\}

Client only. Custom HTTP headers, key-value pairs. Each key represents the name of an HTTP header, and the corresponding value is a string.

Default is empty.

> `heartbeatPeriod`: int

In seconds. Sends a Ping frame at this interval to keep the connection alive. If not specified or set to `0`, no Ping frames are sent.

## Browser Dialer

Use a browser to handle TLS. See [Browser Dialer](/en/config/features/browser_dialer.md) for details. The browser is not used when AXPath is enabled.
