# Hysteria

The server-side implementation of the Hysteria 2 protocol. `protocol` can be `"hysteria"`, `"hysteria2"`, or `"hy2"`; all three are equivalent.

As with the [Hysteria outbound](/en/config/outbounds/hysteria.md), Acore splits Hysteria into two parts: the inbound `settings` only handle users, while the QUIC transport, bandwidth, obfuscation, masquerading, and so on are configured in the underlying transport's [hysteriaSettings](/en/config/transports/hysteria.md). This inbound must therefore also set `streamSettings.network` to `"hysteria"` and use TLS.

::: danger
Acore does not check this at startup: if `streamSettings.network` is not `"hysteria"` (for example, when `streamSettings` is omitted and the default RAW is used), the configuration still loads, but user authentication only takes place inside the Hysteria transport. In that case the inbound performs no authentication at all, and anyone who connects can use it as a proxy.
:::

## Example

```json
{
  "inbounds": [
    {
      "tag": "hy2-in",
      "listen": "0.0.0.0",
      "port": 443,
      "protocol": "hysteria",
      "settings": {
        "version": 2,
        "clients": [
          {
            "auth": "5783a3e7-e373-51cd-8642-c83782b807c5",
            "level": 0,
            "email": "alice"
          }
        ]
      },
      "streamSettings": {
        "network": "hysteria",
        "security": "tls",
        "tlsSettings": {
          "alpn": ["h3"],
          "certificates": [
            {
              "certificateFile": "/home/<user>/acore_cert/acore.crt",
              "keyFile": "/home/<user>/acore_cert/acore.key"
            }
          ]
        },
        "hysteriaSettings": {
          "version": 2
        }
      }
    }
  ]
}
```

Hysteria is based on QUIC, so it actually listens on a UDP port. `listen` must be an IP address (or omitted); it cannot be a domain name or a Unix domain socket. Since v2026.11.25 it can also be an array of IPs or an interface name; see [Inbounds](/en/config/inbound.md).

Set `tlsSettings.alpn` on the server to `["h3"]`: Hysteria clients only offer `h3`, while the server's TLS ALPN defaults to `h2` and `http/1.1` when not set. With no overlap between the two, the handshake fails.

## InboundConfigurationObject

```json
{
  "version": 2,
  "clients": [
    {
      "auth": "password",
      "level": 0,
      "email": "alice"
    }
  ]
}
```

> `version`: number

The Hysteria version; set it to `2`. The inbound `settings` do not validate this value; `hysteriaSettings.version` must be `2`.

> `clients`: \[ [ClientObject](#clientobject) \]

The list of users. When `clients` is not empty, clients are authenticated by each user's `auth` (and `hysteriaSettings.auth` is ignored); when it is empty, `hysteriaSettings.auth` is used as the single shared password instead. If neither is configured, the inbound still starts, but no client can pass authentication.

### ClientObject

> `auth`: string

The authentication password of this user. The client puts the same value in its `hysteriaSettings.auth`.

If `auth` is a valid UUID, its 7th and 8th bytes are used as the data for the routing condition [`vlessRoute`](/en/config/routing.md#ruleobject), in the same way as VLESS.

> `level`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level. Default is 0.

> `email`: string

The user identifier, used by the `user` condition of routing rules, logs, and statistics. It must be unique within the inbound, otherwise startup fails. The Hysteria inbound currently does not support the `userTag` field (it is ignored if written) and does not generate a default identifier; a user without `email` has no user identifier.

## Server-side hysteriaSettings

The following [hysteriaSettings](/en/config/transports/hysteria.md) fields have a specific meaning on the server:

- `auth`: the shared password used when `clients` is empty.
- `up` / `down`: the server's send limit and the maximum receive rate it is willing to accept. The smaller of the receive rate requested by the client and the server's `up` is used as the Brutal rate for the server's send direction; when both are 0, BBR is used. When `down` is 0, the server declares no limit (`auto`) to the client.
- `obfs` / `obfsPassword`: Salamander obfuscation. `obfs` can only be `"salamander"`, and both ends must match.
- `masquerade`: HTTP/3 requests that fail authentication are handed to the masquerade handler. `type` is `""` or `"404"` (the default, returns 404), `"file"` (`dir` specifies a static directory), `"proxy"` (reverse-proxies to `url`, with optional `rewriteHost` and `insecure`), or `"string"` (returns `content`, with optional `headers` and `statusCode`); any other value causes a startup error.
- `udpIdleTimeout`: idle timeout of UDP sessions in seconds, range 2-600, default 60.
- `maxIncomingStreams`: the maximum number of concurrent streams allowed per connection, at least 8, default 1024.
