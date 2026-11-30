# Inbound Proxy

Inbound connections are used to receive incoming data. For available protocols, please refer to [Inbound Protocols](./inbounds/).

## InboundObject

`InboundObject` corresponds to a child element of the `inbounds` item in the configuration file.

```json
{
  "inbounds": [
    {
      "listen": "127.0.0.1",
      "port": 1080,
      "udpIdleTimeout": 120,
      "protocol": "protocol_name",
      "settings": {},
      "streamSettings": {},
      "tag": "identifier",
      "sniffing": {
        "enabled": true,
        "destOverride": ["http", "tls"]
      }
    }
  ]
}
```

> `listen`: address | [address]

The listening address, which can be an IP address, `"localhost"`, an interface name, or a Unix domain socket. When omitted, Acore listens on all addresses (same as `"0.0.0.0"`), which means accepting connections on all network interfaces.

You can specify an IP address available on the system.

Since v2026.11.25, `listen` can also be a non-empty array that gives one inbound several addresses, for example `"listen": ["192.168.69.1", "fc69:19:1:69::8888"]`. Every IP listens on the same set of ports and shares the inbound's `tag`, `sniffing`, routing and statistics. Duplicate addresses in the array are listened on only once; an empty array is an error. A Unix domain socket in the array does not use `port`.

Since v2026.11.25, you can also give an interface name directly, for example `"listen": "br-lan"` or `"listen": ["127.0.0.2", "br-lan"]`. Any string that cannot be parsed as an IP, is not `"localhost"` and is not a Unix domain socket path is treated as an interface name, and it also requires `port`. When the inbound is created, Acore reads the IPv4 and IPv6 addresses currently assigned to that interface and listens on each of them, skipping IPv6 link-local addresses that need a zone and multicast addresses, and removing duplicates with the other addresses. If the interface cannot be found or has no usable address, creating the inbound fails with an error that names the interface. If the interface's addresses change after the inbound has been created, the inbound has to be created again (for example by restarting or hot-reloading inbounds) to pick up the new addresses. If only some of the addresses should serve clients, list those IPs explicitly.

Earlier releases accept only a single address: specifying any domain name other than `"localhost"` is an error (`unable to listen on domain address`).

You can also write `"env:VARIABLE"` to read the listening address from an environment variable (both the dotted and the uppercase-underscore form of the variable name are accepted). The variable must be set and non-empty: since v2026.11.25, an empty value is rejected when the configuration is loaded (`invalid inbound listen interface`); earlier versions crash while loading the configuration.

