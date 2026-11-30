# Hysteria

The Hysteria transport is Acore's implementation of the QUIC layer underneath Hysteria 2: an HTTP/3-based authentication handshake, Brutal congestion control, UDP port hopping, Salamander obfuscation, and a masquerade site. In Acore, the Hysteria proxy protocol and the underlying transport are separate: the client usually pairs it with the [Hysteria outbound](/en/config/outbounds/hysteria.md), and the server with the [`hysteria` inbound](/en/config/inbounds/hysteria.md).

The `network` value is `hysteria` (aliases `hysteria2`, `hy2`), and the settings item is `hysteriaSettings`. `security` must be `tls`, otherwise no connection can be established. The client always requests the ALPN `h3`; when the server does not set `tlsSettings.alpn`, its TLS offers only `h2` and `http/1.1` by default and the handshake fails, so set `"alpn": ["h3"]` on the server.

How the server authenticates:

- With a `hysteria` inbound that has `clients` configured, users are matched by the client's `auth`, and `hysteriaSettings.auth` has no effect.
- Otherwise `hysteriaSettings.auth` is used. Other inbound protocols (such as VLESS) that use the Hysteria transport must set `auth`.

Only traffic between a `hysteria` inbound and outbound carries UDP over QUIC datagrams; other proxy protocols use QUIC streams only.

## HysteriaObject

`HysteriaObject` corresponds to the `hysteriaSettings` item in the transport configuration.

```json
{
  "version": 2,
  "auth": "password",
  "congestion": "",
  "up": "0",
  "down": "0",
  "udphop": {
    "port": "20000-30000",
    "interval": "25-35"
  },
  "obfs": "salamander",
  "obfsPassword": "obfs-password",
  "initStreamReceiveWindow": 8388608,
  "maxStreamReceiveWindow": 8388608,
  "initConnectionReceiveWindow": 20971520,
  "maxConnectionReceiveWindow": 20971520,
  "maxIdleTimeout": 30,
  "keepAlivePeriod": 0,
  "disablePathMTUDiscovery": false,
  "maxIncomingStreams": 1024,
  "udpIdleTimeout": 60,
  "masquerade": {
    "type": "proxy",
    "url": "https://www.example.com",
    "rewriteHost": true
  }
}
```

> `version`: number

Hysteria version. Must be `2`, otherwise the configuration fails to load.

> `auth`: string

Hysteria authentication password. The client sends it during the handshake; see above for how the server uses it.

> `congestion`: "" | "brutal" | "force-brutal" | "bbr" | "reno"

Client only. Congestion control for the client's sending (upload) direction:

- Omitted or `"brutal"`: send at a Brutal rate taken from `up`; if the server advertises a smaller receive limit (the server's `down`), the server's value is used. When `up` is `0`, BBR is used instead.
- `"force-brutal"`: always use Brutal at the `up` rate, ignoring the server's limit. `up` must be set, otherwise the configuration fails to load.
- `"bbr"`: always use BBR.
- `"reno"`: use the default congestion control of quic-go. Any other unrecognized value is treated as `"reno"`.

> `up`: string

> `down`: string

Bandwidth. Default value is `"0"` (unlimited). Must be written as a string.

The format is a number with an optional unit. Decimals are allowed, it is case-insensitive, and a space between the number and the unit is optional, for example `"100 mbps"`, `"20mb"`, `"1g"`, `"500000"`. The units `b`/`bps`, `k`/`kb`/`kbps`, `m`/`mb`/`mbps`, `g`/`gb`/`gbps`, and `t`/`tb`/`tbps` are all bits per second (with a multiplier of 1024); without a unit the value is in bps. A non-zero value must not be below 512 kbps (65536 bytes per second), otherwise the configuration fails to load.

The two ends interpret them differently. Note that the server's upload is the client's download:

- Client `up`: its own upload rate, used for the Brutal sending described above. Client `down`: its receive rate, announced to the server during the handshake.
- Server `up`: the cap on the server's sending (client download) rate. When the client announces a receive rate, the server sends with Brutal at the smaller of the two (or at the client's value directly when the server's `up` is `0`); when both are `0`, BBR is used.
- Server `down`: the receive limit announced to the client during the handshake, which caps the client's Brutal rate; `0` means no limit.

> `udphop`: \{"port": string, "interval": number | string\}

Client only. UDP port hopping configuration.

`port` is the port range for hopping. It can be a single port, such as `"1234"` (a number also works); or a range, such as `"1145-1919"` for ports 1145 to 1919, 775 ports in total; commas separate segments, such as `"11,13,15-17"` for ports 11, 13, 15, 16, and 17. The client picks a random initial port from it (replacing the outbound's port) and then periodically switches to another one. If `port` cannot be parsed, port hopping is not enabled.

`interval` is the hopping interval in seconds. It can be an integer or a `"min-max"` range (a random value in the range is used each time), and must not be less than `5`. When port hopping is enabled, an explicit `interval` greater than 0 must be set: in the current version, omitting `interval` (or a minimum of `0`) produces a miscalculated default interval and the client crashes on its first dial.

The server does not process `udphop`; use other means (such as firewall port forwarding) to send the whole port range to the inbound port.

> `obfs`: "" | "salamander"

Salamander obfuscation. When enabled, every UDP packet is obfuscated; both ends must enable it and use the same `obfsPassword`. Any other value makes the configuration fail to load.

> `obfsPassword`: string

Salamander obfuscation password, at least 4 bytes. A password that is too short does not fail the configuration load, but the inbound fails to start and the outbound fails to connect.

> `initStreamReceiveWindow`: number

> `maxStreamReceiveWindow`: number

> `initConnectionReceiveWindow`: number

> `maxConnectionReceiveWindow`: number

These four are specific QUIC window parameters. **Unless you fully understand what you are doing, it is not recommended to modify these values.** The defaults are `8388608`, `8388608`, `20971520`, and `20971520` respectively, and a value that is set must not be less than `16384`. If you must modify them, it is recommended to keep the ratio of the stream receive window to the connection receive window at 2:5.

> `maxIdleTimeout`: number

Maximum idle timeout (seconds). The connection is closed if nothing is received from the peer for this duration. Range: 4~120 seconds. Default: 30 seconds.

> `keepAlivePeriod`: number

Client only. QUIC KeepAlive interval (seconds). Range: 2~60 seconds. Default is `0`, which means no keepalives are sent.

> `disablePathMTUDiscovery`: true | false

Whether to disable Path MTU Discovery. Default value is `false`.

> `maxIncomingStreams`: number

Server only. The number of streams the peer may open concurrently on each QUIC connection. Must not be less than `8`. Default is `1024`.

> `udpIdleTimeout`: number

Server only. Idle timeout of UDP sessions (seconds). Range: 2~600 seconds. Default is `60`.

> `masquerade`: [MasqueradeObject](#masqueradeobject)

Server only. HTTP/3 requests that fail authentication (for example, visits from browsers or probes) are handled by the masquerade site.

### MasqueradeObject

```json
{
  "type": "string",
  "dir": "",
  "url": "",
  "rewriteHost": false,
  "insecure": false,
  "content": "hello",
  "headers": {
    "content-type": "text/plain"
  },
  "statusCode": 200
}
```

> `type`: "" | "404" | "file" | "proxy" | "string"

- Omitted or `"404"`: return 404.
- `"file"`: serve static files with `dir` as the root directory.
- `"proxy"`: reverse-proxy to `url`.
- `"string"`: return `content`, `headers`, and `statusCode`.

Any other value makes the inbound fail to start.

> `dir`: string

Root directory for the `file` type.

> `url`: string

Upstream address for the `proxy` type. Returns 502 when the upstream fails.

> `rewriteHost`: true | false

Used by the `proxy` type. When `true`, the request's Host is changed to the host name of the upstream address; when `false`, the original Host is kept.

> `insecure`: true | false

Used by the `proxy` type. When `true`, the upstream's TLS certificate is not verified.

> `content`: string

Response body returned by the `string` type.

> `headers`: map \{string: string\}

Response headers returned by the `string` type.

> `statusCode`: number

Status code returned by the `string` type. Default is `200`.

## Compatibility with Xray 26 Style Configuration

Acore's configuration does not have the `finalmask` and `quicParams` of newer upstream Xray-core versions; writing them directly has no effect. When the environment variable `ACORE_XRAY26_COMPAT=1` is set, Xray 26 style `finalmask.quicParams` in outbounds (`congestion`, `brutalUp`, `brutalDown`, `udpHop`, QUIC windows and timeouts, and so on) and `salamander` in `finalmask.udp` are rewritten into the `hysteriaSettings` fields above; items that cannot be expressed produce an error or a warning. The adapter only recognizes `"network": "hysteria"`; with the aliases `hysteria2` or `hy2`, these two items are an error. In the current code, the rewrite only applies at entry points that hand the JSON to the core as a byte stream (embedded calls, the mobile binding and runtime subscription refreshes); loading files with `acore run -c` / `-confdir` does not rewrite them (this may be a bug in the code and has been reported separately). See [Environment Variables](/en/config/features/env.md#xray-26-config-compatibility).
