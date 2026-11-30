# Blackhole

Blackhole is an outbound data protocol that blocks all outbound data. When used in conjunction with [Routing Configuration](/en/config/routing.md), it can achieve the effect of blocking access to certain websites. `protocol` can be `"blackhole"` or `"block"`.

## OutboundConfigurationObject

```json
{
  "response": {
    "type": "none"
  }
}
```

> `response`: [ResponseObject](#responseobject) | \[ [ResponseObject](#responseobject) \]

Configures the response data of the Blackhole.

After receiving data to be forwarded, Blackhole will send the specified response data, then close the connection. The data to be forwarded will be discarded.
If this item is not specified, Blackhole will close the connection immediately.

As an array, it can select different responses by protocol; see [Protocol-selected response array](#protocol-selected-response-array).

### ResponseObject

```json
{
  "type": "none"
}
```

When a `response` object is written, it must specify one of `type`, `tcp`, `udp`, or `payload`, otherwise the configuration is rejected.

> `type`: "none" | "http" | "http-XXX" | "tls" | "tls-XX" | "icmp" | ...

Response type (case-insensitive):

- `"none"`: close the connection immediately.
- `"http"`: send back a simple HTTP 403 response, then close the connection.
- `"http-XXX"`: return a custom HTTP status code, e.g. `http-200` / `http-301` / `http-404`.
- `"tls"`: send a TLS Alert (fatal, `handshake_failure` by default).
- `"tls-XX"`: send the specified TLS Alert code, e.g. `tls-40` / `tls-70`.
- `"icmp"`: answer only ICMP Echo Request packets with Echo Reply; `icmp: "echo-request"` must also be set. `"icmp-echo-request"` (as well as `icmp-echo` and `echo-request`) is a shorthand that needs no separate selector. See [ICMP Echo Response](#icmp-echo-response).
- `"udp"`: a compatibility spelling meaning a UDP response; `udp` or `payload` must still be set to provide the payload, otherwise the configuration is rejected.

> `tcp`: string

The canonical way to write a TCP response. It takes the same values as the TCP-type values of `type` above, for example `{ "tcp": "tls-70" }`. When both `tcp` and `type` are set, `tcp` wins; `tcp` cannot be combined with `udp`/`payload`.

> `udp`: string

> `payload`: string

UDP response: writes a raw UDP payload before closing the link. Setting either one makes it a UDP response, with no `type` needed; the two cannot be set together.

- `payload`: a hexadecimal string, optionally prefixed with `0x`, with spaces and `:` allowed as separators, for example `"0x0102ff"`. It must have an even number of digits and must not be empty.
- `udp`: also accepts a hexadecimal payload, plus two aliases: `"quic-transport-close"` (or `transport-close`, `0x1c`) writes the single byte `0x1c`, and `"quic-application-close"` (or `application-close`, `0x1d`) writes the single byte `0x1d`.

::: warning
These two QUIC aliases only write the `CONNECTION_CLOSE` frame type byte. They are not a complete, protected QUIC packet, and browsers will not fall back to TCP because of them. To make HTTP/3 fall back quickly, reject UDP traffic at the packet-filter layer with ICMP destination/port unreachable.
:::

> `redirect_url`: string

Only for `http-301` and `http-302`: the redirect target written to the `Location` response header. `url` and `location` are compatibility aliases.

- `Location` is emitted only when status is `301/302` and URL is non-empty.
- URL containing CR/LF is ignored (header-injection safety).
- `type: "http"` always returns 403 and does not support a redirect URL.

> `icmp`: "echo-request"

The selector for ICMP responses. Currently only `echo-request` is supported (`echo` and `request` are also accepted). `icmp_type`, `icmpType`, `request`, `request_type`, and `requestType` are aliases of this field.

> `delay`: string

Delay of the ICMP Echo Reply, optional (zero by default). Uses Go duration syntax, for example `1s`, `1ms`, `500us`; negative values or non-zero numbers without a unit are rejected.

Common TLS Alert codes:

- `40`: handshake_failure
- `70`: protocol_version
- `80`: internal_error
- `112`: unrecognized_name
- `116`: certificate_required

`http-204` gets special handling: after replying 204, Blackhole keeps the connection open briefly, so later requests on the same connection also receive 204; it closes after about 300 milliseconds of idleness.

Examples:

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

### ICMP Echo Response

ICMP remains silently dropped by default. Only when the routed network is `icmp`, the selected outbound is this Blackhole, and the response below is explicitly enabled, do ICMPv4 type 8 and ICMPv6 type 128 receive type 0 and type 129 replies respectively (keeping the identifier, sequence number, and payload of the original request, with the checksum recomputed). Other ICMP messages are still silently discarded:

```json
{
  "response": {
    "type": "icmp",
    "icmp": "echo-request",
    "delay": "1ms"
  }
}
```

ICMP traffic entering routing comes from a [Tunnel inbound](/en/config/inbounds/tunnel.md) whose `network` includes `icmp`. The [TUN inbound](/en/config/inbounds/tun.md) answers Echo Requests locally and does not hand ICMP to routing.

### Protocol-selected response array

`response` may also be an array. Every item in array mode must explicitly set a unique `proto`; the legacy single-object form remains compatible and does not require it:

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

The runtime checks the sniffed application protocol first and then falls back to the `tcp`, `udp`, or `icmp` network. `http` covers both `http1` and `http2`, while an exact `http1`/`http2` entry wins. Application selectors require sniffing metadata. No match means a silent drop. Empty arrays, missing `proto`, invalid `proto` (after case folding it must start with a letter or digit, may only contain letters, digits, and `-_.+`, and is at most 64 characters long), and case-insensitive duplicate `proto` values are rejected.
