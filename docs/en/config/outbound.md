# Outbound Proxy (Mux, XUDP)

Outbound connections are used to send data. For available protocols, please see [Outbound Protocols](./outbounds/).

## OutboundObject

`OutboundObject` corresponds to a sub-element of the `outbounds` item in the configuration file.

::: tip
The first element in the list serves as the primary outbound. When a routing match does not exist or fails, traffic is sent via the primary outbound.
:::

```json
{
  "outbounds": [
    {
      "sendThrough": "0.0.0.0",
      "protocol": "protocol_name",
      "settings": {},
      "tag": "identifier",
      "streamSettings": {},
      "mux": {},
      "targetStrategy": "AsIs",
      "tcpConcurrent": true,
      "tcpConcurrentTimeout": 250
    }
  ]
}
```

> `sendThrough`: address | \[ [SendThroughItem](#sendthroughitem) \]

The IP address used to send data. This is effective when the host has multiple IP addresses. The default value is `"0.0.0.0"`.

You can enter a CIDR block (e.g., `114:514:1919:810::/64`), and Acore will use a random IP address from the address block to initiate external connections.
You need to correctly configure the network access method, routing table, and kernel parameters to allow Acore to bind to any IP within the address block.

Hash-stable mapping syntax is also supported:

- `hash:IP/prefix` (e.g. `hash:114.5.14.0/24`, `hash:2001:db8::/64`): source IP selection is deterministic by destination (domain/IP); the same destination always maps to the same outbound source IP.
- `src-hash:IP/prefix`: the hash key includes both the destination and the inbound source IP; the same source visiting the same destination always maps to the same outbound source IP.

`hash:` / `src-hash:` must be used with CIDR, and only with IP addresses (not `origin` / `srcip`).

For networks using NDP access, it is not recommended to set a subnet smaller than `/120`. Otherwise, it may cause issues such as NDP flooding, leading to the router's neighbor cache becoming full.

With the special value `origin`, requests are sent from the local IP that the inbound connection arrived on.

For example, if the machine has a full IPv4 range `11.4.5.0/24` and listens on `0.0.0.0` (all IPv4 and IPv6 on the network interface), if a client connects to the local machine via `11.4.5.14`, the outbound request will also be sent via `11.4.5.14`. If the client connects via `11.4.5.10`, the outbound request will be sent via `11.4.5.10`. This also applies to cases where the machine has a full range/multiple IPv6 addresses.

As mentioned in the inbound introduction, because of the connectionless nature of UDP, Acore cannot know the original destination IP where the request entered the core (for example, in the same QUIC connection, it might even change), so this feature cannot take effect for UDP.

Special values:

- `origin`: Use the local IP of the inbound connection as the outbound source address.
- `srcip`: Use the source IP of the inbound connection as the outbound source address (requires transparent proxy / firewall setup).
- `interface-prefix`: Read the current global prefix from `streamSettings.sockopt.interface` and choose a random source address inside it. It is valid on either the IPv4 or IPv6 side and cannot be combined with CIDR/hash selectors.

`interface` and `interface-prefix-pd` can only be used in `sendThrough6`; writing them in `sendThrough` is an error.

::: warning
When `streamSettings.sockopt.dialerProxy` is set, this outbound's `sendThrough` / `sendThrough6` has no effect; the source address is decided by the outbound that `dialerProxy` points to.
:::

#### SendThroughItem

`sendThrough` can also be an array, which expands one outbound template into several outbounds that differ only in their source address:

```json
{
  "tag": "egress",
  "protocol": "freedom",
  "sendThrough": [
    { "tag": "egress-a", "v4": "192.0.2.10", "v6": "2001:db8::10" },
    { "tag": "egress-b", "v4": "192.0.2.11" }
  ]
}
```

- `tag`: required; the identifier of the outbound generated from this item.
- `v4`: the `sendThrough` of this item, written as described above.
- `v6`: the `sendThrough6` of this item; when `v6` is set, `v4` must also be set.

The expansion happens when the configuration is loaded: each item gets a copy of the current outbound (`protocol`, `settings`, `streamSettings`, etc. unchanged) with its own `tag` and source address. When the outer `tag` is non-empty and differs from the first item's, an extra outbound is kept under the outer `tag` with the same settings as the first item, so existing rules can keep referencing it. The array cannot be empty and cannot be combined with `sendThrough6` (write it in each item's `v6` instead). `acore run -dump` prints the expanded result.

> `sendThrough6`: address

IPv6 source address for dual-stack scenarios (used together with `sendThrough`).

- Accepts IPv6 addresses, `srcip`, `interface`, `interface-prefix`, or `interface-prefix-pd` (does not support `origin`).
- When `sendThrough6` is set, `sendThrough` must also be set, and `sendThrough` must be IPv4 or a special value (`origin` / `srcip` / `interface-prefix`).
- Supports IPv6 CIDR, e.g. `2001:db8::/64`.
- Supports hash-stable CIDR mapping, e.g. `hash:2001:db8::/64` (same destination -> same source IP) and `src-hash:2001:db8::/64`.
- `interface`: Do not bind a fixed IPv6 source address; let the interface selected by `streamSettings.sockopt.interface` choose its current usable address. This mode requires `sockopt.interface`, is intended for dynamic DHCPv6/StarLink links or delegated prefixes that cannot be used directly as WAN source addresses, and cannot be combined with CIDR/hash selection.
- `interface-prefix`: Read the current global IPv6 address prefix on the selected interface and choose a random source address inside it.
- `interface-prefix-pd`: Linux-only IPv6 mode. Discover DHCPv6-PD from source-specific routes on the selected interface, prefer the broadest delegated candidate, and randomize across the entire PD. For example, a route sourced from `2406:2d40:308d:1b00::/56` yields that complete `/56` as the random range.

All three `interface*` modes require `streamSettings.sockopt.interface`; the configuration fails without it. The two random-prefix modes automatically enable an outbound TProxy socket at configuration build time and add the `0x8000` outbound socket role while preserving unrelated mark bits. Discovery is cached for 30 seconds. A temporary refresh failure retains the last valid prefix instead of falling back to an incorrect default source; a conflicting front/role mark is rejected. The host's existing TProxy/eBPF return path must still provide transparent reply delivery.

When both `sendThrough` and `sendThrough6` are set, the core selects the IPv4 or IPv6 source address based on the destination address family; when the destination is still a domain, the address-family preference of `targetStrategy` (or `sockopt.domainStrategy` when it is not set) decides.

::: tip Transparent same-port pass-through (LAN)
For a transparent inbound using a `freedom` outbound, enable `sourcePortSync` in the outbound `streamSettings.sockopt` to prefer binding the outbound source port to the inbound source port. The source IP is still selected by `sendThrough`, so this supports both `srcip` address preservation and port-preserving NAT with a different source IP. On Linux, TCP dials with a known source IP publish the kernel's actual local endpoint after bind succeeds and before the SYN is sent. API `Acore src` therefore remains visible in SYN-SENT even without `sourcePortSync`; a connected socket later overwrites it with the final value. For local TCP port-allocation conflicts, the connection keeps the source IP and falls back to a random source port to avoid reusing an old TCP five-tuple; other bind errors are returned. If a later SNAT rule rewrites ports, the firewall must separately enforce port preservation. Use conntrack zones to isolate transparent front and back legs that share the same five-tuple.
:::

> `protocol`: "blackhole" | "block" | "dns" | "freedom" | "direct" | "http" | "loopback" | "shadowsocks" | "socks" | "trojan" | "vless" | "vmess" | "wireguard" | "hysteria"

The connection protocol name. For the list of optional protocols, see [Outbound Protocols](./outbounds/) on the left.

::: tip
`direct` is an alias of `freedom`; `block` is an alias of `blackhole`; `hysteria2` and `hy2` are aliases of `hysteria`.
:::

> `settings`: OutboundConfigurationObject

Specific configuration content, which varies by protocol. See `OutboundConfigurationObject` in each protocol for details.

> `tag`: string

The identifier for this outbound connection, used to locate this connection in other configurations.

::: danger
When not empty, its value must be **unique** among the `tag`s of all outbounds. Outbounds and [balancers](./balancer.md) share one identifier namespace; an outbound `tag` that equals a balancer `tag` makes startup fail.
:::

> `subscription`: string

Subscription management marker; the value is the subscription name (`subscription.outbound.name`). Outbounds carrying this marker are taken over by that subscription: on the next subscription fetch and apply, the outbounds managed by the subscription of that name are removed first, and then the new result is merged (so deletions/additions/updates in the subscription all take effect). Outbounds generated by a subscription get `managed` written automatically; you can also set this field manually to let a subscription manage this outbound. See [Subscription](./subscription.md).

> `managed`: string | { "subscription": string, "rewrite": {} }

Another way to write the subscription management marker. As a string it is equivalent to `subscription`; as an object:

- `subscription`: the subscription name.
- `rewrite`: a JSON object merged into the outbound with the same `tag` each time the subscription regenerates it (for example, to override `mux` or `streamSettings.sockopt`). Objects are merged level by level, while arrays and other values are replaced as a whole; `tag` cannot be rewritten, and keys whose value is `null` are ignored.

When both `subscription` and `managed` are present, `subscription` wins.

> `streamSettings`: [StreamSettingsObject](./transport.md#streamsettingsobject)

The underlying transport (transport) is the way the current Acore node connects with other nodes.

> `proxySettings`: [ProxySettingsObject](#proxysettingsobject)

Reserved field, not used by Acore. For chained forwarding, use [sockopt.dialerProxy](./transport.md#sockoptobject).

> `mux`: [MuxObject](#muxobject)

Specific configuration related to Mux.

> `targetStrategy`: "AsIs" | "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4" | "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

If this outbound attempts to send a domain request, this controls whether it is resolved/how it is resolved to an IP before sending. Values are case-insensitive; an unknown value makes configuration loading fail.

The default value is `AsIs`, meaning it is sent to the remote server as is. All parameter meanings are roughly equivalent to `domainStrategy` in [sockopt](./transport.md#sockoptobject).

Acore also accepts the following equivalent spellings (Freedom's `domainStrategy` accepts them too):

| Spelling | Equivalent to |
| --- | --- |
| `resolve` | `UseIP` |
| `resolve-prefer4` | `UseIPv4v6` |
| `resolve-prefer6` | `UseIPv6v4` |
| `resolve-only4` | `UseIPv4` |
| `resolve-only6` | `UseIPv6` |
| `resolve-strict` | `ForceIP` |
| `resolve-prefer4-strict` | `ForceIPv4v6` |
| `resolve-prefer6-strict` | `ForceIPv6v4` |
| `resolve-only4-strict` | `ForceIPv4` |
| `resolve-only6-strict` | `ForceIPv6` |

::: tip
This controls **proxied requests**. If the address of the outbound proxy server is a domain name, and you need to select a resolution strategy for the domain name itself, you should configure `domainStrategy` in [sockopt](./transport.md#sockoptobject).
:::

> `tcpConcurrent`: true | false

Whether to enable concurrent TCP dialing (Happy Eyeballs-like). When the destination is a domain that resolves to multiple IPs, Acore races them and uses the first successful connection.

Enabled by default (omitted means `true`). TCP only.

When `targetStrategy` is `UseIPv6v4` / `UseIPv4v6` (or the corresponding `Force` variants), it races the preferred family first and falls back to the other family if none succeeds before the timeout.

::: tip
Acore does not have upstream Xray-core's `sockopt.happyEyeballs` (it is silently ignored if written); use `tcpConcurrent` / `tcpConcurrentTimeout` instead.
:::

> `tcpConcurrentTimeout`: number

Race timeout in milliseconds. Default `250` (omitted or `<=0` uses this value). Applied to each round (preferred/fallback).

### ProxySettingsObject

```json
{
  "transportLayer": false
}
```

Upstream's `proxySettings.tag` (handing this outbound's data to another outbound to send) has been removed in Acore: `tag` is ignored as an unknown field, and `transportLayer` is parsed but has no effect. The configuration does not fail, but nothing is forwarded either.

Use [SockOpt.dialerProxy](./transport.md#sockoptobject) instead: it goes through the underlying transport (REALITY/XHTTP/gRPC...) and can point to a balancer.

### MuxObject

The Mux function distributes data from multiple TCP connections over a single TCP connection. For implementation details, see [Mux.Cool](../development/protocols/muxcool.md). Mux is designed to reduce TCP handshake latency, not to increase connection throughput. Using Mux for watching videos, downloading, or speed testing usually has a negative effect. Mux only needs to be enabled on the client side; the server side adapts automatically. The second use of Mux is to distribute multiple UDP connections, i.e., XUDP.

`MuxObject` corresponds to the `mux` item in `OutboundObject`.

```json
{
  "enabled": true,
  "concurrency": 8,
  "xudpConcurrency": 16,
  "xudpProxyUDP443": "reject"
}
```

> `enabled`: true | false

Whether to enable Mux for forwarding requests. Default is `false`.

> `concurrency`: number

Maximum concurrent connections. Minimum `1`, maximum `128`. If omitted or set to `0`, it equals `8`. Values greater than `128` are treated as 128, because once a connection reaches the maximum reuse count of 128, it will no longer be assigned any new sub-connections.

This value represents the maximum number of sub-connections carried on a single TCP connection. For example, if `concurrency=8` is set, when the client issues 8 TCP requests, Acore will only issue one actual TCP connection, and all 8 requests from the client are transmitted over this TCP connection.

When the maximum sub-connection capacity of all Mux connections is fully occupied, the core will initiate new connections to carry sub-connections. If a large number of sub-connections are concurrent in a short time and subsequently decrease, the internal scheduler of the core will tend to distribute requests to 2 connections alternately and leave other connections idle, waiting for all their sub-connections to end naturally before closing them to save resources. If the total number of sub-connections continues to be lower than `concurrency` for a long time, after one of the connections reaches the maximum reuse count, the core will revert to a single connection state.

::: tip
When set to a negative number, such as `-1`, the Mux module is not used to carry TCP traffic.
:::

> `xudpConcurrency`: number

Use a new XUDP aggregation tunnel (i.e., another Mux connection) to proxy UDP traffic. Fill in the maximum number of concurrent sub-UoT. Minimum `1`. The code sets no upper limit (the field is a 16-bit integer), but as with `concurrency`, each Mux connection carries at most 128 sub-connections, so values above `128` have the same effect as `128`.
If omitted or set to `0`, it will follow the same path as TCP traffic, which is the traditional behavior.

::: tip
When set to a negative number, such as `-1`, the Mux module is not used to carry UDP traffic. The proxy protocol's original UDP transmission method will be used. For example, `Shadowsocks` will use native UDP, and `VLESS` will use UoT.
:::

> `xudpProxyUDP443`: string

Controls how Mux handles proxied UDP/443 (QUIC) traffic:

- Default `reject`: Rejects traffic (browsers typically fall back to TCP HTTP2 automatically).
- `allow`: Allows traffic to go through the Mux connection.
- `skip`: Does not use the Mux module to carry UDP 443 traffic. The proxy protocol's original UDP transmission method will be used. For example, `Shadowsocks` will use native UDP, and `VLESS` will use UoT.

Any other value makes configuration loading fail.

::: tip AXPath outbounds always enable Mux
An outbound whose transport is [AXPath](./transports/axpath.md) always has Mux enabled: when `mux` is not configured or `enabled: false`, it is enabled automatically and `concurrency` is set to `64` (with `enabled: false`, a written `concurrency` is replaced as well); with `enabled: true`, an unset or ≤0 `concurrency` becomes `64`, while a positive value is kept. XUDP-related settings are used as written, and `xudpProxyUDP443` defaults to `reject` when unset. Because XTLS Vision cannot be combined with Mux, a VLESS outbound using AXPath cannot set the `xtls-rprx-vision` flow; doing so is a configuration error.
:::
