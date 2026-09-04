# AXPath

AXPath is a transport layer built on multiple parallel TCP subflows. It splits a logical connection into segments up to `chunkSize`, labels them with a connection-level Data Sequence Number (DSN, byte offset), and stripes them across `subflows` TCP connections. The receiver reorders by DSN and reassembles them into a continuous byte stream.

- Scheduling: one byte-weighted scheduler selects paths in short 256 KiB bursts, while independent per-path writers still transmit in parallel.
- Repair: each subflow's TCP owns normal reliability. AXPath permits one speculative cross-path repair only after SACK proves that later bytes arrived and the measured path-skew guard expires; it does not run a second full-window RTO engine.
- Path health: effective weight is `static capacity weight × dynamic health weight / 1024`. Same-path PING/PONG RTT, ACK stalls, RTT inflation, and queued bytes drive health reduction or pausing. Control and probe frames remain available while DATA is paused.
- Tolerance: a single subflow drop does not break the logical connection. If the concrete subflow carrying a repair also fails explicitly, the same unacknowledged segment can migrate again. A DSN is limited to 16 hard-failure repairs; exhausting the limit closes the logical session instead of leaving a permanent send-window hole.
- Resume: when all subflows are gone, the session can be resumed if new subflows attach within `resumeTimeoutMs`; otherwise it closes.
- Connection semantics: read/write deadlines, `CloseWrite`, and `CloseRead` are supported. A write half-close carries the final DSN, so the receiver delivers all tail data before EOF even if the CLOSE control frame overtakes DATA on another path.
- Global protection: unread in-order data and out-of-order data each have a 512 MiB process-wide budget. The server retains at most 1024 AXPath sessions globally and processes at most 256 concurrent handshakes per listener. Handshakes are bounded by `joinTimeoutMs` and the parent context deadline.
- Security: `streamSettings.security` supports `"none"` / `"tls"` / `"reality"`. With TLS/REALITY enabled, each subflow performs its own handshake. `psk` is only for HELLO authentication and does not replace TLS/REALITY.

AXPath is not backward compatible: both ends must run the same AXPath generation (same Xray build/version), otherwise the handshake will fail.

Wire-level parameters such as `subflows`, `chunkSize`, and `ackMaskBits` must be compatible on both ends. `paths` only controls how the local side dials each path and is never sent to the peer, so it may differ or be omitted on a server-only endpoint.

## AXPathObject

`AXPathObject` corresponds to the `axpathSettings` item in transport configuration.

```json
{
  "subflows": 4,
  "chunkSize": 65536,
  "ackMaskBits": 1024,
  "maxInflightBytes": 134217728,
  "maxQueuePerFlow": 64,
  "joinTimeoutMs": 16000,
  "resumeTimeoutMs": 10000,
  "reconnect": true,
  "psk": "",
  "paths": [
    { "name": "wan-a", "direct": true, "interface": "eth0", "sourceAddress": "192.0.2.10", "mark": 100, "weight": 1024, "mode": "preferred" },
    { "name": "vless-a", "outboundTag": "vless-child-a", "weight": 800 },
    { "name": "trojan-b", "outboundTag": "trojan-child-b", "weight": 800 },
    { "name": "wan-b", "direct": true, "interface": "eth1", "weight": 1024, "mode": "booster", "activationThresholdBytes": 262144 }
  ]
}
```

> `subflows`: number

Number of parallel TCP subflows. Valid range: `1-16` (values > 16 are clamped to 16). Default: `4`, the current validated aggregation baseline. More paths also add TCP contention and reordering pressure.

> `chunkSize`: number

Maximum data segment size in bytes. AXPath will split the byte stream into segments up to this size. Default: `65536`.

> `ackMaskBits`: number

SACK capacity in bits. Must be a multiple of 8.

Each SACK block costs 128 bits (`start` + `end` as `uint64`), so one ACK can carry about `ackMaskBits/128` blocks (capped at 64). Default: `1024` (up to 8 blocks).

> `maxInflightBytes`: number

