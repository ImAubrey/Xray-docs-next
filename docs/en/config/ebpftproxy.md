# eBPF Transparent Proxy (ebpfTproxy)

`ebpfTproxy` is the eBPF fast path for transparent proxying on Linux. On the TC hook of the network interfaces it classifies client traffic, assigns the TCP / UDP / ICMP packets that need proxying directly to Acore's transparent proxy listening sockets, and records metadata such as the protocol and the initial TTL in a shared flow table. It is a fail-safe acceleration layer placed in front of the nftables TPROXY rules, not a replacement for them: if any step fails (program loading, FIB policy, listener lookup or socket assignment), the packet carries no Acore mark and continues to be handled by the existing nft rules.

::: warning
Linux only (enabling it on other platforms fails with `ebpfTproxy is only supported on Linux`), and it requires permission to load BPF programs and to modify TC and policy routing. A misconfiguration can affect the networking of the whole machine; use `dryRun` first to check the operations that will be performed.
:::

Features that depend on it:

- TCP TTL copying and `tcpSynGateMaxTTL` (TCP traceroute / MTR) of [`packetTTL`](/en/config/packetttl.md);
- `tcp-first-length` matching in routing and firewall rules, and the pre-dial fast path of `flow:bittorrent-mse` (see [Firewall](/en/config/firewall.md));
- ICMP Echo proxying and ICMP error restoration for UDP traceroute under transparent proxying.

## EbpfTproxyObject

```json
{
  "ebpfTproxy": {
    "enabled": true,
    "attachTc": true,
    "setupPolicyRoute": false,
    "setupTcpFwmarkAccept": false,
    "flowMapPath": "/sys/fs/bpf/acore/tproxy-flows-v1",
    "flowMapEntries": 262144,
    "profiles": [
      {
        "name": "main",
        "profileMark": 69,
        "inboundTag": "tproxy-in",
        "proxyPort": 7893,
        "ingressInterface": ["br-lan"],
        "wanInterface": ["eth1"],
        "proxyEgressInterface": ["eth1"],
        "ipv6": true
      }
    ]
  }
}
```

> `enabled`: true | false

Whether the feature is enabled. Default `false`, in which case the whole object has no effect. When enabled, `profiles` must not be empty.

> `attachTc`: true | false

Whether to attach TC programs.

- `true` without `objectPath`: Uses Acore's **built-in** TC data plane (recommended). Acore creates the flow table, the listening port table and the capability table itself, and attaches the programs to the interfaces of each profile. Features such as `tcpSynGateMaxTTL`, `tcp-first-length` and ICMP proxying require this mode.
- `true` with `objectPath`: Runs `tc qdisc replace ... clsact` and `tc filter replace ... bpf da obj <objectPath> sec <tcSection>` on each `ingressInterface` to attach an externally compiled BPF object; it also opens (creating it if absent) the socket table at `socketMapPath` and attaches the sk_lookup program.
- `false`: No TC is attached; only when `socketMapPath` is set, the socket table is opened and the built-in sk_lookup program is attached.

> `objectPath`: string

The path of the external TC BPF object file; only used with `attachTc: true`.

> `socketMapPath`: string

The bpffs pin path of the socket table used in external TC / sk_lookup mode. Created automatically if it does not exist. When left empty in non-built-in modes, listening sockets are not written to eBPF (a warning is logged).

> `flowMapPath`: string

The bpffs pin path of the flow table, for example `/sys/fs/bpf/acore/tproxy-flows-v1`. When set, the built-in mode pins the flow table here (reusing it and validating its format if it already exists) so that other processes can read it in `observerOnly` mode; when empty, the flow table is not pinned.

> `flowMapEntries`: number

The flow table capacity. Default `262144`, maximum `4194304`.

> `observerOnly`: true | false

Observer mode: installs no routes, TC filters or programs. It only opens the flow table and capability table at `flowMapPath` (required) created by another process, reads metadata such as the initial TCP TTL, and publishes the ICMP listening capability of its own profiles. If the main process has not created the flow table yet, it waits and retries opening it later. Used in two-process deployments where "one process owns TC and the other only proxies".

> `setupPolicyRoute`: true | false

Whether Acore installs policy routing for each profile: `ip rule add pref <priority> fwmark <profileMark>/0xff table <table>` and `ip route replace local default dev lo table <table>` (also the IPv6 versions when `ipv6: true`), removed on exit. Default `false`; keep it off when policy routing is already managed by an nft script.

