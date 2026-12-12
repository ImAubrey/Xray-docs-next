# Firewall

`firewall` is a top-level module separate from `routing`. After routing has selected an outbound, it applies further admission control, connection limits and real-time traffic interception to the connection.

It reuses most of the field-matching syntax of [routing rules](/en/config/routing.md#ruleobject), but the result of a rule is no longer "which outbound to choose". Instead, it performs one of the firewall actions `mark`, `allow`, `block`, `limit`, `speed` and `trigger`.

Even when the configuration has no `firewall`, the core installs an empty firewall runtime, so rules can later be loaded directly through `/core/hotreload` of Metrics (target `firewall`).

## Execution Order

- `routing` first selects an outbound or balancer according to its rules.
- `firewall` then makes its decision based on the current connection context and the routing result.
- When the eBPF first-segment metadata conditions are met, `flow:bittorrent-mse` makes its admission decision before the outbound handler is called, reusing the 96-byte prefix already cached by global sniffing; the stream is not read again.
- Some `flow:*` rules keep observing traffic in both directions, so a connection can still be interrupted midway even after forwarding has started.
- `firewall` and `routing` share the existing sniffing results; a separate round of sniffing is not performed for the same connection.
- The trigger check of [Dynamic Rules (dynamicRules)](/en/config/dynamicrules.md) runs right before the firewall decision; families with `target: "firewall"` are spliced into `firewall.rules` at their `position` and evaluated in the same order as static rules.

::: tip TCP first-segment length (`tcp-first-length`)
`tcp-first-length` shares the first-segment length matcher with routing, for example `"tcp-first-length": "96-607"`.
**This feature is eBPF-only**: it requires the built-in TC program (see [eBPF Transparent Proxy](/en/config/ebpftproxy.md)) and a plain TCP `dokodemo-door` inbound with `sockopt.tproxy: "ebpf"`. The length is collected before route selection; a firewall `block` runs before the outbound dial.
An unknown length does not match; it cannot fall back to the length of a `Read()`, and a connection cannot be identified as BT from the length alone.
Plain TPROXY/redirect, older TC programs, packet aggregation and unsupported inbound paths are not guaranteed to provide this field.
The wait for the first segment is at most 200 ms; it never waits indefinitely for the server to send first.
:::

## FirewallObject

`FirewallObject` corresponds to the `firewall` item in the configuration file.

```json
{
  "firewall": {
    "rules": [
      {
        "source": ["192.168.1.10/32"],
        "action": "limit",
        "ruleTag": "src-active",
        "limit": {
          "key": "srcIp",
          "mode": "activeConnections",
          "maxConnections": 100
        }
      },
      {
        "source": ["192.168.1.10/32"],
        "action": "limit",
        "ruleTag": "src-burst",
        "limit": {
          "key": "srcIp",
          "mode": "newConnections",
          "windowSeconds": 30,
          "maxConnections": 20
        }
      },
      {
        "protocol": ["flow:trojan-tls-in-tls"],
        "action": "block",
        "ruleTag": "trojan-killer"
      },
      {
        "protocol": ["flow:shadowsocks"],
        "action": "block",
        "ruleTag": "ss-detector"
      },
      {
        "domain": ["geosite:cn"],
        "ruleTag": "+mark-cn"
      },
      {
        "requireRuleTag": ["mark-cn"],
        "action": "allow",
        "ruleTag": "allow-cn"
      }
    ]
  }
}
```

> `rules`: \[[RuleObject](#ruleobject)\]

An array in which each item is a firewall rule. Rules are matched from top to bottom, and evaluation stops at the first terminating action.

The terminating actions are:

- `allow`
- `block`
- `limit` once the limit is exceeded

`mark` is not a terminating action; it only records the `ruleTag` and continues with the following rules.

## RuleObject

`firewall.rules` uses the same flat field layout as `routing.rules`; no extra `match` wrapper is needed.

`enable` is an optional configuration switch. The rule is enabled when the field is missing or `true`; only `"enable": false` causes the rule to be ignored at load time. It is not a match field and does not become part of the runtime rule.

```json
{
  "domain": ["geosite:cn"],
  "ip": ["geoip:private"],
  "source": ["192.168.1.0/24"],
  "sourcePort": "1-65535",
  "localIP": ["192.168.0.1"],
  "localPort": "443",
  "port": "80,443",
  "network": "tcp",
  "ttl": "1-64",
  "user": ["user@example.com"],
  "vlessRoute": "1-128",
  "inboundTag": ["socks-in"],
  "protocol": ["http", "tls", "bittorrent", "alpn:h2", "flow:trojan-tls-in-tls"],
  "attrs": { ":method": "GET" },
  "process": ["curl"],
  "ruleTag": "sample",
  "requireRuleTag": ["mark-a"],
  "action": "block"
}
```

### Supported Match Fields

`firewall` supports the field-rule match items of `routing`, including:

- `domain` / `domains`
- `ip`
- `source` / `sourceIP`
- `sourcePort`
- `localIP`
- `localPort`
- `port`
- `network`
- `ttl` / `hopLimit`
- `user`
- `vlessRoute`
- `inboundTag`
- `protocol`
- `attrs`
- `process`
- `ruleTag`
- `requireRuleTag`

The detailed matching semantics of these fields, including `geoip` / `geosite` references, `attrs`, `ALPN`, `process` and so on, follow the [routing](/en/config/routing.md) and [sniffing](/en/config/sniffing.md) documentation directly.

However, `firewall` has no `domainStrategy` of its own. It only decides based on the facts that `routing` has already produced:

- `domain` rules match the currently known domain
- `ip` rules only match a destination IP that already exists in the current context
- `firewall` never performs an additional DNS resolution for rule matching

The chained matching semantics of `ruleTag` and `requireRuleTag` are the same as in [routing](/en/config/routing.md#rule-chain-example-ruletag-requireruletag):

- A plain `ruleTag` records the tag for later `requireRuleTag` rules.
- When a `ruleTag` starting with `+` (for example `+mark-cn`) matches, evaluation switches to a mode that only continues with rules that have `requireRuleTag`.

### Unsupported Fields

The following fields control the routing destination and do not apply to `firewall`; writing them causes an error:

- `destination`
- `outboundTag`
- `balancerTag`
- `reLookup`

## action

> `action`: `"mark"` | `"allow"` | `"block"` | `"limit"` | `"speed"` | `"trigger"`

- `mark`: Only records the `ruleTag` and continues evaluating the following rules.
- `allow`: Allows the connection immediately and ends `firewall` evaluation.
- `block`: Blocks immediately; when matched by a `flow:*` rule, it can also interrupt a connection midway after forwarding has started.
- `limit`: Reads the connection counter; blocks if the threshold is exceeded, and otherwise continues evaluating the following rules.
- `speed`: Limits the upload/download byte rate per configured group, then continues evaluating the following rules.
- `trigger`: After the connection count or bandwidth stays above a threshold, applies a temporary block or rate-limit action to the matching bucket, or temporarily enables a dynamic routing rule.

Values are case-insensitive; `allow` can also be written as `accept`, and `block` as `deny` / `reject`.

If a rule only needs to set a tag, `action` can be omitted; when `ruleTag` is present, the rule is then treated as `mark` by default. Loading fails when both `action` and `ruleTag` are empty, or when `action: "mark"` has no `ruleTag`.

The `limit`, `speed` and `trigger` objects may only appear together with the corresponding `action`; otherwise an error is reported.

## SpeedLimit

When `action` is `speed`, a `speed` object must also be provided. Rates are in bytes per second; upload and download can be limited separately, and a direction with value `0` is not limited by this rule.

```json
{
  "source": ["192.168.69.0/24"],
  "action": "speed",
  "ruleTag": "lan-speed",
  "speed": {
    "key": "srcIp",
    "uploadBps": 1048576,
    "downloadBps": 5242880,
    "burstBytes": 65536
  }
}
```

- `key`: `"srcIp"`, `"dstIp"`, `"srcDstIp"`, `"srcPrefix"` or `"dstPrefix"`, with the same grouping semantics as `ConnectionLimit`. All connections in the same bucket share one token bucket. `countBy` is an alias of `key` (used when `key` is empty).
- `uploadBps` / `downloadBps`: Bytes per second for the corresponding direction; at least one must be greater than `0`.
- `burstBytes`: Optional burst capacity. When omitted, it is one tenth of the larger of the upload and download rates, and no smaller than the internal buffer size.

`speed` takes effect as soon as it matches, and firewall evaluation continues. When you need "act only after the rate stays above a threshold", use the bandwidth trigger described later.

## ConnectionLimit

When `action` is `limit`, a `limit` object must also be provided.

```json
{
  "source": ["192.168.1.10/32"],
  "action": "limit",
  "ruleTag": "src-burst",
  "limit": {
    "key": "srcIp",
    "mode": "newConnections",
    "windowSeconds": 30,
    "maxConnections": 20
  }
}
```

> `limit.key`: string

The bucketing method. Supports `"srcIp"`, `"dstIp"`, `"srcDstIp"`, all port-bearing four-tuple combinations, `"srcPrefix"`, `"dstPrefix"`, `"dstDomain"` and `"srcIpDstDomain"`. Values are case-insensitive, `_`, `-` and spaces are ignored, and the long forms (such as `sourceIp`, `destinationPrefix`) are also accepted. `limit.countBy` is an alias of `key`.

`limit` only counts traffic selected by **this rule**: connections are first filtered by the rule's match fields and then counted in buckets by `key`. When the same source accesses destinations outside this rule, that does not consume this rule's quota.

- `srcIp`
  Counts by the source IP of the current connection.
- `dstIp`
  Counts by the destination IP of the current connection.
- `srcDstIp`
  Counts by the pair "source IP + destination IP".
- Port combinations
  `srcPort`, `srcIpSrcPort`, `srcPortDstIp`, `srcIpSrcPortDstIp`, `dstPort`, `srcIpDstPort`, `srcPortDstPort`, `srcIpSrcPortDstPort`, `dstIpDstPort`, `srcIpDstIpDstPort`, `srcPortDstIpDstPort` and `srcIpSrcPortDstIpDstPort` all bucket by the actual four-tuple fields. `srcIpDstIp` is still accepted as an alias of `srcDstIp`.
- `srcPrefix`
  Counts by the `source` / `sourceIP` CIDR prefix that the source IP of the current connection matches.
- `dstPrefix`
  Counts by the `ip` CIDR prefix that the destination IP of the current connection matches.
- `dstDomain`
  Counts by the destination domain of the current connection; how domains are normalized is determined by `limit.domainType`.
- `srcIpDstDomain`
  Counts by "source IP + destination domain" (alias `srcDstDomain`).

More specifically:

- `srcIp`
  Needs no extra prefix configuration. Any connection with a source IP is counted.
- `dstIp`
  The current connection context must already contain a destination IP. If the destination is still only a domain with no usable IP yet, the rule does not match.
- `srcDstIp`
  Requires both a source IP and a destination IP on the current connection; the destination side has the same restriction as `dstIp`.
- `srcPrefix`
  A `source` or `sourceIP` CIDR list must be given explicitly in the same rule. The current connection is grouped and counted by the most specific prefix it matches.
- `dstPrefix`
  An `ip` CIDR list must be given explicitly in the same rule. The current connection is grouped and counted by the most specific prefix it matches.
- `dstDomain` / `srcIpDstDomain`
  The current connection must already have a destination domain (from the original destination, sniffing, or DNS recovery); connections without a domain are not counted and not limited.

`srcPrefix` / `dstPrefix` have extra restrictions:

- `srcPrefix` requires custom `source` or `sourceIP` CIDRs to be given explicitly in the same rule.
- `dstPrefix` requires custom `ip` CIDRs to be given explicitly in the same rule.
- These prefix rules do not accept `geoip`, `ext:*`, negated CIDRs (`!1.2.3.0/24`) or `startIP-endIP` ranges as prefix sources.

Example:

```json
{
  "rules": [
    {
      "source": ["192.168.1.10/32"],
      "action": "limit",
      "limit": { "key": "srcIp", "mode": "activeConnections", "maxConnections": 100 }
    },
    {
      "ip": ["198.51.100.10/32"],
      "action": "limit",
      "limit": { "key": "dstIp", "mode": "activeConnections", "maxConnections": 20 }
    },
    {
      "source": ["192.168.1.10/32"],
      "ip": ["198.51.100.10/32"],
      "action": "limit",
      "limit": { "key": "srcDstIp", "mode": "activeConnections", "maxConnections": 10 }
    },
    {
      "sourceIP": ["192.168.10.0/24", "192.168.20.0/24"],
      "action": "limit",
      "limit": { "key": "srcPrefix", "mode": "activeConnections", "maxConnections": 50 }
    },
    {
      "ip": ["198.51.100.0/24", "203.0.113.0/24"],
      "action": "limit",
      "limit": { "key": "dstPrefix", "mode": "activeConnections", "maxConnections": 30 }
    }
  ]
}
```

> `limit.domainType`: `"root"` | `"exact"` | `"wildcard"`

Only valid when `key` is `dstDomain` / `srcIpDstDomain`; otherwise an error is reported. Determines how destination domains are grouped into the same bucket:

- `root` (default, alias `rootDomain`): Grouped by registrable domain (eTLD+1); for example, `a.b.example.co.uk` counts toward `example.co.uk`.
- `exact` (aliases `full`, `domain`): Counted by the full domain.
- `wildcard` (aliases `wild`, `suffix`, `pattern`): Grouped by a wildcard one level up; for example, `a.b.example.com` counts toward `*.b.example.com`, and `example.com` toward `*.example.com`.

> `limit.mode`: `"activeConnections"` | `"newConnections"`

- `activeConnections` (default, alias `active`): Counts the connections that are currently still active.
- `newConnections` (alias `new`): Counts the connections newly established within a sliding time window. The window counts are kept in the firewall runtime and are cleared when the firewall rules are reloaded.

> `limit.windowSeconds`: number

Required when `mode = "newConnections"`; the length of the time window in seconds. It must not be set with `activeConnections`.

> `limit.maxConnections`: number

The threshold; must be greater than `0`. When the count is greater than this value, the current connection is blocked.

## ConnectionTrigger

When `action` is `trigger`, a `trigger` object must also be provided. When `trigger.metric` is omitted, it is the original connection-count trigger; when set to `"bandwidth"`, it is a bandwidth trigger. A connection-count trigger shares one counter across the whole rule by default; with `trigger.key` set, independent counting buckets can be built from any non-empty combination of the TCP/UDP four-tuple fields.

```json
{
  "ip": ["geoip:telegram"],
  "action": "trigger",
  "ruleTag": "telegram-circuit-breaker",
  "trigger": {
    "key": "srcIpDstPort",
    "mode": "newConnections",
    "windowSeconds": 60,
    "maxConnections": 100,
    "sustain": "3m",
    "blockMinutes": 10
  }
}
```

- `key`: Default `"ruleWide"` (aliases `rule`, `global`). The four-tuple fields are combined in the canonical order `srcIp`, `srcPort`, `dstIp`, `dstPort`; all 15 non-empty combinations from a single field up to `"srcIpSrcPortDstIpDstPort"` (alias `fourTuple`) are supported.
- `mode`: `"activeConnections"` (default) or `"newConnections"`.
- `windowSeconds`: Required only when `mode = "newConnections"`.
- `maxConnections`: Must be greater than `0`; the trigger condition is entered when the count is greater than this value.
- `sustain`: Optional duration for which the threshold must be exceeded continuously, written as a positive integer followed by `ms`, `s`, `m`, `h` or `d`, for example `"2ms"`, `"2s"`, `"2m"`, `"2h"`, `"2d"`. If the count drops back within the threshold during observation, the timer resets immediately; when not configured, exceeding the threshold triggers immediately.
- The old fields `sustainSeconds` and `sustainMinutes` remain supported. Only one of them can be set, and neither can be combined with `sustain`.
- `blockSeconds` / `blockMinutes`: The required fixed block duration; the two units cannot be set together. When `dynamicRule` is configured, this is how long the dynamic rule stays in effect.
- `dynamicRule`: Optional; see [Dynamic Routing Rules](#dynamic-routing-rules-dynamicrule) below.

When a bucketed trigger fires, the runtime only interrupts connections that were selected by the same rule and belong to the same key bucket; `ruleWide` keeps the old behavior of interrupting all connections matched by the rule. During the block, new matching traffic in the same bucket is blocked directly from in-memory state, without rescanning the connection table and without extending the current block.

`port` / `sourcePort` still accept ranges such as `"1024-9999"`; they filter the traffic first. When the key includes a port, a separate bucket is built for each actual port in the range; when it does not, the whole range shares the bucket formed by the other fields. For example, `port: "1024-9999"` with `key: "srcIpDstPort"` means "count separately for each source IP and each actual destination port".

`dynamicRule` only supports `key: "ruleWide"`, so that a bucketed trigger cannot accidentally activate a dynamic routing rule with global scope.

### Dynamic Routing Rules (dynamicRule)

Instead of blocking traffic, a connection-count trigger can temporarily enable a routing rule when it fires. `dynamicRule` is a complete routing field rule (written the same way as [`routing.rules`](/en/config/routing.md#ruleobject)); it must have a non-empty `ruleTag` and an `outboundTag` or `balancerTag` target (which can point to a load balancer).

- Only connection-count triggers are supported (it cannot be used with `metric: "bandwidth"`), and `key` must be `ruleWide`.
- Once triggered, the dynamic rule is in effect for the duration given by `blockSeconds` / `blockMinutes` and takes precedence over all static routing rules (including the DNS second-pass match); while it is in effect, the trigger itself does not block traffic.
- When the rule is enabled, existing packet-type connections that match the dynamic rule are closed so that their next packet is routed again.
- Dynamic rules are kept only in memory and are removed when they expire, when the firewall is reloaded, or when it is turned off. Active dynamic rules appear in `dynamicRules` of Metrics `GET /rules` / `GET /rules/runtime`.

::: tip
To apply a rule per source, per destination network or other value, to insert a firewall rule, or to keep a rule only while the triggering connection lives, use the separate [Dynamic Rules (dynamicRules)](/en/config/dynamicrules.md) module; see [the comparison](/en/config/dynamicrules.md#vs-firewall-trigger).
:::

In the following example, ICMP is normally silenced (blackhole). When more than 9 matching connections persist for 10 seconds, ICMP is answered for 60 seconds by a blackhole that sends echo replies:

```json
{
  "outbounds": [
    { "tag": "icmp-silent", "protocol": "blackhole" },
    {
      "tag": "icmp-echo",
      "protocol": "blackhole",
      "settings": {
        "response": { "type": "icmp", "icmp": "echo-request", "delay": "1ms" }
      }
    }
  ],
  "routing": {
    "rules": [
      {
        "ruleTag": "static-icmp-silent",
        "sourceIP": ["172.19.0.111/32"],
        "network": "icmp",
        "outboundTag": "icmp-silent"
      }
    ]
  },
  "firewall": {
    "rules": [
      {
        "ruleTag": "icmp-echo-trigger",
        "sourceIP": ["172.19.0.111/32"],
        "network": "icmp",
        "action": "trigger",
        "trigger": {
          "mode": "activeConnections",
          "maxConnections": 9,
          "sustain": "10s",
          "blockSeconds": 60,
          "dynamicRule": {
            "ruleTag": "dynamic-icmp-echo",
            "sourceIP": ["172.19.0.111/32"],
            "network": "icmp",
            "outboundTag": "icmp-echo"
          }
        }
      }
    ]
  }
}
```

Rules with `sustain*` use a shared deadline queue; the runtime timer sleeps until the nearest window expiry, sustain expiry or unblock time and does not poll all connections. As a result, the trigger fires on time even if no new connection arrives when the observation period ends. Trigger counts, observation timers and block states are all kept only in memory; reloading the firewall rules clears them.

When a connection trigger takes effect, the connections in the matched bucket are interrupted and immediately finalized in the live connection table with a forced-termination reason. The Dispatcher's cancellation signal propagates to outbound dials that have not completed yet, so an accepted close does not linger as a `SYN-SENT` record or as a zombie entry visible only in conntrack.

When the firewall configuration is hot-reloaded, existing active connections are re-checked against the new order of terminating `allow` / `block` rules. A connection that already has a `flow:*` result and matches a newly loaded block rule is closed without waiting for new packets; a terminating `allow` placed before it still takes precedence. Families of [dynamicRules](/en/config/dynamicrules.md) spliced in by `position` can only keep a connection open in this re-check, never close it: a connection is closed only when the static rules themselves block it, and a family `allow` instance ahead of a static block still protects the connections it matches.

The reload uses the match snapshot saved when the connection was admitted, which includes attributes, route tags and marks, TTL, the TCP first-segment length, the VLESS route, the associated domain and the resolved destination IP. Saving the snapshot does not issue extra DNS queries, and the attribute and tag writes of each rule evaluation are isolated from each other. If an external or old connection record lacks the context required by an earlier rule, re-evaluation of that connection stops; "unknown" is not treated as "no match" to continue to the later block rules.

Unfinished flow detectors that still apply after the reload keep the handshake progress already collected for the current connection; the shared MSE candidate windows and source promotion states are still cleared, and the detectors switch to the new shared state. Removed detectors exit on their next event. Newly added detectors only apply to new flows and never treat mid-stream data of an existing long-lived connection as a first-segment handshake.

A forced close determines the final termination reason before forwarding is cancelled, and normal cleanup does not overwrite it. The actual connection close and the callbacks run outside the firewall and detector locks; if a cancelled dial returns a connection later, that connection is closed immediately.

`GET /rules` puts the firewall trigger buckets whose effect **is in force** into a separate `activeTriggers` array: connection-trigger buckets in their block period, and bandwidth-trigger buckets that are limiting or blocking traffic. Each entry contains the source rule, the normalized bucket fields, the count/threshold or rate/threshold at trigger time, the trigger time, the end time and the remaining milliseconds. Ordinary firewall blocks do not appear in **Dynamic Rules**.

Bandwidth-trigger buckets that are still measuring and have not fired are not listed in `activeTriggers`. A bandwidth rule measures every connection it matches, and with a `flow` or four-tuple key every connection is its own bucket; listing those buckets one by one would list every connection. They are summarized per rule in `bandwidthMonitors` instead, one entry per bandwidth rule:

| Field | Meaning |
| --- | --- |
| `ruleId`, `ruleTag`, `key` | Rule ID, tag and bucket key |
| `buckets` | Number of buckets the rule holds, including those in force |
| `flows` | Number of connections being measured |
| `active` | Buckets currently limiting or blocking; equals this rule's entries in `activeTriggers` |
| `sampleIntervalMs` | Sampling period |
| `degraded`, `degradedReason` | True, with a reason, when a capacity limit was reached or sampling fell behind |

The dashboard shows `activeTriggers` in the **Blocked Rules** view on the Connections page, alongside Live and Closed, so only buckets that actually block or limit traffic appear there.

The dashboard polls the lightweight `GET /rules/runtime`, which returns only `dynamicRules`, `activeTriggers`, `bandwidthMonitors`, `updatedAt`, and the `dynamicRuleFamilies` and `dynamicRulesTruncated` of [Dynamic Rules](/en/config/dynamicrules.md#observability), so it does not clone and serialize the potentially large static rule set of `GET /rules` every two seconds. The length of `activeTriggers` follows the number of buckets in force and `bandwidthMonitors` follows the number of bandwidth rules; neither grows with the number of measured connections.

### Bandwidth Triggers

A bandwidth trigger reads the accumulated byte counts of existing connections in fixed sampling windows. It only measures connections that have matched a bandwidth rule, and settles the last segment of traffic on the connection close event. The regular and splice forwarding paths use the same connection byte counters, and the forwarding path does no extra work for the measurement. When there are no bandwidth rules, the sampler is not started.

Sampling works like this:

- Buckets with the same sampling period share one clock. When the clock reaches a period boundary, it walks those buckets in turn: it reads each connection's existing atomic byte counter, computes the rate over the window and compares it with the threshold. A round allocates no memory and does not keep a timer per bucket.
- A connection that matches several bandwidth rules has its byte counter read only once per round.
- When a bucket fires, it leaves the clock and enters an expiry queue that holds only buckets in force; it is not sampled while the effect lasts. When the effect ends, its sustain progress is cleared and it goes back on the clock, observing again from the next window. A bucket with no members is deleted when its effect ends.
- The sampler wakes at the earlier of the clocks' next boundaries and the head of the expiry queue. There is one clock per distinct sampling period in the configuration, regardless of the number of connections.

Measuring therefore costs one read of every measured connection per sampling period, proportional to the number of connections; listing the buckets in force only looks at the expiry queue and does not depend on the number of connections.

The top-level `bandwidthMonitor.sampleInterval` sets the default sampling period, which defaults to `"1s"`:

```json
{
  "firewall": {
    "bandwidthMonitor": {
      "sampleInterval": "1s"
    },
    "rules": []
  }
}
```

The sampling period must be between `100ms` and `10s` and a whole multiple of `100ms`. `trigger.sampleInterval` within a rule overrides the top-level default.

`source`, `sourceIP`, `ip` and `localIP` can directly use inclusive `startIP-endIP` ranges. The rule below measures the combined download traffic of `192.168.69.100` through `192.168.69.200` without splitting the range into several CIDRs by hand. After ten consecutive one-second windows above 10 MiB/s, the currently matching connections are closed and new connections in the same bucket are blocked for one minute:

```json
{
  "source": ["192.168.69.100-192.168.69.200"],
  "action": "trigger",
  "ruleTag": "range-download-trigger",
  "trigger": {
    "metric": "bandwidth",
    "key": "ruleWide",
    "direction": "download",
    "thresholdBps": 10485760,
    "sampleInterval": "1s",
    "sustain": "10s",
    "effect": {
      "action": "block",
      "duration": "1m"
    }
  }
}
```

Both ends of a range must be in the same address family; IPv4 and IPv6 are both supported. A leading `!` negates the whole range, for example `"!192.168.69.100-192.168.69.200"`. Single IPs, CIDRs, `geoip:`, `ext:` / `ext-ip:` and their existing negation forms are unchanged. When `limit` or `speed` uses `key: "srcPrefix"` / `"dstPrefix"`, the match items that serve as the bucket source must still be written as CIDRs, not as `startIP-endIP` ranges.

- `metric`: Must be `"bandwidth"` (aliases `rate`, `bps`) for a bandwidth trigger; omitted or `"connection"` means a connection-count trigger.
- `key`: Defaults to `"ruleWide"`. The 15 four-tuple combinations group matching connections and sum their rates. With `effect.action: "speed"`, `"flow"` measures each connection tracked by Acore separately.
- `direction`: Required; one of `"upload"` (`up`), `"download"` (`down`) or `"total"` (`both`, `sum`). `total` is the sum of the bytes in both directions.
- `thresholdBps`: The required threshold in bytes per second; must be greater than `0`. A window counts as exceeding only when its average rate is strictly greater than this value.
- `sampleInterval`: Optional rule-level sampling period; inherits the top-level configuration when omitted.
- `sustain`: Optional duration for which the threshold must be exceeded continuously; must be a whole multiple of the effective sampling period. Any window at or below the threshold resets the progress; when omitted, the first window over the threshold triggers.
- `effect.action`: `"block"` (also `deny` / `reject`) or `"speed"`.
- `effect.duration`: How long the action lasts, in the same format as `sustain`; must be greater than `0`.

The `block` action publishes the bucket's block state, then closes the existing matching connections and blocks new connections for the duration of the action. The `speed` action needs an additional rate-limit configuration, for example:

```json
"effect": {
  "action": "speed",
  "duration": "1m",
  "speed": {
    "uploadBps": 0,
    "downloadBps": 1048576,
    "burstBytes": 65536
  }
}
```

The rate-limit action applies to both existing and new connections, and the connections of a bucket share one token bucket per configured direction. It can work together with static `speed` rules and other bandwidth rate-limit actions: the token buckets of every scope apply, and the wait time is the longest of them rather than their sum. Inactive dynamic limiters take the fast forwarding path directly. During the action, bandwidth trigger evaluation for that bucket is paused; when it expires, the progress is cleared and observation restarts from the next full window.

With `key: "flow"`, closing the connection immediately clears its sampling and rate-limit state. A new connection starts fresh even if it reuses the same four-tuple. `effect.duration` is the maximum duration of one rate-limit activation while the flow stays open. Use match fields such as `domain` and `network` to select the traffic covered by the rule.

On Linux, rate-limited connections already using splice adjust their transfer batch size to the measured rate within the limiter’s burst allowance. The relay uses the base batch size when pipe expansion is unavailable.

Reloading the firewall clears the observation progress and any actions in progress. If a long-lived connection established before the reload has no limiter from the new configuration attached, it is reconnected precisely according to its connection lifetime when a new `speed` action first fires, so that it cannot bypass the new limit.

Bandwidth triggers do not accept the connection-count-only fields `mode`, `maxConnections`, `windowSeconds`, `blockSeconds` and `blockMinutes`, and do not support `dynamicRule`. When scheduling is delayed, the rate is computed from the actual elapsed time; if a full sampling window is skipped, the consecutive progress starts over, so a single long window is never counted as several consecutive windows.

## protocol

`firewall.rules.protocol` supports the same protocol values as [Sniffing](/en/config/sniffing.md), for example:

- `http`
- `tls`
- `quic`
- `gquic` (a separate classification for legacy Google QUIC CHLO, not `flow:`)
- `bittorrent`
- `alpn`
- `alpn:h2`

The reserved conditions [`unknown` / `!unknown`](/en/config/routing.md#protocol-unknown) shared with routing are also supported; they match an empty / non-empty protocol field at the time of evaluation. They are not `flow:` detectors: they do not start sniffing or bidirectional observation, and they do not rewrite the original protocol field. Sniffing being disabled, timing out or having too little payload can also satisfy `unknown`. A `block` can be applied on this basis during normal admission, without eBPF or timed triggers.

In addition, `firewall` supports the following bidirectional flow detection protocols:

- `flow:trojan-tls-in-tls`
- `flow:shadowsocks`
- `flow:bittorrent-mse`

The first two rely on bidirectional traffic characteristics after the connection is established, so they can `block` in later traffic stages even after routing has completed.

`flow:bittorrent-mse` has two detection paths:

- eBPF pre-dial fast path: Only handles connections that target a high TCP port, have not been identified as another protocol, have an exact first TCP payload length of 96–607 bytes, and whose cached first 96 bytes fit the range and entropy characteristics of an MSE/PE 768-bit DH public key. State is isolated per `inbound + user + source IP`. When the same source hits 3 different destination IPs within 10 seconds, the third connection matches the rule before dialing, and the first two candidate connections are closed according to their exact flow lifetime. The source is then promoted for 2 minutes, during which later connections with matching first-segment characteristics can be decided directly before dialing.
- Real-time flow fallback: Keeps observing fragmentation, bidirectional handshakes and paths where exact first-segment metadata cannot be obtained, and decides after forwarding has started. It is also the fallback available in plain TPROXY/redirect mode, but it cannot guarantee an early close event for a one-way connection while an invalid peer lingers in `SYN-SENT` for a long time.

The pre-dial fast path is **eBPF-only** and requires the top-level global sniffing to have cached at least 96 bytes. When the exact `tcp-first-length` is missing, when GRO/GSO or similar ambiguity is encountered, or when no prefix is cached, it is skipped unconditionally; the length of a single `Read()` is never treated as a TCP packet length. Neither a length of 96–607 nor high entropy on its own constitutes a BitTorrent verdict. A firewall reload clears the candidate windows and the 2-minute promotion states, and the new rules start counting afresh.

## Usage Examples

### Limit Live Connections per Source IP

```json
{
  "firewall": {
    "rules": [
      {
        "source": ["192.168.1.0/24"],
        "action": "limit",
        "ruleTag": "src-active",
        "limit": {
          "key": "srcIp",
          "mode": "activeConnections",
          "maxConnections": 100
        }
      }
    ]
  }
}
```

### Limit New Connections per Source IP Within 30 Seconds

```json
{
  "firewall": {
    "rules": [
      {
        "source": ["192.168.1.0/24"],
        "action": "limit",
        "ruleTag": "src-burst",
        "limit": {
          "key": "srcIp",
          "mode": "newConnections",
          "windowSeconds": 30,
          "maxConnections": 20
        }
      }
    ]
  }
}
```

### Limit Live Connections Aggregated by Source Prefix

```json
{
  "firewall": {
    "rules": [
      {
        "sourceIP": ["192.168.10.0/24", "192.168.20.0/24"],
        "action": "limit",
        "ruleTag": "src-prefix-active",
        "limit": {
          "key": "srcPrefix",
          "mode": "activeConnections",
          "maxConnections": 50
        }
      }
    ]
  }
}
```

Different CIDRs in the same rule are counted independently; the current connection is grouped by the most specific prefix it matches.

### Block Trojan TLS in TLS / Shadowsocks / BitTorrent MSE Detected in the Flow

```json
{
  "firewall": {
    "rules": [
      {
        "protocol": ["flow:trojan-tls-in-tls", "flow:shadowsocks", "flow:bittorrent-mse"],
        "action": "block",
        "ruleTag": "kill-probe"
      }
    ]
  }
}
```

## Notes and Limitations

- `firewall` runs after `routing`, so it is better suited to admission control and midway interception of connections that have already been routed.
- `dstIp` / `srcDstIp` rules depend on a destination IP already visible in the current connection context; if the destination is still only a domain with no usable IP, such rules do not match.
- `firewall` follows the result of `routing` and provides no separate `domainStrategy`.
- `reLookup` does not apply to `firewall`.
- `flow:*` rules depend on continuous bidirectional visibility of the flow; if the connection later enters certain zero-copy forwarding paths, deeper traffic content may no longer be visible.

## Metrics / HTTP API

With [Metrics](/en/config/metrics.md), you can read or update the `firewall` configuration and query the general raw connection counters.

- `GET /config/firewall`
- `POST /config/firewall` (after writing, apply it with the `firewall` target of `POST /core/hotreload`)
- `GET /rules`, `GET /rules/runtime`: View `activeTriggers` and `dynamicRules`; entries of `dynamicRules` with `source: "dynamicRules"` come from the [Dynamic Rules](/en/config/dynamicrules.md#observability) module
- `GET /connections/counters?type=srcIp&mode=active`
- `GET /connections/counters?type=srcIp&mode=new&windowSeconds=30`
- `GET /connections/counters?type=srcPrefix&mode=active&sourcePrefix=192.168.10.0/24`

`/connections/counters` also supports:

- `type=srcIp|dstIp|srcDstIp|srcPrefix|dstPrefix`
- `sourceIP=...`
- `destinationIP=...`
- `sourcePrefix=...`
- `destinationPrefix=...`
- `limit=...`

These `type` values correspond to the grouping dimensions of the IP / prefix `limit.key` values:

- `srcIp` corresponds to `sourceIP`
- `dstIp` corresponds to `destinationIP`
- `srcDstIp` corresponds to `sourceIP + destinationIP`
- `srcPrefix` corresponds to `sourcePrefix`
- `dstPrefix` corresponds to `destinationPrefix`

Port four-tuple and domain `limit` buckets are internal state maintained per firewall rule; `/connections/counters` does not enumerate them.
