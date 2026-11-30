# Metrics

metrics 是 Acore 的 HTTP 控制与观测接口：除 expvar 与 pprof 外，还提供连接列表、节点与负载均衡、路由与防火墙规则、配置文件读写、热重载与重启、日志、DNS 缓存、访问历史等接口。[UI 面板（acore-dash）](/config/ui.md) 直接调用这些接口。

## 相关配置

在顶层配置中增加 `metrics`（MetricsObject）：

```json
{
  "metrics": {
    "tag": "Metrics",
    "listen": "127.0.0.1:11111",
    "access_key": "change-me"
  }
}
```

> `tag`: string

metrics 对应的出站代理 tag。Acore 会注册一个同名出站，用任意门（`dokodemo-door`）入站加路由规则把流量指向这个出站，即可通过该入站访问 metrics。

> `listen`: string

直接监听一个地址端口提供 HTTP 服务。设置 `listen` 后，同名出站仍会注册，两种方式可同时使用。

`tag` 为空而 `listen` 已设置时，`tag` 自动设为 `Metrics`；两者都未设置时启动失败。

> `access_key`: string

metrics HTTP / gRPC 的访问密钥。留空表示不鉴权。

- HTTP：请求头 `X-Access-Key`，或 query 参数 `access_key`。
- gRPC（`MetricsService`）：metadata `x-access-key`（也兼容 `access-key` / `access_key`）。
- 访问历史接口（`/access-history/*`、`/config/access-history`）只接受 `X-Access-Key` 请求头；未设置密钥时，只接受来自回环地址、`Host` 为回环地址且没有跨站 `Origin` 的请求。

::: danger
metrics 可以读写配置文件并重启内核。对外监听时务必设置 `access_key`，并只在受信任的网络中开放。
:::

## 使用方法

### pprof

只有设置了 `access_key` 时才开放 `/debug/pprof/`（否则返回 404），访问时同样需要携带密钥，例如 `http://127.0.0.1:11111/debug/pprof/?access_key=change-me`，或使用 `go tool pprof` 调试。

反馈内存占用过多 / 内存泄露问题时，请提供 `/debug/pprof/heap` 和 `/debug/pprof/goroutine` 的输出。

### expvars

访问 `http://127.0.0.1:11111/debug/vars`。

包含的变量：

- `stats`：所有 inbound、outbound、user 的流量计数器（需要启用 [stats](/config/stats.md) 并在 [policy](/config/policy.md) 中开启对应统计）
- `observatory`：[observatory](/config/observatory.md) 的观测结果

输出示例（省略了 `cmdline`、`memstats` 等标准 expvar 内容）：

<details><summary>点击查看</summary><br>

```json
{
  "observatory": {
    "tcp_outbound": {
      "alive": true,
      "delay": 782,
      "outbound_tag": "tcp_outbound",
      "last_seen_time": 1648477189,
      "last_try_time": 1648477189
    },
    "udp_outbound": {
      "alive": true,
      "delay": 779,
      "outbound_tag": "udp_outbound",
      "last_seen_time": 1648477191,
      "last_try_time": 1648477191
    }
  },
  "stats": {
    "inbound": {
      "api": {
        "downlink": 0,
        "uplink": 0
      },
      "dns_server_inbound_5300": {
        "downlink": 14286,
        "uplink": 5857
      },
      "http_inbound": {
        "downlink": 74460,
        "uplink": 10231
      },
      "https_inbound": {
        "downlink": 0,
        "uplink": 0
      },
      "metrics": {
        "downlink": 6327,
        "uplink": 1347
      },
      "socks_inbound": {
        "downlink": 19925615,
        "uplink": 5512
      },
      "tproxy_tcp_inbound": {
        "downlink": 4739161,
        "uplink": 1568869
      },
      "tproxy_udp_inbound": {
        "downlink": 0,
        "uplink": 2608142
      }
    },
    "outbound": {
      "blackhole_outbound": {
        "downlink": 0,
        "uplink": 0
      },
      "direct": {
        "downlink": 97714548,
        "uplink": 3234617
      },
      "dns_server_outbound": {
        "downlink": 7116,
        "uplink": 2229
      },
      "manual_tproxy_outbound_tcp_1": {
        "downlink": 0,
        "uplink": 0
      },
      "manual_tproxy_outbound_udp_1": {
        "downlink": 0,
        "uplink": 0
      },
      "tcp_outbound": {
        "downlink": 23873238,
        "uplink": 1049595
      },
      "udp_outbound": {
        "downlink": 639282,
        "uplink": 74634
      }
    },
    "user": {}
  }
}
```

</details>

