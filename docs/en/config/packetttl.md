# Packet TTL (packetTTL)

`packetTTL` is the global outbound TTL / Hop Limit policy. It decides which TTL (Hop Limit for IPv6) is used for the TCP, UDP and ICMP packets sent by the `freedom` (`direct`) outbound. It is mainly intended for transparent proxy gateways: proxied traffic keeps the client's original TTL, so diagnostics such as traceroute / MTR look closer to a direct connection.

Only the `dokodemo-door` (`tunnel`) inbound can provide an inbound TTL, and only the `freedom` / `direct` outbound applies the policy; other inbounds and outbounds are not affected.

## PacketTTLObject

Using one of the three explicit modes is recommended:

```json
{
  "packetTTL": {
    "mode": "copy",
    "network": "tcp,udp,icmp"
  }
}
```

> `mode`: "system" | "copy" | "fixed"

- `system` (aliases `linux`, `default`): No change; the operating system's default TTL is used.
- `copy` (alias `inherit`): The client TTL / Hop Limit observed by the inbound is used as-is (not decremented) for the outbound connection; when no inbound TTL is available, the system default is used.
- `fixed` (alias `value`): All outbound packets use the fixed value given by `value`.

An unrecognized mode causes an error.

> `value`: number

Required in `fixed` mode, range 1–255. Must not be set in other modes.

> `network`: string | \[string\]

The networks the policy applies to, as a comma-separated string or an array of `tcp`, `udp` and `icmp` (forms such as `tcp4` and `udp6` are also accepted, as is `all` for everything). All three are included by default. Alias: `networks` (when both are written, `networks` wins).

> `tcpSynGateMaxTTL`: number

Optional, range 1–255. It can only be used in `copy` mode, and requires the built-in TC data plane of [`ebpfTproxy`](/en/config/ebpftproxy.md) to be enabled (`enabled: true`, `attachTc: true`, no `objectPath` set, and not `observerOnly`).

A regular TCP proxy only establishes the outbound connection after the client handshake completes, so copying the TTL alone cannot let TCP traceroute pass through the proxy. With this value set, client TCP SYNs whose TTL / Hop Limit is between 1 and this value are intercepted in TC; Acore sends a probe with the same TTL and returns the real ICMP reply or the final TCP RST/ACK to the client. Any abnormal condition, such as the reader failing or the ring buffer being full, falls back to the regular proxy path (fail open).

The old field `ebpfTproxy.tcpTraceRouteMaxTTL` still works; when it is set together with this field, the two must be equal. New configurations should use the field under `packetTTL`.

## Legacy Forms

The old forms are still accepted, but must not conflict with an explicit `mode`:

- `"packetTTL": true` is equivalent to `copy`; `"packetTTL": false` is equivalent to `system`.
- An object without `mode` uses the three fields `enabled`, `inherit` and `fallback`:
  - When `inherit` is not written, it takes the value of `enabled`; when neither is written, it is `true`, so `"packetTTL": {}` is also equivalent to `copy`.
  - `inherit: true` is copy mode, and `fallback` (1–255) is then used as the substitute value when no inbound TTL is available. This "copy + fallback" combination cannot be expressed with the explicit modes.
  - `inherit: false` with `fallback` set is fixed-value mode; with neither, it is `system`.
- When combined with an explicit `mode`: `enabled: false` can only go with `system`, `enabled: true` cannot go with `system`, a written `inherit` must match the mode (`copy` corresponds to `true`), and in `fixed` mode `fallback` can serve as an alias of `value`, but the two must not differ.

## Relationship with TTL Routing Rules

The `ttl` (`hopLimit`) condition of [routing](/en/config/routing.md) and [firewall](/en/config/firewall.md) rules matches the TTL observed by the inbound. As long as such rules exist in the configuration (including the `dynamicRule` of firewall triggers, and the `trigger` and `rule` of [dynamicRules](/en/config/dynamicrules.md)), Acore automatically enables UDP / ICMP TTL reception for `dokodemo-door` inbounds, even when `packetTTL` is in `system` mode; this does not enable outbound TTL copying.

If `packetTTL.enabled: false` is written explicitly while TTL rules are configured, startup fails with an error instead of silently ignoring those rules.

The inbound TTL of TCP can only be provided by the eBPF data plane (the built-in TC program records it in the shared flow table at SYN time); under plain TPROXY / redirect, TCP connections have no TTL metadata.

## Notes

- `packetTTL` itself is not a hot reload target. It is written into the socket settings of `dokodemo-door` inbounds and `freedom` outbounds when the configuration is built, so after changing it, restart the core or reload `inbounds` and `outbounds` with Metrics `/core/hotreload`. `tcpSynGateMaxTTL` belongs to the eBPF data plane and requires a restart after a change.
- `fixed` mode only sets the outbound socket and does not additionally enable inbound TTL reception.

For the design notes, see `docs/design/EBPF_TPROXY.md`.
