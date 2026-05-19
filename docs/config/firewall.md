# Firewall

`firewall` 是一个独立于 `routing` 的顶层模块，用于在路由已经选出出站之后，继续对连接做准入控制、连接数限制和实时流量拦截。

它复用大部分 [路由规则](./routing.md#ruleobject) 的字段匹配语法，但规则结果不再是“选择哪个出站”，而是执行 `mark`、`allow`、`block`、`limit` 这几类防火墙动作。

## 执行顺序

- `routing` 先根据规则选出 outbound 或 balancer。
- `firewall` 再基于当前连接上下文和已路由结果进行判定。
- 某些 `flow:*` 规则会继续观察双向流量，即使连接已经开始转发，仍可在中途中断。
- `firewall` 与 `routing` 共用已有的嗅探结果，不会为了同一个连接重复做一套独立嗅探。

## FirewallObject

`FirewallObject` 对应配置文件中的 `firewall` 项。

```json
{
  "firewall": {
    "rules": [
      {
        "source": ["192.168.1.10/32"],
        "action": "limit",
        "ruleTag": "src-active",
        "limit": {
          "key": "srcIp",
          "mode": "activeConnections",
          "maxConnections": 100
        }
      },
      {
        "source": ["192.168.1.10/32"],
        "action": "limit",
        "ruleTag": "src-burst",
        "limit": {
          "key": "srcIp",
          "mode": "newConnections",
          "windowSeconds": 30,
          "maxConnections": 20
        }
      },
      {
        "protocol": ["flow:trojan-tls-in-tls"],
        "action": "block",
        "ruleTag": "trojan-killer"
      },
      {
        "protocol": ["flow:shadowsocks"],
        "action": "block",
        "ruleTag": "ss-detector"
      },
      {
        "domain": ["geosite:cn"],
        "ruleTag": "+mark-cn"
      },
      {
        "requireRuleTag": ["mark-cn"],
        "action": "allow",
        "ruleTag": "allow-cn"
      }
    ]
  }
}
```

> `rules`: \[[RuleObject](#ruleobject)\]

一个数组，每一项是一个防火墙规则。规则从上到下依次匹配，遇到第一个终结动作即停止。

终结动作是：

- `allow`
- `block`
- 超限后的 `limit`

`mark` 不是终结动作，只用于写入 `ruleTag` 并继续后续规则。

## RuleObject

`firewall.rules` 使用与 `routing.rules` 相同的平铺字段写法，不需要额外的 `match` 包装层。

```json
{
  "domain": ["geosite:cn"],
  "ip": ["geoip:private"],
  "source": ["192.168.1.0/24"],
  "sourcePort": "1-65535",
  "localIP": ["192.168.0.1"],
  "localPort": "443",
  "port": "80,443",
  "network": "tcp",
  "user": ["user@example.com"],
  "vlessRoute": "1-128",
  "inboundTag": ["socks-in"],
  "protocol": ["http", "tls", "bittorrent", "alpn:h2", "flow:trojan-tls-in-tls"],
  "attrs": { ":method": "GET" },
  "process": ["curl"],
  "ruleTag": "sample",
  "requireRuleTag": ["mark-a"],
  "action": "block"
}
```

### 支持的匹配字段

`firewall` 支持 `routing` 的字段规则匹配项，包括：

- `domain` / `domains`
- `ip`
- `source` / `sourceIP`
- `sourcePort`
- `localIP`
- `localPort`
- `port`
- `network`
- `user`
- `vlessRoute`
- `inboundTag`
- `protocol`
- `attrs`
- `process`
- `ruleTag`
- `requireRuleTag`

这些字段的详细匹配语义，包括 `geoip` / `geosite` 引用、`attrs`、`ALPN`、`process` 等细节，直接沿用 [routing](./routing.md) 与 [sniffing](./sniffing.md) 文档。

但 `firewall` 不再拥有单独的 `domainStrategy`。它只基于 `routing` 已经产出的事实上下文做判断：

- `domain` 规则匹配当前已知域名
- `ip` 规则只匹配当前上下文里已经存在的目标 IP
- `firewall` 不会为了规则匹配再主动做一轮 DNS 解析

`ruleTag` 与 `requireRuleTag` 的链式匹配语义与 [routing](./routing.md#规则链示例-ruletag-requireruletag) 一致：

- 普通 `ruleTag` 会记录该标记，供后续 `requireRuleTag` 使用。
- 以 `+` 开头的 `ruleTag`（例如 `+mark-cn`）命中后，会进入“只继续评估带 `requireRuleTag` 的规则”模式。

### 不支持的字段

以下字段属于路由目标控制，不适用于 `firewall`：

- `destination`
- `outboundTag`
- `balancerTag`
- `reLookup`

## action

> `action`: `"mark"` | `"allow"` | `"block"` | `"limit"`

- `mark`：仅写入 `ruleTag`，继续评估后续规则。
- `allow`：立即放行并结束 `firewall` 评估。
- `block`：立即阻断；若由 `flow:*` 规则命中，也可以在连接已经开始转发后中途中断。
- `limit`：读取连接计数器；若超出阈值则阻断，否则继续评估后续规则。

如果规则只想打标记，可以省略 `action`，此时当 `ruleTag` 存在时默认按 `mark` 处理。

## ConnectionLimit

当 `action` 为 `limit` 时，需要同时提供 `limit` 对象。

```json
{
  "source": ["192.168.1.10/32"],
  "action": "limit",
  "ruleTag": "src-burst",
  "limit": {
    "key": "srcIp",
    "mode": "newConnections",
    "windowSeconds": 30,
    "maxConnections": 20
  }
}
```

> `limit.key`: `"srcIp"` | `"dstIp"` | `"srcDstIp"` | `"srcPrefix"` | `"dstPrefix"`

- `srcIp`
  按当前连接的来源 IP 计数。
- `dstIp`
  按当前连接的目标 IP 计数。
- `srcDstIp`
  按“来源 IP + 目标 IP”这个二元组计数。
- `srcPrefix`
  按当前连接来源 IP 命中的 `source` / `sourceIP` CIDR 前缀计数。
- `dstPrefix`
  按当前连接目标 IP 命中的 `ip` CIDR 前缀计数。

更具体地说：

- `srcIp`
  不需要额外前缀配置。当前连接有来源 IP 即可统计。
- `dstIp`
  当前连接上下文里必须已经有目标 IP。若目标仍只是域名且还没有可用 IP，则不会命中。
- `srcDstIp`
  同时要求当前连接已有来源 IP 和目标 IP；其中目标侧的限制与 `dstIp` 相同。
- `srcPrefix`
  必须在同一条规则里显式提供 `source` 或 `sourceIP` 的 CIDR 列表。当前连接会按“命中的最具体前缀”归组统计。
- `dstPrefix`
  必须在同一条规则里显式提供 `ip` 的 CIDR 列表。当前连接会按“命中的最具体前缀”归组统计。

`srcPrefix` / `dstPrefix` 有额外限制：

- `srcPrefix` 必须在同一条规则里显式提供 `source` 或 `sourceIP` 的自定义 CIDR。
- `dstPrefix` 必须在同一条规则里显式提供 `ip` 的自定义 CIDR。
- 这些 prefix 规则不接受 `geoip`、`ext:*` 或反向 CIDR（`!1.2.3.0/24`）作为前缀来源。

示例：

```json
{
  "rules": [
    {
      "source": ["192.168.1.10/32"],
      "action": "limit",
      "limit": { "key": "srcIp", "mode": "activeConnections", "maxConnections": 100 }
    },
    {
      "ip": ["198.51.100.10/32"],
      "action": "limit",
      "limit": { "key": "dstIp", "mode": "activeConnections", "maxConnections": 20 }
    },
    {
      "source": ["192.168.1.10/32"],
      "ip": ["198.51.100.10/32"],
      "action": "limit",
      "limit": { "key": "srcDstIp", "mode": "activeConnections", "maxConnections": 10 }
    },
    {
      "sourceIP": ["192.168.10.0/24", "192.168.20.0/24"],
      "action": "limit",
      "limit": { "key": "srcPrefix", "mode": "activeConnections", "maxConnections": 50 }
    },
    {
      "ip": ["198.51.100.0/24", "203.0.113.0/24"],
      "action": "limit",
      "limit": { "key": "dstPrefix", "mode": "activeConnections", "maxConnections": 30 }
    }
  ]
}
```

> `limit.mode`: `"activeConnections"` | `"newConnections"`

- `activeConnections`：统计当前仍处于活跃状态的连接数。
- `newConnections`：统计滑动时间窗口内新建立的连接数。

> `limit.windowSeconds`: number

仅在 `mode = "newConnections"` 时需要设置，表示时间窗口长度（秒）。

> `limit.maxConnections`: number

阈值，必须大于 `0`。当计数结果大于该值时，当前连接会被阻断。

## protocol

`firewall.rules.protocol` 支持与 [流量探测（Sniffing）](./sniffing.md) 相同的协议值，例如：

- `http`
- `tls`
- `quic`
- `bittorrent`
- `alpn`
- `alpn:h2`

除此之外，`firewall` 还额外支持以下双向流检测协议：

- `flow:trojan-tls-in-tls`
- `flow:shadowsocks`

这两类规则依赖连接建立后的双向流量特征，因此即使路由已经完成，也可以在后续流量阶段执行 `block`。

## 使用示例

### 按来源 IP 限制实时连接数

```json
{
  "firewall": {
    "rules": [
      {
        "source": ["192.168.1.0/24"],
        "action": "limit",
        "ruleTag": "src-active",
        "limit": {
          "key": "srcIp",
          "mode": "activeConnections",
          "maxConnections": 100
        }
      }
    ]
  }
}
```

### 按来源 IP 限制 30 秒内的新建连接数

```json
{
  "firewall": {
    "rules": [
      {
        "source": ["192.168.1.0/24"],
        "action": "limit",
        "ruleTag": "src-burst",
        "limit": {
          "key": "srcIp",
          "mode": "newConnections",
          "windowSeconds": 30,
          "maxConnections": 20
        }
      }
    ]
  }
}
```

### 按来源前缀聚合限制实时连接数

```json
{
  "firewall": {
    "rules": [
      {
        "sourceIP": ["192.168.10.0/24", "192.168.20.0/24"],
        "action": "limit",
        "ruleTag": "src-prefix-active",
        "limit": {
          "key": "srcPrefix",
          "mode": "activeConnections",
          "maxConnections": 50
        }
      }
    ]
  }
}
```

同一条规则里不同 CIDR 会各自独立计数；当前连接会按“命中的最具体前缀”归组。

### 阻断双向流中识别出的 Trojan TLS in TLS / Shadowsocks

```json
{
  "firewall": {
    "rules": [
      {
        "protocol": ["flow:trojan-tls-in-tls", "flow:shadowsocks"],
        "action": "block",
        "ruleTag": "kill-probe"
      }
    ]
  }
}
```

## 说明与限制

- `firewall` 在 `routing` 之后执行，因此更适合做“已选路连接”的准入控制和中途拦截。
- `dstIp` / `srcDstIp` 规则依赖当前连接上下文里已经可见的目标 IP；若目标仍只是域名且尚无可用 IP，这类规则不会命中。
- `firewall` 跟随 `routing` 的结果做判断，不再提供独立的 `domainStrategy`。
- `reLookup` 不适用于 `firewall`。
- `flow:*` 规则依赖持续的双向流可见性；若连接后续进入某些零拷贝转发路径，之后更深层的流量内容不一定继续可见。

## Metrics / HTTP API

配合 [Metrics](./metrics.md) 可读取或更新 `firewall` 配置，并查询 `limit` 使用的连接计数器。

- `GET /config/firewall`
- `POST /config/firewall`
- `GET /connections/counters?type=srcIp&mode=active`
- `GET /connections/counters?type=srcIp&mode=new&windowSeconds=30`
- `GET /connections/counters?type=srcPrefix&mode=active&sourcePrefix=192.168.10.0/24`

`/connections/counters` 还支持：

- `type=srcIp|dstIp|srcDstIp|srcPrefix|dstPrefix`
- `sourceIP=...`
- `destinationIP=...`
- `sourcePrefix=...`
- `destinationPrefix=...`
- `limit=...`

这些 `type` 与 `limit.key` 一一对应：

- `srcIp` 对应 `sourceIP`
- `dstIp` 对应 `destinationIP`
- `srcDstIp` 对应 `sourceIP + destinationIP`
- `srcPrefix` 对应 `sourcePrefix`
- `dstPrefix` 对应 `destinationPrefix`
