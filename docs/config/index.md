# 配置文件

> **本章逐项说明 Acore 配置文件的全部字段。**

## 概述

Acore 支持以下配置格式（`acore run -format auto|json|yaml|toml|protobuf`，默认 `auto` 按扩展名判断）：

- `json` / `jsonc`：本文档以 JSON 为准；两种扩展名的文件都可以使用 `//`、`/* */`、`#` 注释。
- `yaml` / `yml`、`toml`：先转换为 JSON 再解析，字段名与 JSON 完全相同。
- `pb` / `protobuf`：由 `acore convert pb` 生成的二进制配置，只能单独加载一个文件。

客户端和服务端的配置格式相同，区别只在内容。可以用多个 `-c` 或 `-confdir` 加载多个配置片段，合并规则见 [多文件配置](/config/features/multiple.md)。

顶层结构如下（与 `infra/conf/acore.go` 中 `Config` 结构体一致，所有键均可省略）：

```json
{
  "log": {},
  "firewall": {},
  "dynamicRules": {},
  "flowExport": {},
  "accessHistory": {},
  "sniffer": {},
  "routing": {},
  "dns": {},
  "inbounds": [],
  "outbounds": [],
  "subscription": {},
  "policy": {},
  "api": {},
  "metrics": {},
  "stats": {},
  "reverse": {},
  "fakeDns": {},
  "packetTTL": {},
  "ebpfTproxy": {},
  "observatory": {},
  "version": {}
}
```

::: warning
顶层 `transport`（全局传输配置）已移除，写了会报错。请改用 `inbounds[].streamSettings` / `outbounds[].streamSettings`（见 [传输方式](/config/transport.md)）。

上游 Xray-core 的顶层 `burstObservatory` 在 Acore 中不存在，已并入唯一的 [`observatory`](/config/observatory.md)。
:::

::: warning
如果你刚接触 Acore，可以先阅读快速入门中的 [安装](/document/install.md) 与 [配置运行](/document/config.md)，掌握最基本的配置方式，再查阅本章。
:::

::: details 点击展开：让 AI 按本文档编写配置
本站构建时会在站点根目录生成 `llms-full.txt`（全部中文文档的合集）。可以把它下载后连同以下提示一起交给 AI：

```text
附件 llms-full.txt 是 Acore 的全量配置文档。

【角色设定】
你是一位精通网络协议和 Acore 配置的专家。

【任务要求】
1. 知识库：以附件内容作为解答问题和编写配置的唯一依据。
2. 严禁幻觉：不要编造文档中不存在的字段。如果文档没写，请直接告诉我“文档未提及”。
3. 格式默认：默认输出标准 JSON 格式的配置（除非我明确要求 YAML 或 TOML），并添加关键中文注释。
```
:::

## 合并多个配置片段时的特殊规则

一般的顶层对象：后加载的片段整体替换先前的同名对象。以下键例外（`Config.Override`）：

- `inbounds`：按 `tag` 查找，相同则替换，否则追加到末尾。
- `outbounds`：按 `tag` 查找，相同则替换；新的 `tag` 默认插到最前面，文件名含 `tail`（不区分大小写）时追加到末尾。
- `subscription`：`subscription-inbound` 以后者为准（非空时）；`outbound`、`database`、`full` 三个数组依次拼接。
- `accessHistory`：只能出现一次，且必须单独放在只含这一个键的文件里，重复出现会报错。

## 基础配置模块

> `log`: [LogObject](/config/log.md)

日志配置，控制 Acore 输出访问日志与错误日志的方式。

> `firewall`: [FirewallObject](/config/firewall.md)

本地防火墙。语法接近 `routing.rules`，在路由完成后执行，可按实时连接数、新建连接数、速率或双向流特征放行、阻断或限速。

> `dynamicRules`: [DynamicRulesObject](/config/dynamicrules.md)

动态规则。连接满足触发条件时，按这条连接的来源、目标等值插入一条路由或防火墙规则，定时失效或跟随触发连接失效。

> `flowExport`: [FlowExportObject](/config/flowexport.md)

把连接级观测数据以 IPFIX（v10）报文导出到采集器（如 `acore-flowd`）。

> `accessHistory`: [AccessHistoryObject](/config/accesshistory.md)

本机访问历史：把已结束连接的来源 IP 与域名写入本地 SQLite，供 metrics API 与面板查询。

> `sniffer`: [GlobalSnifferObject](/config/sniffing.md)

全局协议识别：统一决定启用哪些协议嗅探器与属性（如 `ja4`），缺省开启。入站的 `sniffing` 只控制 `destOverride`、`routeOnly` 等目标改写行为。

> `routing`: [RoutingObject](/config/routing.md)

路由功能。按规则把连接分配到出站或负载均衡器（[Balancer](/config/balancer.md)）。

> `dns`: [DnsObject](/config/dns.md)

内置的 DNS 服务器。未配置时使用系统 DNS。

> `inbounds`: \[ [InboundObject](/config/inbound.md) \]

一个数组，每个元素是一个入站连接配置。

> `outbounds`: \[ [OutboundObject](/config/outbound.md) \]

一个数组，每个元素是一个出站连接配置。

> `subscription`: [SubscriptionObject](/config/subscription.md)

订阅配置。从本地文件或 URL 拉取出站并合并，或下载并替换资源目录中的数据库文件（`geoip.dat`、`geosite.dat`、`ja4.db` 等）。

> `policy`: [PolicyObject](/config/policy.md)

本地策略，按用户等级设置超时、缓冲与统计开关。

> `api`: [ApiObject](/config/api.md)

gRPC 远程控制接口。

> `metrics`: [MetricsObject](/config/metrics.md)

HTTP 控制与观测接口：连接列表、节点与负载均衡、配置读写、热重载、日志、pprof、expvar 等，也是面板（[acore-dash](/config/ui.md)）的数据来源。

> `stats`: [StatsObject](/config/stats.md)

开启流量统计计数器。

> `reverse`: [ReverseObject](/config/reverse.md)

反向代理，把服务器端的流量向客户端转发。

> `fakeDns`: [FakeDnsObject](/config/fakedns.md)

FakeDNS 配置，可配合透明代理获取实际域名。

> `packetTTL`: [PacketTTLObject](/config/packetttl.md)

出站报文 TTL / Hop Limit 策略（保持系统默认、复制入站值或固定值）。

> `ebpfTproxy`: [EbpfTproxyObject](/config/ebpftproxy.md)

Linux 下的 eBPF 透明代理快速路径（TC 程序、流表与策略路由）。

> `observatory`: [ObservatoryObject](/config/observatory.md#observatoryobject)

后台连接观测，周期性探测出站的连通性与延迟，供负载均衡和面板使用。

> `version`: [VersionObject](/config/version.md)

限制该配置可运行的内核版本范围。比较对象是 `acore version` 显示的版本号：v2026.11.29 起为发布日期（如 `2026.11.29`），更早的发布为 `25.12.8`。要限定 Acore 的日期版本，请写成 `YYYY.MM.DD` 格式。
