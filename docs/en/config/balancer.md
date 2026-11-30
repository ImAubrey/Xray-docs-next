# Load Balancing (Balancer)

A load balancer selects one target among several outbounds and is used together with the `destination` of routing rules.

## Where to Configure

`balancers` belongs to the `routing` configuration:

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
Outbounds and load balancers share the `destination` namespace: the `destination` of a routing rule can be either an outbound tag or a load balancer tag. The two kinds of tags must not collide. When routing is initialized or reloaded, a load balancer tag that equals an existing outbound tag causes a failure; an outbound added at runtime (through the API, a subscription, etc.) whose tag equals a load balancer tag is rejected as well.
:::

::: warning
A load balancer can reference other load balancers in `selector` / `fallbackTag` (nesting). If the references form a loop (for example `A -> B -> A`), startup or reload fails with the error `balancer loop detected: A -> B -> A`.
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

The identifier of the load balancer. **Required.** Used as the `destination` in routing rules.

> `selector`: \[string\]

An array of strings. **Required** (an empty array causes an error). Each entry matches outbound tags by prefix; for example `["a"]` matches `a` and `ab`.

When an entry is exactly the **tag of another load balancer**, it is not prefix-matched. Instead, that load balancer first selects an outbound, which then becomes a candidate of this load balancer (multi-level nesting is supported).

Except for the `selector` / `fallback` strategies, the candidate list is deduplicated and sorted by tag in lexicographic order. The `selector` / `fallback` strategies keep the order in which `selector` is written, for "pick the first available node in order".

> `fallbackTag`: string

The fallback target, which can be an outbound or a load balancer. How each strategy uses it is described below.

> `strategy`: [StrategyObject](#strategyobject)

## StrategyObject

```json
{
  "type": "roundRobin",
  "settings": {}
}
```

> `type` : "random" | "roundRobin" | "leastPing" | "leastLoad" | "selector" | "fallback"

Case-insensitive. Defaults to `random` when omitted; an unrecognized value causes an error.

- `random` (default): Selects randomly among the candidates.
- `roundRobin`: Selects in round-robin order.
- `leastPing`: Selects the available outbound with the lowest latency (requires [observatory](/en/config/observatory.md)).
- `leastLoad`: Selects by latency stability (requires observatory); configurable through [settings](#strategysettingsobject-leastload).
- `selector`: Selects the first available outbound in `selector` order.
- `fallback`: Same as `selector`, but appends `fallbackTag` to the end of the candidate list.

How each strategy relates to observatory and `fallbackTag`:

| Strategy | Filters unavailable nodes? | When `fallbackTag` takes effect |
| --- | --- | --- |
| `random` / `roundRobin` | Reads observatory only when `fallbackTag` is set, filtering out nodes marked down (nodes that have not been observed are treated as available) | When no candidates remain after filtering |
| `leastPing` / `leastLoad` | Always selects only among available nodes | When no node is selected |
| `selector` | Reads observatory (if present); takes the first available node from front to back, and the last one when none is available; always takes the first one when there is no observatory | Only when the target of a [runtime override](#runtime-override) is observed as unavailable |
| `fallback` | Same as `selector`; because `fallbackTag` is at the end, it is the one selected when none is available | As the last candidate. If `fallbackTag` prefix-matches several outbounds, one available outbound among them is picked at random when they are selected |

::: warning
When `random` / `roundRobin` has `fallbackTag` set, or the strategy is `leastPing` / `leastLoad`, a top-level [observatory](/en/config/observatory.md) must be configured; otherwise startup fails.
:::

When a load balancer ultimately selects no target, the connection uses the default outbound (the first one in `outbounds`).

> `settings`: [StrategySettingsObject](#strategysettingsobject-leastload)

### StrategySettingsObject (leastLoad)

Only `leastLoad` uses this configuration item.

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

`leastLoad` first takes the candidates from the observatory results that are alive and have a latency below `maxRTT`, sorts them by "latency standard deviation × weight" (ties are broken by average latency, failure count, then sample count), and then selects a number of nodes according to the rules below, distributing traffic randomly among them:

- No `baselines`: The first `expected` nodes are selected (1 node when `expected` ≤ 0).
- `baselines` present and `expected` > 0: Each baseline is tried in turn, selecting the nodes whose sort value is below the baseline, until the count reaches `expected`; if no baseline reaches it, the first `expected` nodes are still selected.
- `baselines` present and `expected` ≤ 0: Each baseline is tried in turn, selecting the nodes whose sort value is below that baseline, until at least 1 node is selected; if no baseline selects any, no node is selected.
- When `expected` is greater than the number of available nodes, all available nodes are selected.

> `expected`: number

The number of best nodes selected by the load balancer. Traffic is distributed randomly among these nodes.

> `maxRTT`: string

The maximum acceptable probe latency, for example `"1s"`. No limit when omitted or `0`.

> `tolerance`: float number

Can be set, and the value is clamped to the range 0–1, but the current `leastLoad` implementation does not use it (upstream uses it to filter by the ratio of failed probes).

> `baselines`: \[string\]

An array of baselines for the latency standard deviation, for example `["500ms", "1s"]`.

> `costs`: \[CostObject\]

Optional. An array that assigns weights to outbounds.

> `regexp`: true | false

Whether to match the outbound `tag` with a regular expression. When `false`, a `tag` that contains the `match` substring is considered a match.

> `match`: string

The substring or regular expression used to match the outbound `tag`.

> `value`: float number

The weight value. The larger the value, the less likely the corresponding node is to be selected (the sort value is multiplied by the square root of the weight). When `0` or omitted, the first number in the match result is used as the weight; when no number is matched, the weight is `1`. Outbounds that match none of the `costs` have a weight of `1`.

## Runtime Override

At runtime, you can force a load balancer to select a given target, overriding the strategy's choice:

- gRPC `RoutingService.OverrideBalancerTarget`, command `acore api bo -b <balancer> <target>`; `acore api bo -b <balancer> -r` clears the override;
- Metrics `POST /balancer/override`, request body `{ "balancerTag": "auto", "target": "proxy-a" }`; an empty `target` string clears the override.

The override target can be an outbound tag or the tag of another load balancer (which then continues the selection). An override set through Metrics is written to the UI state file (see [UI Dashboard](/en/config/ui.md)) and restored automatically the next time the core starts; an override set through gRPC lives only in memory.

When the `selector` strategy has `fallbackTag` set and observatory judges the override target unavailable, `fallbackTag` is used instead.

`acore api bi <balancer>` shows the current override target of a load balancer and the preferred candidate given by its strategy. The command only queries the load balancer named by its first argument; without a tag, the request fails because the tag cannot be found. To view all load balancer groups, use Metrics `GET /nodes`.

## Other Places That Use Load Balancers

- `sockopt.dialerProxy` can be a load balancer tag: when dialing, the load balancer first selects an outbound, and the connection is then forwarded through that outbound. See [Transport](/en/config/transport.md).
- The `dynamicRule` of a firewall trigger can temporarily send traffic to a load balancer. See [Firewall](/en/config/firewall.md).