`"::"` is equivalent to `"0.0.0.0"`; both listen on IPv6 and IPv4 simultaneously. If you only want to listen on IPv6, set `v6only` in `sockopt` to `true`. If you only want to listen on IPv4, use commands like `ip a` to view the specific IP on the network interface (usually the machine's public IP address or a private address like 10.x.x.x) and listen on that. You can do the same for IPv6.

Note that because UDP is not connection-oriented, if the inbound is UDP-based, the network interface has multiple IP addresses, and the external peer connects to a non-preferred address on the interface, Acore will incorrectly reply using the preferred address as the source instead of the address the peer connected to, causing the connection to fail. The solution is not to listen on `0.0.0.0` but on the specific IP address of the interface.

Unix domain sockets are supported in absolute path format, such as `"/dev/shm/domain.socket"`. You can add `@` at the beginning to represent [abstract](https://www.man7.org/linux/man-pages/man7/unix.7.html), and `@@` for abstract with padding.

When a Unix domain socket is specified, `port` is ignored. The inbound protocols that support Unix domain sockets are VLESS, VMess, Trojan, HTTP, and dokodemo-door with `unix` in its `network`. The underlying transport can be RAW, XHTTP, WebSocket, gRPC, or HTTPUpgrade; UDP-based transports such as mKCP and Hysteria, as well as the legacy AXPath form `"network": "axpath"`, can only listen on IP addresses.

When a Unix domain socket is specified, you can write it as `"/dev/shm/domain.socket,0666"`, i.e., the socket path followed by a comma and an octal access mode, to set the permissions of the socket file. This solves socket permission issues that occur by default.

> `is-dns-inbound`: true | false

Available since v2026.11.29. A dedicated DNS inbound (for example a dokodemo-door that sends port 53 to a `dns` outbound) can set this to `true`. The default is `false`.

When it is enabled, Acore skips connection tracking for the inbound's client UDP flows: they do not appear in the connection list and connection counters of [Metrics](/en/config/metrics.md), and are not counted in the traffic statistics, [access history](/en/config/accesshistory.md) or [flowExport](/en/config/flowexport.md) that rely on connection tracking. DNS over TCP is still tracked as usual. UDP replies are still delivered by client address and port. This switch only affects Acore's internal connection tracking; it does not change the system firewall's conntrack.

<a id="udpidletimeout"></a>

> `udpIdleTimeout`: number

(Added after v2026.11.29.) The idle limit, in seconds, of client UDP sessions on this inbound. When it is not set or is `0`, the built-in limits apply: a session is closed after 30 seconds without packets in either direction until its first reply has reached the client, and after 120 seconds without packets from then on.

When set, it replaces the 120 seconds above; a session that has not been answered yet uses the smaller of 30 seconds and this value. The limit applies to every client session the inbound receives on its UDP ports (for example dokodemo-door, SOCKS UDP, Shadowsocks and WireGuard), whatever protocol the session carries, and setting it too short cuts off sessions such as QUIC that are kept alive by intermittent keepalives. ICMP sessions, the `tun` inbound, and UDP requests carried inside stream connections by VLESS, VMess, Trojan and similar protocols are not affected; Hysteria's UDP sessions are controlled by [`hysteriaSettings.udpIdleTimeout`](/en/config/transports/hysteria.md).

A session ends at whichever of two limits is reached first: the inbound limit here, or the limit of the outbound handling the session. The DNS outbound has a separate [`udpIdleTimeout`](/en/config/outbounds/dns.md#udpidletimeout) for UDP sessions, 5 seconds by default, so shortening DNS sessions does not require changing this setting. Other outbounds end idle sessions by the `connIdle` of the [local policy](/en/config/policy.md#levelpolicyobject) (300 seconds by default); if this value is longer than that, the outbound's limit applies.

> `port`: number | "env:variable" | string

Port. Accepted formats are as follows:

- Integer value: The actual port number.
- Environment variable: Starts with `"env:"`, followed by the name of an environment variable, such as `"env:PORT"`. Acore parses this environment variable as a string (the value can also be a range such as `"5-10"`; both the dotted and the uppercase-underscore form of the variable name are accepted).
- String: Can be a numeric string, such as `"1234"`; or a numerical range, such as `"5-10"` indicating ports 5 to 10 (6 ports in total). Commas can be used for segmentation, such as `11,13,15-17` indicating port 11, port 13, and ports 15 to 17 (5 ports in total).

When only one port is specified, Acore listens for inbound connections on this port. When a port range is specified, Acore listens on all ports within the range.

`port` can be omitted in the following cases:

- the `tun` inbound (it reads from a network interface and does not listen on a port);
- dokodemo-door whose `network` contains only `icmp`;
- dokodemo-door with `streamSettings.sockopt.tproxy` set to `"ebpf"` (the port is allocated by the kernel; used together with the top-level [`ebpfTproxy`](/en/config/ebpftproxy.md), see [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md)).

Apart from these cases (and listening on a Unix domain socket), omitting `port` is an error.

Note that listening on a port is a relatively expensive operation. Listening on a port range that is too large may cause a significant increase in resource usage or even cause Acore to fail to work properly. Generally speaking, problems may begin to appear when the number of listening ports approaches four digits. If you need a very large range, consider redirecting with iptables/nftables instead of setting it here.

> `protocol`: "dokodemo-door" | "tunnel" | "http" | "shadowsocks" | "socks" | "mixed" | "tun" | "vless" | "vmess" | "trojan" | "wireguard" | "hysteria"

Connection protocol name. See the list of available [Inbound Protocols](./inbounds/) on the left.

::: tip
`tunnel` is an alias of `dokodemo-door`; `mixed` is an alias of `socks`; `hysteria2` and `hy2` are aliases of the `hysteria` inbound (they are also outbound protocol names and aliases of the Hysteria transport in `streamSettings.network`; each of the three is registered separately). Protocol names are case-insensitive.
:::

> `settings`: InboundConfigurationObject

Specific configuration content, which varies by protocol. See `InboundConfigurationObject` in each protocol section for details.

> `streamSettings`: [StreamSettingsObject](./transport.md#streamsettingsobject)

The underlying transport (transport) is the way the current Acore node connects with other nodes.

> `tag`: string

The identifier of this inbound connection, used to locate this connection in other configurations, for example in the `inboundTag` of routing and firewall rules.

::: danger
When it is not empty, its value must be **unique** among the `tag`s of all inbounds; a duplicate makes startup fail (`existing tag found`).
:::

> `sniffing`: [SniffingObject](#sniffingobject)

Traffic sniffing is mainly used for transparent proxies and similar purposes. A typical flow is as follows:

1. A device on the network visits abc.com. It first queries DNS and gets 1.2.3.4 as the IP of abc.com, then initiates a connection to 1.2.3.4.
2. Without destination override, the connection request Acore receives is for 1.2.3.4, which cannot be used for routing by domain rules.
3. When `sniffing.enabled` is `true` and `destOverride` contains the corresponding protocol, Acore uses the domain name sniffed from the traffic data (i.e., abc.com) for this connection while processing it.
4. Acore resets 1.2.3.4 to abc.com. Routing can then split traffic according to domain rules.

Because it becomes a connection requesting abc.com, more things can be done. Besides routing by domain rules, it can also re-perform DNS resolution and other tasks.

::: tip Protocol identification and destination override are two different things
In Acore, protocol identification is enabled instance-wide by the top-level [`sniffer`](./sniffing.md) (on by default). Its results (such as `bittorrent`, `tls`, `quic`) are used by the `protocol` and `attrs` conditions of routing and firewall rules, regardless of whether the inbound sets `sniffing`. The inbound `sniffing` only decides whether the sniffed domain rewrites the destination of this connection (`enabled`, `destOverride`, `routeOnly`, `domainsExcluded`).
:::

Note: Newer browsers may use ECH to encrypt the Client Hello. In this case, Acore can only see the domain in the Outer Hello (the ECH public name). You may need to consider hijacking DNS or manually disabling ECH in the browser configuration.

#### Sniffing protocols and results

For the recognizable protocols, which of them can yield a domain, the fields written into routing `attrs` (such as `alpn`, `tls_sni`, `tls_version`, `ja4`, HTTP request headers), and how each one is enabled, see [Sniffing (Traffic Detection)](./sniffing.md). Only the types listed under `destOverride` yield a domain that can be used for destination override.

Common `routing.rules.attrs` examples:

- Detect HTTP GET: `{":method": "GET"}`
- Detect HTTP path: `{":path": "/test"}`
- Detect content type: `{"accept": "text/html"}`
- Detect TLS without SNI: `{"tls_sni": "^0$"}`
- Detect TLS with SNI: `{"tls_sni": "^1$"}`
- Detect TLS 1.3: `{"tls_version": "^1\\.3$"}`

### SniffingObject

```json
{
  "enabled": true,
  "destOverride": ["http", "tls", "fakedns"],
  "domainsExcluded": [],
  "routeOnly": false
}
```

> `enabled`: true | false

Whether sniffing results may rewrite the destination of connections on this inbound. The default value is `false`.

<a id="sniffing-destoverride-routeonly"></a>

> `destOverride`: \["http" | "tls" | "quic" | "dns" | "fakedns"\]

When the traffic is of the specified type, reset the destination of the current connection based on the destination address contained within it.

- `http`: the `Host` of HTTP/1.x. Matching is by prefix, so `http` matches `http1` / `http2`, but `http2` sniffing yields no domain.
- `tls`: the SNI of the TLS ClientHello (no override when there is no SNI). Can also be written as `https` or `ssl`.
- `quic`: the SNI in the QUIC Initial packet.
- `dns`: the domain in the DNS query. On a match only the routing target (`RouteTarget`) is written; the actual dial target is not changed.
- `fakedns`: when the destination IP is in the FakeDNS pool, it is mapped back to the corresponding domain. Requires [FakeDNS](./fakedns.md) to be enabled. Can also be written as `fakedns+others`.

`"trojan"` is also accepted, but trojan identification yields no domain and never overrides the destination. Any other value makes configuration loading fail.

::: tip
Acore only rewrites the destination with domains sniffed by the protocols in `destOverride`. If you only want to use the sniffed domain for routing without resetting the destination address (e.g., resetting the destination address when using the Tor browser will cause connection failure), add the corresponding protocol here and enable `routeOnly`.
:::

::: tip
The corresponding sniffer must be enabled by the top-level [`sniffer`](./sniffing.md) (all are enabled by default). For example, when `sniffer.protocols` does not contain `dns`, `dns` in `destOverride` has no effect.
:::

> `metadataOnly`: true | false

Reserved field: it can be written, but it currently has no per-inbound effect. Whether only connection metadata (FakeDNS) is used without reading the payload is decided by the top-level [`sniffer`](./sniffing.md): when only `fakedns` is selected, the payload is not read and Acore does not wait for the client to send data first.

::: warning
Payload sniffing requires the client to send data first. For protocols where the server sends the first message (such as SMTP), sniffing waits until it times out before continuing.
:::

> `domainsExcluded`: [string]

A list of domains. If the result of traffic sniffing is in this list, the destination address will **not** be reset.

Supports plain domains (exact match, case-insensitive), or strings starting with `regexp:` followed by a regular expression.

::: warning Entries are lowercased as a whole
When the configuration is loaded, every entry is converted to lowercase as a whole, including the regular expression after `regexp:`. Patterns that depend on upper case, such as `\D`, `\S`, `\W`, `\B` or `[A-Z]`, therefore become `\d`, `\s`, `\w`, `\b` or `[a-z]` and change their meaning; patterns such as `\P{…}` may turn into regular expressions that fail to compile (entries that fail to compile are skipped). At match time the domain is compared with the regular expression as is, without any case conversion. Write regular expressions in lowercase only, and add `(?i)` at the start when you need case-insensitive matching.
:::

::: tip
Filling in some domains may solve issues with iOS push notifications, Mijia smart devices, and voice chat in certain games (Rainbow Six).<br>
If you need to troubleshoot the cause of certain problems, you can test by disabling `"sniffing"` or enabling `"routeOnly"`.
:::

```json
"domainsExcluded": [
    "courier.push.apple.com", // iOS push notifications
    "Mijia Cloud", // Mijia smart devices
    "dlg.io.mi.com"
]
```

::: warning
Currently, `domainsExcluded` does not support the domain matching syntax used in routing (such as `domain:` or `geosite:`). This option may change in the future and cross-version compatibility is not guaranteed.
:::

> `routeOnly`: true | false

Use the sniffed domain only for routing; the proxy destination address remains the IP. The default value is `false`.

This item requires `destOverride` to be enabled to work. Results from FakeDNS (or a destination that is an IP in the FakeDNS pool) are not affected and still rewrite the actual destination, because a fake IP cannot be connected to directly.

::: tip
When it is guaranteed that **the proxied connection can obtain correct DNS resolution**, using `routeOnly` while enabling `destOverride`, and setting the routing matching strategy `domainStrategy` to `AsIs`, allows for domain and IP traffic splitting without DNS resolution throughout the process. In this case, the IP used when matching IP rules is the original IP of the domain name.
:::

#### Runtime behavior of destOverride / routeOnly

- The destination is reset according to `destOverride` only when the inbound has `sniffing.enabled=true` (`DefaultDispatcher.shouldOverride`).
- If `routeOnly=true`, the sniffed domain is only written into `RouteTarget` for routing, and the outbound still connects to the original IP (`Target` unchanged); FakeDNS results are the exception.
- DNS sniffing is a special case: even on a match, it only writes `RouteTarget`, so that the "DNS query domain" is never used as the real dial target.
- Domains matched by `domainsExcluded` do not trigger an override.

For the related code paths and protocol details, see [Sniffing (Traffic Detection)](./sniffing.md).
