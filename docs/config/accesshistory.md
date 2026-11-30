# 访问历史（accessHistory）

`accessHistory` 是 Acore 的本机访问历史组件：把已结束连接的来源 IP、域名和连接次数写入本地 SQLite 数据库，供 [Metrics](/config/metrics.md) 的查询接口和面板（[acore-dash](/config/ui.md)）的 **History** 页使用。单机即可使用，不需要额外的守护进程或采集器。

标准发布版已编入该组件；是否实际采集由独立的配置文件决定。

访问历史从 v2026.11.24 起提供。按时间或分组浏览、多选、按出站和规则筛选，以及记录目标地址、出站和命中的规则，从 v2026.11.25 起提供。

## 独立配置文件

`accessHistory` **必须单独放在一个只含这一个顶层键的配置文件里**，例如 `access-history.json`（YAML 部署使用 `access-history.yaml`）：

```json
{
  "accessHistory": {
    "enabled": true,
    "path": "/var/lib/acore/access-history.db",
    "retentionDays": 30
  }
}
```

然后用 `-confdir` 或多个 `-c` 与主配置一起加载：

```bash
acore run -confdir /usr/local/etc/acore
acore run -c /usr/local/etc/acore/config.json -c /usr/local/etc/acore/access-history.json
```

以下情况会在加载配置时报错：

- 该文件除 `accessHistory` 外还有其他顶层键，或文件末尾有多余内容；
- 合并的多个配置中出现不止一个 `accessHistory`；
- 出现未知字段、重复字段或值为 `null` 的字段；
- `enabled` 为 `true` 但 `path` 不是绝对路径。

## AccessHistoryObject

> `enabled`: true | false

是否启用访问历史。省略或 `false` 时不创建数据库、写入队列和观察器。关闭后已有数据保留在磁盘上。

> `path`: string

数据库文件的本机绝对路径（Windows 使用带盘符的路径）。`enabled` 为 `true` 时必填。运行 Acore 的用户需要对该目录有写权限。

> `retentionDays`: number

保留最近多少个 UTC 日的数据（含当天），默认 `30`。`0` 表示自启用以来一直保留。

::: tip
启停、`path` 与 `retentionDays` 的修改需要重启内核后生效，不在热重载范围内。`acore run -test` 只校验配置，不打开数据库。
:::

## 记录口径

- 每个带有效来源 IP 的结束连接计一次访问，时间取连接开始时间。长连接在关闭并提交后才出现在历史中。
- 来源 IP 是入站看到的地址（去掉端口，IPv4-mapped IPv6 统一为 IPv4）。
- 域名取显式目标或内核已有的域名观察结果（嗅探、DNS、FakeDNS 恢复等），不会为记录历史额外发起 DNS 查询。只看到 ECH 外层名称时不当作访问域名；没有可确认域名的连接计入该来源的“域名未知”。
- v2026.11.25 起，每次连接还记录所用出站的标签、目标 IP 和端口（优先取出站实际连接的地址，请求的域名保持不变），以及命中的路由规则标签（`ruleTag`）和防火墙规则标签。
- 设置了 [`is-dns-inbound`](/config/inbound.md) 的入站（v2026.11.29 起），其客户端 UDP 流不进入连接跟踪，不会记入访问历史。
- 写入在后台有界队列中进行，队列满时丢弃并计数（见 `/access-history/status` 的 `queueDropped`）。

## 查询接口

查询接口属于 metrics，需要配置 [`metrics`](/config/metrics.md)：

- `GET /access-history/status`：组件状态（`state` 为 `disabled`、`unsupported` 或运行状态）、队列深度与丢弃数、数据起止时间、本节点是否启用了 `flowExport` 等。v2026.11.25 起还返回 `browse`、`grouping`、`multiSelect`、`detailedFilters`，表示本节点支持下文的浏览、分组、多选和明细筛选。
- `POST /access-history/query`：查询历史，请求体为 JSON，例如 `{"sourceIp":"192.0.2.8","limit":50}`。字段：
  - `sourceIp`、`domain`：按一个来源 IP 或一个域名查询，二者至少一个，或者指定 `view`。v2026.11.24 只支持这两个字段加 `fromMs` / `toMs`、`limit`、`cursor`；下面其余字段从 v2026.11.25 起提供。
  - `view`：`events`（按时间排列的访问日志，同一来源在同一毫秒访问同一域名的连接合并为一行并计数）、`pairs`（按来源和域名分组）、`domains`（按域名分组）、`sources`（按来源分组）。
  - `sort`：`time`（默认），非 `events` 视图还可用 `connections` / `first`；`order`：`asc` / `desc`，默认 `desc`。`sort`、`order` 只能与 `view` 一起使用。
  - `search`：空格分隔的关键词，最多 8 个，不区分大小写，需要指定 `view`。每个词按子串匹配域名、来源 IP、出站标签和规则标签，所有词都要匹配同一条记录。
  - `sourceIps` / `domains`：多选来源 IP、域名，需要指定 `view`。
  - `filters`：按单次连接的明细筛选，在分组之前生效，需要指定 `view`。键为 `outbounds` / `notOutbounds`（出站标签，精确匹配）、`routeRules` / `notRouteRules`（命中的路由规则标签）、`firewallRules` / `notFirewallRules`（命中的防火墙规则标签）、`notDomains`、`notSourceIps`（排除域名、来源 IP）和 `notWords`（排除匹配这些关键词的记录，每项一个词，与 `search` 的词合计最多 8 个）；`not` 开头的键表示排除。每个键的值是非空字符串数组（每项不超过 1024 字符），同一个键内任一值命中即可，不同的键同时生效。未知的键会被拒绝。`sourceIps`、`domains` 与 `filters` 的全部取值合计最多 64 项。
  - `fromMs` / `toMs`：时间范围（毫秒时间戳），必须同时设置。
  - `limit`：1～200，默认 50；`cursor`：翻页，取上一次响应的 `nextCursor`。

  未知字段会被拒绝。响应包含 `rows`、`nextCursor`、`partialRange`、`coverageFromMs`。每行有 `sourceIp`、`domain`（域名未知时为 `null`）、`connections`、`firstMs`、`lastMs`；`domains` 视图不填 `sourceIp`，`sources` 视图不填 `domain`，这两种视图另有 `peerCount`（合并的来源或域名数）。v2026.11.25 起，每行还带有该行最近一次连接的 `outboundTags`、`routeRuleTags`、`firewallRuleTags` 和 `destinations`（`ip`、`port`）。
- `GET /config/access-history` / `POST /config/access-history`：读取 / 保存独立配置文件。`POST` 请求体为 `{ "revision": "<GET 返回的 revision>", "accessHistory": { ... } }`，`revision` 不一致时返回 409。保存后需要重启才生效。

鉴权：设置了 `metrics.access_key` 时必须通过 `X-Access-Key` 请求头携带（不接受 query 参数）；未设置时只接受来自回环地址、`Host` 为回环地址且没有跨站 `Origin` 的请求。

## 定制构建

从 `go-main/` 用构建标签 `acore_no_access_history` 编译，可以去掉访问历史实现及其 SQLite 驱动：

```bash
go build -tags acore_no_access_history -o acore ./main
```

这样的构建中，`/access-history/status` 报告 `unsupported`；配置里写 `"enabled": true` 会报错“this build does not include accessHistory”。

## 与 flowExport 的关系

`accessHistory`（本机 SQLite）和 [`flowExport`](/config/flowexport.md)（IPFIX 导出到集中采集器）相互独立，可以单独或同时启用，各有自己的队列和计数。

设计说明见 [ACCESS_HISTORY_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md)。