为了得到更好的可视化输出，可以使用 [Netdata](https://github.com/netdata/netdata)（python.d 插件）：

1. 编辑相关配置文件（`sudo /etc/netdata/edit-config python.d/go_expvar.conf`）
2. 使用类似下面的配置：

<details><summary>点击查看</summary><br>

```yaml
acore:
  name: 'acore'
  update_every: 2
  url: 'http://127.0.0.1:11111/debug/vars'
  collect_memstats: false
  extra_charts:
     - id: 'inbounds'
       options:
         name: 'inbounds'
         title: 'Acore System Inbounds'
         units: bytes
         family: acore
         context: acore.inbounds
         chart_type: line
       lines:
         - expvar_key: stats.inbound.tproxy_tcp_inbound.downlink
           id: 'tcp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_udp_inbound.downlink
           id: 'udp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.http_inbound.downlink
           id: 'http.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.https_inbound.downlink
           id: 'https.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.socks_inbound.downlink
           id: 'socks.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_tcp_inbound.uplink
           id: 'tcp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_udp_inbound.uplink
           id: 'udp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.http_inbound.uplink
           id: 'http.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.https_inbound.uplink
           id: 'https.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.socks_inbound.uplink
           id: 'socks.uplink'
           algorithm: incremental
           expvar_type: int
     - id: 'outbounds'
       options:
         name: 'outbounds'
         title: 'Acore System Outbounds'
         units: bytes
         family: acore
         context: acore.outbounds
         chart_type: line
       lines:
         - expvar_key: stats.outbound.tcp_outbound.downlink
           id: 'tcp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.udp_outbound.downlink
           id: 'udp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.direct.downlink
           id: 'direct.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.tcp_outbound.uplink
           id: 'tcp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.udp_outbound.uplink
           id: 'udp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.direct.uplink
           id: 'direct.uplink'
           algorithm: incremental
           expvar_type: int
     - id: 'observatory'
       options:
         name: 'observatory'
         title: 'Acore Observatory Metrics'
         units: milliseconds
         family: acore
         context: acore.observatory
         chart_type: line
       lines:
         - expvar_key: observatory.tcp_outbound.delay
           id: tcp
           expvar_type: int
         - expvar_key: observatory.udp_outbound.delay
           id: udp
           expvar_type: int
```

</details>

OpenWrt 用户也可以使用仓库中的 LuCI 插件 `plugins/luci/luci-app-acore-metrics`，它在 LuCI 页面中显示 metrics API 的输出。

## HTTP API（本地）

以下接口均返回 JSON（SSE 流除外），响应带 `Access-Control-Allow-Origin: *`，可被其他源的网页调用。设置 `access_key` 后需要鉴权。

### 连接与流量

- `GET /connections`：连接快照（聚合后的连接组与上下行总量、速率；总量包含已关闭的连接）。
- `GET /connections/stream?interval=1000`：SSE 推送连接快照，`interval` 单位毫秒，默认 1000，最小 200。
- `POST /connections/close`：关闭连接。
  请求体：`{ "ids": [1,2,3] }`
  返回：`{ "requested": 3, "closed": [1,2], "failed": [3] }`
- `GET /connections/counters`：读取 conntrack 原始连接计数器，例如：
  - `/connections/counters?type=srcIp&mode=active`
  - `/connections/counters?type=srcIp&mode=new&windowSeconds=30`
  - `/connections/counters?type=srcDstIp&mode=active&sourceIP=192.168.1.10&destinationIP=1.1.1.1`
  - `/connections/counters?type=srcPrefix&mode=active&sourcePrefix=192.168.1.0/24`

`/connections/counters` 查询参数：

- `type`：`srcIp` / `dstIp` / `srcDstIp` / `srcPrefix` / `dstPrefix`
- `mode`：`active`（默认）/ `new`
- `windowSeconds`：`mode=new` 时必填，1–300；`mode=active` 时不能填写
- `sourceIP` / `destinationIP`：可选。按 IP 过滤；`srcIp` 填 `sourceIP`、`dstIp` 填 `destinationIP`、`srcDstIp` 两者都填时，直接返回单项计数
- `sourcePrefix` / `destinationPrefix`：`srcPrefix` / `dstPrefix` 类型必填
- `limit`：可选，限制返回的计数器条数

这些计数器不区分防火墙规则；防火墙 `limit` 使用按规则隔离的内部计数，二者数值可能不同，见 [防火墙](/config/firewall.md)。

设置了 [`is-dns-inbound`](/config/inbound.md) 的入站（v2026.11.29 起），其客户端 UDP 流不进入连接跟踪，不出现在 `/connections` 和这些计数器中。

连接元数据（`metadata`）的常用字段：

- `network`、`type`（协议，未识别时为 `unknown`）、`inboundName`
- `sourceIP`、`sourcePort`
- `localIP`、`localPort`
- `acoreSrcIP`、`acoreSrcPort`（Acore 出站连接实际使用的本地地址）
- `destinationIP`、`destinationPort`、`host`
- `inboundTag`、`outboundTag`、`user`
- `alpn`、`ech`、`tlsOuterSNI`、`ja4`、`ja4Tag`、`tcpFirstLength`、`domainSource`、`firewallFlow`
- `categories`、`geositeDomain`、`geositeVersion`、`geoipVersion`、`geoipFile`

### 节点 / 负载均衡 / 观测

- `GET /nodes`：出站列表（`outbounds`）、负载均衡组（`groups`）与观测状态（`statuses`）。UI 设置中配置了 `balancerTags` 时只返回这些负载均衡组。使用 [AXPath 入口组](/config/transports/axpath.md#入口组)的出站如果没有被 observatory 观测，`statuses` 中它的状态来自入口组的握手计时（v2026.11.21-mux.1 起）。
- `POST /balancer/override`：手动覆盖负载均衡器的选择结果。
  请求体：`{ "balancerTag": "auto", "target": "proxy-a" }`
  `balancerTag` 必填；`target` 为空字符串时清除覆盖、恢复自动选择；`target` 可以是出站 tag，也可以是另一个负载均衡器的 tag（运行时继续解析）。覆盖会写入 UI 状态文件，下次启动时自动恢复，见 [负载均衡](/config/balancer.md#运行时覆盖)。
- `GET /observatory/probe`：读取探测模式（`tcp` / `http`）。
- `POST /observatory/probe`：设置探测模式，请求体 `{ "mode": "tcp" }`。只修改运行时状态，不写回配置文件。
- `POST /observatory/probe/trigger`：立即触发一轮观测探测。

### 路由与规则

- `GET /rules`：当前路由规则（含原始 proto）、负载均衡器、防火墙触发器激活的动态规则（`dynamicRules`）和处于封禁期的触发桶（`activeTriggers`）。
- `GET /rules/runtime`：只返回 `dynamicRules`、`activeTriggers` 和 `updatedAt`，适合高频轮询。

### DNS

- `GET /dns/cache`：内置 DNS 缓存的占用与条目统计。
- `POST /dns/cache/flush`：清空 DNS 缓存。
- `GET /dns/query/types`：可查询的记录类型。
- `POST /dns/query`：通过内置 DNS 查询一个域名，请求体 `{ "domain": "example.com", "type": "A", "outboundTag": "" }`，返回记录、TTL 以及查询前后的缓存状态。

### 配置读写（JSON/JSONC）

以下接口读写启动时使用的配置文件（JSON、JSONC 或 YAML）。`GET` 可带 `?path=` 指定文件，`POST` 请求体可带 `"path"` 字段；省略时自动选择含有对应配置段的文件。

- `GET /config/routing` / `POST /config/routing`：读写 `routing`。请求体可为 `{ "routing": { ... } }` 或直接传 routing 对象；`rules`、`balancers` 必须是数组。
- `GET /config/firewall` / `POST /config/firewall`：读写 `firewall`。请求体可为 `{ "firewall": { ... } }` 或直接传 firewall 对象。
- `GET /config/outbounds` / `POST /config/outbounds`：读取 / 覆盖 `outbounds`（请求体须为 `{ "outbounds": [ ... ] }`）。
- `GET /config/inbounds` / `POST /config/inbounds`：读取 / 覆盖 `inbounds`（请求体须为 `{ "inbounds": [ ... ] }`）。
- `GET /config/main` / `POST /config/main`：读写主配置中的 `log`、`dns`、`metrics`、`stats`、`observatory`，请求体为 `{ "main": { ... } }`。
- `GET /config/observatory` / `POST /config/observatory`：读写 `observatory`，请求体为 `{ "observatory": { ... } }`。
- `GET /config/subscription` / `POST /config/subscription`：读写 `subscription`。
  写入：`{ "subscription": { ... }, "path": "/usr/local/etc/acore/config.json" }`
  删除：`{ "subscription": null }`
- `GET /config/access-history` / `POST /config/access-history`：读写独立的访问历史配置文件，见 [访问历史](/config/accesshistory.md)。

::: tip
上述 `/config/*` 写接口只负责落盘，不会立即改变运行中的实例。修改后请再调用 `/core/hotreload` 或 `/core/restart` 使配置生效。
:::

### 启动信息

- `GET /startup`：返回启动参数（`argv`）、配置文件（`configFiles`）、`confDir`、`configFormat` 与工作目录（`cwd`）。

### UI 设置与状态

- `GET /settings` / `POST /settings`：读写 UI 设置文件 `acore.ui.json`（主配置为 YAML 时为 `acore.ui.yaml` / `acore.ui.yml`）。
- `GET /ui/state` / `POST /ui/state`：读写同一文件中的 `controller.uiState`（`POST` 为合并写入）。

文件位置与字段见 [UI 面板](/config/ui.md#核心侧-ui-文件)。

### 日志与重启

- `GET /logs?tail=200&level=info`：读取日志尾部。`tail` 默认 200，最大 2000。UI 设置中指定了 `logFile` 时读取该文件，否则读取内存日志缓冲区。
- `GET /logs/stream?tail=200&level=info`：SSE 推送日志，每条消息的 `type` 为 `init`、`append` 或 `error`。
- `GET /logs/config`：查询内存日志的级别覆盖。
- `POST /logs/config`：设置内存日志级别，请求体 `{ "level": "debug" }`（可选 `default`、`error`、`warning`、`info`、`debug`）或 `{ "debug": true }`。只影响内存缓冲区记录的级别，不改变 [log](/config/log.md) 配置的文件和 stdout 输出。

- `POST /core/hotreload`：重新读取启动配置文件，在不重启内核的情况下应用指定部分。请求体 `{ "targets": ["routing"] }`，可选目标：`routing`（默认）、`outbounds`、`inbounds`、`firewall`、`subscription`、`dns`、`observatory`、`main`（`dns` + `observatory` + `log`）、`all`（以上全部）。配置先完整校验，校验失败直接返回错误；校验通过后接口立即返回任务 `id`，在后台应用，结果用 `/core/restart/status` 查询。`outbounds` / `inbounds` 会按新配置重建处理器，替换失败时回滚到原有处理器；`routing` 等其他目标通常只影响新连接（防火墙重载会按新规则重新检查活跃连接，见 [防火墙](/config/firewall.md)）。
- `POST /core/restart`：校验启动配置后在进程内重建实例（进程本身不退出）。
- `GET /core/restart/status`：查询最近一次重启或热重载任务的状态，可选 `?id=` 指定任务。

同一时间只能运行一个重启或热重载任务，冲突时返回 409。

::: warning
`flowExport`、`accessHistory`、`ebpfTproxy`、`api`、`metrics`、`policy`、`stats` 等不是热重载目标，修改后需要 `/core/restart` 或重启进程。
:::

### 访问历史

v2026.11.24 起提供。

- `GET /access-history/status`：访问历史组件状态（`disabled`、`unsupported` 或运行状态）、队列丢弃计数，以及本节点是否启用了 `flowExport`。
- `POST /access-history/query`：查询访问历史，例如 `{"sourceIp":"192.0.2.8","limit":50}`。v2026.11.25 起还支持按时间或分组浏览（`view`）、排序、多选和按出站与规则筛选（`filters`）。

详见 [访问历史](/config/accesshistory.md)。

## Metrics gRPC（MetricsService）

在 [`api.services`](/config/api.md) 中加入 `MetricsService`（或 `MetricsGrpcService`）即可启用，gRPC 服务名为 `acore.app.metrics.MetricsService`。鉴权使用 metadata `x-access-key`（与 `access_key` 相同）。

支持的 RPC：

- 连接：`GetConnections` / `StreamConnections` / `CloseConnections`
- DNS：`GetDNSCacheStats` / `FlushDNSCache` / `GetDNSQueryTypes` / `QueryDNS`
- 节点与观测：`GetNodes` / `OverrideBalancer` / `GetObservatoryProbe` / `SetObservatoryProbe` / `TriggerObservatoryProbe`
- 规则与配置：`GetRules` / `GetRoutingConfig` / `UpdateRoutingConfig` / `GetOutboundsConfig` / `UpdateOutboundsConfig` / `GetInboundsConfig` / `UpdateInboundsConfig` / `GetMainConfig` / `UpdateMainConfig` / `GetObservatoryConfig` / `UpdateObservatoryConfig` / `GetSubscriptionConfig` / `UpdateSubscriptionConfig`
- 设置与启动：`GetStartupInfo` / `GetSettings` / `UpdateSettings` / `GetUIState` / `UpdateUIState`
- 控制：`RestartCore` / `GetRestartStatus` / `HotReload`
- 日志：`GetLogs` / `GetLogsConfig` / `SetLogsConfig` / `StreamLogs`

`ConnectionMetadata` 附带 `local_ip` / `local_port` 与 `acore_src_ip` / `acore_src_port` 字段，便于定位真实落地连接。
