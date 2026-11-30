# 流量导出（flowExport）

`flowExport` 把 Acore 的连接级观测数据以 **IPFIX（版本 10，有时也称 NetFlow v10）** 报文通过 UDP 发送给采集器。报文使用标准 IPFIX 头、模板和数据集；域名、路由、防火墙与丢失计数等 Acore 专有字段使用以 `enterpriseNumber`（PEN）标识的企业字段。它不是 NetFlow v5 / v9 导出器。

配套的采集器是仓库中的 `acore-flowd`（`tools/acore-flowd`，发布包 `acore-flowd-*.zip`），它解码 Acore 的企业字段，把数据写入 ClickHouse 或 SQLite，并提供 HTTP API 与内置的 Flow Observatory 页面。

## FlowExportObject

`FlowExportObject` 对应配置文件的顶层 `flowExport` 项。

```json
{
  "flowExport": {
    "collector": "127.0.0.1:4739",
    "observationDomainId": 1,
    "enterpriseNumber": 12345,
    "activeInterval": "10s",
    "templateRefresh": "30s",
    "queueSize": 16384,
    "maxDatagramSize": 1200,
    "includeUser": false
  }
}
```

> `collector`: string

**必填**。采集器地址，必须是 `IP:端口` 形式的 IP 字面量（IPv6 写作 `[::1]:4739`），不支持域名。

> `observationDomainId`: number

**必填**，非零。IPFIX 观测域 ID，采集器按“导出端地址 + 观测域”区分模板与数据。

> `enterpriseNumber`: number

**必填**，非零。部署方在 IANA 登记的私有企业号（PEN），用于标识 Acore 的企业字段。采集器的 `-enterprise-number` 必须与它相同；企业号不同的字段会被采集器忽略。`32473` 保留给文档和测试，不要在生产中使用。

> `activeInterval`: string

活跃连接的导出周期，默认 `"10s"`。必须是整秒，且不小于 1 秒。

> `templateRefresh`: string

模板重发周期，默认 `"30s"`。必须是整秒，且不小于 1 秒。采集器重启后要靠模板重发才能继续解码。

> `queueSize`: number

导出队列长度，默认 `16384`，范围 128～65536。队列满时丢弃记录并计数，不会阻塞转发。

> `maxDatagramSize`: number

单个 UDP 报文的最大字节数，默认 `1200`，范围 512～1400，且必须是 4 的倍数。

> `includeUser`: true | false

是否在流记录中包含用户（email），默认 `false`。

## 导出内容

- **活跃流**：存活连接的周期快照，字节数是距上次导出的增量。
- **结束流**：连接结束时的最后一段增量，带结束原因与转发状态。
- **规则事件**：防火墙规则的命中与动作。
- **统计**：导出端自身的计数，包括已导出的字节、报文与记录数，以及队列丢弃、编码错误、发送错误等。

流模板按源/目标地址族和活跃/结束状态区分，包含流 ID、协议、源与目标地址端口、开始/观测/结束时间、结束原因、转发状态、双向字节增量等标准字段，以及应用名称、可选用户、目标域名、入站/出站 tag、路由规则 tag 等可变长字段。

记录是连接级的：同一连接里多路复用的 HTTP/2、HTTP/3 请求只体现为一条连接流。

设置了 [`is-dns-inbound`](/config/inbound.md) 的入站（v2026.11.29 起），其客户端 UDP 流不进入连接跟踪，也不会导出。

## 注意事项

- 导出流量没有 TLS / DTLS、认证或加密，也没有送达保证。请让 UDP/4739 只在受信任的网络中传输，并在采集器上用 `-allow-exporter` 和主机防火墙限制来源。
- `flowExport` 只在启动时生效，不在热重载范围内，修改后需要重启内核（或 Metrics `/core/restart`）。
- `flowExport` 与 [访问历史](/config/accesshistory.md) 相互独立，可以单独或同时启用：集群节点通常只开 `flowExport`，由集中的采集器保存历史。

## 采集器

`acore-flowd` 的常用参数：

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `-ipfix-listen` | `0.0.0.0:4739` | IPFIX UDP 监听地址 |
| `-api-listen` | `127.0.0.1:8080` | HTTP API 监听地址 |
| `-allow-exporter` | `127.0.0.0/8,::1/128` | 允许的导出端 IP / CIDR，逗号分隔 |
| `-enterprise-number` | 必填 | 与导出端 `enterpriseNumber` 相同的 PEN |

存储后端、API 鉴权和完整参数见 [`tools/acore-flowd/README.md`](https://github.com/ImAubrey/acore/blob/main/tools/acore-flowd/README.md)，设计说明见 [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md)。

在面板（[acore-dash](/config/ui.md)）中，可以把同源路径（如 `/flowd`）反向代理到采集器的 HTTP API，并在历史页的 **Collector connection** 中填写该路径；采集器使用自己的 bearer token 鉴权。
