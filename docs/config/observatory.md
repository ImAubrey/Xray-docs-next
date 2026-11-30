# 连接观测

连接观测组件在后台周期性探测出站代理的连通性和延迟（HTTP 请求或 TCP 建连）。观测结果供 [负载均衡](/config/balancer.md)、[Metrics](/config/metrics.md)、面板和 gRPC `ObservatoryService` 使用。

Acore 只有一个 `observatory`。上游 Xray-core 的 `burstObservatory` 在 Acore 中不存在：直接写在配置里会被忽略；`leastLoad` 等所有负载均衡策略都读取这一个 `observatory` 的结果。

## ObservatoryObject

`ObservatoryObject` 对应配置文件的顶层 `observatory` 项。

```json
{
  "observatory": {
    "subjectSelector": ["proxy"],
    "testUrl": "https://connectivitycheck.gstatic.com/generate_204",
    "interval": "10s",
    "failed": 2,
    "failedInterval": "2s",
    "tcping": false
  }
}
```

> `subjectSelector`: \[ string \]

一个字符串数组，其中每一个字符串将用于和出站代理标识做前缀匹配。在以下几个出站代理标识中：`[ "a", "ab", "c", "ba" ]`，`"subjectSelector": ["a"]` 将匹配到 `[ "a", "ab" ]`。

启用了 observatory 集成的 [订阅](/config/subscription.md#outboundsubscriptionobject) 会在运行时把订阅生成的出站 tag 追加为观测目标。`subjectSelector` 为空且没有订阅目标时不进行探测。

> `testUrl`: string

用于探测的地址，默认 `https://connectivitycheck.gstatic.com/generate_204`。别名：`testURL`、`probeURL`。

- HTTP 模式：通过该出站发送 `GET` 请求，收到任何响应即视为联通，忽略 HTTP 状态码，不跟随重定向。也可以填写 `host:port`，端口为 `443` 时按 `https://` 请求，否则按 `http://` 请求。
- TCP 模式：从地址中提取 `host:port` 做 TCP 建连测试（未写端口时 `https` 为 443、`http` 为 80），也可以直接填写 `host:port`。

> `interval`: string

每轮探测的周期，默认 `"10s"`。时间格式为数字 + 单位，比如 `"10s"`、`"2h45m"`，支持的时间单位有 `ns`、`us`、`ms`、`s`、`m`、`h`。别名：`probeInterval`。

> `failed`: number

连续失败多少次后把该出站标记为不可用（down），默认 `1`。

> `failedInterval`: string

一次探测失败后，在同一轮内重试的间隔，默认 `"2s"`。别名：`failed-interval`。

同一轮内连续失败达到 `failed` 次后标记为 down，等待下一个 `interval` 再观测；只要有一次成功立即标记为 up。

> `tcping`: true | false

是否使用 TCP 建连测试。为 `true` 时使用 TCP 模式，为 `false`（默认）时使用 HTTP 模式。运行时可以通过 Metrics 的 `POST /observatory/probe` 临时切换（不写回配置）。

## 探测与结果

- 每次探测的超时固定为 5 秒，每轮最多同时探测 10 个出站。
- HTTP 模式的延迟是出站连接建立后，从发出请求到收到响应的时间；TCP 模式的延迟是出站完成底层连接所用的时间。单位为毫秒。
- 被标记为 down 的出站延迟记为 `99999999`。尚未探测过的出站视为可用。
- 每个出站保留最近 10 次探测的样本，提供平均值、标准差、最大最小值和失败次数，供 `leastLoad` 策略使用。
- Metrics 的 `POST /observatory/probe/trigger` 可立即触发一轮探测；通过 `/core/hotreload`（目标 `observatory` 或 `main`）可以热更新本配置。

结果可以通过以下方式读取：Metrics `GET /nodes`、`/debug/vars` 中的 `observatory` 变量，以及 gRPC `ObservatoryService.GetOutboundStatus`。

::: tip
配置了启用 observatory 集成的出站订阅、却没有顶层 `observatory` 时，Acore 会按默认值自动创建一个，并在日志中给出警告。
:::

## 从上游配置迁移

上游的 `burstObservatory` 可以按以下对应关系改写为 `observatory`：

| 上游 `burstObservatory` | Acore `observatory` |
| --- | --- |
| `subjectSelector` | `subjectSelector`（与原有选择器合并） |
| `pingConfig.destination` | `testUrl`（或别名 `probeURL`） |
| `pingConfig.interval` | `interval`（或别名 `probeInterval`） |
| `pingConfig.connectivity`、`timeout`、`sampling`、`httpMethod` | 无对应项；超时固定 5 秒，样本固定 10 个，HTTP 模式固定使用 `GET` |
| 上游 `observatory.enableConcurrency` | 无对应项；Acore 始终并发探测 |

设置环境变量 `ACORE_XRAY26_COMPAT=1` 后，JSON 加载器会在解码前自动完成这一改写：把 `burstObservatory.subjectSelector` 合并进 `observatory.subjectSelector`，在未设置时把 `pingConfig.destination`、`pingConfig.interval` 写入 `probeURL`、`probeInterval`，删除 `enableConcurrency`，并在日志中给出警告。按当前代码，这只在把 JSON 以字节流交给内核的嵌入入口生效，`acore run -c` / `-confdir` 加载文件时不改写（可能是代码缺陷，已另行报告），此时请按上表手动修改。入口列表见 [环境变量](/config/features/env.md#xray-26-配置兼容)。
