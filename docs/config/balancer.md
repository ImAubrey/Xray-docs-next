# 负载均衡（Balancer）

负载均衡用于在多个出站之间选择一个目标，配合路由规则的 `destination` 使用。

## 配置位置

`balancers` 属于 `routing` 配置：

```json
{
  "routing": {
    "rules": [
      {
        "inboundTag": ["in"],
        "destination": "round"
      }
    ],
    "balancers": [
      {
        "tag": "round",
        "selector": ["out"],
        "strategy": { "type": "roundRobin" }
      }
    ]
  }
}
```

::: tip
出站与负载均衡器共享 `destination` 命名空间：路由规则的 `destination` 既可以写出站 tag，也可以写负载均衡器 tag。两者的 tag 不能重复——路由初始化或重载时，负载均衡器 tag 与已有出站 tag 相同会失败；运行时新增的出站（API、订阅等）与负载均衡器 tag 相同也会被拒绝。
:::

::: warning
负载均衡器可以在 `selector` / `fallbackTag` 中引用其他负载均衡器（嵌套）；若引用关系形成环路（例如 `A -> B -> A`），启动或重载会失败，报错 `balancer loop detected: A -> B -> A`。
:::

## BalancerObject

```json
{
  "tag": "balancer",
  "selector": [],
  "fallbackTag": "outbound",
  "strategy": {}
}
```

> `tag`: string

负载均衡器标识，**必填**，用于在路由规则中作为 `destination`。

> `selector`: \[string\]

字符串数组，**必填**（为空时报错）。每一项按前缀匹配出站 tag，例如 `["a"]` 可匹配 `a`、`ab`。

某一项恰好是另一个**负载均衡器的 tag** 时，它不做前缀匹配，而是由那个负载均衡器先选出一个出站，再作为本负载均衡器的候选（支持多层嵌套）。

除 `selector` / `fallback` 策略外，候选列表会去重并按 tag 字典序排序；`selector` / `fallback` 策略保留 `selector` 的书写顺序，用于“按顺序挑选可用节点”。

> `fallbackTag`: string

兜底目标，可以填写出站或负载均衡器。不同策略对它的使用方式见下文。

