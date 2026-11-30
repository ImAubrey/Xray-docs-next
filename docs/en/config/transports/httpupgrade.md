# HTTPUpgrade

A protocol that implements HTTP 1.1 upgrade requests and responses similar to WebSocket. This allows it to be reverse-proxied by CDNs or Nginx just like WebSocket, but without the need to implement other parts of the WebSocket protocol, resulting in higher efficiency.
Its design is not recommended for standalone use; instead, it is intended to work with security protocols like TLS.

`security` can be `none` or `tls`. When TLS is used and `tlsSettings.alpn` is not set, the client requests only the ALPN `http/1.1`.

::: danger
**It is recommended to switch to [XHTTP](/en/config/transports/xhttp.md) to avoid significant traffic fingerprints such as HTTPUpgrade's "ALPN is http/1.1".** When HTTPUpgrade is used, Acore prints a deprecation warning while loading the configuration.
:::

::: tip
By default, the server uses the peer address of the connection as the source address. When [`sockopt.trustedXForwardedFor`](/en/config/transport.md#sockoptobject) is configured and a request carries one of the headers listed there, the first address in `X-Forwarded-For` is used; when it is not configured, `X-Forwarded-For` is ignored and logged.
:::

## HttpUpgradeObject

`HttpUpgradeObject` corresponds to the `httpupgradeSettings` item in transport configuration.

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

Only used for inbound; indicates whether to accept PROXY protocol.

[PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt) is dedicated to passing the real source IP and port of the request. **If you don't know what it is, please ignore this item for now.**

Common reverse proxy software (such as HAProxy, Nginx) can be configured to send it. VLESS fallbacks xver can also send it.

When set to `true`, after the underlying TCP connection is established, the requester must send PROXY protocol v1 or v2 first; otherwise, the connection will be closed. It is enabled when either this item or `sockopt.acceptProxyProtocol` is `true`.

> `path`: string

The HTTP path used by HTTPUpgrade. Default value is `"/"`; a leading `/` is added automatically if missing. The server requires an exact path match.

If the client path contains the `ed` parameter (e.g., `/mypath?ed=2560`), `Early Data` is enabled to reduce latency: the `ed` parameter is removed from the actual request path, and the client sends the first data right after the upgrade request without waiting for the server's 101 response. Any non-zero `ed` enables it; the exact value has no effect.

Early Data is not used when [AXPath](/en/config/transports/axpath.md) is enabled.

> `host`: string

The host sent in the HTTP request of HTTPUpgrade. Default value is empty.

Priority of the Host sent by the client: `host` > `tlsSettings.serverName` > outbound address.

When set on the server, the server checks that the Host of the client request matches (case-insensitive, port ignored); when empty, it is not checked.

> `headers`: map \{string: string\}

Client-only. Custom HTTP headers. A key-value pair, where each key represents the name of an HTTP header, and the corresponding value is a string. It must not contain `Host`, otherwise the configuration fails to load; use the `host` field instead.

Default value is empty.