> `setupTcpFwmarkAccept`: true | false

Whether to set `net.ipv4.tcp_fwmark_accept` to `1` at startup and restore the original value on exit. Default `false`, and keeping it off is recommended: the built-in data plane stores the initial TTL of the SYN in the flow table and does not depend on this kernel option, while enabling it may cause the SYN-ACK of TCP child connections to be routed back to `lo`.

> `tcpTraceRouteMaxTTL`: number

Legacy field, equivalent to [`packetTTL.tcpSynGateMaxTTL`](/en/config/packetttl.md). Range 0–255; it can only be used with the built-in TC data plane. New configurations should use the field under `packetTTL`.

> `dryRun`: true | false

Dry-run mode: only logs the `ip` / `tc` commands and BPF table operations that would be performed, without actually executing them.

> `profiles`: \[[ProfileObject](#profileobject)\]

Each profile corresponds to a set of client interfaces and one transparent proxy inbound.

### ProfileObject

> `name`: string

The profile name, used in logs.

> `profileMark`: number

**Required**, 1–255, and must be unique across profiles. Used as the low 8 bits of the packet mark, and also as the default routing table number.

> `inboundTag`: string

The `tag` of the corresponding transparent proxy inbound. When set, the listening sockets of that inbound are registered with eBPF automatically. At least one of `inboundTag` and `proxyPort` must be set.

> `proxyPort`: number

The transparent proxy listening port (1–65535). It can be omitted in single-process deployments, where `inboundTag` automatically publishes the port assigned by the kernel; it must be a fixed port when TC is owned by one process and the listener belongs to another.

> `ingressInterface`: \[string\]

The client-side (LAN) interfaces. The TC program is attached to the ingress of these interfaces.

> `wanInterface`: \[string\]

The WAN interfaces, used to handle packets in the return direction. When empty, `proxyEgressInterface` is used, or else the interface of the default route in the main routing table. Several profiles can share the same WAN interface.

> `proxyEgressInterface`: \[string\]

An optional egress allow list: only packets whose egress resolved by `bpf_fib_lookup` is in this list are assigned to the proxy; no restriction when empty.

> `table` / `priority`: number

The routing table number and rule priority used by `setupPolicyRoute`. `table` defaults to `profileMark`, and `priority` defaults to `table`.

> `tcSection`: string

The program section name in the external BPF object. Default `tc/tproxy`; only used when `objectPath` is set.

> `ipv6`: true | false

Whether to handle IPv6 as well (including IPv6 policy routing and detection of the default route interface).

## Inbound Configuration

The inbound corresponding to a profile is still a regular transparent proxy `dokodemo-door` inbound with `followRedirect: true` and `sockopt.tproxy` set to `tproxy` or `ebpf`:

```json
{
  "tag": "tproxy-in",
  "listen": "::",
  "port": 7893,
  "protocol": "dokodemo-door",
  "settings": {
    "network": "tcp,udp,icmp",
    "followRedirect": true
  },
  "streamSettings": {
    "sockopt": {
      "tproxy": "tproxy"
    }
  }
}
```

- `icmp` in `network` is optional; when it is not included, or the ICMP listener fails to start, TC does not intercept ICMP for that profile.
- `sockopt.tproxy: "ebpf"` handles the original destination the same way as `tproxy`, and in addition: the listening socket uses `SO_REUSEADDR` (instead of `SO_REUSEPORT`); `port` can be omitted; and inbounds carrying plain TCP (without a security layer such as TLS) read the TCP first-segment length recorded by eBPF for use by `tcp-first-length` rules. See [Transport](/en/config/transport.md) for the full description of `sockopt`.

## Notes

- `ebpfTproxy` is not covered by hot reload; restart the core after changing it.
- In a two-process deployment, only one process (`attachTc: true`) owns the TC programs and tables; the other process uses `observerOnly: true` and points to the same `flowMapPath`.
- The timeouts of TCP / UDP / ICMP entries in the flow table are taken from `nf_conntrack_tcp_timeout_established`, `nf_conntrack_udp_timeout_stream` (or `nf_conntrack_udp_timeout`) and `nf_conntrack_icmp_timeout`; when they cannot be read, 432000 / 120 / 30 seconds are used.

For details on the data path, two-process deployments, UDP / ICMP handling and more, see the design document [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md); for the nftables side, see the [nftables operations notes](https://github.com/ImAubrey/acore/tree/main/docs/ops/nftables).
