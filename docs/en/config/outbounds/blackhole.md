# Blackhole

Blackhole is an outbound data protocol that blocks all outbound data. When used in conjunction with [Routing Configuration](../routing.md), it can achieve the effect of blocking access to certain websites.

## OutboundConfigurationObject

```json
{
  "response": {
    "type": "none"
  }
}
```

> `response`: [ResponseObject](#responseobject)

Configures the response data of the Blackhole.

After receiving data to be forwarded, Blackhole will send the specified response data, then close the connection. The data to be forwarded will be discarded.
If this item is not specified, Blackhole will close the connection immediately.

### ResponseObject

```json
{
  "type": "none"
}
```

> `type`: "http" | "none"

When `type` is `"none"` (default value), Blackhole will close the connection immediately.

When `type` is `"http"`, Blackhole will send back a simple HTTP 403 response packet, then close the connection.

### Extended Types (Local)

This local version supports more response types:

- `http-XXX`: return custom HTTP status code, e.g. `http-200` / `http-301` / `http-404`
- `tls`: send TLS Alert (default `handshake_failure`)
- `tls-XX`: send specified TLS Alert code, e.g. `tls-40` / `tls-70`

When `type` is `http-301` or `http-302`, you can attach redirect URL (written to `Location` header):

- `redirect_url`: preferred
- `url`: alias
- `location`: alias

Notes:

- `Location` is emitted only when status is `301/302` and URL is non-empty.
- URL containing CR/LF is ignored (header-injection safety).

Example:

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
    "type": "tls-70"
  }
}
```
