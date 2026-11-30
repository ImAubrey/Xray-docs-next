# XHTTP

XHTTP (formerly SplitHTTP) carries proxy data in ordinary HTTP requests and responses: the downlink is one long-running response body, and the uplink is either split into multiple POSTs or carried in one streaming POST, depending on the mode. It can run over HTTP/1.1, HTTP/2, and HTTP/3, can pass through CDNs and reverse proxies such as Nginx and Caddy, and can send the uplink and downlink over different routes (`downloadSettings`).

XHTTP was designed by upstream XTLS/Xray-core; see the upstream discussion [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113) for the design rationale. Acore's XHTTP is wire-compatible with upstream Xray-core; this page describes the fields and behavior as implemented in Acore.

The `network` value is `xhttp` (alias `splithttp`), and the settings item is `xhttpSettings` (alias `splithttpSettings`; when both are present, `xhttpSettings` is used).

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

`security` can be `none`, `tls`, or `reality`.

## Modes

> `mode`: "auto" | "packet-up" | "stream-up" | "stream-one"

| Mode | Uplink | Downlink |
| --- | --- | --- |
| `packet-up` | Multiple POSTs to `<path>/<session ID>/<sequence number>`; each POST packs a batch of pending data, and the server reorders them by sequence number | Streaming response of GET `<path>/<session ID>` |
| `stream-up` | One long-running streaming POST to `<path>/<session ID>` | Streaming response of GET `<path>/<session ID>` |
| `stream-one` | Request body of a single POST to `<path>` | Response body of the same POST |

- `packet-up` only needs ordinary requests and streaming responses, so it places the fewest demands on middleboxes.
- `stream-up` and `stream-one` need streaming request bodies to be supported along the whole path, which usually means HTTP/2 or HTTP/3.
- `stream-one` cannot be used together with `downloadSettings`.

`auto` is the default:

- Client: chooses `stream-one` with REALITY (or `stream-up` if `downloadSettings` is also configured), and `packet-up` otherwise.
- Server: accepts all modes. When the server is set to a specific mode, uplink requests of other modes get 400; `stream-up` additionally accepts `stream-one`.

## HTTP Versions

The client chooses the HTTP version based on the security layer:

- REALITY: HTTP/2.
- No security layer: HTTP/1.1 (plaintext, usually for connecting to a reverse proxy on the same host or the internal network).
- TLS: HTTP/1.1 when `tlsSettings.alpn` is exactly `["http/1.1"]`; HTTP/3 (over QUIC, using UDP) when it is exactly `["h3"]`; HTTP/2 in all other cases (including when `alpn` is omitted).

Server:

- When `tlsSettings.alpn` is exactly `["h3"]`, it listens for HTTP/3 on UDP only.
- Otherwise it listens on TCP (or a Unix domain socket): with TLS it serves HTTP/1.1 and HTTP/2, and without TLS it serves plaintext HTTP/1.1 and h2c, which makes it easy to put behind a reverse proxy.

With HTTP/1.1, the downlink GET and the streaming POST each use a dedicated connection (no keep-alive); the uplink POSTs of `packet-up` reuse connections from the client's own connection pool.

## XHTTPObject

`XHTTPObject` corresponds to the `xhttpSettings` item in the transport configuration. Range fields accept an integer or a `"min-max"` string; when a range is given, a random value in the range is used.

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

The Host sent by the client (`:authority` in HTTP/2 and HTTP/3). Priority: `host` > `tlsSettings.serverName` or `realitySettings.serverName` > outbound address.

When set on the server, the server checks the Host of each request (case-insensitive, port ignored) and returns 404 if it does not match; when empty, it is not checked.

> `path`: string

Request path. Default is `/`. The path is normalized to start and end with `/` (`/yourpath` becomes `/yourpath/`), and the session ID and sequence number are appended after it. The server matches by prefix and returns 404 when the prefix does not match.

The client `path` may include a query string (such as `/yourpath?key=value`), which is appended to every request.

> `mode`: string

