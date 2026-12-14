# AXPath

> AXPath is a multipath layer unique to Acore. Both ends must run Acore; it does not interoperate with upstream Xray-core. The current wire protocol is HELLO v4; see [`docs/design/AXPATH_V4_CREDIT.md`](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md) for the protocol and resource contract. This page describes v4 behavior; mechanisms of the old version (v2) are only listed in the historical note at the end of "Protocol Details".

AXPath carries one logical connection over multiple parallel TCP subconnections (subflows). The sender splits the byte stream in user space into segments of at most `chunkSize`, labels them with a connection-level Data Sequence Number (DSN, a byte offset), and hands each segment to the most suitable subflow based on its estimated arrival time; the receiver reorders by DSN and reassembles a continuous byte stream.

## Enabling AXPath

Set `"axpath": true` in `streamSettings` on both the client and the server. Use `network` to choose the transport for each subflow: `raw`, `ws`, and `httpupgrade` are supported, and combining AXPath with any other transport makes the configuration fail to load. Each subflow first establishes the chosen transport and its security layer (such as TLS), then performs the AXPath handshake; the proxy protocol uses the byte stream reassembled by AXPath.

The `"axpath": true` form, server groups (`serverGroup`), [ingress groups](#ingress-groups) (`serverGroups`) and [spare subflows and low-quality ingress exclusion](#spare-subflows-and-low-quality-ingress-exclusion) are available since v2026.11.21-mux.1; v2026.11.13 only supports the legacy form `"network": "axpath"`.

- Setting only `axpathSettings` without `"axpath": true` does not enable AXPath (except with the legacy `"network": "axpath"`).
- The security layer follows the rules of the chosen transport: TLS works with every subflow transport; REALITY can only be combined with `raw`.
- The legacy `"network": "axpath"` (aliases `ax-path`, `ax_path`) is still accepted: subflows are TCP connections and AXPath performs the TLS/REALITY handshake itself, which is equivalent to running over `raw`.
- An outbound that uses AXPath always has Mux enabled: when Mux is not configured or is disabled, or `concurrency` is not greater than 0, it is enabled with a concurrency of `64`, and `xudpProxyUDP443` defaults to `"reject"` when not set; an explicit positive `concurrency` is kept. A VLESS outbound whose `flow` is XTLS Vision fails to load, because Vision cannot carry Mux.
- When AXPath is enabled, `ws` and `httpupgrade` subflows do not use Early Data (`ed`), and `ws` does not go through the Browser Dialer.

Below is an example client `streamSettings`. The server uses the same transport, path, and AXPath PSK, and can omit the outbound-only `serverGroup`.

```json
{
  "network": "ws",
  "security": "tls",
  "wsSettings": { "path": "/multipath" },
  "axpath": true,
  "axpathSettings": {
    "subflows": 6,
    "serverGroup": {
      "members": [
        { "address": "192.0.2.10", "port": 443 },
        { "address": "192.0.2.11", "port": 8443 },
        { "address": "2001:db8::10", "port": 443 }
      ]
    }
  }
}
```

### Server Groups and Dual Stack

The server group `serverGroup` lists several entries to the same AXPath server listener; a member's `address` can be an IP or a domain name. Each entry only replaces the address and port actually dialed. The node address is still used for the default TLS SNI and HTTP Host, which can be overridden in the corresponding transport or security settings. All entries must converge on AXPath listeners that share the same session table, for example several CDN or relay routes pointing at the same inbound. When there is more than one entry (whether from the server group or from DNS resolution as described below), or the server group has a domain-name member (resolution may add addresses), the client only lets a subflow carry data after verifying the listener identity returned by the server, so both ends need an Acore version that supports the listener identity extension (v2026.11.21-mux.1 or later); such sessions also do not use 0-RTT early data. `serverGroup` is equivalent to [`serverGroups`](#ingress-groups) with a single group.

When `serverGroup` and `serverGroups` are omitted, the core resolves the node's domain name according to the DNS strategy and uses the resulting A/AAAA addresses with the node port, keeping at most 4 deduplicated IP/port entries, with at least one per family in dual stack. With a server group there is no such limit: each address family uses at most as many addresses as the number of subflows it dials (`subflows` plus spare subflows). Subflows rotate through the list within their own family. A single-stack session keeps `subflows` subflows, and a dual-stack session keeps `subflows` per family, so the example above keeps 6 IPv4 and 6 IPv6 subflows; in each refill round, each family dials 3 extra spare subflows and returns to 6 after filtering (see [Spare Subflows and Low-Quality Ingress Exclusion](#spare-subflows-and-low-quality-ingress-exclusion)). Reconnects may try other entries of the same family, and ready subflows are scheduled by estimated arrival time. Per-subflow `paths` settings are applied to both address families in the same order.

## Ingress Groups

A client can use `serverGroups` to configure several ingress groups for the same AXPath listener. Each group is a set of entry addresses (IPs or domain names) and ports, for example relays on different networks:

```json
"axpathSettings": {
  "subflows": 6,
  "serverGroups": [
    { "members": [ { "address": "hk-entry.example.com", "port": 443 }, { "address": "198.51.100.10", "port": 443 } ] },
    { "members": [ { "address": "jp-entry.example.com", "port": 8443 } ] },
    { "members": [ { "address": "2001:db8::20", "port": 443 } ] }
  ]
}
```

- A session uses only one ingress group. All of its subflows, including spare, refill and reconnect subflows, dial only that group's addresses and never cross groups; path quality is also only compared within the group.
- The client times one handshake to each of at most 3 addresses per group: with TLS or REALITY it records only the time of the security-layer handshake itself, excluding DNS resolution and the TCP connect; without a security layer it records the TCP connect time. Each connection is closed once measured. Groups are ranked by their median. Timing is redone every 10 minutes, and also as soon as possible after a group fails to establish a session.
- When there are more groups than `keepGroups` (default 2), only the fastest `keepGroups` groups are kept. The first timing waits at most about 8 seconds, and the results of the other groups are filled in in the background. Sessions of a group that drops out of the kept set no longer accept new streams and are closed once idle.
- When there are no more groups than `keepGroups`, all of them are kept; the first connection does not wait for timing, which runs in the background and is only used for ranking and observation.
- A new session goes to the kept group with the fewest existing sessions, and to the faster group on a tie.
- Domain-name entries are resolved by the client's DNS for both address families at once. They are resolved again when subflows are refilled, and the new results are merged in front of the already known addresses. A domain name that fails to resolve is dialed by name, leaving resolution to the child outbound or the system.
- The single-group `serverGroup` still works. When both are present, `serverGroups` takes precedence.

## Spare Subflows and Low-Quality Ingress Exclusion

In each refill round, the client dials `sparePercent` more subflows than `subflows` (default 50%, rounded up; at most 16 per address family including the spares). With `subflows` set to 6, it dials 9. After the round ends and the paths have carried traffic for 10 seconds, the worst extra paths are closed by RTT, rate, retransmission backoff and low marks, returning to 6. Extra slots closed this way are not redialed on their own. The next round starts only when the session falls below `subflows` subflows: a session whose addresses may grow first resolves and merges its addresses again, then refills to 9, and filters again. No spare subflows are dialed when `paths` is configured or `reconnect` is turned off.

The server accepts 50% more subflows than its own `subflows` (rounded up, at most 16 per address family). This ratio is fixed and has nothing to do with the server's `sparePercent`. When an older server, or one with a smaller limit, rejects them, the client immediately redials with `subflows` subflows and does not try spares against that server again for 30 minutes.

`excludeLowQuality` (on by default) compares the paths within a session every 5 seconds, refreshing each path's kernel counters before the comparison. A path gets one low mark in a cycle when it meets any of the following:

- its RTT is more than 2 times the session median and more than 20 ms higher;
- the kernel is stuck in retransmission backoff (past the first timeout, or no byte at all was acknowledged during this cycle);
- it filled holes late (other paths waited for it to deliver a gap for more than 4 minimum-path RTTs, at least 100 ms) at least 2 times.

Low marks count consecutive cycles, and one normal cycle resets them to zero. When most paths of an entry address are low, that address counts as low; when more than half of the addresses are low at the same time (or, with only one address, most of its paths are low), this is treated as a shared bottleneck and no path is closed. Otherwise, a path that has been low at least 2 times in a row and is above the session average is closed, and its entry address is excluded within this ingress group for 10 minutes; repeated exclusions double the time each time, up to 1 hour. During the exclusion, refills no longer dial that address; after it expires, the address takes part in filtering again at the next refill. The last usable address is never excluded; after a path on such an address (for example the only entry address) is closed for being low, its other paths are not closed for 30 seconds, so that a rate-limited single-address link does not replace subflows every cycle. Without ingress groups, the exclusion only applies to the current session.

These are the rules of v2026.11.29. v2026.11.29 fixed normal paths being marked low on low-RTT links and on links behind a shared rate limiter, and changed the shared-bottleneck check to work by entry address; earlier releases may replace subflows frequently on such links.

## Protocol Details

The component relationships, connect/reconnect sequences, send and receive state machines, resource bounds, and failure behavior of the current implementation are described in
[`docs/design/AXPATH_ARCHITECTURE.md`](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md).

- Handshake: each subflow first completes the chosen transport and security layer, then exchanges a 64-byte HELLO (v4). The server groups subflows into a session by session ID; the first subflow creates the session, and later subflows must match the session's wire parameters.
- 0-RTT: with a single entry, the client of a new session may send the first data segment right after writing HELLO without waiting for the server's reply, and continues once the server replies with the agreed receive credit; if the peer does not support it, the client falls back to waiting for the reply before sending.
- Scheduling: each data segment goes to the subflow estimated to reach the peer earliest. The estimate comes from the kernel's TCP_INFO (delivery rate, unsent bytes, bytes in flight, RTO backoff); a clearly slower subflow stays connected but receives no new data for the time being, and when its backlog is clearly late, the whole backlog is moved to a faster subflow.
- Retransmission: packet loss is first recovered by each subflow's own TCP. AXPath only sends a data segment again in three cases: the subflow carrying it disconnected; the backlog of its subflow was moved; or it is the head of line the peer's cumulative acknowledgment is waiting for and is about 4 minimum RTTs later than estimated (1 for small frames under light load). The receiver discards later duplicates.
- Receive credit: the receiver reserves receive memory in advance and advertises the right edge of the DSN range the sender may write; new credit is released only after the application reads. When the application stops reading, the sender blocks, providing end-to-end backpressure.
- Congestion control: client subflows ask the kernel for bbr when `sockopt.tcpCongestion` is not set (keeping the system default if it is unavailable). When a Linux server has the TCP Brutal kernel module loaded, it sends on each subflow at a constant rate by default; see `down` and `brutal`.
- Resume: when all subflows are gone, the session is kept for `resumeTimeoutMs`; if a new subflow joins in that time, the logical connection continues, otherwise it closes. For a period of time (`2 × resumeTimeoutMs`, at least 20 seconds), the server rejects reconnecting subflows of sessions that have already closed.
- Connection semantics: read/write deadlines, `CloseWrite`, and `CloseRead` are supported. A write half-close carries the final DSN, so even if the CLOSE frame arrives first over another path, the receiver delivers all the tail data before returning EOF. A full `Close` returns immediately, and the session keeps sending in the background until the peer has acknowledged all data and explicitly acknowledged the FIN; each of the two phases is bounded by `resumeTimeoutMs`.
- Idle shrinking: when the client's Mux reports no active streams, the session keeps only 1 subflow (`booster` paths are closed first) and refills in parallel as soon as a new stream arrives. The number kept is set by the environment variable `ACORE_AXPATH_IDLE_SUBFLOWS` (0–255, `0` disables shrinking) and only applies when the client has `reconnect` enabled.
- Global protection: the process-wide receive credit budget defaults to 1 GiB, the server holds at most 1024 sessions globally, and each listener handles at most 256 handshakes in parallel; these are adjusted with `ACORE_AXPATH_RECEIVE_CREDIT_MB`, `ACORE_AXPATH_MAX_SERVER_SESSIONS`, and `ACORE_AXPATH_MAX_PENDING_HANDSHAKES` (see [Tuning Tips](#tuning-tips)). Handshakes themselves are bounded by `joinTimeoutMs` and the parent context deadline.
- Security: TLS/REALITY handshakes are performed independently on each subflow; `psk` is only used for HELLO authentication, does not encrypt or authenticate the data that follows, and is no substitute for TLS/REALITY.

The server only accepts v4 HELLOs. The client falls back to v3 in only one case: when it uses the legacy `"network": "axpath"` form, has no `serverGroup` / `serverGroups`, and the node address maps to a single entry, and the peer closes the v4 handshake (EOF) or rejects it with `unsupported hello version`, the client redials with a v3 HELLO and remembers, for the rest of the process lifetime, that this server address uses v3. v3 sessions do not use receive credit, spare subflows or 0-RTT early data. The `"axpath": true` form and multi-entry sessions have no such fallback; both ends must run Acore with AXPath v4.

The server's `subflows` and `chunkSize` are upper bounds on the client's values: if the number of subflows the client declares exceeds the server's `subflows` plus 50% (reserved for spare subflows, at most 16 per family), or the client's `chunkSize` exceeds the server's, the handshake is rejected; when the server omits them, the bounds are 16 subflows per family and 1 MiB respectively. `paths` only controls how the local side dials each subflow and is never sent to the peer, so the two ends may differ and a server-only endpoint may omit it.

::: info Historical note (v2)
The following mechanisms belong to the old AXPath and were removed in v3/v4; they are kept here only for reading old logs and analyses: SACK (`ackMaskBits`), same-path PING/PONG and "static capacity weight × dynamic health weight" scheduling, preferred/booster scheduling driven by `weight`/`mode`/`activationThresholdBytes`, per-path `maxQueuePerFlow` frame queues with batched writes of 32 frames / 256 KiB, SACK-driven speculative cross-path repair with "at most 16 hard-failure repairs per DSN", and the process-wide shared budgets of 512 MiB each for in-order and out-of-order data. The corresponding configuration fields are still parsed for compatibility with old configurations, but no longer affect v4 behavior.
:::

## AXPathObject

`AXPathObject` corresponds to the `axpathSettings` item in transport configuration.

```json
{
  "subflows": 4,
  "chunkSize": 65536,
  "maxInflightBytes": 134217728,
  "joinTimeoutMs": 16000,
  "resumeTimeoutMs": 10000,
  "reconnect": true,
  "psk": "",
  "fec": "auto",
  "fecDataShards": 16,
  "fecParityShards": 1,
  "down": "100 mbps",
  "brutal": true,
  "qualityRotation": false,
  "qualityGroups": [[0, 1], [2, 3]],
  "serverGroup": {
    "members": [
      { "address": "192.0.2.10", "port": 443 }
    ]
  },
  "keepGroups": 2,
  "sparePercent": 50,
  "excludeLowQuality": true,
  "splitDirection": false,
  "paths": [
    { "name": "wan-a", "direct": true, "interface": "eth0", "sourceAddress": "192.0.2.10", "mark": 100 },
    { "name": "vless-a", "outboundTag": "vless-child-a" },
    { "name": "trojan-b", "outboundTag": "trojan-child-b" },
    { "name": "wan-b", "direct": true, "interface": "eth1" }
  ]
}
```

The example lists client and server fields together; in a real configuration, fill them in on each side as described for each field.

> `subflows`: number

Number of parallel subflows per available address family. Range `1-16` (values above 16 are clamped to 16). Default `4` (`8` when `splitDirection` is enabled and `subflows` is omitted, giving 4 uplink and 4 downlink paths). A dual-stack session has at most 32 subflows. When refilling, the client dials `sparePercent` extra spare subflows; see [Spare Subflows and Low-Quality Ingress Exclusion](#spare-subflows-and-low-quality-ingress-exclusion). The server accepts up to this value plus 50% of the client's subflows; see above.

> `chunkSize`: number

Maximum size in bytes of a single data segment. Range `1024-1048576` (out-of-range values are clamped to the bounds). Default `65536`. On the server, the value is the upper bound the client may use.

> `maxInflightBytes`: number

Upper bound on the receive credit this end reserves per session. Range 1 MiB–512 MiB (out-of-range values are clamped to the bounds). Default `134217728` (128 MiB).

A session actually reserves `min(maxInflightBytes, number of subflows × max(4 MiB, 64 × chunkSize))`, which is 16 MiB with the default 4 subflows, so raising this value beyond that product does not increase the credit; lowering it reduces memory use on servers that serve many sessions. The reservation is held for the lifetime of the session; when the process budget runs short, the reservation for new sessions is halved step by step, and session setup fails once it falls below one `chunkSize`. The send window is computed dynamically from each subflow's rate and RTT and is not directly controlled by this value.

> `joinTimeoutMs`: number

Timeout (milliseconds) for the client to wait for at least 1 subflow to become ready during Dial; it is also the time limit for each subflow on either end to complete the security layer and HELLO handshake. Range `500-600000`. Default `16000`.

> `resumeTimeoutMs`: number

How long (milliseconds) a session stays resumable after all of its subflows are gone; it also bounds how long closing waits for the peer's acknowledgment. Maximum `600000`. Default `10000`.

> `reconnect`: true | false

Client only. Whether to automatically refill/reconnect subflows. Default `true`. The client declares in HELLO that it reconnects, and the server only applies quality rotation to such clients; idle shrinking also only applies when this is enabled.

> `psk`: string

Optional PSK for HELLO authentication (HMAC-SHA256 truncated to 16 bytes). Must be the same on both ends. An empty string disables it.

> `fec`: "auto" | "on" | "off"

Cross-subflow forward error correction. Default `auto`. `always` (same as `on`) and `none` (same as `off`) are also accepted, case-insensitively. It is negotiated in HELLO: if either end is `off`, the session uses no FEC frames at all. Each end decides on the parity frames it sends according to its own `fec`, `fecDataShards`, and `fecParityShards`.

The sender groups new data frames into groups of at most `fecDataShards`. When a group is full or has been idle for about 1/4 of the minimum RTT, it sends `fecParityShards` parity frames for it (a GF(2^8) systematic Cauchy code; the first parity frame is XOR). Members and parity frames both pick their subflow by estimated arrival time, with subflows that already carry a member of the group counted half an RTT later, so they spread across subflows where they can, without waiting on a slow one to do so. When a subflow is stuck in kernel retransmission, the receiver rebuilds the missing frames directly from the members and parity frames on other subflows, without waiting for that TCP connection to retransmit. Parity frames are neither acknowledged nor retransmitted.

- `auto`: parity frames are sent only within about 32 minimum RTTs after a loss signal (growth of the kernel retransmit counter, a cumulative acknowledgment late by about two RTTs, a head-of-line resend, or a receiver gap lasting more than one RTT), and only when the session is not saturating the link; without loss there is no extra traffic (data frames carry only a 6-byte group tag).
- `on`: parity frames are sent for every group.
- `off`: FEC is not negotiated. On rate-limited links, parity frames take up part of the sending rate, so nodes that care more about throughput can turn it off.

In addition, when the session is lightly loaded, small frames no larger than `chunkSize / 4` (such as small interactive requests and responses) are sent once more on another subflow, and a second time when utilization is very low; the receiver deduplicates by DSN. This duplication depends only on the local mode: always with `on`, only during loss signals with `auto`, and never with `off`; it requires no negotiation.

No parity frames are sent when only 1 subflow is available.

> `fecDataShards`: number

Number of data frames per group. Range `1-32`. Default `16`. Out-of-range values make the configuration fail to load.

> `fecParityShards`: number

Number of parity frames per group. Range `1-8`. Default `1`. Out-of-range values make the configuration fail to load. Any late frames in a group, up to this number, can be rebuilt; the overhead is about `fecParityShards / fecDataShards`, roughly 6% with the default combination. In the lab (20% loss, 100 ms), 6+2 reduced throughput by more than 15%, while 16+1 matched FEC turned off.

> `down`: string

Client only. The download bandwidth of this link, in the same format as `up`/`down` of [Hysteria](/en/config/transports/hysteria.md), for example `"100 mbps"`. It is announced to the server in HELLO; when the server uses TCP Brutal, it sends to this client at that rate (values below 500 kbps are treated as 500 kbps, up to 8 Gbps) and does not back off on loss. When omitted, the server measures the rate automatically.

> `brutal`: true | false

Server only. Whether to send with TCP Brutal. Enabled by default. It only takes effect on Linux with the TCP Brutal kernel module loaded; otherwise the system congestion control is kept. Set to `false` to turn it off. Each subflow is measured and paced on its own; when the client does not announce `down`, the server picks the rate automatically from actual delivery.

> `qualityRotation`: true | false

Server only. Downlink quality rotation. Disabled by default. When enabled, within a group of comparable subflows the server treats a subflow as disconnected if its delivery per unit of busy time is far below its peers and it shows a matching symptom (no progress, clearly more retransmissions, or clearly higher latency): its data is moved to other subflows and the client redials, getting a fresh TCP connection. When the whole group degrades at the same time, it is treated as a shared bottleneck and nothing is rotated; at most one subflow per session is rotated at a time, and a rotated subflow has a cooldown. It only applies to clients with `reconnect` enabled and needs the kernel's TCP_INFO send-limited statistics (Linux 4.10 or later).

When enabled, `qualityGroups` must also be set, otherwise the configuration fails to load.

> `qualityGroups`: [[number]]

Server only. Comparable groups for quality rotation. Each group is a list of subflow IDs (starting at 0, in the same order as the client's `paths`; in dual stack, IPv6 subflow IDs run from `subflows` to `2 × subflows - 1`). Only put subflows that share the same egress, rate class, and capacity into one group. Each group needs at least 2 distinct IDs, an ID can belong to only one group, and there can be at most 16 groups; subflows not in any group are not compared. The server does not infer groups from addresses.

> `serverGroup`: \{"members": [\{"address": string, "port": number\}]\}

Client only. Multiple entries to the same AXPath server listener; see [Server Groups and Dual Stack](#server-groups-and-dual-stack). `address` is an IP address or a domain name (labels made of letters, digits and hyphens), and `port` must be in the range `1-65535`; when `serverGroup` is set, it must have at least one member. With more than 16 members, only the first 16 are used and a warning is printed. This field is ignored when `serverGroups` is also set.

> `serverGroups`: [\{"members": [\{"address": string, "port": number\}]\}]

Client only. The list of ingress groups; see [Ingress Groups](#ingress-groups). At most 8 groups with 1–16 members each; exceeding these limits makes the configuration fail to load. Members are written the same way as in `serverGroup`. A session uses only one of the groups.

> `keepGroups`: number

Client only. The number of groups kept by handshake timing when there are more groups than this value. Range `1-8`, default `2`; out-of-range values make the configuration fail to load.

> `sparePercent`: number

Client only. The proportion (a percentage, rounded up) of extra subflows dialed beyond `subflows` in each refill round. Range `0-100`, default `50`; `0` turns it off, and values above 100 make the configuration fail to load. It has no effect when `paths` is configured or `reconnect` is `false`.

> `excludeLowQuality`: true | false

Client only. Whether to close low-quality paths and exclude their entry addresses. Default `true`. See [Spare Subflows and Low-Quality Ingress Exclusion](#spare-subflows-and-low-quality-ingress-exclusion) for the rules.

> `splitDirection`: true | false

Client only. Split-direction mode (active avoidance with congestion fallback), default `false`. When enabled, both ends actively keep their outgoing frames on their own direction's subflows: even slots primarily carry uplinks (the client's data, parity, and its acknowledgment/credit frames for downloads) and odd slots primarily carry downlinks (frames sent by the server). When an address family has at least 2 server entry addresses, uplink and downlink subflows dial disjoint halves of those addresses (falling back to the other half when their own half fails), avoiding interleaved two-way traffic on the same connection or entry IP under normal conditions. When all preferred subflows for a direction become congested (kernel RTO backoff, low-quality marks, heavy queueing delay, or sustained writer stall) or temporarily disconnect, the scheduler automatically spills over onto the opposite direction's subflows as a fallback route and switches back as soon as a preferred subflow is healthy again. Defaults `subflows` to `8` (4 uplink + 4 downlink) when `subflows` and `paths` are omitted, requires at least 2 `subflows` (setting `1` fails configuration validation), disables `sparePercent` extra subflows, and keeps at least one subflow per direction while parked idle. The server requires no setting (and installs TCP Brutal only on downlinks); older servers automatically fall back to bidirectional subflows.

> `paths`: array

Optional per-subflow dial table. When provided, its length must equal `subflows` (at most 16 entries); when `subflows` is omitted, the array length is used. In dual stack, the same table is applied to both address families in order. Each entry supports:

- `name`: only used in diagnostic logs and snapshots.
- `outboundTag`: use an existing outbound as a child path, resolved with the same rules as `sockopt.dialerProxy`; it can be an outbound tag or a balancer tag. Protocols that can provide a TCP byte stream can be used, such as VLESS, VMess, Trojan, Shadowsocks, SOCKS, and WireGuard tunnels.
- `direct`: clear the proxy inherited from `streamSettings.sockopt.dialerProxy` and dial directly; cannot be set together with `outboundTag`.
- `interface` / `sourceAddress` / `mark`: override the OS interface, IPv4/IPv6 source address, and `SO_MARK` for this path. For a non-freedom child outbound, configure these system properties in the child outbound's own `sockopt`.
- `weight` (`1-1024`, default `1024`), `mode` (`regular` (default), `preferred`, or `booster`), and `activationThresholdBytes` (only allowed with `booster`): still validated and shown in logs and snapshots, but v4 no longer uses them for scheduling. The only current effect of `mode` is that `booster` paths are closed first during idle shrinking.

Do not point `outboundTag` back to the current AXPath outbound or create a dialerProxy cycle; pointing directly back into the current outbound chain is rejected, but indirect recursion through several intermediate outbounds must still be avoided by yourself. AXPath itself aggregates TCP byte streams: a child outbound that can only carry UDP cannot be used directly as a child path, although a tunnel outbound that can carry the TCP connection to the server can.

> `ackMaskBits`: number

Deprecated. The SACK capacity of v2; v4 no longer uses SACK. The field is still parsed but has no effect.

> `maxQueuePerFlow`: number

Deprecated. The per-subflow DATA queue length of v2; in v4 each subflow has a fixed DATA queue 2 frames deep plus a control queue. The field is still parsed but has no effect.

## Tuning Tips

- `subflows`: the default is 4. Aggregation can only beat a direct single TCP connection when the public network rate-limits or constrains the congestion window of individual TCP flows while allowing a higher total across several TCP connections; if a single TCP connection already saturates the same physical bottleneck, multipath cannot create capacity out of nothing, and more paths mean more reordering pressure.
- Receive credit: 16 MiB per session with the default 4 subflows. When high-BDP links need more credit, only increasing `subflows` or `chunkSize` enlarges the reservation; servers that serve many clients can lower `maxInflightBytes` to reduce per-session memory.
- Serving many clients: the default budget only covers the full reservation of 64 default sessions, after which the reservation for new sessions is halved step by step. When needed, raise `ACORE_AXPATH_RECEIVE_CREDIT_MB` (1–1048576, in MiB), `ACORE_AXPATH_MAX_SERVER_SESSIONS` (1–1048576), and `ACORE_AXPATH_MAX_PENDING_HANDSHAKES` (1–65536). These three environment variables are read only once at process startup; values above the upper bound are clamped to it, and 0, negative, or non-integer values fall back to the defaults, with a warning at startup in both cases. When a limit is hit, a warning is printed at most once every 10 seconds. The budget is an accounting limit, not preallocated memory; estimate the actual memory from the number of concurrent bulk sessions before raising it.
- `chunkSize`: lowering it reduces the queuing and rebuild granularity of each data segment, but increases framing and CPU overhead.
- `fec`: keep the default `auto` on lossy links; on rate-limited links where throughput matters more, set it to `off`.
- Heavy loss on the downlink: load the TCP Brutal kernel module on the Linux server and set `down` on the client.

## Debugging

- Session close: the log line `axpath: session closing: sid=… role=… reason=… err=…` includes the sent/acknowledged DSN, windows, resent bytes, subflow replacement count, receive progress, and FEC counters.
- Subflows: debug-level logs `axpath: subflow attached` (`id`, `replaced`, local/remote address, path name) and `axpath: subflow closed` (`op`, `err`, number of data segments moved away).
- Resource limits: a warning is printed when receive credit runs short or the session or handshake limit is reached, naming the environment variable to raise.
- Ingress groups and low-quality exclusion: the info-level log `axpath: ingress groups timed` lists the ranking and the kept groups of each timing; `axpath: path … closed for low quality` gives the low count, average, RTT and excluded address of the closed path.
- Programmatic observation: AXPath connections implement `Snapshot() axpath.SessionSnapshot`, which returns a secret-free snapshot covering session/path state, the send window and peer credit, waits classified by reason, head-of-line resend and move counters, FEC, the kernel view, and Brutal state; it can be wired into a metrics system through an anonymous interface assertion. The snapshot also includes the session's ingress group, the number of paths kept, and each path's entry address, TCP connect time and low marks. `axpath.IngressSnapshots()` returns each ingress group's rank, whether it is kept, handshake times, session count and excluded addresses.
- Metrics: when an AXPath outbound that uses ingress groups is not observed by [observatory](/en/config/observatory.md), the `statuses` of [`GET /nodes`](/en/config/metrics.md#nodes-load-balancing-observation) fill in its status from the ingress group timing: the handshake time of the fastest kept group is used as the delay; when no group has completed a handshake, it is marked unavailable.
- For development, see the 1 GiB loopback test and fault injection cases in [`go-main/testing/scenarios/AXPATH_DEBUG.md`](https://github.com/ImAubrey/acore/blob/main/go-main/testing/scenarios/AXPATH_DEBUG.md) in the repository, and `go-main/testing/axlab/lab.sh`, which builds a real lossy environment on Linux with network namespaces and netem.