Maximum unacknowledged (in-flight) bytes per direction. It is also the hard limit for each receiver's unread in-order queue and out-of-order queue. If the application stops reading, ACK progress pauses and the sender waits once its window is exhausted, providing end-to-end backpressure. Default: `134217728` (128 MiB); increasing it raises worst-case per-connection memory use.

> `maxQueuePerFlow`: number

Max queued DATA frames per subflow writer. Default: `64`, or about 4 MiB per path with the default 64 KiB segment. Control frames use a separate queue.

> `joinTimeoutMs`: number

Client-side: how long to wait for at least one subflow to become ready during Dial (ms). Default: `16000`.

> `resumeTimeoutMs`: number

How long to keep an empty session (no subflows) for resuming (ms). Default: `10000`.

> `reconnect`: true | false

Client-side: whether to reconnect missing subflows automatically. Default: `true`.

> `psk`: string

Optional PSK for HELLO authentication. Empty means disabled.

> `paths`: array

Optional per-subflow dial table. Its length must equal `subflows`; when `subflows` is omitted, the array length is used. Each entry supports:

- `name`: diagnostic label only.
- `outboundTag`: use an existing outbound as a child path. Any registered outbound that provides a TCP byte stream can be used, including VLESS, VMess, Trojan, Shadowsocks, SOCKS, and a TCP connection through a WireGuard tunnel.
- `direct`: clear an inherited `streamSettings.sockopt.dialerProxy` and dial directly; mutually exclusive with `outboundTag`.
- `interface` / `sourceAddress` / `mark`: override the OS interface, IPv4/IPv6 source address, and `SO_MARK` for this path. For a non-freedom child outbound, configure these socket properties on the child itself.
- `weight`: static capacity weight in the range `1-1024`; default `1024`. Scheduling multiplies it by dynamic health, so static configuration cannot mask a degraded path.
- `mode`: `regular` (default), `preferred`, or `booster`. A preferred path wins equal virtual-service ties. A booster stays idle while a usable non-booster path exists and aggregate send pressure is below its threshold.
- `activationThresholdBytes`: booster-only aggregate unacknowledged-byte threshold. Default `262144`; explicit `0` means always active. If every non-booster path is unavailable, the booster fails open regardless of the threshold.

Do not point `outboundTag` back to the current AXPath outbound or create a dialerProxy cycle. AXPath still aggregates TCP byte streams: a UDP-only child is not directly usable, although a tunnel outbound capable of carrying the TCP connection is.

## Tuning Tips

- `maxInflightBytes`: size it to at least the aggregate path BDP; a practical starting point is `target bytes/s × RTT seconds × 2`. It is shared by the logical connection, not allocated per subflow. Increasing it on lossy, reordering, or high-BDP paths also increases memory pressure.
- `ackMaskBits`: increase if you see heavy reordering so the receiver can report more SACK blocks.
- `chunkSize`: lowering it reduces repair granularity but increases overhead/CPU.
- `subflows`: the default is 4. Four paths can beat a direct single TCP only when the public network constrains individual TCP flows while allowing a higher aggregate across four TCP connections. If direct TCP already saturates the shared physical bottleneck, a tunnel cannot create additional capacity.

One scheduler owns byte-level virtual service so concurrent workers cannot all select the same fast path. Each subflow still has an independent writer and batches up to 32 frames or about 256 KiB per write: raw TCP uses vectored writes, while TLS/wrapped connections use a pooled contiguous buffer to avoid one TLS write per AXPath segment.

## Debugging

- Stalls: look for `axpath: send window full` (often means in-flight reached `maxInflightBytes` and `last_data_ack` stops moving), and compare `srtt`, `rto`, and `last_ack_age`.
- Disconnects: inspect `axpath: subflow error` and `axpath: session closing`, including per-path capacity/effective weights, health, and repair counters.
- Metrics: AXPath connections implement `Snapshot() axpath.SessionSnapshot`. The secret-free result covers session/path state, queues, RTT, repair/drop counters, and global receive budgets and can be obtained through an anonymous interface assertion.
- For developer debugging, see `testing/scenarios/AXPATH_DEBUG.md` in the Xray-core repository (1GiB loopback + fault injection).
