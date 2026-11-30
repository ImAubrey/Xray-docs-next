# Built-in DNS Server

## DNS Server

The built-in DNS module in Acore has three main purposes:

- **Routing Phase:** Resolves domain names to IPs and matches rules based on the resolved IPs for traffic splitting. Whether to resolve the domain and split traffic depends on the `domainStrategy` setting in the routing configuration module. The built-in DNS server is used for DNS queries only when the following two values are set:
  - `"IPIfNonMatch"`: When a domain is requested, it is matched against the `domain` rules in routing. If no match is found, the built-in DNS server resolves the domain, and the returned IP addresses are used to match the IP routing rules again.
  - `"IPOnDemand"`: When any IP-based rule is encountered during matching, the domain is immediately resolved to an IP for matching.

- **Resolving Target Addresses for Connections:**
  - For example, in a `freedom` outbound, if `domainStrategy` is set to `UseIP`, requests sent from this outbound will first resolve the domain to an IP using the built-in server before connecting.
  - For example, in `sockopt`, if `domainStrategy` is set to `UseIP`, system connections initiated by this outbound will first resolve to an IP using the built-in server before connecting.

- **DNS Traffic Hijacking (Transparent Proxy) or Acting as a Recursive DNS Server:** Directly exposing port 53 to serve as a DNS server (together with the [DNS outbound](/en/config/outbounds/dns.md)).

In addition, successful answers of the built-in DNS, as well as A / AAAA answers returned to clients through the [DNS outbound](/en/config/outbounds/dns.md) (whether hijacked into the built-in DNS or forwarded as-is via `direct`), record a "domain ↔ IP" association (one global copy); the latter are also recorded once per client source IP. Routing's [`domainRecover`](/en/config/routing.md#routingobject) uses these associations to recover domains for IP-only connections.

::: tip TIP 1
Queries sent by the DNS servers go through routing by default (except in `+local` modes). When a server address is a domain name, watch out for possible loops; `hosts` can help.
:::

::: tip TIP 2
The built-in DNS only handles IP queries (A and AAAA records). CNAME records are queried repeatedly until an A/AAAA record is returned. Other query types do not enter the built-in DNS server; the `rules` of the [DNS outbound](/en/config/outbounds/dns.md) decide whether they are forwarded directly, dropped, or answered with an empty response.
:::

## DNS Processing Flow

The domain is first checked against the Hosts mapping (see the `hosts` field). If it maps to an IP, that IP is returned directly (with a fixed TTL of 10 seconds); if it maps to another domain, the query continues with that domain; if no IP is found, the DNS servers are queried.

The core then builds a list, ordering the servers for the requested domain according to the following rules:

- Pre-filtering: lookups initiated by an outbound (for example the `domainStrategy` of `freedom` / `sockopt`) carry that outbound's tag. If any server's `outboundTags` matches this tag, only those servers are considered; if no server matches, or the lookup was not initiated by an outbound (such as a lookup during routing), all servers may take part.
- Build list 1: servers whose `domains` field matches the requested domain, in configuration order.
- If `disableFallback` is true, skip building list 2.
- If `disableFallbackIfMatch` is true and list 1 is not empty, skip building list 2.
- Build list 2: servers not in list 1 whose `skipFallback` is not true, in configuration order.
- Final server list = list 1 + list 2. If the final list is empty, the first eligible server is used and a warning is logged.

Note: any DNS server with `finalQuery` set to true truncates everything after it.

When executing the query, the core uses the servers in the final list one by one, filters the results with `expectedIPs` and `unexpectedIPs`, and moves on to the next server if nothing is left. (The behavior is slightly different when `enableParallelQuery` is true; see that field.)

The `fakedns` server only answers queries hijacked through the DNS outbound; lookups initiated by the core itself (routing, outbounds, etc.) skip it.