> `strategy`: [StrategyObject](#strategyobject)

## StrategyObject

```json
{
  "type": "roundRobin",
  "settings": {}
}
```

> `type` : "random" | "roundRobin" | "leastPing" | "leastLoad" | "selector" | "fallback"

不区分大小写；省略时为 `random`，无法识别的值会报错。

- `random`（默认）：从候选中随机选择。
- `roundRobin`：轮询选择。
- `leastPing`：选择延迟最小的可用出站（需要 [observatory](/config/observatory.md)）。
- `leastLoad`：按延迟稳定度选择（需要 observatory），可配置 [settings](#strategysettingsobject-leastload)。
- `selector`：按 `selector` 顺序选择第一个可用的出站。
- `fallback`：与 `selector` 相同，但会把 `fallbackTag` 追加到候选列表末尾。

各策略与 observatory、`fallbackTag` 的关系：

| 策略 | 是否过滤不可用节点 | `fallbackTag` 何时生效 |
| --- | --- | --- |
| `random` / `roundRobin` | 仅在设置了 `fallbackTag` 时读取 observatory，过滤掉被标记为 down 的节点（未被观测的节点视为可用） | 过滤后没有候选时 |
| `leastPing` / `leastLoad` | 始终只在可用节点中选择 | 没有选出节点时 |
| `selector` | 读取 observatory（如有）；从前往后取第一个可用节点，全部不可用时取最后一个；没有 observatory 时总是取第一个 | 仅当[运行时覆盖](#运行时覆盖)的目标被观测为不可用时 |
| `fallback` | 同 `selector`；由于 `fallbackTag` 位于末尾，全部不可用时选中的就是它 | 作为最后一个候选。若 `fallbackTag` 前缀匹配到多个出站，选中它们时在其中随机挑选一个可用的 |

::: warning
`random` / `roundRobin` 设置了 `fallbackTag`，或策略为 `leastPing` / `leastLoad` 时，必须配置顶层 [observatory](/config/observatory.md)，否则启动失败。
:::

负载均衡器最终没有选出目标时，该连接使用默认出站（`outbounds` 中的第一个）。

> `settings`: [StrategySettingsObject](#strategysettingsobject-leastload)

### StrategySettingsObject（leastLoad）

只有 `leastLoad` 使用该配置项。

```json
{
  "expected": 2,
  "maxRTT": "1s",
  "baselines": ["1s"],
  "costs": [
    {
      "regexp": false,
      "match": "tag",
      "value": 0.5
    }
  ]
}
```

`leastLoad` 先从 observatory 结果中取出存活且延迟低于 `maxRTT` 的候选，按“延迟标准差 × 权重”排序（相同时依次比较平均延迟、失败次数、样本数），再按以下规则选出若干节点，在其中随机分配流量：

- 没有 `baselines`：选出前 `expected` 个（`expected` ≤ 0 时为 1 个）。
- 有 `baselines` 且 `expected` > 0：依次尝试每个基线，选出排序值低于基线的节点，直到数量达到 `expected`；都达不到时仍选前 `expected` 个。
- 有 `baselines` 且 `expected` ≤ 0：依次尝试每个基线，选出排序值低于该基线的节点，直到至少选出 1 个；都选不出时不选择任何节点。
- `expected` 大于可用节点数时，选中全部可用节点。

> `expected`: number

负载均衡器选出最优节点的个数，流量将在这几个节点中随机分配。

> `maxRTT`: string

最高可接受的测速延迟，例如 `"1s"`。省略或为 `0` 时不限制。

> `tolerance`: float number

可以写，取值会被限制在 0～1 之间，但当前的 `leastLoad` 实现不使用它（上游用于过滤测速失败比例）。

> `baselines`: \[string\]

延迟标准差的基线数组，例如 `["500ms", "1s"]`。

> `costs`: \[CostObject\]

可选配置项，一个数组，可以给出站指定权重。

> `regexp`: true | false

是否用正则表达式匹配出站 `tag`。为 `false` 时，`tag` 包含 `match` 子串即视为匹配。

> `match`: string

匹配出站 `tag` 的子串或正则。

> `value`: float number

权重值，值越大，对应节点越不易被选中（排序值乘以权重的平方根）。为 `0` 或省略时，取匹配结果中的第一个数字作为权重；匹配不到数字时为 `1`。未匹配任何 `costs` 的出站权重为 `1`。

## 运行时覆盖

可以在运行时强制某个负载均衡器选中指定目标，覆盖策略的选择结果：

- gRPC `RoutingService.OverrideBalancerTarget`，命令 `acore api bo -b <balancer> <target>`，`acore api bo -b <balancer> -r` 清除覆盖；
- Metrics `POST /balancer/override`，请求体 `{ "balancerTag": "auto", "target": "proxy-a" }`，`target` 为空字符串时清除覆盖。

覆盖目标可以是出站 tag，也可以是另一个负载均衡器的 tag（由它继续选择）。通过 Metrics 设置的覆盖会写入 UI 状态文件（见 [UI 面板](/config/ui.md)），内核下次启动时自动恢复；通过 gRPC 设置的覆盖只在内存中有效。

`selector` 策略设置了 `fallbackTag` 时，若覆盖目标被 observatory 判定为不可用，会改用 `fallbackTag`。

用 `acore api bi <balancer>` 可以查看一个负载均衡器当前的覆盖目标和策略给出的首选候选。该命令只查询第一个参数指定的负载均衡器，不写 tag 时请求会因找不到 tag 而失败；需要查看全部负载均衡组时使用 Metrics `GET /nodes`。

## 其他使用负载均衡器的位置

- `sockopt.dialerProxy` 可以填写负载均衡器 tag，拨号时先由负载均衡器选出出站，再经该出站转发，见 [传输方式](/config/transport.md)。
- 防火墙触发器的 `dynamicRule` 可以把流量临时导向负载均衡器，见 [防火墙](/config/firewall.md)。
