# Routing

The Acore routing module hands each inbound connection to a specified outbound or balancer according to rules, so that traffic can be split as needed.

A common use is splitting domestic and foreign traffic: connections are identified by conditions such as domain, IP, port and protocol, and then sent to different outbounds.

For an introductory walkthrough of routing, see [A Brief Analysis of Routing](/en/document/level-1/routing-lv1-part1.md).

## RoutingObject

`RoutingObject` corresponds to the `routing` item in the configuration file.

```json
{
  "routing": {
    "domainStrategy": "AsIs",
    "domainRecover": [
      "srcip-resolver",
      "sniffer",
      "fallback-resolver"
    ],
    "rules": [],
    "balancers": []
  }
}
```

> `domainStrategy`: "AsIs" | "IPIfNonMatch" | "IPOnDemand"

Domain resolution strategy. Values are case-insensitive; an omitted or unrecognized value is treated as `"AsIs"`.

- `"AsIs"`: No extra resolution. Only the domain in the destination address, or the domain obtained from sniffing or domain recovery, is used for matching. Default value.
- `"IPIfNonMatch"`: When a full round of matching hits no rule and the connection has a routing domain, the built-in DNS resolves the domain to IPs and a second full round of matching is performed.
- `"IPOnDemand"`: As soon as an IP condition is encountered during matching, the routing domain is resolved to IPs for that condition.

Resolution details:

- Within a rule, IP conditions are evaluated last, so resolution only happens when an IP condition is actually reached. This keeps latency low.
- When the connection already carries a destination IP (the original destination is an IP and the domain comes from `routeOnly` sniffing or `domainRecover`, or a transparent proxy supplies the destination IP), IP conditions use those IPs directly and the routing domain is not resolved. DNS is only queried when the destination address itself is a domain.
- The query type follows the client address family: an IPv4 source queries only A records, an IPv6 source queries only AAAA records, and anything else queries both. The result is further limited by the built-in DNS `queryStrategy`.
- When resolution returns multiple IPs, the rule tries all of them; the IP condition matches if any one of them matches. If resolution fails, the IP condition does not match.
- Queries sent by the built-in DNS itself skip the `IPIfNonMatch` / `IPOnDemand` resolution to avoid loops.

Whether or not resolution happens, routing never rewrites the actual connection destination; the request still goes to the original destination. To re-resolve and dial by the routing domain, use the rule's `reLookup`.

> `domainRecover`: string[]

Ordered domain recovery for IP-only destinations. The first resolver that returns a valid domain wins; later resolvers are not run. If the field is omitted, the order defaults to:

```json
["srcip-resolver", "sniffer", "fallback-resolver"]
```

- `"srcip-resolver"`: uses the latest valid DNS answer for the current source IP and destination IP. Different clients can therefore associate the same destination IP with different domains.
- `"sniffer"`: uses the SNI, HTTP Host or other domain sniffed from this connection. It is skipped when the global sniffer is disabled, the corresponding protocol is not enabled, or sniffing produced no domain.
- `"fallback-resolver"`: uses the latest valid DNS answer for the destination IP across all clients, as a fallback for clients that do not do their own DNS lookups.
- `[]`: disables domain recovery for IP-only destinations.

Names are case-insensitive. Legacy strings remain supported and map strictly as follows:

- `"off"` → `[]`;
- `"SnifferFirst"` → `["sniffer", "srcip-resolver", "fallback-resolver"]`;
- `"IPReDisCover"` → `["srcip-resolver", "fallback-resolver", "sniffer"]`.

For compatibility with old configurations, an explicit empty string `""` and `null` still mean `off`; new configurations should use `[]`.

Notes:
- This field only affects IP-only destinations.
- The array must not contain unknown names or duplicates; otherwise the configuration fails to load.
- DNS associations come from successful answers of the built-in DNS, and from A / AAAA answers returned to clients through the [DNS outbound](/en/config/outbounds/dns.md) (whether hijacked or forwarded `direct`); the latter are also recorded per client source IP for `srcip-resolver`. Associations are updated by answer time and are bounded by DNS TTL and cache capacity (`dns.cacheSize`); reading an association does not refresh it.
- The recovered domain is written to the routing target (RouteTarget) and is used for routing, the firewall and connection statistics. It does not rewrite the actual connection destination.
- If the matched routing rule enables `reLookup`, subsequent behavior still follows the `reLookup` logic.

When several candidate domains exist, the priority for IP-only destinations is determined entirely by the order of the `domainRecover` array.

