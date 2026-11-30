# API 接口

API 接口配置提供了一些基于 [gRPC](https://grpc.io/) 的接口供远程调用，`acore api` 子命令就是这些接口的命令行客户端。

可以通过 `api` 配置模块开启接口，有两种接入方式：

- **直接监听**：设置 `listen`，Acore 在该地址上直接提供 gRPC 服务，不需要配置入站和路由。此时 API 连接不经过任何入站，入站流量统计不会包含 API 流量。
- **经由入站转发**：不设置 `listen`。Acore 会注册一个与 `tag` 同名的出站，需要手动配置一个入站，并用 [路由规则](/config/routing.md) 把它指向这个出站，见下文 [相关配置](#相关配置)。

::: warning
大多数用户并不会用到此 API，新手可以直接忽略这一项。
:::

## ApiObject

`ApiObject` 对应配置文件的 `api` 项。

```json
{
  "api": {
    "tag": "api",
    "listen": "127.0.0.1:8080",
    "services": [
      "HandlerService",
      "LoggerService",
      "StatsService",
      "RoutingService"
    ]
  }
}
```

> `tag`: string

出站代理标识，**必填**（即使设置了 `listen`，为空也会报错）。

> `listen`: string

API 服务监听的地址和端口，例如 `"127.0.0.1:8080"`。可选。

设置后直接监听，不再注册同名出站；省略时需要按照 [相关配置](#相关配置) 添加入站和路由规则。

::: danger
gRPC API 本身没有鉴权（`MetricsService` 除外，见下文），只应监听本机地址或受信任的网络。
:::

> `services`: \[string\]

开启的服务列表，名称不区分大小写，可选值见 [支持的 API 列表](#支持的-api-列表)。无法识别的名称会被忽略。

## 相关配置

可以在 inbounds 配置中增加一个 api 的入站：

```json
"inbounds": [
  {
    "listen": "127.0.0.1",
    "port": 10085,
    "protocol": "dokodemo-door",
    "settings": {
      "address": "127.0.0.1"
    },
    "tag": "api"
  }
]
```

在路由配置中增加针对 api 入站的路由规则：

```json
"routing": {
  "rules": [
    {
      "inboundTag": [
        "api"
      ],
      "destination": "api"
    }
  ]
}
```

在基础配置中增加 api：

```json
"api": {
  "tag": "api",
  "services": [
    "StatsService"
  ]
}
```

## 支持的 API 列表

`services` 可填写的名称及对应的 gRPC 服务全名如下：

| 名称 | gRPC 服务 | 说明 |
| --- | --- | --- |
| `HandlerService` | `acore.app.proxyman.command.HandlerService` | 入站、出站与用户管理 |
| `RoutingService` | `acore.app.router.command.RoutingService` | 路由规则与负载均衡 |
| `LoggerService` | `acore.app.log.command.LoggerService` | 重启日志 |
| `StatsService` | `acore.app.stats.command.StatsService` | 流量与在线统计 |
| `ConnectionService`（别名 `ConnectionsService`） | `acore.app.conntrack.command.ConnectionService` | 实时连接列表 |
| `ObservatoryService` | `acore.core.app.observatory.command.ObservatoryService` | 观测结果 |
| `StartupService` | `acore.app.startup.command.StartupService` | 启动参数 |
| `MetricsService`（别名 `MetricsGrpcService`） | `acore.app.metrics.MetricsService` | metrics 的 gRPC 版本 |
| `ReflectionService` | gRPC Server Reflection | 列出服务 |

::: tip 与上游客户端的兼容性
`HandlerService`、`RoutingService`、`LoggerService`、`StatsService` 同时以 `v2ray.core.app.*` 旧名称注册。Acore 不注册上游 Xray-core 的 `xray.app.*` 服务名，按上游 `.proto` 生成的 gRPC 客户端需要改用 Acore 的 `.proto`（`go-main/app/*/command/*.proto`）重新生成。
:::

### HandlerService

对入站和出站进行修改的 API，RPC 有 `AddInbound`、`RemoveInbound`、`AlterInbound`、`ListInbounds`、`GetInboundUsers`、`GetInboundUsersCount`、`AddOutbound`、`RemoveOutbound`、`AlterOutbound`、`ListOutbounds`，可用的功能如下：

- 添加、删除、列出入站代理；
- 添加、删除、列出出站代理；
- 在一个入站代理中添加或删除用户，查询用户及用户数（支持 VMess、VLESS、Trojan、Shadowsocks（含 2022 多用户）、Hysteria）。

### RoutingService

路由规则与负载均衡器相关的 API：

- `AddRule`：添加或替换路由规则（`acore api adrules`，加 `-append` 时追加）；
- `RemoveRule`：按 `ruleTag` 删除路由规则（`acore api rmrules`）；
- `GetBalancerInfo`：查询负载均衡器信息（`acore api bi`）；
- `OverrideBalancerTarget`：强制负载均衡器选中指定目标，或清除覆盖（`acore api bo`），见 [负载均衡](/config/balancer.md#运行时覆盖)；
- `TestRoute`：用给定的路由上下文测试会命中的出站。

`SubscribeRoutingStats` 在 Acore 中未启用，调用会返回 `Routing statistics not enabled.`。

`acore api sib` 也通过本服务实现：它生成一条按来源 IP 匹配的规则，把这些来源的连接导向指定出站（例如 blackhole）。

### LoggerService

`RestartLogger`：关闭并重新打开内置日志，可配合 logrotate 对日志文件进行轮转（`acore api restartlogger`）。

### StatsService

内置的数据统计服务，详见 [统计信息](/config/stats.md)。

### ConnectionService（ConnectionsService）

连接追踪 API，`GetConnections` 返回当前活跃连接，默认按五元组聚合，`per_connection` 为真时逐条返回（`acore api connections [--per-connection]`）。

### ObservatoryService

`GetOutboundStatus`：获取 [observatory](/config/observatory.md) 的探测结果（存活、延迟等）。

### StartupService

`GetStartupInfo`：返回启动参数（`argv`）、配置文件列表、`confdir`、配置格式和工作目录。

### MetricsService（本地扩展）

metrics 的 gRPC 服务，提供连接、DNS 缓存、节点与负载均衡、规则、配置读写、设置与 UI 状态、重启与热重载、日志等接口，详见 [Metrics](/config/metrics.md)。

`api.services` 中的 `MetricsService` 使用顶层 `metrics.access_key` 鉴权（metadata `x-access-key`）；没有配置顶层 `metrics` 或 `access_key` 为空时不鉴权。

### ReflectionService

支持 gRPC 客户端获取服务端的 API 列表，例如：

```bash
grpcurl -plaintext 127.0.0.1:8080 list
```

## acore api 命令

所有子命令都支持 `-s` / `-server`（默认 `127.0.0.1:8080`）和 `-t` / `-timeout`（秒，默认 `3`）；`bi` 另支持 `-json` 输出原始 JSON。用 `acore help api <子命令>` 查看详细用法。

| 子命令 | 所需服务 | 作用 |
| --- | --- | --- |
| `lsi` / `lso` | HandlerService | 列出入站 / 出站 |
| `adi` / `ado` | HandlerService | 从 JSON 配置文件添加入站 / 出站 |
| `rmi` / `rmo` | HandlerService | 按配置文件或 tag 删除入站 / 出站 |
| `adu` / `rmu` | HandlerService | 向入站添加用户 / 按 email 删除用户 |
| `inbounduser` / `inboundusercount` | HandlerService | 查询入站用户 / 用户数 |
| `adrules` / `rmrules` | RoutingService | 添加 / 删除路由规则 |
| `sib` | RoutingService | 按来源 IP 阻断连接 |
| `bi` / `bo` | RoutingService | 查询 / 覆盖负载均衡器 |
| `restartlogger` | LoggerService | 重启日志 |
| `stats` / `statsquery` | StatsService | 读取单个计数器 / 按模式查询计数器 |
| `statssys` | StatsService | 读取运行时系统统计 |
| `statsonline` / `statsonlineiplist` | StatsService | 用户在线 IP 数 / 在线 IP 列表 |
| `statsgetallonlineusers` | StatsService | 列出全部在线用户 |
| `connections` | ConnectionService | 列出活跃连接 |

`adi`、`ado`、`adu`、`adrules`（以及 `rmi`、`rmo` 的文件参数）可以是本地文件、`http(s)://` URL 或 `stdin:`。

## API 调用示例

上游社区整理的调用示例（针对上游 Xray-core，服务名需按上面的说明替换）：[Xray-API-documents](https://github.com/XTLS/Xray-API-documents)（上游）。
