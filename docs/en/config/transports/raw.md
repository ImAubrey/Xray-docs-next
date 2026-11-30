# RAW

RAW is the former TCP transport (the old name was ambiguous). `"network": "raw"` and `"network": "tcp"` are aliases, as are `rawSettings` and `tcpSettings`; when both settings keys are present, `rawSettings` is used. RAW is used when `network` is omitted.

With RAW, the outbound writes the TCP and UDP data wrapped by the proxy protocol directly into a TCP connection, without going through another transport layer (such as [XHTTP](/en/config/transports/xhttp.md)). RAW can be combined with any proxy protocol, and `security` can be `none`, `tls`, or `reality`.

RAW can also carry [AXPath](/en/config/transports/axpath.md) subflows (`"axpath": true`).

## RawObject

`RawObject` corresponds to the `rawSettings` item in transport configuration.

```json
{
  "acceptProxyProtocol": false,
  "header": {
    "type": "none"
  }
}
```

> `acceptProxyProtocol`: true | false

Only used for inbound; indicates whether to accept PROXY protocol.

[PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt) is dedicated to passing the real source IP and port of the request. **If you don't know what it is, please ignore this item for now.**

Common reverse proxy software (such as HAProxy, Nginx) can be configured to send it. VLESS fallbacks xver can also send it.

When set to `true`, after the underlying TCP connection is established, the requester must send PROXY protocol v1 or v2 first; otherwise, the connection will be closed. It is enabled when either this item or `sockopt.acceptProxyProtocol` is `true`.

Default value is `false`.

> `header`: [NoneHeaderObject](#noneheaderobject) | [HttpHeaderobject](#httpheaderobject)

Packet header obfuscation settings. Default value is `NoneHeaderObject`.

::: tip
HTTP obfuscation cannot be traffic-split by other HTTP servers (like Nginx), but can be split by VLESS fallbacks path.
:::

### NoneHeaderObject

No obfuscation.

```json
{
  "type": "none"
}
```

> `type`: "none"

Specifies no obfuscation.

### HttpHeaderObject

HTTP obfuscation configuration must be configured on the corresponding inbound and outbound connections simultaneously, and the content must be consistent.

The outbound sends the headers in `request`, the inbound replies with the headers in `response`, and data is then transferred directly.

```json
{
  "type": "http",
  "request": {},
  "response": {}
}
```

> `type`: "http"

Specifies HTTP obfuscation.

> `request`: [HTTPRequestObject](#httprequestobject)

HTTP Request.

> `response`: [HTTPResponseObject](#httpresponseobject)

HTTP Response.

#### HTTPRequestObject

```json
{
  "version": "1.1",
  "method": "GET",
  "path": ["/"],
  "headers": {
    "Host": ["www.baidu.com", "www.bing.com"],
    "User-Agent": [
      "Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/53.0.2785.143 Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 10_0_2 like Mac OS X) AppleWebKit/601.1 (KHTML, like Gecko) CriOS/53.0.2785.109 Mobile/14A456 Safari/601.1.46"
    ],
    "Accept-Encoding": ["gzip, deflate"],
    "Connection": ["keep-alive"],
    "Pragma": "no-cache"
  }
}
```

> `version`: string

HTTP version. Default value is `"1.1"`.

> `method`: string

HTTP method. Default value is `"GET"`.

> `path`: \[ string \]

Path, an array of strings. Default value is `["/"]`. When there are multiple values, one is randomly selected for each request.

> `headers`: map{ string, \[ string \]}

HTTP headers. A key-value pair, where each key represents the name of an HTTP header, and the corresponding value is an array of strings (a single string is split on commas into multiple values).

All keys will be attached to every request, and one corresponding value will be randomly selected. See the example above for default values. Setting `headers` replaces the default request headers as a whole rather than merging with them.

#### HTTPResponseObject

```json
{
  "version": "1.1",
  "status": "200",
  "reason": "OK",
  "headers": {
    "Content-Type": ["application/octet-stream", "video/mpeg"],
    "Transfer-Encoding": ["chunked"],
    "Connection": ["keep-alive"],
    "Pragma": "no-cache",
    "Cache-Control": ["private", "no-cache"]
  }
}
```

> `version`: string

HTTP version. Default value is `"1.1"`.

> `status`: string

HTTP status code. Default value is `"200"`.

> `reason`: string

HTTP status reason phrase. Default value is `"OK"`.

> `headers`: map {string, \[ string \]}

HTTP headers. A key-value pair, where each key represents the name of an HTTP header, and the corresponding value is an array of strings.

All keys will be attached to every response, and one corresponding value will be randomly selected. See the example above for default values. Setting `headers` replaces the default response headers as a whole.
