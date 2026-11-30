# 关于 Acore

## Acore 是什么

Acore 是一个网络代理内核：从入站接收连接，按路由规则和防火墙策略处理，再经出站转发。它是单个可执行文件 `acore`，配置可用 JSON/JSONC、YAML、TOML（以及 protobuf）编写。

- 仓库：<https://github.com/ImAubrey/acore>
- 发布：<https://github.com/ImAubrey/acore/releases>（本站的 [发布记录](/about/news.md) 有摘要）
- 问题反馈：<https://github.com/ImAubrey/acore/issues>
- 参与开发：见 [参与与反馈](/about/sponsor.md)

## 与上游 Xray-core 的关系

- **派生基线**：Acore 派生自 [XTLS/Xray-core](https://github.com/XTLS/Xray-core) v25.12.8，确切地说是其后的上游 main 提交 `a54e1f2`（2025-12-31，在 v25.12.8 之后又有 19 个上游提交）。代码里的兼容版本号仍是 25.12.8（`go-main/core/core.go` 的 `Version_x/y/z`，REALITY 握手会发送这三个字节）。相对这一基线的逐条差异见仓库的 [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md)。
- **许可**：派生自 Xray-core 的文件保留原有的 MPL-2.0 条款；Acore 自己的改动除非文件另有说明，也以 MPL-2.0 发布。依赖的许可见仓库 `docs/THIRD_PARTY_LICENSES.md`。
- **不是 XTLS 官方项目**：Acore 的问题请提交到 [ImAubrey/acore 的 Issues](https://github.com/ImAubrey/acore/issues)，不要提交到上游。
- **互通**：VLESS、VMess、Trojan、Shadowsocks 以及 REALITY、XTLS Vision、XHTTP、WebSocket、gRPC 等标准传输与上游 Xray-core 线协议兼容，可以和上游 Xray-core 或基于它的客户端（v2rayN、v2rayNG 等）互连。AXPath 等 Acore 独有特性需要两端都是 Acore。
- **版本号**：Acore 按发布日期编号，形如 `2026.11.29`，发布 tag 为 `v2026.11.29`，发布名为 “Acore v2026.11.29”。从 v2026.11.29 起，`acore version` 输出的也是日期版本；更早的发布，以及用不含该改动的较早源码自行编译的程序，输出兼容版本 `25.12.8`。`acore version` 显示的版本号就是配置中 [`version.min` / `version.max`](/config/version.md) 的比较对象。不要用 Xray 的版本号描述 Acore。
- **本站文档**：本站基于 Project X 社区的 Xray 文档（CC-BY-SA 4.0）修改而成，已按 Acore 代码更正。

从上游迁移的具体步骤见 [从 Xray-core 迁移](/about/migrate.md)。

## 主要差异

以下是相对上游 Xray-core 的主要改动。完整的字段说明见各配置页面，以及仓库里的 [CONFIG_JSON.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/CONFIG_JSON.md) 和 [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md)。

### 路由

详见 [路由](/config/routing.md)、[负载均衡](/config/balancer.md)。

- **统一的 `destination`**：规则用一个 `destination` 字段指向出站或负载均衡，可以写成字符串，也可以写成 `{ "tag": ..., "vlessRoute": ... }`。上游的 `outboundTag` / `balancerTag` 仍然可用，内部会并入 `destination`；三者中任意两个同时设置且取值不同时，配置报错。
- **规则链**：规则命中时，其 `ruleTag` 会记到这条流量上；没有目标的规则只打标签，然后继续向下匹配。`requireRuleTag` 只匹配带指定标签（`!tag` 表示排除）的流量；`ruleTag` 以 `+` 开头时，命中的流量会被标记，之后没有 `requireRuleTag` 的规则都会跳过它。没有目标的规则必须设置 `ruleTag`。
- **`vlessRoute` 快速目标**：除了端口列表写法，还可以写成数组，如 `["53:direct", "443,1000-2000:proxy"]`，按 VLESS UUID 第 7、8 字节的值直接选出站；未命中时继续沿规则链匹配。这种写法不能与 `destination` / `outboundTag` / `balancerTag` 同时使用。
- **共享命名空间**：出站和负载均衡共用一个标签命名空间，重名会在启动时报错。
- **嵌套负载均衡**：负载均衡的 `selector` 和 `fallbackTag` 可以引用其他负载均衡，启动时检测环。
- **`dialerProxy` 可指向负载均衡**：解析出具体出站后再转发。
- **反向匹配**：`geosite:!cn` 表示不属于该分类；`ip` 列表中以 `!` 开头的条目表示反向匹配。
- **`domainRecover`**：为纯 IP 目标按顺序找回域名（`srcip-resolver`、`sniffer`、`fallback-resolver`）。

### 防火墙

顶层的 [`firewall`](/config/firewall.md) 模块独立于路由，在路由选出出站之后执行。它复用路由规则的匹配语法，动作有 `mark`、`allow`、`block`、`limit`、`speed`、`trigger`，支持连接数限制、限速、按连接数或带宽阈值触发的临时封禁或限速，以及按流量特征（`flow:*`）拦截。

### 嗅探

- 顶层 [`sniffer`](/config/sniffing.md) 在整个实例范围内选择启用哪些协议识别器（`protocols` / `excludeProtocols`）及附加属性（如 `ja4`），路由和防火墙共用识别结果。

### 入站

详见 [入站代理](/config/inbound.md)。

- **多个监听地址**：`listen` 可以写成数组，同一个入站监听多个地址；也可以直接写网卡名，创建入站时读取该网卡的地址。v2026.11.25 起提供。
- **`is-dns-inbound`**：专用 DNS 入站的客户端 UDP 流不进入连接跟踪，不出现在连接列表、访问历史和 flowExport 中。v2026.11.29 起提供。
- **`udpIdleTimeout`**：入站可以设置其客户端 UDP 会话的空闲时限，DNS 出站另有自己的时限（默认 5 秒），先到的一处结束会话。（v2026.11.29 之后加入）
- **VLESS `plainVision`**：受信内部链路喂入的 VLESS 入站可以在 RAW 明文连接上接受 XTLS Vision，用于中继以[透明垫片](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md)终结 VLESS Encryption 后的落地服务。（v2026.11.29 之后加入）
- **[TUN 入站](/config/inbounds/tun.md)**：移植自上游 Xray-core 在 Acore 派生之后加入的 `proxy/tun`（上游提交 `0f127f9`），在 Linux、macOS、Android、iOS 上创建或接管三层虚拟网卡；可以通过 `acore.tun.fd`（`ACORE_TUN_FD`）接管 Android VpnService、iOS / macOS Network Extension 交来的 TUN 文件描述符，或 Linux 上预先打开的 TUN 设备。v2026.11.21-mux.1 起提供。

### 传输

- **AXPath**：Acore 独有的多路径传输层，把一个逻辑连接切分到多条并行 TCP 子流上收发，接收端按序重组。在 `streamSettings` 中设置 `"axpath": true` 启用，子流可承载在 RAW、WebSocket、HTTPUpgrade 上。客户端可以配置多个入口组（`serverGroups`），按握手耗时保留最快的几组，并在补齐时多拨冗余子流、关闭低质量路径。两端都必须是 Acore。`"axpath": true` 写法和入口组从 v2026.11.21-mux.1 起提供。见 [AXPath](/config/transports/axpath.md)。
- **不支持的传输与写法**：`h2` / `h3` / `http` 传输和 `quic` 传输会报错，请改用 XHTTP（stream-one，H2/H3）；`"security": "xtls"` 会报错，请改用 TLS 或 REALITY 上的 `xtls-rprx-vision`；顶层 `transport`（全局传输配置）会报错，请写到各入站/出站的 `streamSettings` 中。

### 出站

- `sendThrough6`：与 `sendThrough` 分开指定 IPv6 源地址，支持 IPv6 地址或前缀、`srcip`、`interface`、`interface-prefix`、`interface-prefix-pd`（Linux）。
- Freedom：`testpre` 预建连接池（配合 `redirect`），`preConKeep` 设置预连接保活间隔。
- Blackhole：`response.type` 支持 `http-<状态码>`，`301`/`302` 可带跳转地址；另有 ICMP 与 UDP 响应。

### 观测与控制

- **Metrics**：[`metrics`](/config/metrics.md) 提供 HTTP 接口（连接、节点、规则、日志、DNS 缓存、配置读写与热重载、UI 状态等）和 gRPC 服务。UI 设置与状态保存在 `acore.ui.json`（YAML 配置时为 `acore.ui.yaml` / `acore.ui.yml`）。见 [UI 面板](/config/ui.md)。
- **flowExport**：以 IPFIX（版本 10）导出连接级流记录，配套独立采集器 `acore-flowd`（仓库 `tools/acore-flowd/`）。见 [流量导出](/config/flowexport.md) 和 [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md)。
- **accessHistory**：标准构建内置的本地访问历史（SQLite），默认不记录，需在独立的配置文件 `access-history.json`（YAML 部署为 `access-history.yaml`）中启用，重启后生效。v2026.11.24 起提供，按时间或分组浏览和按出站、规则筛选从 v2026.11.25 起提供。见 [访问历史](/config/accesshistory.md) 和 [访问历史设计](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md)。

### 配置

- 支持 JSON/JSONC/YAML/TOML，多个 `-c` 与 `-confdir` 按规则合并；`-confdir` 中不能混用 JSON 与 YAML 片段。
- [`subscription`](/config/subscription.md)：加载配置时从外部拉取出站，或订阅 `geoip.dat` / `geosite.dat` / `ja4.db` 等数据文件。
- 只有一个 [`observatory`](/config/observatory.md)，`leastLoad` 等策略也使用它；上游的独立 `burstObservatory` 不存在。
- [`packetTTL`](/config/packetttl.md)：Freedom（`direct`）出站所发报文的 TTL / Hop Limit 策略（`system`、`copy`、`fixed`）。
- [`ebpfTproxy`](/config/ebpftproxy.md)：Linux 上位于 nftables TPROXY 规则前的 eBPF TC 快速路径。设计见 [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md)。
- 环境变量使用 `acore.*` / `ACORE_*` 前缀，见 [环境变量](/config/features/env.md)。
- `ACORE_XRAY26_COMPAT=1` 时，JSON 加载器先把 v2rayN / v2rayNG 生成的 Xray 26 风格 JSON 改写为 Acore 能表达的形式。按当前代码，这只在把 JSON 以字节流交给内核的入口生效（`core.StartInstance("json", …)` 嵌入调用、v2026.11.21-mux.1 起的移动端绑定 `go-main/mobile`、运行时订阅刷新），`acore run -c` / `-confdir` 加载文件时不改写，这可能是代码缺陷，已另行报告。见 [从 Xray-core 迁移](/about/migrate.md#xray-26-配置兼容)。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `go-main/` | Go 模块 `github.com/ImAubrey/acore`：内核源码、测试与资源 |
| `ui/` | `ui/web/` React 前端，`ui/dash/acore-dash/` 面板前端 |
| `tools/acore-flowd/` | IPFIX 采集器 |
| `plugins/` | OpenWrt LuCI 插件 `luci-app-acore-metrics`，以及更新出站 `sendThrough` / `sendThrough6` 并触发热重载的 `sendthrough-updater` |
| `docs/site/` | 本站（VitePress） |
| `docs/design/` | 设计与架构文档 |
| `docs/reference/` | `CONFIG_JSON.md`、`UPSTREAM_DIFF.md` |
| `docs/reports/` | 带日期的部署、测试与诊断记录 |
| `docs/ops/` | 运维说明（nftables） |

## 设计文档

仓库 `docs/design/` 下的设计文档（各文档的日期与状态见 [docs/design/README.md](https://github.com/ImAubrey/acore/blob/main/docs/design/README.md)）：

| 文档 | 内容 |
| --- | --- |
| [AXPATH_ARCHITECTURE.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md) | AXPath 当前架构、状态机、资源上限与扩展边界 |
| [AXPATH_V4_CREDIT.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md) | AXPath v4 线协议：接收 credit 与最终 DSN 确认 |
| [AXPATH_MPL2_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_MPL2_DESIGN.md) | AXPath 多流聚合的调度与修复设计及验证 |
| [AXPATH_MPTCP_AGGREGATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_MPTCP_AGGREGATION.md) | AXPath 下行聚合：借鉴 MPTCP 的部分与差异 |
| [AXPATH_EARLY_DATA.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_EARLY_DATA.md) | AXPath 的早期数据与预热 |
| [AXPATH_V3_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V3_DESIGN.md) | AXPath v3 简化设计（历史） |
| [FEC_ADAPTIVE_DESIGN_2026-11-18.md](https://github.com/ImAubrey/acore/blob/main/docs/design/FEC_ADAPTIVE_DESIGN_2026-11-18.md) | AXPath 自适应 FEC（设计稿，未实现） |
| [ACCESS_HISTORY_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md) | 本地访问历史与 acore-dash 查询 |
| [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md) | IPFIX 流导出与 acore-flowd |
| [GEOIP_CLASSIFICATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/GEOIP_CLASSIFICATION.md) | GeoIP 共享分类索引 |
| [GEOSITE_CLASSIFICATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/GEOSITE_CLASSIFICATION.md) | GeoSite 共享分类索引 |
| [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md) | eBPF TProxy 快速路径 |
| [TCP_FIRST_LENGTH.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TCP_FIRST_LENGTH.md) | `tcp-first-length`：eBPF 首个 TCP 数据段长度匹配 |
| [TRANSPARENT_SHIM.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md) | 透明垫片：在中继上终结 VLESS Encryption（库） |
| [USER_ROUTING.md](https://github.com/ImAubrey/acore/blob/main/docs/design/USER_ROUTING.md) | 入站用户路由（`userTag`） |
| [NON_TLS_THREAT_INTEGRATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NON_TLS_THREAT_INTEGRATION.md) | 非 TLS 威胁检测接入评估（未实现） |
