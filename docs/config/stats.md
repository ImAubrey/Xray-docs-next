# 统计信息

用于配置 Acore 流量数据的统计。

## StatsObject

`StatsObject` 对应配置文件的 `stats` 项。

```json
{
  "stats": {}
}
```

统计信息不需要任何参数，只要 `StatsObject` 项存在，内部的统计即会开启。

开启了统计以后，还需要在 [Policy](/config/policy.md) 中开启对应的项，才会统计对应的数据。

::: tip
未配置 `stats` 时不会记录任何计数器，但连接跟踪始终运行：[Metrics](/config/metrics.md) 的连接列表、连接计数器和 [防火墙](/config/firewall.md) 的连接数限制不依赖 `stats`。
:::

## 获取统计信息

可以通过以下方式读取统计信息：

- gRPC `StatsService`（在 [`api.services`](/config/api.md) 中启用），对应命令：
  - `acore api stats -name <名称> [-reset]`：读取单个计数器；
  - `acore api statsquery -pattern <子串> [-reset]`：按名称子串查询计数器；
  - `acore api statsonline -email <email>`：某用户当前在线的 IP 数；
  - `acore api statsonlineiplist -email <email>`：某用户在线的 IP 及最后活动时间；
  - `acore api statsgetallonlineusers`：当前在线的全部用户；
  - `acore api statssys`：运行时系统统计（goroutine 数、内存、GC 等）。
- Metrics 的 `/debug/vars`（expvar 中的 `stats` 变量）。

目前已有的统计信息如下：

- 用户数据
  - `user>>>[email]>>>traffic>>>uplink`

    特定用户的上行流量，单位字节。需要 `statsUserUplink`。

  - `user>>>[email]>>>traffic>>>downlink`

    特定用户的下行流量，单位字节。需要 `statsUserDownlink`。

  - `user>>>[email]>>>online`

    特定用户的在线 IP 集合（不是计数器，用 `statsonline` / `statsonlineiplist` 读取）。需要 `statsUserOnline`。20 秒内有连接活动的来源 IP 视为在线，`127.0.0.1` 不计入。

::: tip
如果对应用户没有指定 Email，则不会开启统计。
:::

- 全局数据
  - `inbound>>>[tag]>>>traffic>>>uplink`

    特定 inbound 的上行流量，单位字节。需要 `statsInboundUplink`。

  - `inbound>>>[tag]>>>traffic>>>downlink`

    特定 inbound 的下行流量，单位字节。需要 `statsInboundDownlink`。

  - `outbound>>>[tag]>>>traffic>>>uplink`

    特定 outbound 的上行流量，单位字节。需要 `statsOutboundUplink`。

  - `outbound>>>[tag]>>>traffic>>>downlink`

    特定 outbound 的下行流量，单位字节。需要 `statsOutboundDownlink`。

入站统计同样适用于 `tun` 入站。没有 `tag` 的入站或出站不会产生统计。