```mermaid
flowchart TD
  A["DNS request"] --> H{"Matches hosts?"}
  H -- "IP" --> R1["Return the IP directly (TTL 10s)"]
  H -- "Domain" --> H2["Use the mapped domain"]
  H -- "No" --> F
  H2 --> F["Filter eligible servers by outboundTags"]
  F --> L1["List 1: servers whose domains match (config order)"]
  L1 --> FB{"disableFallback, or disableFallbackIfMatch and list 1 non-empty?"}
  FB -- "Yes" --> Q
  FB -- "No" --> L2["Append list 2: remaining servers with skipFallback false"]
  L2 --> Q["Query in order (or in parallel groups), truncated at finalQuery"]
  Q --> E{"Any IP left after expectedIPs / unexpectedIPs?"}
  E -- "Yes" --> R2["Return IPs and record domain ↔ IP associations"]
  E -- "No" --> N["Try the next server; return empty if all fail"]
```

## DnsObject

`DnsObject` corresponds to the `dns` field in the configuration file.

```json
{
  "dns": {
    "hosts": {
      "baidu.com": "127.0.0.1",
      "dns.google": ["8.8.8.8", "8.8.4.4"]
    },
    "servers": [
      "8.8.8.8",
      "8.8.4.4",
      {
        "address": "1.2.3.4",
        "port": 5353,
        "domains": ["domain:example.com"],
        "expectedIPs": ["geoip:cn"],
        "skipFallback": false,
        "clientIp": "1.2.3.4"
      },
      {
        "address": "https://8.8.8.8/dns-query",
        "domains": ["geosite:netflix"],
        "skipFallback": true,
        "queryStrategy": "UseIPv4"
      },
      {
        "address": "https://1.1.1.1/dns-query",
        "domains": ["geosite:openai"],
        "skipFallback": true,
        "queryStrategy": "UseIPv6"
      },
      "localhost"
    ],
    "clientIp": "1.2.3.4",
    "queryStrategy": "UseIP",
    "disableCache": false,
    "cacheSize": 8388608,
    "optimisticCache": true,
    "serveExpiredTTL": 0,
    "disableFallback": false,
    "disableFallbackIfMatch": false,
    "enableParallelQuery": false,
    "useSystemHosts": false,
    "tag": "dns_inbound"
  }
}
```

> `hosts`: map{string: address} | map{string: [address]}

A list of static IPs. The value is a series of `"domain": "address"` or `"domain": ["address 1", "address 2"]`. The address can be an IP or a domain. When resolving a domain, if the domain matches an item in this list:

- If the address of the item is an IP, the resolution result is that IP.
- If the address of the item is a domain, matching is repeated recursively in the hosts list with this domain, up to a depth of 5. If no IP is found in the end, the domain is handed over to the DNS servers for resolution.
- If multiple IPs and domains are set in the address list simultaneously, only the first domain is returned, and the remaining IPs and domains are ignored.
- If the first value in the address is a hash followed by a number (e.g., `#3`), and the request comes through a DNS outbound, the core returns an empty response with the rcode given by that number to reject the request. If the request comes from an internal query, it is simply treated as a failure.
- When the resolved domain matches multiple domains in the list, all associated IPs are returned.

