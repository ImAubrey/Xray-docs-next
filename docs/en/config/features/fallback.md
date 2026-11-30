# Fallback

> **Fallback effectively prevents active probing and lets common ports be shared among multiple services.**

Fallback provides Acore's VLESS and Trojan inbounds with strong resistance against active probing, using a first-packet fallback mechanism: when a request is not a valid request of this protocol, the connection is handed over unchanged to another service, so from the outside this port simply looks like that service. The mechanism comes from upstream Xray-core, and Acore keeps the same configuration syntax.

Fallback can also split different types of traffic by SNI, ALPN and `path`, allowing a single port to be shared by multiple services.

Currently, you can use the fallback feature by configuring `fallbacks` when using VLESS or Trojan protocols, allowing for very rich configuration combinations.

## Fallbacks Configuration

```json
  "fallbacks": [
    {
      "dest": 80
    }
  ]
```

> `fallbacks`: \[ [FallbackObject](#fallbackobject) \]

An array containing a series of powerful fallback distribution configurations.

### FallbackObject

```json
{
  "name": "",
  "alpn": "",
  "path": "",
  "dest": 80,
  "xver": 0
}
```

**`fallbacks` is an array; this is the configuration description for one of its child elements.**

The `fallbacks` item is optional and can only be used with the RAW transport combined with TLS or REALITY. When VLESS sets `decryption` (VLESS Encryption, not `"none"`), `fallbacks` cannot be used; doing so is a configuration error.

- The `alpn` of the inbound TLS is the list of options offered to the client during the handshake, default `["h2", "http/1.1"]`. If the fallback target only supports HTTP/1.1, set [Inbound TLS](../transport.md#tlsobject) to `"alpn":["http/1.1"]`.

Usually, you need to first set a default fallback with both `alpn` and `path` omitted or empty, and then configure other traffic splitting as needed.

VLESS forwards traffic to the address specified by `dest` if, after TLS decryption, the first packet length is < 18, the protocol version is invalid, or authentication fails; for Trojan, it is traffic whose first packet length is < 58, whose format does not match, or whose password does not match.

For other transport combinations, the `fallbacks` item or all child elements must be deleted. In this case, Fallback will not be enabled. VLESS will wait to read the required length, and if the protocol version is invalid or authentication fails, it will directly disconnect.

> `name`: string

Attempts to match the SNI (Server Name Indication) of TLS (or REALITY). Empty means any. Default is `""`. The SNI is lowercased before matching, so write `name` in lowercase; when there is no exact match, the longest `name` contained in the SNI is chosen (for example, a `name` of `example.com` matches `www.example.com`).

> `alpn`: string

Attempts to match the TLS ALPN negotiation result. Empty means any. Default is `""`.

VLESS only attempts to read the TLS ALPN negotiation result when necessary. If successful, it outputs `realAlpn =` to the info log.
Usage: Solves the issue where Nginx's h2c service cannot be compatible with http/1.1 simultaneously. Nginx would require two `listen` lines, for 1.1 and h2c respectively.
Note: When `fallbacks` `alpn` contains `"h2"`, [Inbound TLS](../transport.md#tlsobject) needs to set `"alpn":["h2","http/1.1"]` to support h2 access.

::: tip
The `alpn` set in Fallback matches the _actually negotiated_ ALPN, whereas the `alpn` set in Inbound TLS is the list of _optional_ ALPNs during the handshake. The meanings are different.
:::

> `path`: string

Attempts to match the HTTP PATH of the first packet. Empty means any. Default is empty. If non-empty, it must start with `/`, otherwise it is a configuration error. h2c is not supported.

Smart: VLESS only attempts to peek at the PATH when necessary (looking only at the first 64 bytes of the first packet; uses the fastest algorithm and does not fully parse HTTP). If successful, it outputs the INFO log `realPath =`.
Usage: Offloading WebSocket traffic or HTTP camouflage traffic from other inbounds. It performs pure traffic forwarding without extra processing. Theoretical performance is stronger than Nginx.

Note: **The inbound where fallbacks is located must itself be RAW + TLS (or REALITY)**. This is used for offloading to other WS inbounds; the offloaded inbound does not need to configure TLS.

> `dest`: string | number

Decides the destination of the TCP traffic after TLS decryption. Currently supports two types of addresses: (This item is mandatory, otherwise it will not start)

1. TCP, formatted as `"addr:port"`, where `addr` supports IPv4, domain name, and IPv6. If a domain name is filled, a TCP connection will be initiated directly (resolved by the system, without going through the built-in DNS).
2. Unix domain socket, formatted as an absolute path, like `"/dev/shm/domain.socket"`. Can handle [abstract](https://www.man7.org/linux/man-pages/man7/unix.7.html) by adding `@` at the beginning, or `@@` for abstract with padding.

If only `port` is filled, it can be a number or a string, like `80` or `"80"`. It usually points to a cleartext http service (`addr` will be filled as `"localhost"`).

Note: `localhost` may resolve to `::1` rather than `127.0.0.1`. If the fallback target only listens on `127.0.0.1`, or only allows connections from `127.0.0.1` (including source restrictions with PROXY protocol), write `dest` as a full address such as `"127.0.0.1:80"`.

> `type`: string

Optional. The network type of `dest`, given as a Go network name (such as `tcp` or `unix`). When empty it is inferred from `dest`: `unix` if it starts with `/` or `@`, otherwise `tcp`. Usually there is no need to set it.

> `xver`: number

Sends [PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt), specifically used to pass the real source IP and port. Fill 1 or 2. Default is 0, meaning it is not sent. It is recommended to fill 1 if needed. Only 0, 1 and 2 are allowed; any other value is a configuration error.

Currently, filling 1 or 2 functions identically, only the structure differs (the former is printable, the latter is binary). Acore's RAW, WebSocket and HTTPUpgrade inbounds can receive PROXY protocol with the `acceptProxyProtocol` in their own settings; other TCP-based inbound transports can use [`sockopt.acceptProxyProtocol`](../transport.md#sockoptobject).

::: warning
If you are [configuring Nginx to accept PROXY protocol](https://docs.nginx.com/nginx/admin-guide/load-balancer/using-proxy-protocol/#configuring-nginx-to-accept-the-proxy-protocol), besides setting `proxy_protocol`, you also need to set `set_real_ip_from`, otherwise issues may occur.
:::

### Supplementary Explanation

- It will match the most precise child element, regardless of the order of child elements. If several child elements with identical `name`, `alpn` and `path` are configured, the last one will prevail.
- Fallback offloading is forwarding at the decrypted TCP layer, not the HTTP layer. It only checks the first packet's PATH when necessary.
- When connecting to the fallback target fails, it is retried a few times; if it still fails, the connection is closed.
- You can view more tips and insights on using Fallbacks here:
  - [Analysis of Fallbacks Features](../../document/level-1/fallbacks-lv1)
