# Freedom (fragment, noises)

Freedom is an outbound protocol used to send (normal) TCP or UDP data to any network. `protocol` can be `"freedom"` or `"direct"`.

## OutboundConfigurationObject

```json
{
  "domainStrategy": "AsIs",
  "redirect": "127.0.0.1:3366",
  "userLevel": 0,
  "testpre": 3,
  "preConKeep": "25s",
  "fragment": {
    "packets": "tlshello",
    "length": "100-200",
    "interval": "10-20", // Unit: ms
    "maxSplit": "2-4"
  },
  "noises": [
    {
      "type": "base64",
      "packet": "7nQBAAABAAAAAAAABnQtcmluZwZtc2VkZ2UDbmV0AAABAAE=",
      "delay": "10-16",
      "applyTo": "ip"
    }
  ],
  "proxyProtocol": 0
}
```

> `domainStrategy`: "AsIs"<br>
> "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4"<br>
> "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

Default value `"AsIs"`. Values are case-insensitive; an unknown value causes a startup error.

The meanings of all parameters are roughly equivalent to `domainStrategy` in [sockopt](/en/config/transport.md#sockoptobject): `UseIP*` resolves the destination domain with the built-in DNS and still connects by domain name if resolution fails; `ForceIP*` drops the connection if resolution fails; values naming two address families (such as `UseIPv6v4`) try the first family and fall back to the second when there is no result.

Acore also accepts a set of equivalent new names:

| New name | Equivalent to |
| --- | --- |
| `resolve` | `UseIP` |
| `resolve-prefer4` / `resolve-prefer6` | `UseIPv4v6` / `UseIPv6v4` |
| `resolve-only4` / `resolve-only6` | `UseIPv4` / `UseIPv6` |
| `resolve-strict` | `ForceIP` |
| `resolve-prefer4-strict` / `resolve-prefer6-strict` | `ForceIPv4v6` / `ForceIPv6v4` |
| `resolve-only4-strict` / `resolve-only6-strict` | `ForceIPv4` / `ForceIPv6` |

Only using `"AsIs"` here allows passing the domain name to the subsequent `sockopt` module. If set to non-`"AsIs"` here, causing the domain to be resolved to a specific IP, the subsequent `sockopt.domainStrategy` no longer takes effect. (There is no negative impact if these two settings are not adjusted.)

::: tip AsIs and TCP concurrent dialing
The outbound `tcpConcurrent` option is enabled by default in Acore (see [OutboundObject](/en/config/outbound.md#outboundobject)). In that case, even when `domainStrategy` is `AsIs`, Freedom first resolves a domain destination with the built-in DNS (still connecting by domain name if resolution fails), then dials the resulting IPs concurrently and keeps the fastest successful connection; the same applies when a source address is selected with `sendThrough` and similar options. If you want `AsIs` to pass the domain name unchanged to the system resolver, set `"tcpConcurrent": false` on this outbound. The concurrent dialing timeout is controlled by `tcpConcurrentTimeout` (milliseconds, default `250`).
:::

When Freedom sends UDP packet by packet and a packet's destination is a domain name, `domainStrategy` in sockopt is not used: if a non-AsIs `domainStrategy`/`targetStrategy` is set, the domain is resolved with the built-in DNS according to that strategy (with `ForceIP*`, the packet is dropped if resolution fails); otherwise it is resolved with the system resolver, preferring IPv4 by default.

> `targetStrategy`: "AsIs"<br>
> "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4"<br>
> "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

Same meaning as `domainStrategy`, but with higher priority. If `targetStrategy` is not set, it falls back to `domainStrategy`.

### TCP Concurrent (Happy Eyeballs-like)

`tcpConcurrent` and `tcpConcurrentTimeout` are fields of the [OutboundObject](/en/config/outbound.md#outboundobject) (at the same level as `settings`). They apply to all outbounds, and `tcpConcurrent` is `true` when not written. For Freedom: when the destination is a domain name, Acore first resolves all of its IPs and dials the addresses of the preferred family simultaneously, keeping the fastest successful one. If the resolution strategy includes fallback (such as `UseIPv6v4` / `UseIPv4v6` and the corresponding `Force` variants) or does not distinguish address families, and the preferred family has not succeeded within `tcpConcurrentTimeout` (milliseconds, default `250`), the other family is dialed as well. The AXPath transport does not use concurrent dialing.

Example:

```json
{
  "outbounds": [
    {
      "tag": "direct",
      "protocol": "freedom",
      "settings": {
        "domainStrategy": "UseIPv6v4"
      },
      "tcpConcurrent": true,
      "tcpConcurrentTimeout": 250
    }
  ]
}
```

> `redirect`: address_port

Freedom will forcibly send all data to the specified address (instead of the address specified by the inbound).

The value is a `host:port` string, e.g., `"127.0.0.1:80"`, `":1234"`. An invalid value causes a startup error.

When the address is not specified, e.g., `":443"`, Freedom will not modify the original destination address (an address of `0.0.0.0` or `::` is also treated as unchanged).
When the port is `0`, e.g., `"example.com:0"`, Freedom will not modify the original port.

The address part can be written as a CIDR, for example `"192.0.2.0/24:443"` or `"[2001:db8::/64]:443"`: each connection picks a random address from that network.

> `testpre`: number

Pre-connect pool size. When greater than `0`, Freedom will try to pre-establish and cache `testpre` connections to the target to reduce connection setup latency. The pool is created on first use; if no usable pre-connection can be taken within the wait time (the [handshake timeout](/en/config/policy.md#levelpolicyobject) `handshake` of the user level), Freedom falls back to normal dialing. When `proxyProtocol` is set, the PROXY protocol header is written when a pre-connection is taken.

::: warning
`testpre` only takes effect when `redirect` specifies a valid **address** and **port**; otherwise it will be skipped and fall back to normal dialing.
:::

> `preConKeep`: bool | number | string

TCP keepalive for pre-connected connections (only meaningful for pre-connect connections created by `testpre`, enabled by default with `25s`).

- `true` / `0` / `"0"`: enable and use the default (`25s`)
- `false` / negative numbers: disable
- positive numbers: seconds (e.g. `30` means 30 seconds)
- duration strings: e.g. `"25s"` / `"1m"`

> `userLevel`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `userLevel` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, it defaults to 0.

> `fragment`: map

A set of key-value configuration items used to control outgoing TCP fragmentation. In some cases, it can deceive censorship systems, such as bypassing SNI blacklists. It only applies to TCP, and only to connections that this outbound forwards itself: no fragmentation happens when another outbound points `sockopt.dialerProxy` at this outbound (see the tip below).

`"length"`, `"interval"`, and `"maxSplit"` are all [Int32Range](/en/development/intro/guide.md#int32range) types.

`"packets"`: supports the following fragmentation modes:

- `"tlshello"`: TLS handshake packet slicing. Only the first TLS handshake record written is processed, and the Client Hello is split into multiple TLS records.
- A range such as `"1-3"`: TCP stream slicing, applied to the 1st through 3rd data writes by the client. The start value cannot be 0.
- Omitted or empty string: TCP stream slicing is applied to every data write.

`"length"`: Fragment packet length (byte). Required; the minimum cannot be 0.

`"interval"`: Fragment interval (ms). Required.

When `interval` is 0 and `"packets": "tlshello"` is set, the fragmented Client Hello will be sent in one TCP packet (provided its original size does not exceed MSS or MTU causing automatic system fragmentation).

`"maxSplit"`: Maximum number of fragments (optional; effective for both fragmentation modes). Once this count is reached, the remaining data is written at once as the last fragment; omitted or 0 means no limit.

> `noises`: array

UDP noise, used to send some random data as "noise" before sending a UDP connection. Presence of this structure implies enablement. It might deceive sniffers, or it might disrupt normal connections. _Use at your own risk._ Noise is sent only before the first data of each UDP session; when `redirect` changes the port to 53, no noise is sent, so as not to break DNS.

The legacy single-object `noise` form has been removed and causes an error; use the `noises` array instead.

It is an array where multiple noise packets to be sent can be defined. A single element in the array is defined as follows:

`"type"`: Noise packet type. Currently supports `"rand"` (random data), `"str"` (user-defined string), `"hex"` (hex encoded custom binary data), `"base64"` (base64 encoded custom binary data).

`"packet"`: The content of the packet to be sent based on the preceding `type`.

- When `type` is `rand`, this specifies the length of the random data. It can be a fixed value `"100"` or a floating range `"50-150"`; the minimum cannot be 0.
- When `type` is `str`, this specifies the string to be sent.
- When `type` is `hex`, this specifies binary data in hex format.
- When `type` is `base64`, this specifies base64 encoded binary data (standard or URL-safe encoding; the trailing `=` may be omitted).

`"delay"`: Delay in milliseconds. After sending this noise packet, Freedom waits for this time before sending the next noise packet or real data. Defaults to no wait. It is an [Int32Range](/en/development/intro/guide.md#int32range) type.

`"applyTo"`: Optional. Decide which IP families this noise applies to: `"ip"` (default, both IPv4/IPv6; `"all"` is also accepted), `"ipv4"`, `"ipv6"`.

::: tip finalmask from upstream Xray 26
Upstream Xray-core 26 configures TCP fragmentation and UDP noise for any outbound in `streamSettings.finalmask`. Acore has no such field. Acore's `fragment` / `noises` only apply to connections that this Freedom outbound forwards itself (when routing hands the traffic directly to it).

When another outbound points `sockopt.dialerProxy` at a Freedom outbound, Acore only takes that Freedom outbound's `sockopt`, `sendThrough`, `targetStrategy`, `domainStrategy` and `redirect` and then dials directly, without running Freedom's forwarding path, so `fragment`, `noises` and `proxyProtocol` **have no effect** (see `dialerProxy` in [SockoptObject](/en/config/transport.md#sockoptobject)).

With the environment variable `ACORE_XRAY26_COMPAT=1` set, the adapter rewrites finalmask fragmentation and noise into Freedom outbounds tagged `acore-fragment`, `acore-fragment-2`, ... and points the original outbound's `dialerProxy` at them. For the reason given in the previous paragraph, this rewrite does not produce any fragmentation or noise either. In addition, the rewrite only applies at entry points that hand the JSON to the core as a byte stream (embedded calls, the mobile binding and runtime subscription refreshes); `acore run -c` does not apply it when reading configuration files. See [Environment Variables](/en/config/features/env.md#xray-26-config-compatibility).
:::

> `proxyProtocol`: number

PROXY protocol is usually used with `redirect` to redirect traffic to Nginx or other backend services that have the PROXY protocol enabled. If the backend service does not support PROXY protocol, the connection will be disconnected. It only applies to TCP.

The value of `proxyProtocol` is the PROXY protocol version number. Options are `1` or `2`. If not specified, it defaults to `0` (disabled; any other value is also treated as disabled).