> `rules`: \[[RuleObject](#ruleobject)\]

An array, where each item is a rule.

For each connection, routing evaluates these rules from top to bottom. When the first effective rule **with a destination** is found, the connection is forwarded to the `destination` it specifies (an outbound or a balancer).

A rule may also have **no destination** and only write a `ruleTag` (rule mark), which later rules can chain on with `requireRuleTag`.

Evaluation order:

1. Dynamic routing rules activated by firewall triggers ([`dynamicRule` of a `firewall` trigger](/en/config/firewall.md#connectiontrigger)) are evaluated first, in activation order;
2. Static rules are then evaluated in configuration order. Families of [Dynamic Rules (dynamicRules)](/en/config/dynamicrules.md) with `target: "routing"` are spliced between static rules at their `position` (by default ahead of all static rules); when evaluation reaches one, it runs if the current connection has a matching instance and is skipped otherwise. Metrics `GET /rules` shows the actual order in `ruleOrder`.

The core builds a candidate index for rules by `inboundTag` and `network` to reduce the cost of large rule sets. The index does not change the order above and does not cache routing decisions.

::: tip
When no rule matches, traffic is sent through the default outbound (the first one in `outbounds`).

If the outbound tag specified by a rule does not exist, the connection is closed; it does not fall back to the default outbound (for example, while a reverse-proxy portal is not ready yet).
:::

> `balancers`: \[ [BalancerObject](/en/config/balancer.md) \]

An array, where each item is a load balancer configuration.

When a rule points to a load balancer, Acore uses that balancer to pick an outbound and then forwards the traffic through it. If the balancer cannot pick an outbound, the connection goes through the default outbound. See [Load Balancing (Balancer)](/en/config/balancer.md).

::: tip
Outbounds and balancers share the `destination` namespace: their tags must not be the same. Loading or hot-reloading routing fails if a balancer tag clashes with an existing outbound tag; adding an outbound whose tag clashes with an existing balancer also fails.

A balancer's `selector` and `fallbackTag` may point to another balancer (nesting). Cycles (such as `A -> B -> A`) are detected at startup and on reload, and are reported as errors.
:::

### RuleObject

```json
{
  "domain": ["baidu.com", "qq.com", "geosite:cn"],
  "ip": ["0.0.0.0/8", "10.0.0.0/8", "fc00::/7", "fe80::/10", "geoip:cn"],
  "port": "53,443,1000-2000",
  "sourcePort": "53,443,1000-2000",
  "localPort": "53,443,1000-2000",
  "network": "tcp",
  "ttl": "1-64",
  "sourceIP": ["10.0.0.1"],
  "localIP": ["192.168.0.25"],
  "user": ["customer:alice"],
  "vlessRoute": "53,443,1000-2000",
  "inboundTag": ["tag-vmess"],
  "protocol": ["http", "tls", "quic", "bittorrent"],
  "alpn": ["h2"],
  "attrs": { ":method": "GET" },
  "process": ["curl"],
  "destination": "direct",
  "ruleTag": "+rule name",
  "requireRuleTag": ["mark-a", "!blocked"],
  "reLookup": false
}
```

::: danger
When multiple attributes are specified, they must **all** be satisfied for the rule to take effect.
:::

A rule must contain at least one match condition (`requireRuleTag` counts; rules using the `vlessRoute` fast-target array are exempt). A rule that has only `destination` / `ruleTag` / `reLookup` and no condition makes the configuration fail to load. For a catch-all rule, use a condition that obviously matches all traffic, such as `"network": "tcp,udp"`.

`"type": "field"` from upstream configurations is not an Acore field; it is ignored and can be omitted.

> `domain`: \[string\]

An array, where each item is a domain match. The rule takes effect when any item matches the target domain. The target domain is the routing target (the domain obtained by sniffing, `domainRecover` or `routeOnly`); if there is none, the domain in the connection destination is used. Available forms:

- Pure string: same as the substring form below, but the `"keyword:"` prefix can be omitted.
- Regular expression: starts with `"regexp:"`, the rest is a regular expression. The rule takes effect when the regular expression matches the target domain. For example, "regexp:\\\\.goo.\*\\\\.com\$" matches "www.google.com" and "fonts.googleapis.com", but not "google.com".
- Subdomain (recommended): starts with `"domain:"`, the rest is a domain. The rule takes effect when this domain is the target domain or one of its subdomains. For example, "domain:example.com" matches "www.example.com" and "example.com", but not "wexample.com".
- Substring: starts with `"keyword:"`, the rest is a string. The rule takes effect when this string matches any part of the target domain. For example, "keyword:sina.com" matches "sina.com", "sina.com.cn" and "www.sina.com", but not "sina.cn".
- Full match: starts with `"full:"`, the rest is a domain. The rule takes effect when this domain exactly matches the target domain. For example, "full:example.com" matches "example.com" but not "www.example.com".
- Dotless domain: starts with `"dotless:"`, the rest is a string that must not contain `.`. The rule takes effect when the domain contains no `.` and this string matches any part of the target domain. For example, "dotless:pc-" matches "pc-alice" and "mypc-alice". Useful for intranet NetBIOS names and similar.
- Predefined domain list: starts with `"geosite:"`, the rest is a category name, such as `geosite:google` or `geosite:cn`. See [Predefined Domain List](#predefined-domain-list) for names and domain lists.
  - Attribute filter: `geosite:category@attribute`, for example `geosite:google@cn`; `@a@b` requires the same entry to carry both attributes.
  - Negation: `geosite:!cn` means "not cn".
  - `geosite:all` matches domains in any category of the data file, and `geosite:!all` matches non-empty domains that belong to no category. Both work even if the data file has no `ALL` category.
- Load domains from a file: in the form `"ext:file:tag"`. It must start with `ext:` (lowercase), followed by the file name and the category name. The file is stored in the [asset directory](/en/config/features/env.md#resource-file-path), uses the same format as `geosite.dat`, and the category must exist in the file. `ext-domain:file:tag` is an equivalent form.
  Negation: `ext:file:!tag`.
- Empty domain: a single `"!"` item matches connections that have "no routing domain" (IP-only destination with no recovered domain). When it appears together with other items, connections without a domain match directly, and connections with a domain are matched against the other items.

::: tip
`"ext:geosite.dat:cn"` is equivalent to `"geosite:cn"`.
:::

::: tip
Before matching, the target domain is lowercased, and so are the `full:` and `domain:` values. `regexp:`, `keyword:` (including pure strings) and `dotless:` values are not converted, so write them in lowercase.
:::

Alias: `domains`

::: tip
Negated domain entries (such as `geosite:!cn` or `ext:file:!tag`) act as exclusions and take precedence over positive matches. If only negated entries are configured, the condition means "match everything except these domains". Connections without a routing domain never match `geosite:` conditions.
:::

> `ip`: \[string\]

An array, where each item represents an IP range. The rule takes effect when any item matches the target IP. Available forms:

- IP: like `"127.0.0.1"`.
- [CIDR](https://en.wikipedia.org/wiki/Classless_Inter-Domain_Routing): like `"10.0.0.0/8"`. You can also use `"0.0.0.0/0"` or `"::/0"` to specify all IPv4 or IPv6 addresses.
- Inclusive IP range: like `"192.168.69.100-192.168.69.200"`. Both endpoints must be in the same address family; IPv4 and IPv6 are both supported. A leading `!` (for example `"!192.168.69.100-192.168.69.200"`) negates it. This form also works in `source`, `sourceIP` and `localIP`.
- Predefined IP list: the release package ships `geoip.dat` (from [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)). Use it like `"geoip:cn"`. It must start with `geoip:` (lowercase), followed by a two-letter country code or another category name in the data file. Category names are case-insensitive; a category that does not exist makes the configuration fail to load.
  - Special value: `"geoip:private"`, which includes all private addresses, such as `127.0.0.1`.
  - Negation with `!`: `"geoip:!cn"` means results not in geoip:cn. Multiple negated items are combined with `AND`, while positive items, and positive items versus all negated items, are combined with `OR`. For example, `ip: ["geoip:!cn", "geoip:!us", "geoip:telegram"]` matches IPs that are neither from China nor from the US, or that are Telegram IPs.
- Negated IP/CIDR: `"!1.2.3.4"` or `"!10.0.0.0/8"` excludes that IP or network. All hand-written negated IPs/CIDRs/ranges in the same list form a single "not in these" condition, which is likewise `OR`-ed with the positive items. To "exclude a small range from a larger network", put the excluded range in an earlier rule.
- Load IPs from a file: in the form `"ext:file:tag"`. It must start with `ext:` (lowercase), followed by the file name and the category name. The file is stored in the [asset directory](/en/config/features/env.md#resource-file-path), uses the same format as `geoip.dat`, and the category must exist in the file. `ext-ip:file:tag` is an equivalent form, and `ext:file:!tag` negation is supported.

::: tip
`"ext:geoip.dat:cn"` is equivalent to `"geoip:cn"`.
:::

> `port`: number | string

Destination port range. Three forms:

- `"a-b"`: a and b are positive integers less than 65536. This is a closed interval; the rule takes effect when the destination port falls within it.
- `a`: a is a positive integer less than 65536. The rule takes effect when the destination port is a.
- A mixture of the two forms above, separated by commas ",". For example: `"53,443,1000-2000"`.

> `sourcePort`: number | string

Source port. Three forms:

- `"a-b"`: a and b are positive integers less than 65536. This is a closed interval; the rule takes effect when the source port falls within it.
- `a`: a is a positive integer less than 65536. The rule takes effect when the source port is a.
- A mixture of the two forms above, separated by commas ",". For example: `"53,443,1000-2000"`.

> `localPort`: number | string

The local inbound port. Same format as `port`/`sourcePort`. Useful when an inbound listens on a port range.

> `network`: "tcp" | "udp" | "icmp" | "tcp,udp,icmp"

Possible values are `tcp`, `udp` and `icmp`. They can be combined with commas or written as a string array. The rule takes effect when the connection uses one of the specified types.

A rule containing only `"network": "tcp,udp,icmp"` can be used as a catch-all that matches every network type currently supported.

Of course, other conditions that obviously match any traffic, such as ports 1-65535 or IPs 0.0.0.0/0 + ::/0, have a similar effect.

> `tcp-first-length`: number | string

For example `"tcp-first-length": "96-607"`. Matches the payload length of the first parsable TCP data segment observed by the built-in TC inbound.
It accepts integers from 1 to 65535, closed ranges and comma-separated unions; `null`, an empty string, zero, reversed ranges and out-of-range values are rejected.
It matches TCP only: when `network` is omitted it still matches only TCP, and explicitly configuring another network is an error.

**eBPF mode only**: it requires an upgraded built-in TC owner,
and a plain-TCP `dokodemo-door` inbound without outer transport encryption, with `sockopt.tproxy: "ebpf"`.
Unknown or old owners, multi-segment aggregation and unsupported paths do not match; the `Read()` length is never used as a substitute.
The length is collected before routing, waiting up to 200 ms for the first segment if necessary, and then outbounds are selected in the normal rule order.
This is only length bucketing, not BT/MSE protocol identification; normal traffic such as Telegram can fall into the same range.
Hot-reloading rules alone cannot make an old eBPF owner start collecting. This condition is shared with the [firewall](/en/config/firewall.md);
see the design document `docs/design/TCP_FIRST_LENGTH.md` for the full definition.

> `ttl`: number | string

Matches the IPv4 TTL or IPv6 Hop Limit observed on the first inbound packet. Supports single values, ranges and comma combinations, such as `64`, `"1-32"` or `"1,32,64-128"`; every value must be between 1 and 255. `hopLimit` is an equivalent alias, but a rule cannot set both fields. The condition also works in firewall rules, in trigger `dynamicRule`s, and in the `trigger` and `rule` of [dynamicRules](/en/config/dynamicrules.md). When TTL rules exist, inbound TTL reception for UDP/ICMP is enabled automatically, but outbound TTL inheritance is not. If the top-level [`packetTTL.enabled: false`](/en/config/packetttl.md) is set explicitly, TTL rules are rejected at startup. TCP TTL can only be matched when the inbound/eBPF data path provides that metadata. When TTL metadata is unavailable, the condition does not match.

> `sourceIP`: \[string\]

An array, where each item represents an IP range. Forms include IP, CIDR, IP range, GeoIP and loading IPs from a file. The rule takes effect when any item matches the source IP.

Alias: `source` (if both are set, `sourceIP` wins)

> `localIP`: \[string\]

Same format as the other IP fields. Specifies the IP used by the local inbound (when listening on 0.0.0.0 for all IPs, different actual incoming IPs produce different localIPs).

Ineffective for UDP (UDP is message-oriented, so it cannot be tracked); it always sees the listening IP. A hint is logged at startup when this condition is configured.

> `user`: \[string\]

An array, where each item is a user identifier. The rule takes effect when any item exactly equals the source user (case-sensitive).

The user identifier is the inbound user's `userTag` (`email` is its compatibility alias). `clients` of VLESS, VMess, Trojan and Shadowsocks, `accounts` of SOCKS / HTTP, and `peers` of WireGuard can all set `userTag`. When it is not set, Acore generates a stable default identifier once the inbound tag is known (such as `<inboundTag>:client:<fingerprint>`), without exposing passwords or UUIDs. Unauthenticated SOCKS / HTTP requests have no user identifier. See the design document `docs/design/USER_ROUTING.md`.

Items starting with `regexp:` are matched as regular expressions (likewise, write `\` as `\\`; see the explanation in the domain section). Items with invalid regular expression syntax are ignored.

> `vlessRoute`: number | string | \[string\]

A VLESS inbound allows the client to change the 7th and 8th bytes of the configured UUID to any value. Server-side routing treats them as vlessRoute data, so users can customize parts of the server's routing without changing any external fields.

```
--------------↓↓↓↓------------------
xxxxxxxx-xxxx-0000-xxxx-xxxxxxxxxxxx
```

The configuration uses the value encoded big-endian as a uint16 (if that is unclear, treat these four hex digits as one hexadecimal number and convert it to decimal), e.g. `0001→1`, `000e→14`, `38b2→14514`. The syntax is the same as `port`, so you can freely specify many segments for routing, just as with ports.

Another source of vlessRoute: a Hysteria inbound uses the 7th and 8th bytes of the user `auth` when it is in UUID format.

**Fast-target array**: `vlessRoute` can also be written as an array of `"port-list:outbound-tag"` strings, selecting the outbound directly by the vlessRoute value:

```json
{
  "inboundTag": ["vless-in"],
  "ruleTag": "vless-fast",
  "vlessRoute": [
    "53:direct",
    "443,1000-2000:proxy"
  ]
}
```

- The port list before the colon uses the same syntax as `port` (single values, commas, ranges); after the colon is the outbound tag;
- When the current vlessRoute value falls within an item's port list, that item's outbound is used directly;
- When no item matches, the rule itself selects no outbound and only records its `ruleTag`; later rules continue to match (they can pick it up with `requireRuleTag`);
- In array mode, `destination` / `outboundTag` / `balancerTag` cannot be set; targets in the array are resolved as outbound tags, and balancers are not supported;
- Array mode only affects routing. To rewrite the VLESS UUID bytes sent to the next hop, use the `vlessRoute` of the `destination` object form.

> `inboundTag`: \[string\]

An array, where each item is a tag. The rule takes effect when any item matches the tag of the inbound. Queries sent by the built-in DNS use `dns.tag`, and connections initiated by a reverse-proxy bridge use the bridge's `tag`; both can be matched here as well.

> `protocol`: \[string\]

<a id="protocol-string"></a>

An array, where each item represents a protocol. The rule takes effect when any protocol matches the protocol type of the current connection.

The protocol type usually comes from traffic sniffing. Protocol detection is controlled centrally by the top-level `sniffer`; routing rules only consume the results and never start or re-enable a disabled detector.

For the supported protocol values, enablement conditions, and the sniffing process and code paths of each protocol, see [Sniffing](/en/config/sniffing.md).

Extra syntax:

- Matching uses a prefix strategy (case-sensitive): for example, `http` matches `http1` / `http2`, and `postgres` matches `postgres+ssl`;
- `alpn` / `alpn:xxx` / `alpn=xxx`: based on `attrs["alpn"]` written by sniffing.
- `alpn`: matches as long as the connection has any extracted ALPN;
- `alpn:xxx` / `alpn=xxx`: prefix match (case-insensitive), for example `alpn:h2` or `alpn:apns-security-v3`;
- `ech:present` (legacy form `ech`): matches `attrs["ech"] == "present"`. ECH sniffing is currently disabled and sniffers no longer write this attribute, so the positive condition never matches from sniffing results, and `!ech:present` does not prove the absence of ECH;
- `!` negation: forms such as `!http` and `!alpn:h2` are supported. The semantics are:
  - With both positive and negated items: at least one positive item must match, and no negated item may match;
  - With only negated items: the rule matches as long as no negated item matches.

`ech:present` is kept in the rule syntax only so that old configurations still load. It shares the matcher with the firewall and is not a global sniffer protocol name.
For why it was disabled and compatibility notes, see [ECH extension evidence](/en/config/sniffing.md#ech).

<a id="protocol-unknown"></a>

#### `unknown`: Matching an Empty Protocol

`"protocol": ["unknown"]` is a reserved value of the rule matcher. It means exactly that
`routing.Context.GetProtocol()` returns an empty string at rule evaluation time. `"protocol": ["!unknown"]`
means the protocol field is non-empty. The keyword must be written in lowercase `unknown` and is not an ordinary protocol-name prefix;
it does not match non-empty protocol values such as a literal `unknown` or `unknown-wire`.

| Configuration | Matches when |
| --- | --- |
| `["unknown"]` | protocol is empty |
| `["!unknown"]` | protocol is non-empty |
| `["unknown", "bittorrent"]` | protocol is empty, or identified as BitTorrent |
| `["!unknown", "!tls", "!http"]` | protocol is non-empty and is neither TLS nor HTTP |
| `["unknown", "!unknown"]` | never matches; negated exclusion wins |

- Normal dispatch performs rule matching after global sniffing finishes or is skipped, and after domain recovery. `unknown`
  does not extend sampling, read extra data or wait for bidirectional traffic, and does not cause established connections to be re-routed.
- Sniffing disabled, protocol not enabled, timeouts, insufficient payload or no match can all leave the protocol empty.
  `unknown` **does not guarantee that every detector has fully inspected the traffic, nor does it indicate malicious traffic**.
- Connection management displays an empty protocol as `unknown` without writing it back into the underlying protocol field; the inbound name is shown separately.
  Non-empty `flow:*` values are still non-empty protocols and do not count as `unknown`. Mixed groups show `mixed`; check the individual connections.
- Domain, ALPN / JA4 attributes and inbound type are independent of the empty protocol. A domain recovered from DNS associations does not mean the protocol was identified;
  to also require no domain, add `"domain": ["!"]`.
- Already written non-empty classifications such as `fakedns` are not `unknown`. The panel's `dokodemo-door`
  is a fallback display of the inbound type and cannot replace an empty-protocol condition.
- This is a rule condition shared by routing and the firewall, not a sniffer or `flow:` detector;
  it cannot be put in `sniffer.protocols` / `sniffer.excludeProtocols`. Internally the protocol stays an empty string
  and is not rewritten to `unknown`, which preserves the admission logic of existing flow detection.
- Works for TCP, UDP and ordinary TProxy; eBPF is not required. Matching adds no connection state, timers, locks or goroutines;
  the attribute table is only read when the rule contains an `alpn` condition.

Changing `["!tls", "!http"]` to `["unknown"]` narrows the scope: already identified SSH, MMTLS,
BitTorrent and so on are no longer matched by the condition. To block identified BT, keep the BT rule or use the union form from the table above.

For full ALPN examples and notes, see [Sniffing / ALPN Matching](/en/config/sniffing.md#sniffing-alpn-section).

Example (match "ALPN other than h2"):

```json
{
  "routing": {
    "rules": [
      {
        "protocol": ["!alpn:h2"],
        "destination": "non-h2-upstream"
      }
    ]
  }
}
```

> `alpn`: \[string\]

Shorthand for ALPN conditions. Each item automatically gets an `alpn:` prefix (items already written as `alpn`, `alpn:xxx` or `alpn=xxx` are kept as is), `!` negation is supported, and the items are then **merged into this rule's `protocol` list**. For example, `"alpn": ["h2", "!h3"]` is equivalent to appending `"alpn:h2", "!alpn:h3"` to `protocol`.

Because they are merged into the same list, positive items in `alpn` and positive items in `protocol` are combined with `OR`, and negated items still veto the whole protocol condition. To express "TLS and ALPN is h2", use `protocol: ["tls"]` together with `attrs: {"alpn": "^h2$"}`. Empty items, or items consisting only of `!`, make the configuration fail to load.

> `attrs`: object

<a id="routing-attrs-field"></a>

A JSON object whose keys and values are strings, used to match the connection's attribute table. The rule matches when the attribute table contains all specified keys and each key's value matches the corresponding regular expression. Keys are case-insensitive; values are regular expressions (RE2 syntax) evaluated as "contains" matches, so write `^...$` for an exact match. Values must be valid regular expressions.

`attrs` is a match condition of the routing rule itself (configured in `routing.rules.attrs`); attribute values are written at runtime by inbounds, sniffing and the dispatcher:

- HTTP request headers (keys are lowercase header names) and the pseudo-headers `:method` and `:path`: provided directly for non-CONNECT requests on the HTTP inbound; other inbounds need the global sniffer to enable `http` and recognize an HTTP/1.x request (HTTP/2 provides no request headers);
- `alpn`: the ALPN from TLS / DoT / QUIC / HTTP sniffing results;
- `tls_sni` (`1`: the ClientHello contains SNI; `0`: no SNI) and `tls_version` (such as `1.2` / `1.3`): written by TLS sniffing, useful for routing by TLS version;
- `ja4`: the JA4 fingerprint of the TLS / QUIC ClientHello, computed when the global `sniffer.attributes` selects `ja4` (selected by default), regardless of whether any rule references it;
- `ja4_tag`: the tag of the JA4 fingerprint in `ja4.db` (tags referenced by rules take precedence, otherwise one is chosen automatically).

#### `attrs.ja4` Matching Semantics (Current Implementation)

`routing.rules.attrs.ja4` is parsed uniformly according to these rules:

1. If the value is a standard JA4 fingerprint (like `t13d1516h2_8daaf6152771_e5627efa2ab1`), it is matched as an **exact fingerprint** (case-insensitive).
2. If the value is not a fingerprint, it is treated as a **tag match**; by default the fingerprint set for that tag is looked up in `ja4.db` in the asset directory (hash matching, no large regex scans).
3. If the value is already an internally encoded reference (`acore.internal.ja4db...`), it is matched directly by the encoded content (advanced use).

Notes:

- Tag matching is case-insensitive (tags are normalized to lowercase internally).
- The old forms `ja4:tag` / `ext-ja4:file:tag` are no longer parsed; the whole string is looked up as a tag name. Just write the tag itself.
- For example, `"ja4": "threat:malware"` means "match every fingerprint under the `threat:malware` tag in `ja4.db`".
- An empty string `""` matches any connection that has a JA4 fingerprint.
- `ja4.db` is not included in the release package. You have to provide a precompiled binary JA4 database yourself: put it in the asset directory, or download it with the `ja4` type of [`subscription.database`](/en/config/subscription.md#ja4-subscription-compile-flow). The subscription only validates the binary file and writes it as is; it does not compile JSON or text into `ja4.db` (`sourceType: "json"` is rejected; see `PrepareForSubscription` in `common/ja4db`). If a tag referenced by a rule does not exist in `ja4.db`, or the file is missing, the configuration fails to load.

Examples:

```json
{
  "attrs": {
    "ja4": "t13d1516h2_8daaf6152771_e5627efa2ab1"
  },
  "destination": "direct"
}
```

```json
{
  "attrs": {
    "ja4": "threat:malware"
  },
  "destination": "block"
}
```

```json
{
  "attrs": {
    "ja4": "ua:family:chromium-597"
  },
  "destination": "proxy"
}
```

For the full list of `routing.rules.attrs` sources and more examples (including TLS/JA4), see [Sniffing / attrs (Readable by Routing)](/en/config/sniffing.md#sniffing-attrs-section). Reading the two pages together is recommended.

> `process`: \[string\]

If the connection originates from the local machine, match its process. If it does not originate locally, the condition simply fails. Only TCP / UDP connections are supported.

Currently only available on Android: the app embedding Acore must register a process lookup callback, and the process name is then the UID of the owning app (a decimal string). On other platforms, including Linux and Windows, the process owning a connection cannot be found, so the condition always fails and `unable to find local process` is logged.

This option is an array, where each item uses one of three matching modes.

1. No slash: matches the process name.
2. Contains a slash and does not end with one: matches the absolute path.
3. Contains a slash and ends with one: matches a folder; every process under that folder matches.

Notes:

- All items are case-sensitive.
- Paths always use the forward slash `/`.
- When matching by process name, the core automatically strips the `.exe` suffix; with absolute paths it does not.

Special syntax sugar:

- `self/` matches the current Acore process itself (by PID), which is very useful for avoiding routing loops.

> `destination`: string | object

The routing target: the tag of an outbound or a balancer. The core first looks it up as a balancer and, if none is found, treats it as an outbound tag.

Two forms:

- String: `"destination": "proxy"`;
- Object: `"destination": { "tag": "proxy", "vlessRoute": "0xffff" }`.
  - `tag`: required, the outbound or balancer tag;
  - `vlessRoute`: optional, 0–65535. When the finally selected outbound is VLESS, this value is written big-endian into the 7th and 8th bytes of the UUID before the request is sent, so the next hop can route by `vlessRoute`; it has no effect when the final outbound is not VLESS. It can be a number or a string; strings may use `0x`-prefixed hexadecimal (hexadecimal must be quoted in JSON). Strings are parsed by prefix: `0x` is hexadecimal, `0o` or a leading `0` is octal, `0b` is binary, and anything else is decimal. So when copying four hex digits from a UUID, add `0x` (`"0010"` is octal 8; `"0x0010"` is 16).

Without `vlessRoute`, the object form is equivalent to the string form.

Compatibility fields: `outboundTag` / `balancerTag` still work, resolved in the order `destination` → `outboundTag` → `balancerTag`. Setting more than one of them in the same rule with different values makes the configuration fail to load; a `balancerTag` pointing to a non-existent balancer is also an error.

If none of the three is set (and the `vlessRoute` fast-target array is not used), `ruleTag` is required (for rule-chain marking).

> `ruleTag`: string

Optional. Names this rule, and can be depended on by `requireRuleTag` in a rule chain.

If set, hitting a rule with a destination logs `Hit route rule: [ruleTag] ...` at the Info level, which helps debug exactly which rule routing hit; connection management also shows the matched `ruleTag`.

Rule-tag syntax:

- A `ruleTag` starting with `+` **marks** the routing chain after it matches, after which only rules containing `requireRuleTag` are processed; the name without `+` is used when recording and referencing it;
- A `ruleTag` must not start with `!` (`!` is used for the exclusion semantics of `requireRuleTag`); otherwise the configuration fails to load.
- In the startup configuration, several rules may share the same `ruleTag` (they share one mark). However, when adding or replacing rules through the API (`acore api adrules`), or hot-reloading routing through `/core/hotreload` of [metrics](/en/config/metrics.md), a `ruleTag` must not duplicate an existing rule or another rule in the same batch; duplicates are rejected. Keep `ruleTag`s unique in configurations that will be hot-reloaded. `acore api rmrules <ruleTag>` removes rules by `ruleTag`.

> `requireRuleTag`: \[string\]

Depends on `ruleTag`s hit by earlier rules, with exclusion semantics:

- `["tagA"]`: tagA must have been hit
- `["tagA", "tagB"]`: either one being hit is enough
- `["!tagB"]`: tagB must not have been hit
- Mixed: `["tagA", "!tagB"]`

> `reLookup`: bool

When `true` and this rule matches, if the routing target (RouteTarget) is a domain, the outbound's actual destination is changed to that domain, and the outbound re-resolves it before dialing (if the outbound has no `domainStrategy`, it resolves with `UseIP`). This is commonly used when `routeOnly` or `domainRecover` yields a domain and you want to connect using the domain's latest resolution.

It has no effect when the routing target is not a domain.

### Load Balancing

For load balancer configuration, see [Load Balancing (Balancer)](/en/config/balancer.md).

### Rule Chain Example (ruleTag / requireRuleTag)

```json
{
  "routing": {
    "rules": [
      {
        "domain": ["geosite:google"],
        "ruleTag": "mark-google"
      },
      {
        "domain": ["geosite:openai"],
        "ruleTag": "+mark-openai"
      },
      {
        "requireRuleTag": ["mark-openai", "!blocked"],
        "destination": "direct",
        "ruleTag": "final"
      },
      {
        "requireRuleTag": ["!final"],
        "destination": "proxy"
      }
    ]
  }
}
```

Notes:

- Rules without `destination` only mark a `ruleTag`;
- After a `+ruleTag` rule matches, only rules with `requireRuleTag` continue to be evaluated;
- `requireRuleTag` supports negated `!tag` conditions.

### Predefined Domain List

The release package ships `geosite.dat` (from [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat), based on [v2fly/domain-list-community](https://github.com/v2fly/domain-list-community)), placed in the asset directory. The file contains some common domain names. Usage: `geosite:category`, e.g. `geosite:google` applies routing or DNS filtering to the domains in the `google` category of the file.

Common categories include:

- `category-ads`: common advertising domains.
- `category-ads-all`: common advertising domains, plus domains of advertising providers.
- `cn`: the union of `geolocation-cn` and `tld-cn`.
- `apple`: the vast majority of Apple domains.
- `google`: the vast majority of Google domains.
- `microsoft`: the vast majority of Microsoft domains.
- `facebook`: the vast majority of Facebook domains.
- `twitter`: the vast majority of Twitter domains.
- `telegram`: the vast majority of Telegram domains.
- `geolocation-cn`: common mainland China site domains.
- `geolocation-!cn`: common non-mainland-China site domains.
- `tld-cn`: top-level domains managed by CNNIC for mainland China, such as domains ending in `.cn` or `.中国`.
- `tld-!cn`: top-level domains not used in mainland China, such as domains ending in `.tw` (Taiwan), `.jp` (Japan), `.sg` (Singapore), `.us` (USA), `.ca` (Canada), etc.

Besides the categories in the data file, Acore also provides the virtual category `all` (see the `domain` section above).

GeoSite builds a shared index at configuration time: each flow with a domain is classified only once, and routing, the firewall, DNS and connection statistics reuse the same classification result. After replacing the data file, reload the configuration or restart. For implementation details, see the design documents `docs/design/GEOSITE_CLASSIFICATION.md` and `docs/design/GEOIP_CLASSIFICATION.md`.

You can also view the complete domain list here: [Domain list community](https://github.com/v2fly/domain-list-community).