The matching formats (`domain:`, `full:`, `keyword:`, `regexp:`, `dotless:`, `geosite:`, `ext:`, etc.) are the same as for `domain` in the commonly used [Routing System](/en/config/routing.md#ruleobject). The difference is that without a prefix, `full:` is assumed here (similar to the common hosts file syntax). `geosite:` / `ext:` entries in `hosts` are expanded into domain lists at startup, and `!` negation is not supported.

> `servers`: \[string | [DnsServerObject](#dnsserverobject) \]

A list of DNS servers. Two types are supported: DNS address (string format) and [DnsServerObject](#dnsserverobject). If the list is empty, the local machine's preset DNS is used (the same as having only `"localhost"`).

When the value is `"localhost"`, it indicates using the local machine's preset DNS configuration. The `localhost` server automatically adds dotless domains and domains under `local`, `localdomain`, `localhost`, `lan`, `home.arpa`, `example`, `invalid` and `test` to its priority match list (as if they were extra `domains`), so these intranet names are resolved by the system DNS first.

When the value is the IP address of a DNS server, such as `"8.8.8.8"`, Acore will query port 53 of this address over UDP. The query follows routing rules. For another port, use the `port` field of [DnsServerObject](#dnsserverobject).

When the value is in the form of `"tcp://host:port"`, such as `"tcp://8.8.8.8:53"`, Acore will use `DNS over TCP` for queries. The query follows routing rules. If no port is specified, port 53 is used by default.

When the value is in the form of `"tcp+local://host:port"`, such as `"tcp+local://8.8.8.8:53"`, Acore will use `TCP Local Mode (TCPL)` for queries. This means the DNS request will **not** pass through the routing component but will request directly via the Freedom outbound to reduce latency. If no port is specified, port 53 is used by default.

When the value is in the form of `"https://host:port/dns-query"`, such as `"https://dns.google/dns-query"`, Acore will use `DNS over HTTPS` (RFC8484, abbreviated as DOH) for queries. Some providers have certificates for IP aliases, so you can write the IP directly, such as `https://1.1.1.1/dns-query`. Non-standard ports and paths can also be used, such as `"https://a.b.c.d:8443/my-dns-query"`.

When the value is in the form of `"h2c://host:port/dns-query"`, such as `"h2c://dns.google/dns-query"`, Acore will use the `DNS over HTTPS` request format but will send the request in cleartext h2c. This cannot be used directly; in this case, you need to configure a Freedom outbound + streamSettings with TLS to wrap it into a normal DOH request. This is used for special purposes, such as customizing the SNI of DOH requests or using utls fingerprints.

When the value is in the form of `"https+local://host:port/dns-query"`, such as `"https+local://dns.google/dns-query"`, Acore will use `DOH Local Mode (DOHL)` for queries. This means the DOH request will **not** pass through the routing component but will request directly via the Freedom outbound to reduce latency. Generally suitable for server-side use. Non-standard ports and paths can also be used. `"h2c+local://"` is the corresponding cleartext h2c local mode.

When the value is in the form of `"quic+local://host"`, such as `"quic+local://dns.adguard.com"`, Acore will use `DNS over QUIC Local Mode (DOQL)` for queries. This means the DNS request will **not** pass through the routing component but will request directly via the Freedom outbound. This method requires the DNS server to support DNS over QUIC. By default, port 853 is used for queries, and non-standard ports can be used.

When the value is `fakedns`, the [FakeDNS](/en/config/fakedns.md) feature will be used for queries.

::: tip TIP 1
When using `localhost`, the local machine's DNS requests are not controlled by Acore. Additional configuration is required to forward DNS requests through Acore.
:::

::: tip TIP 2
The DNS clients initialized by different rules will be shown in the Acore startup logs at the `info` level, such as `local DOH`, `remote DOH`, and `udp` modes.
:::

::: tip TIP 3
You can enable DNS query logging by setting `"dnsLog": true` in [Log](/en/config/log.md).
:::

> `clientIp`: string

The IP address used in the EDNS Client Subnet extension.

Must be a valid IPv4 or IPv6 address. When actually sent, the last few bits will be automatically masked; IPv4 and IPv6 are sent with /24 and /96 subnets respectively.

> `queryStrategy`: "UseIP" | "UseIPv4" | "UseIPv6" | "UseSystem"

Limits the capabilities of all servers in the DNS module and sets the default value for IP query types initiated by Acore itself. Values are case-insensitive, and spellings such as `use_ipv4` and `use-ipv4` are also accepted; unrecognized values are treated as `UseIP`.

The default value `UseIP` allows querying both A + AAAA records. When a query initiated by Acore itself does not specify an IP type, both A and AAAA records are queried from the upstream DNS server. `UseIPv4` only queries and allows querying A records; `UseIPv6` only queries and allows querying AAAA records.

`UseSystem` adapts to the operating system's network environment. Before querying, it checks separately whether the machine has a usable IPv4 and IPv6 route (by opening a UDP socket toward a public address without sending any data), thereby limiting the capabilities of all servers and setting the default query type. In graphical environments (Windows, macOS, Android, iOS, and Linux / BSD with an X11 / Wayland session) it checks in real time (results are cached for 100 milliseconds); in other environments it checks only once, on the first query.

```json
    "dns": {
        "servers": [
            "https://1.1.1.1/dns-query",
            {
                "address": "https://8.8.8.8/dns-query",
                "domains": [
                    "geosite:netflix"
                ],
                "skipFallback": true,
                "queryStrategy": "UseIPv4" // netflix domain queries A record
            },
            {
                "address": "https://1.1.1.1/dns-query",
                "domains": [
                    "geosite:openai"
                ],
                "skipFallback": true,
                "queryStrategy": "UseIPv6" // openai domain queries AAAA record
            }
        ],
        "queryStrategy": "UseIP" // Globally query both A and AAAA records
    }
```

::: tip TIP 1
The global `"queryStrategy"` value takes precedence; a sub-item can only narrow it further within what the global value allows. If a sub-item's `"queryStrategy"` conflicts with the global value (after narrowing, neither A nor AAAA can be queried), the configuration fails to load with the error `no QueryStrategy available for ...`.
:::

::: tip TIP 2
When the `"queryStrategy"` parameter is not written in a sub-item, the global `"queryStrategy"` parameter value is used.
:::

For example:<br>
Global `"queryStrategy": "UseIPv6"` conflicts with sub-item `"queryStrategy": "UseIPv4"`.<br>
Global `"queryStrategy": "UseIPv4"` conflicts with sub-item `"queryStrategy": "UseIPv6"`.<br>
Global `"queryStrategy": "UseIP"` does not conflict with sub-item `"queryStrategy": "UseIPv6"`.<br>
Global `"queryStrategy": "UseIP"` does not conflict with sub-item `"queryStrategy": "UseIPv4"`.

```json
    "dns": {
        "servers": [
            "https://1.1.1.1/dns-query",
            {
                "address": "https://8.8.8.8/dns-query",
                "domains": [
                    "geosite:netflix"
                ],
                "skipFallback": true,
                "queryStrategy": "UseIPv6" // Global "UseIPv4" conflicts with sub-item "UseIPv6"
            }
        ],
        "queryStrategy": "UseIPv4"
    }
```

In the example above, the sub-item conflicts with the global value, so the configuration cannot be loaded. After removing the sub-item's `"queryStrategy"` (or changing it to `"UseIPv4"`), the Netflix domains are queried for A records by that sub-item.

> `disableCache`: true | false

`true` disables DNS caching. Defaults to `false` (not disabled).

This does not affect `localhost` DNS (system DNS), which always follows Golang's DNS caching behavior (cgo and pure go may differ slightly).

> `cacheSize`: number

Total DNS cache size budget in bytes. Default is `8388608` (8 MiB); `0` or omitting it means the default.

The budget is split evenly between each server's domain resolution cache (domain -> IP) and one reverse lookup cache (IP -> domain, used by `domainRecover`), so each share is about `cacheSize / (number of servers + 1)`, with a minimum of 256 KiB per share (therefore, with many servers the actual usage can exceed `cacheSize`). When the limit is reached, expired entries are cleared first (including entries whose optimistic-cache window has also expired), then older entries continue to be evicted.

> `optimisticCache`: true | false

`true` enables DNS optimistic caching. Defaults to `true` (enabled by default).

This switch applies to both domain resolution cache (domain -> IP) and reverse lookup cache (IP -> domain), and is only effective when caching is enabled (i.e., constrained by `disableCache`).

> `serveStale`: true | false

Compatibility field. Its behavior is the same as `optimisticCache`. Default is `true`.

If both `optimisticCache` and `serveStale` are set, `optimisticCache` takes precedence.

> `serveExpiredTTL`: number

Validity period for optimistic caching in seconds. Defaults to 0, meaning it never expires.

If caching is enabled and optimistic caching is on: when a cache entry is expired but still within the optimistic-cache window, the stale record is returned immediately and refreshed in the background. This applies to both domain -> IP and IP -> domain reverse cache and can reduce latency.

> `disableFallback`: true | false

`true` disables DNS fallback queries. Defaults to `false` (not disabled).

> `disableFallbackIfMatch`: true | false

`true` disables fallback queries when the DNS server's priority domain list is matched. Defaults to `false` (not disabled).

> `enableParallelQuery`: true | false

`true` enables parallel queries. Defaults to `false` (not enabled).

DNS failover is serial by default, meaning a query is sent to the next server only after the selected DNS server fails or `expectedIPs` and `unexpectedIPs` do not match.

When parallel query is enabled, queries are initiated asynchronously to all selected DNS servers in advance, executing a strategy of "dynamic grouping, intra-group racing, and inter-group fallback".

**Dynamic Grouping**: Adjacent servers in the selected server list are considered the same group if their `clientIp`, `skipFallback`, `queryStrategy`, `tag`, `domains`, `outboundTags`, `expectedIPs`, and `unexpectedIPs` are **exactly** the same.

**Intra-group Racing**: If any DNS server in the same group queries successfully and the IP matches `expectedIPs` and `unexpectedIPs`, the group is considered successful, and results from other servers in the group are ignored.

**Inter-group Fallback**: If the first group is still querying, wait. If the first group succeeds, return the IP. If all servers in the first group fail or IPs do not match, fallback to the next group. Finally, if all groups fail, return an empty resolution.

> `useSystemHosts`: true | false

If true, appends the system hosts file (`%SystemRoot%\System32\drivers\etc\hosts` on Windows, `/etc/hosts` on other systems) to the built-in DNS hosts.

> `tag`: string

For query traffic generated by the built-in DNS, except for `localhost`, `fakedns`, `TCPL`, `DOHL` (including `h2c+local`), and `DOQL` modes, this tag can be used in routing for matching via `inboundTag`. If not set, a randomly generated tag is used.

### DnsServerObject

```json
{
  "address": "1.2.3.4",
  "port": 5353,
  "domains": ["domain:example.com"],
  "expectedIPs": ["geoip:cn"],
  "unexpectedIPs": ["geoip:cloudflare"],
  "skipFallback": false,
  "finalQuery": false,
  "outboundTags": ["proxy-*"],
  "tag": "dns-tag",
  "clientIp": "1.2.3.4",
  "queryStrategy": "UseIPv4",
  "timeoutMs": 4000,
  "disableCache": false
}
```

> `address`: address

The DNS server address. It accepts the same forms as the string entries in `servers` (IP, `localhost`, `tcp://`, `tcp+local://`, `https://`, `h2c://`, `https+local://`, `h2c+local://`, `quic+local://`, `fakedns`).

When the value is a DNS `"IP"` address, such as `"8.8.8.8"`, Acore will use the specified UDP port of this address for DNS queries. The query follows routing rules. Defaults to port 53.

When the value is in the form of `"tcp://host"`, such as `"tcp://8.8.8.8"`, Acore will use `DNS over TCP` for queries. The query follows routing rules. Defaults to port 53.

When the value is in the form of `"tcp+local://host"`, such as `"tcp+local://8.8.8.8"`, Acore will use `TCP Local Mode (TCPL)` for queries. This means the DNS request will **not** pass through the routing component but will request directly via the Freedom outbound to reduce latency. If no port is specified, port 53 is used by default.

When the value is in the form of `"https://host:port/dns-query"`, such as `"https://dns.google/dns-query"`, Acore will use `DNS over HTTPS` (RFC8484, abbreviated as DOH) for queries. Some providers have certificates for IP aliases, so you can write the IP directly, such as `https://1.1.1.1/dns-query`. Non-standard ports and paths can also be used, such as `"https://a.b.c.d:8443/my-dns-query"`.

When the value is in the form of `"https+local://host:port/dns-query"`, such as `"https+local://dns.google/dns-query"`, Acore will use `DOH Local Mode (DOHL)` for queries. This means the DOH request will **not** pass through the routing component but will request directly via the Freedom outbound to reduce latency. Generally suitable for server-side use. Non-standard ports and paths can also be used.

When the value is in the form of `"quic+local://host:port"`, such as `"quic+local://dns.adguard.com"`, Acore will use `DOQ Local Mode (DOQL)` for queries. This means the DNS request will **not** pass through the routing component but will request directly via the Freedom outbound. This method requires the DNS server to support DNS over QUIC. By default, port 853 is used for queries, and non-standard ports can be used.

When the value is `fakedns`, the FakeDNS feature will be used for queries.

::: tip About Local Mode and the Domain of the DNS Server Itself
There are two scenarios for DNS requests sent by the DNS module:

**Local Mode** connections are made directly outwards by the core. In this case, if the address is a domain name, it will be resolved by the system itself. The logic is relatively simple.

**Non-Local** modes will essentially be treated as requests coming from an inbound with the tag `dns.tag` (that is, the `tag` field of `DnsObject` above). They will go through the normal core processing flow and may be assigned by the routing module to a local freedom or other remote outbounds. They will be resolved by the freedom's `domainStrategy` (beware of potential loops) or sent directly as domains to the remote end to be resolved according to the server's own resolution method.

Since it might be difficult for average users to clarify the logic involved, it is recommended (especially in a transparent proxy environment) to **directly set the corresponding IPs for servers with domain names in the `hosts` option of the DNS module** to prevent loops.

Incidentally, DNS requests sent by the DNS module in non-local modes will automatically skip the `IPIfNonMatch` and `IPOnDemand` resolution processes in the routing module. This prevents their resolution from being sent back to the DNS module, causing a loop.
:::

> `port`: number

DNS server port, e.g., `53`. Defaults to `53` if omitted. It only applies to UDP servers given as an IP or domain; for URL forms such as `tcp://`, `tcp+local://`, DOH, DOHL and DOQL, specify the port in the URL.

> `domains`: \[string\]

A list of domains. Domains included in this list will prioritize using this server for queries. The domain format is the same as in [Routing Configuration](/en/config/routing.md#ruleobject). `geosite:` conditions share the GeoSite classification index with routing instead of being expanded entry by entry; the negation of `geosite:!xxx` is ignored here (it is treated as the positive category).

Alias: `domain` (if both are written, they are merged).

> `expectedIPs`:\[string\]

A list of IP ranges. The format is the same as `ip` in [Routing Configuration](/en/config/routing.md#ruleobject).

When configured, Acore DNS will verify the returned IPs and only return addresses included in the `expectedIPs` list.

If `*` exists in the list, and if no IP exists after filtering, the original IP is still returned so that the request does not fail.

Alias: `expectIPs` (takes effect when `expectedIPs` is not written).

> `unexpectedIPs`: [string]

The reverse version of `expectedIPs`. IPs included in this list are removed. The asterisk works the same way.

> `skipFallback`: true | false

`true`: Skip this server during DNS fallback queries. Defaults to `false` (not skipped).

> `outboundTags`: \[string\]

Restricts which outbounds' lookups this server serves. Lookups initiated by an outbound (the `domainStrategy` of `freedom` / `sockopt`, etc.) carry that outbound's tag; as long as any server's `outboundTags` matches the tag, only the matching servers are considered, and they are then ordered according to the processing flow above.

- Each item can be a full outbound tag, `"*"` (matches any outbound), or a pattern containing `*` wildcards (such as `"proxy-*"`);
- When no server matches, all servers may take part; lookups not initiated by an outbound, such as those during routing, are not restricted by this field;
- Alias: `outboundTag` (if both are written, they are merged).

> `timeoutMs`: number

DNS server timeout in milliseconds. Default is 4000 ms.

This does not affect `localhost` DNS (system DNS), which always follows Golang's DNS timeout behavior (cgo and pure go may differ slightly).

> `finalQuery`: true | false

If set to true, the request to this DNS server will be the final attempt and will not trigger fallback behavior.

> `queryStrategy`: "UseIP" | "UseIPv4" | "UseIPv6" | "UseSystem"

If not specified, it inherits from the global configuration; if specified, it allows further limiting the capabilities of this server and setting the default value for IP query types initiated by Acore itself.

Note: It is always constrained by the global `queryStrategy`; a conflict makes the configuration fail to load.

### The following configuration items, if not specified, will inherit from the global configuration, or can override the global configuration here

> `tag`: string

> `clientIp`: string

> `disableCache`: true | false

> `optimisticCache`: true | false

> `serveStale`: true | false

> `serveExpiredTTL`: number
