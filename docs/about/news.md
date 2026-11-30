# 发布记录

Acore 的发布按日期编号，tag 为 `vYYYY.MM.DD`，必要时带后缀（如 `v2026.11.21-mux.1`）。每次发布附带各平台的 `Acore-<平台>.zip` 与 `.dgst`（压缩包内含 `acore`、`geoip.dat`、`geosite.dat`、`README.md`、`LICENSE`）。完整说明和下载见 [GitHub Releases](https://github.com/ImAubrey/acore/releases)，下面是摘要。

上游 Xray-core 的历史发布见 [XTLS/Xray-core Releases](https://github.com/XTLS/Xray-core/releases)。

## 2026.11.29 <Badge>[v2026.11.29](https://github.com/ImAubrey/acore/releases/tag/v2026.11.29)</Badge>

- **专用 UDP DNS 入站**：在专用 DNS 入站上设置 `"is-dns-inbound": true`，其 UDP 会话不再进入连接跟踪，不出现在连接列表、统计和依赖连接跟踪的访问历史中。默认 `false`。见 [入站代理](/config/inbound.md)。
- **日期版本**：`acore version` 输出 `2026.11.29`（此前的发布输出 `25.12.8`），配置中的 `version.min` / `version.max` 与日期版本比较。配置里如有按旧版本号写的上限，升级前请修改。见 [版本限制](/config/version.md)。
- **AXPath**：修复低 RTT 链路和共享限速器的路径上不必要的路径轮换；改用端点地址判断共享瓶颈的路径。
- 另附 Dash 前端（`acore-dash.zip`）、流量采集器（`acore-flowd-*.zip`）与 `SHA256SUMS`。

## 2026.11.25 <Badge>[v2026.11.25](https://github.com/ImAubrey/acore/releases/tag/v2026.11.25)</Badge>

- **空闲唤醒**：iOS / macOS 上 TUN 读取在没有数据包时不再每秒唤醒；AXPath 客户端会话的路径维护改为按需唤醒，不再每 500 ms 扫描一次（开启 `axpathSettings.excludeLowQuality` 时仍每 5 秒评估一次）。
- **访问历史**：按时间或分组浏览访问日志，显示目标地址与端口、出站以及命中的路由和防火墙规则；可同时搜索多个端点，按出站和规则包含或排除。
- **入站与 DNS**：一个入站可以监听多个地址，监听地址写网卡名时在启动时解析（见 [入站代理](/config/inbound.md)）；TCP 上的 DNS 应答改为逐个写出。

## 2026.11.24 <Badge>[v2026.11.24](https://github.com/ImAubrey/acore/releases/tag/v2026.11.24)</Badge>

- **访问历史**：标准 CLI 构建内置按源 IP、目标域名建立索引的持久化访问历史，默认不记录，用独立的 `access-history.json` / `access-history.yaml` 启用后重启节点。可在 acore-dash 中查询。见 [访问历史](/config/accesshistory.md)。
- **集群历史**：acore-flowd 提供基于 SQLite 或 ClickHouse 的集群历史查询。
- 自定义构建可用 Go 构建标签 `acore_no_access_history` 去掉本地 SQLite 写入器。
- 首次随发布提供 `acore-dash.zip` 与 `acore-flowd-*.zip`。

## 2026.11.21-mux.1 <Badge>[v2026.11.21-mux.1](https://github.com/ImAubrey/acore/releases/tag/v2026.11.21-mux.1)</Badge>

- **Mux.Cool**：中继写入复用帧缓冲并合并就绪的帧，帧格式保持兼容。
- 包含 AXPath 在各支持的流式传输上的承载（`"axpath": true`）、入口组（ingress groups）、冗余子流与低质量入口排除（见 [AXPath](/config/transports/axpath.md)），以及 [TUN 入站](/config/inbounds/tun.md) 与 Apple TUN 集成。
- 内部兼容版本 25.12.8。

## 2026.11.13 <Badge>[v2026.11.13](https://github.com/ImAubrey/acore/releases/tag/v2026.11.13)</Badge>

- 合并性能与规模审计的改动（PR #25）。内部兼容版本 25.12.8。
- 这一版没有 OpenBSD 包（当时 OpenBSD 目标存在编译错误）。
- 附带 Loyalsoldier/v2ray-rules-dat 的 `geoip.dat` / `geosite.dat`。
