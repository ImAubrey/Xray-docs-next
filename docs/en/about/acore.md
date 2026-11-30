# About Acore

## What is Acore

Acore is a network proxy core: it accepts connections on inbounds, processes them according to routing rules and firewall policy, and forwards them through outbounds. It ships as a single executable, `acore`, and its configuration can be written in JSON/JSONC, YAML, TOML (or protobuf).

- Repository: <https://github.com/ImAubrey/acore>
- Releases: <https://github.com/ImAubrey/acore/releases> (summarized in the [release notes](/en/about/news.md) on this site)
- Issues: <https://github.com/ImAubrey/acore/issues>
- Contributing: see [Contributing and Feedback](/en/about/sponsor.md)

## Relationship with upstream Xray-core

- **Base**: Acore is derived from [XTLS/Xray-core](https://github.com/XTLS/Xray-core) v25.12.8, or more precisely from the later upstream main commit `a54e1f2` (2025-12-31, 19 upstream commits after v25.12.8). The compatibility version in the code is still 25.12.8 (`Version_x/y/z` in `go-main/core/core.go`; the REALITY handshake sends these three bytes). For an item-by-item list of differences from this base, see [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md) in the repository.
- **License**: files derived from Xray-core keep their original MPL-2.0 terms; Acore's own changes are also released under MPL-2.0 unless a file says otherwise. Dependency licenses are listed in `docs/THIRD_PARTY_LICENSES.md` in the repository.
- **Not an official XTLS project**: report Acore problems to the [ImAubrey/acore issues](https://github.com/ImAubrey/acore/issues), not upstream.
- **Interoperability**: VLESS, VMess, Trojan, Shadowsocks, and the standard transports such as REALITY, XTLS Vision, XHTTP, WebSocket and gRPC are wire-compatible with upstream Xray-core, so Acore can interconnect with upstream Xray-core and with clients built on it (v2rayN, v2rayNG and others). Acore-only features such as AXPath require Acore on both ends.
- **Version numbers**: Acore versions are release dates such as `2026.11.29`; the release tag is `v2026.11.29` and the release name is "Acore v2026.11.29". Starting with v2026.11.29, `acore version` also prints the date version; earlier releases, and binaries built from older source that does not contain that change, print the compatibility version `25.12.8`. The version shown by `acore version` is what [`version.min` / `version.max`](/en/config/version.md) in the configuration are compared against. Do not describe Acore with Xray version numbers.
- **This documentation**: this site is adapted from the Xray documentation by the Project X community (CC-BY-SA 4.0) and has been corrected against the Acore code.

For the concrete steps to move from upstream, see [Migrating from Xray-core](/en/about/migrate.md).

## Main differences

The main changes relative to upstream Xray-core are listed below. For full field descriptions, see the individual configuration pages and [CONFIG_JSON.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/CONFIG_JSON.md) and [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md) in the repository.

### Routing

See [Routing](/en/config/routing.md) and [Balancers](/en/config/balancer.md).

- **Unified `destination`**: a rule points to an outbound or a balancer through a single `destination` field, written either as a string or as `{ "tag": ..., "vlessRoute": ... }`. The upstream `outboundTag` / `balancerTag` still work and are merged into `destination` internally; if any two of the three are set to different values, the configuration is rejected.
- **Rule chains**: when a rule matches, its `ruleTag` is recorded on the traffic; a rule without a destination only adds the tag and matching continues with the next rule. `requireRuleTag` matches only traffic that carries the given tag (`!tag` excludes it); when a `ruleTag` starts with `+`, the matched traffic is marked and every later rule without `requireRuleTag` skips it. A rule without a destination must set `ruleTag`.
- **`vlessRoute` fast destinations**: besides the port-list form, `vlessRoute` can be an array such as `["53:direct", "443,1000-2000:proxy"]`, which selects the outbound directly from the value of bytes 7 and 8 of the VLESS UUID; if nothing matches, matching continues down the rule chain. This form cannot be combined with `destination` / `outboundTag` / `balancerTag`.
- **Shared namespace**: outbounds and balancers share one tag namespace; duplicate tags are rejected at startup.
- **Nested balancers**: a balancer's `selector` and `fallbackTag` can refer to other balancers; cycles are detected at startup.
- **`dialerProxy` can point to a balancer**: it is resolved to a concrete outbound before forwarding.
- **Negated matching**: `geosite:!cn` means "not in this category"; entries in an `ip` list that start with `!` are negated matches.
- **`domainRecover`**: recovers a domain name for IP-only destinations, trying `srcip-resolver`, `sniffer` and `fallback-resolver` in order.

### Firewall

The top-level [`firewall`](/en/config/firewall.md) module is separate from routing and runs after routing has selected an outbound. It reuses the matching syntax of routing rules, and its actions are `mark`, `allow`, `block`, `limit`, `speed` and `trigger`. It supports connection limits, rate limiting, temporary blocking or rate limiting triggered by connection-count or bandwidth thresholds, and blocking by traffic signature (`flow:*`).

### Sniffing

- The top-level [`sniffer`](/en/config/sniffing.md) selects, for the whole instance, which protocol detectors are enabled (`protocols` / `excludeProtocols`) and which extra attributes are computed (such as `ja4`). Routing and the firewall share the results.

### Inbounds

See [Inbounds](/en/config/inbound.md).

- **Multiple listen addresses**: `listen` can be an array, so one inbound listens on several addresses; it can also be an interface name, whose addresses are read when the inbound is created. Available since v2026.11.25.
- **`is-dns-inbound`**: client UDP flows of a dedicated DNS inbound are not tracked as connections, so they do not appear in the connection list, access history or flowExport. Available since v2026.11.29.
- **`udpIdleTimeout`**: an inbound can set the idle limit of its client UDP sessions, and the DNS outbound has its own limit (5 seconds by default); whichever is reached first ends the session. (Added after v2026.11.29.)
- **VLESS `plainVision`**: a VLESS inbound fed by a trusted internal link can accept XTLS Vision on RAW plaintext connections, for the landing service behind a relay that terminates VLESS Encryption with the [transparent shim](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md). (Added after v2026.11.29.)
- **[TUN inbound](/en/config/inbounds/tun.md)**: ported from `proxy/tun`, which upstream Xray-core added after the point Acore was derived from (upstream commit `0f127f9`). It creates or takes over a layer-3 virtual interface on Linux, macOS, Android and iOS, and through `acore.tun.fd` (`ACORE_TUN_FD`) can take over a TUN file descriptor handed over by Android VpnService or an iOS / macOS Network Extension, or a TUN device opened in advance on Linux. Available since v2026.11.21-mux.1.

### Transports

- **AXPath**: a multipath transport layer unique to Acore that splits one logical connection across several parallel TCP subflows and reassembles it in order on the receiving side. Enable it with `"axpath": true` in `streamSettings`; subflows can run over RAW, WebSocket or HTTPUpgrade. A client can configure several ingress groups (`serverGroups`) and keep the groups with the fastest handshakes; when refilling, it can dial spare subflows and close low-quality paths. Both ends must be Acore. The `"axpath": true` form and ingress groups are available since v2026.11.21-mux.1. See [AXPath](/en/config/transports/axpath.md).
- **Unsupported transports and settings**: the `h2` / `h3` / `http` transports and the `quic` transport are rejected; use XHTTP (stream-one, H2/H3) instead. `"security": "xtls"` is rejected; use `xtls-rprx-vision` over TLS or REALITY instead. A top-level `transport` (global transport settings) is rejected; put the settings in each inbound's or outbound's `streamSettings`.

### Outbounds

- `sendThrough6`: sets the IPv6 source address separately from `sendThrough`; accepts an IPv6 address or prefix, `srcip`, `interface`, `interface-prefix`, or `interface-prefix-pd` (Linux).
- Freedom: `testpre` keeps a pool of pre-established connections (used with `redirect`), and `preConKeep` sets the keepalive interval of those pre-connections.
- Blackhole: `response.type` accepts `http-<status code>`, and `301`/`302` can carry a redirect location; ICMP and UDP responses are also available.

### Observability and control

- **Metrics**: [`metrics`](/en/config/metrics.md) provides an HTTP interface (connections, nodes, rules, logs, DNS cache, configuration read/write and hot reload, UI state and more) and gRPC services. UI settings and state are stored in `acore.ui.json` (`acore.ui.yaml` / `acore.ui.yml` with a YAML configuration). See [UI Panel](/en/config/ui.md).
- **flowExport**: exports connection-level flow records as IPFIX (version 10), with a separate collector, `acore-flowd` (`tools/acore-flowd/` in the repository). See [Flow Export](/en/config/flowexport.md) and [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md).
- **accessHistory**: a local access history (SQLite) built into the standard build. Nothing is recorded by default; enable it in the separate configuration file `access-history.json` (`access-history.yaml` for YAML deployments). Changes take effect after a restart. Available since v2026.11.24; browsing by time or group and filtering by outbound and rule are available since v2026.11.25. See [Access History](/en/config/accesshistory.md) and the [access history design](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md).

### Configuration

- JSON/JSONC/YAML/TOML are supported, and multiple `-c` and `-confdir` are merged according to fixed rules; JSON and YAML fragments cannot be mixed in one `-confdir`.
- [`subscription`](/en/config/subscription.md): fetches outbounds from external sources when the configuration is loaded, or subscribes to data files such as `geoip.dat` / `geosite.dat` / `ja4.db`.
- There is only one [`observatory`](/en/config/observatory.md), which strategies such as `leastLoad` also use; the separate upstream `burstObservatory` does not exist.
- [`packetTTL`](/en/config/packetttl.md): the TTL / Hop Limit policy (`system`, `copy`, `fixed`) for packets sent by the Freedom (`direct`) outbound.
- [`ebpfTproxy`](/en/config/ebpftproxy.md): an eBPF TC fast path on Linux that sits in front of the nftables TPROXY rules. The design is described in [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md).
- Environment variables use the `acore.*` / `ACORE_*` prefix; see [Environment Variables](/en/config/features/env.md).
- With `ACORE_XRAY26_COMPAT=1`, the JSON loader first rewrites Xray 26-style JSON generated by v2rayN / v2rayNG into a form Acore can express. In the current code this only applies at entry points that hand the JSON to the core as a byte stream (embedded calls to `core.StartInstance("json", …)`, the mobile binding `go-main/mobile` since v2026.11.21-mux.1, and runtime subscription refreshes). Loading files with `acore run -c` / `-confdir` does not rewrite them; this may be a bug in the code and has been reported separately. See [Migrating from Xray-core](/en/about/migrate.md#xray-26-configuration-compatibility).

## Repository layout

| Path | Contents |
| --- | --- |
| `go-main/` | Go module `github.com/ImAubrey/acore`: core source code, tests and resources |
| `ui/` | `ui/web/` React frontend, `ui/dash/acore-dash/` dashboard frontend |
| `tools/acore-flowd/` | IPFIX collector |
| `plugins/` | OpenWrt LuCI plugin `luci-app-acore-metrics`, and `sendthrough-updater`, which updates outbound `sendThrough` / `sendThrough6` and triggers a hot reload |
| `docs/site/` | This site (VitePress) |
| `docs/design/` | Design and architecture documents |
| `docs/reference/` | `CONFIG_JSON.md`, `UPSTREAM_DIFF.md` |
| `docs/reports/` | Dated deployment, test and diagnostic records |
| `docs/ops/` | Operations notes (nftables) |

## Design documents

Design documents under `docs/design/` in the repository (dates and status of each document are listed in [docs/design/README.md](https://github.com/ImAubrey/acore/blob/main/docs/design/README.md)):

| Document | Contents |
| --- | --- |
| [AXPATH_ARCHITECTURE.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md) | Current AXPath architecture, state machines, resource limits and extension boundaries |
| [AXPATH_V4_CREDIT.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md) | AXPath v4 wire protocol: receive credit and final DSN acknowledgement |
| [AXPATH_MPL2_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_MPL2_DESIGN.md) | Scheduling and repair design for AXPath multi-stream aggregation, and its validation |
| [AXPATH_MPTCP_AGGREGATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_MPTCP_AGGREGATION.md) | AXPath downlink aggregation: what it borrows from MPTCP and how it differs |
| [AXPATH_EARLY_DATA.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_EARLY_DATA.md) | AXPath early data and warm-up |
| [AXPATH_V3_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V3_DESIGN.md) | Simplified AXPath v3 design (historical) |
| [FEC_ADAPTIVE_DESIGN_2026-11-18.md](https://github.com/ImAubrey/acore/blob/main/docs/design/FEC_ADAPTIVE_DESIGN_2026-11-18.md) | Adaptive FEC for AXPath (draft, not implemented) |
| [ACCESS_HISTORY_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md) | Local access history and acore-dash queries |
| [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md) | IPFIX flow export and acore-flowd |
| [GEOIP_CLASSIFICATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/GEOIP_CLASSIFICATION.md) | Shared GeoIP classification index |
| [GEOSITE_CLASSIFICATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/GEOSITE_CLASSIFICATION.md) | Shared GeoSite classification index |
| [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md) | eBPF TProxy fast path |
| [TCP_FIRST_LENGTH.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TCP_FIRST_LENGTH.md) | `tcp-first-length`: matching the length of the first TCP data segment in eBPF |
| [TRANSPARENT_SHIM.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md) | Transparent shim: terminating VLESS Encryption on a relay (library) |
| [USER_ROUTING.md](https://github.com/ImAubrey/acore/blob/main/docs/design/USER_ROUTING.md) | Inbound user routing (`userTag`) |
| [NON_TLS_THREAT_INTEGRATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NON_TLS_THREAT_INTEGRATION.md) | Assessment of non-TLS threat detection integration (not implemented) |
