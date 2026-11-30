# Releases

Acore releases are numbered by date, with tags of the form `vYYYY.MM.DD` and a suffix when needed (such as `v2026.11.21-mux.1`). Each release ships `Acore-<platform>.zip` and `.dgst` for every platform (the archive contains `acore`, `geoip.dat`, `geosite.dat`, `README.md` and `LICENSE`). Full release notes and downloads are on [GitHub Releases](https://github.com/ImAubrey/acore/releases); summaries follow below.

For the release history of upstream Xray-core, see [XTLS/Xray-core Releases](https://github.com/XTLS/Xray-core/releases).

## 2026.11.29 <Badge>[v2026.11.29](https://github.com/ImAubrey/acore/releases/tag/v2026.11.29)</Badge>

- **Dedicated UDP DNS inbound**: set `"is-dns-inbound": true` on a dedicated DNS inbound, and its UDP sessions no longer enter connection tracking; they do not appear in the connection list, statistics, or the access history that depends on connection tracking. Defaults to `false`. See [Inbounds](/en/config/inbound.md).
- **Date versions**: `acore version` prints `2026.11.29` (earlier releases print `25.12.8`), and `version.min` / `version.max` in the configuration are compared against the date version. If your configuration has an upper bound written with the old version number, change it before upgrading. See [Version Restriction](/en/config/version.md).
- **AXPath**: fixed unnecessary path rotation on low-RTT links and on paths behind a shared rate limiter; paths that share a bottleneck are now identified by endpoint address.
- Also ships the Dash frontend (`acore-dash.zip`), the flow collector (`acore-flowd-*.zip`) and `SHA256SUMS`.

## 2026.11.25 <Badge>[v2026.11.25](https://github.com/ImAubrey/acore/releases/tag/v2026.11.25)</Badge>

- **Idle wakeups**: on iOS / macOS, TUN reads no longer wake up every second when there are no packets; path maintenance for AXPath client sessions now wakes up on demand instead of scanning every 500 ms (with `axpathSettings.excludeLowQuality` enabled it still evaluates every 5 seconds).
- **Access history**: browse access logs by time or by group, showing the destination address and port, the outbound, and the routing and firewall rules that matched; search several endpoints at once, and include or exclude by outbound and rule.
- **Inbounds and DNS**: one inbound can listen on several addresses, and a listen address given as an interface name is resolved at startup (see [Inbounds](/en/config/inbound.md)); DNS responses over TCP are now written one at a time.

## 2026.11.24 <Badge>[v2026.11.24](https://github.com/ImAubrey/acore/releases/tag/v2026.11.24)</Badge>

- **Access history**: the standard CLI build includes a persistent access history indexed by source IP and destination domain. Nothing is recorded by default; enable it with a separate `access-history.json` / `access-history.yaml` and restart the node. It can be queried in acore-dash. See [Access History](/en/config/accesshistory.md).
- **Cluster history**: acore-flowd provides cluster-wide history queries backed by SQLite or ClickHouse.
- Custom builds can drop the local SQLite writer with the Go build tag `acore_no_access_history`.
- First release to ship `acore-dash.zip` and `acore-flowd-*.zip`.

## 2026.11.21-mux.1 <Badge>[v2026.11.21-mux.1](https://github.com/ImAubrey/acore/releases/tag/v2026.11.21-mux.1)</Badge>

- **Mux.Cool**: relay writes reuse frame buffers and coalesce ready frames; the frame format stays compatible.
- Includes AXPath carried over all supported stream transports (`"axpath": true`), ingress groups, spare subflows and exclusion of low-quality ingresses (see [AXPath](/en/config/transports/axpath.md)), plus the [TUN inbound](/en/config/inbounds/tun.md) and Apple TUN integration.
- Internal compatibility version 25.12.8.

## 2026.11.13 <Badge>[v2026.11.13](https://github.com/ImAubrey/acore/releases/tag/v2026.11.13)</Badge>

- Merges the changes from the performance and scale audit (PR #25). Internal compatibility version 25.12.8.
- This release has no OpenBSD packages (the OpenBSD targets failed to compile at the time).
- Ships `geoip.dat` / `geosite.dat` from Loyalsoldier/v2ray-rules-dat.