See [Modes](#modes). An unsupported value makes the configuration fail to load.

> `headers`: map \{string: string\}

Client only. Custom HTTP request headers. Must not contain `Host`, otherwise the configuration fails to load; use the `host` field instead.

> `xPaddingBytes`: int | string

Padding length range. Default is `"100-1000"`.

The client carries an `x_padding` parameter of random length in the `Referer` header of every request; the server puts padding of random length in the `X-Padding` response header and checks that the request's padding length falls within its own range, returning 400 if it does not. The server's range must therefore cover the client's range.

Padding cannot be disabled: when set, both the lower and upper bounds of the range must be greater than 0, otherwise the configuration fails to load.

> `noGRPCHeader`: true | false

Client only. POSTs in `stream-up` and `stream-one` carry `Content-Type: application/grpc` by default; set to `true` to not send this header. Default is `false`.

> `noSSEHeader`: true | false

Server only. Downlink responses carry `Content-Type: text/event-stream` by default; set to `true` to not send this header. Regardless of this setting, downlink responses always carry `X-Accel-Buffering: no` and `Cache-Control: no-store` to tell intermediate proxies and CDNs not to buffer or cache them. Default is `false`.

> `scMaxEachPostBytes`: int | string

Maximum size in bytes of a single POST in `packet-up` mode. Default is `1000000`.

The client picks a random limit within the range for each proxy connection. The lower bound of the client's range must be greater than `8192`: this is not checked when the configuration is loaded, and a value that is too small makes the client crash when it establishes a `packet-up` connection. The server rejects POSTs larger than the upper bound of its range (with 413), so the server's value should be no smaller than the client's.

> `scMinPostsIntervalMs`: int | string

Client only, `packet-up` mode. Minimum interval (milliseconds) between two consecutive POSTs. Default is `30`.

> `scMaxBufferedPosts`: int

Server only, `packet-up` mode. Maximum number of out-of-order POSTs buffered per session. Default is `30`. When exceeded, the session fails and is closed.

> `scStreamUpServerSecs`: int | string

Server only, `stream-up` mode. The server writes a chunk of padding into the response of the uplink POST every random number of seconds within this range, so that middleboxes do not drop the uplink request for lack of response data. Default is `"20-80"`; a negative value (such as `-1`) disables it. It only applies to requests that carry padding in `Referer`.

> `xmux`: [XmuxObject](#xmuxobject)

Client only. Controls how proxy connections reuse the underlying HTTP connections.

> `downloadSettings`: [StreamSettingsObject](/en/config/transport.md#streamsettingsobject)

Client only. Makes the downlink requests use a different set of transport settings, for example through another CDN, another address, or another security layer.

It is a complete `streamSettings`: `address` and `port` are required, and `network` must be `xhttp`. Its `xhttpSettings` (`host`, `path`, `xmux`, and so on) take effect on their own and do not inherit the uplink settings, and its `path` must match the server; the downlink is always a GET, so its `mode` has no effect. The uplink and downlink are tied together by the same session ID, so both sets of requests must ultimately reach the same Acore inbound. It cannot be used in `stream-one` mode.

When the uplink's `sockopt.penetrate` is `true`, the downlink reuses the uplink's `sockopt`.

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

An XHTTPObject. When set, `host`, `path`, and `mode` are taken from the outer object (these three are ignored inside `extra`), and every other field is read from `extra`: the outer object's other fields are ignored even if `extra` does not set them. This is useful for packaging and sharing advanced parameters as a whole.

### XmuxObject

When `xmux` is omitted, written as `{}`, or all of its sub-items are `0`, the defaults are used: `maxConnections` is `6`, `hMaxRequestTimes` is `"600-900"`, and `hMaxReusableSecs` is `"1800-3000"`. As soon as any sub-item is non-zero, the defaults no longer apply, and every sub-item that is not set is `0`, meaning no limit.

> `maxConcurrency`: int | string

Maximum number of proxy connections carried on one underlying connection at the same time; once reached, a new underlying connection is created. `0` means no limit.

> `maxConnections`: int | string

Maximum number of underlying connections. Until the limit is reached, every new proxy connection creates a new underlying connection; after that, existing connections are reused at random. `0` means no limit. Cannot be set together with `maxConcurrency`, otherwise the configuration fails to load.

> `cMaxReuseTimes`: int | string

Maximum number of proxy connections an underlying connection can be assigned to; after that, it is not assigned new proxy connections. `0` means no limit.

> `hMaxRequestTimes`: int | string

Maximum number of HTTP requests sent on one underlying connection (every POST of `packet-up` counts); once reached, it is no longer assigned. `0` means no limit.

> `hMaxReusableSecs`: int | string

How long (seconds) after creation an underlying connection can still be assigned; after that, it is no longer assigned. `0` means no limit.

Once any of the conditions above is triggered, the underlying connection is no longer assigned to new proxy connections (subsequent POSTs of `packet-up` also switch to other underlying connections); requests already in progress on it continue, and it is closed when they have all finished.

> `hKeepAlivePeriod`: int

Keepalive interval (seconds) for HTTP/2 and HTTP/3 connections. `0` uses the default (45 seconds for HTTP/2, 10 seconds for HTTP/3), and a negative value disables keepalive.

## Other Behavior

- After receiving the first request of a session, the server waits at most 30 seconds for the downlink GET to arrive, and drops the session on timeout.
- Source address: by default, the server uses the peer address of the connection. Behind a reverse proxy or CDN, you can configure [`sockopt.trustedXForwardedFor`](/en/config/transport.md#sockoptobject) with a list of request header names; when a request carries any of them, the first address in `X-Forwarded-For` is used. When it is not configured, `X-Forwarded-For` is ignored and logged.
- To accept PROXY protocol, set `acceptProxyProtocol` in the inbound's `sockopt`.
- When the [Browser Dialer](/en/config/features/browser_dialer.md) is configured, the client's XHTTP requests are sent by the browser; with REALITY, the browser is not used.
- XHTTP cannot carry [AXPath](/en/config/transports/axpath.md) subflows.
