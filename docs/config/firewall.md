# Firewall

`firewall` 是一个独立于 `routing` 的顶层模块，用于在路由已经选出出站之后，继续对连接做准入控制、连接数限制和实时流量拦截。

它复用大部分 [路由规则](/config/routing.md#ruleobject) 的字段匹配语法，但规则结果不再是“选择哪个出站”，而是执行 `mark`、`allow`、`block`、`limit`、`speed`、`trigger` 这几类防火墙动作。

即使配置中没有 `firewall`，内核也会安装一个空的防火墙运行时，因此之后可以通过 Metrics 的 `/core/hotreload`（目标 `firewall`）直接加载规则。

## 执行顺序

- `routing` 先根据规则选出 outbound 或 balancer。
- `firewall` 再基于当前连接上下文和已路由结果进行判定。
- `flow:bittorrent-mse` 在满足 eBPF 首段元数据条件时，会在 outbound handler
  调用之前复用全局嗅探已缓存的 96 字节前缀做准入判断，不会再次读取流。
- 某些 `flow:*` 规则会继续观察双向流量，即使连接已经开始转发，仍可在中途中断。
- `firewall` 与 `routing` 共用已有的嗅探结果，不会为了同一个连接重复做一套独立嗅探。
- [动态规则（dynamicRules）](/config/dynamicrules.md) 的触发检查紧接在防火墙判定之前；`target: "firewall"` 的规则族按 `position` 插在 `firewall.rules` 中，与静态规则按同一顺序求值。

::: tip TCP 首段长度（`tcp-first-length`）
`tcp-first-length` 与路由共用首段长度匹配器，例如 `"tcp-first-length": "96-607"`。
**此功能仅限 eBPF 模式**：需要内置 TC 程序（见 [eBPF 透明代理](/config/ebpftproxy.md)），并使用 `sockopt.tproxy: "ebpf"` 的普通 TCP
`dokodemo-door` 入站。长度在选路之前采集；防火墙 `block` 在出口拨号之前执行。
长度未知不命中，不能回退成 `Read()` 长度，也不能仅据长度将连接认定为 BT。
普通 TPROXY/redirect、旧版 TC 程序、包聚合和不支持的入站路径不保证提供该字段。
首段等待最多 200 ms；不会无限等待服务端先发数据。
:::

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

`enable` 是可选的配置开关。字段缺失或为 `true` 时规则启用；只有 `"enable": false` 会在加载时忽略该规则。它不是匹配字段，也不会进入运行时规则。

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
  "ttl": "1-64",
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
- `ttl` / `hopLimit`
- `user`
- `vlessRoute`
- `inboundTag`
- `protocol`
- `attrs`
- `process`
- `ruleTag`
- `requireRuleTag`

这些字段的详细匹配语义，包括 `geoip` / `geosite` 引用、`attrs`、`ALPN`、`process` 等细节，直接沿用 [routing](/config/routing.md) 与 [sniffing](/config/sniffing.md) 文档。

但 `firewall` 不再拥有单独的 `domainStrategy`。它只基于 `routing` 已经产出的事实上下文做判断：

- `domain` 规则匹配当前已知域名
- `ip` 规则只匹配当前上下文里已经存在的目标 IP
- `firewall` 不会为了规则匹配再主动做一轮 DNS 解析

`ruleTag` 与 `requireRuleTag` 的链式匹配语义与 [routing](/config/routing.md#规则链示例-ruletag-requireruletag) 一致：

- 普通 `ruleTag` 会记录该标记，供后续 `requireRuleTag` 使用。
- 以 `+` 开头的 `ruleTag`（例如 `+mark-cn`）命中后，会进入“只继续评估带 `requireRuleTag` 的规则”模式。

### 不支持的字段

以下字段属于路由目标控制，不适用于 `firewall`，写了会报错：

- `destination`
- `outboundTag`
- `balancerTag`
- `reLookup`

## action

> `action`: `"mark"` | `"allow"` | `"block"` | `"limit"` | `"speed"` | `"trigger"`

- `mark`：仅写入 `ruleTag`，继续评估后续规则。
- `allow`：立即放行并结束 `firewall` 评估。
- `block`：立即阻断；若由 `flow:*` 规则命中，也可以在连接已经开始转发后中途中断。
- `limit`：读取连接计数器；若超出阈值则阻断，否则继续评估后续规则。
- `speed`：按配置分组限制上传/下载字节速率，随后继续评估后续规则。
- `trigger`：连接数或带宽持续超过阈值后，对匹配桶执行临时阻断或限速动作，或临时启用一条动态路由规则。

取值不区分大小写；`allow` 也可写作 `accept`，`block` 也可写作 `deny` / `reject`。

如果规则只想打标记，可以省略 `action`，此时当 `ruleTag` 存在时默认按 `mark` 处理。`action` 与 `ruleTag` 都为空，或 `action: "mark"` 却没有 `ruleTag` 时，加载会报错。

`limit`、`speed`、`trigger` 对象只能与对应的 `action` 一起出现，否则报错。

## SpeedLimit

当 `action` 为 `speed` 时，需要同时提供 `speed` 对象。速率单位为字节/秒；上传和下载可以分别限制，值为 `0` 的方向不受该规则限制。

```json
{
  "source": ["192.168.69.0/24"],
  "action": "speed",
  "ruleTag": "lan-speed",
  "speed": {
    "key": "srcIp",
    "uploadBps": 1048576,
    "downloadBps": 5242880,
    "burstBytes": 65536
  }
}
```

- `key`：`"srcIp"`、`"dstIp"`、`"srcDstIp"`、`"srcPrefix"` 或 `"dstPrefix"`，分组语义和 `ConnectionLimit` 相同。同桶的全部连接共享令牌桶。`countBy` 是 `key` 的别名（`key` 为空时使用）。
- `uploadBps` / `downloadBps`：对应方向的字节/秒，至少一个必须大于 `0`。
- `burstBytes`：可选的突发容量。省略时取上传、下载速率较大值的十分之一，并且不小于内部缓冲区大小。

`speed` 命中后立即生效并继续防火墙评估。需要“速率持续高于阈值后再执行动作”时，使用后文的带宽触发器。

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

> `limit.key`: string

分桶方式，支持 `"srcIp"`、`"dstIp"`、`"srcDstIp"`、所有含端口的四元组组合、`"srcPrefix"`、`"dstPrefix"`、`"dstDomain"` 和 `"srcIpDstDomain"`。取值不区分大小写，忽略 `_`、`-` 和空格，也接受全称写法（如 `sourceIp`、`destinationPrefix`）。`limit.countBy` 是 `key` 的别名。

`limit` 只统计被**本规则**选中的流量：先用规则的匹配字段筛选连接，再按 `key` 分桶计数。同一来源访问本规则以外的目标，不占用本规则的额度。

- `srcIp`
  按当前连接的来源 IP 计数。
- `dstIp`
  按当前连接的目标 IP 计数。
- `srcDstIp`
  按“来源 IP + 目标 IP”这个二元组计数。
- 端口组合
  `srcPort`、`srcIpSrcPort`、`srcPortDstIp`、`srcIpSrcPortDstIp`、`dstPort`、`srcIpDstPort`、`srcPortDstPort`、`srcIpSrcPortDstPort`、`dstIpDstPort`、`srcIpDstIpDstPort`、`srcPortDstIpDstPort`、`srcIpSrcPortDstIpDstPort` 都按实际四元组字段分桶。`srcIpDstIp` 仍可作为 `srcDstIp` 的别名。
- `srcPrefix`
  按当前连接来源 IP 命中的 `source` / `sourceIP` CIDR 前缀计数。
- `dstPrefix`
  按当前连接目标 IP 命中的 `ip` CIDR 前缀计数。
- `dstDomain`
  按当前连接的目标域名计数，域名的归一方式由 `limit.domainType` 决定。
- `srcIpDstDomain`
  按“来源 IP + 目标域名”计数（别名 `srcDstDomain`）。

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
- `dstDomain` / `srcIpDstDomain`
  当前连接必须已有目标域名（原始目标、嗅探或 DNS 恢复得到的域名）；没有域名的连接不计数、不受限制。

`srcPrefix` / `dstPrefix` 有额外限制：

- `srcPrefix` 必须在同一条规则里显式提供 `source` 或 `sourceIP` 的自定义 CIDR。
- `dstPrefix` 必须在同一条规则里显式提供 `ip` 的自定义 CIDR。
- 这些 prefix 规则不接受 `geoip`、`ext:*`、反向 CIDR（`!1.2.3.0/24`）或 `起始IP-结束IP` 范围作为前缀来源。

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

> `limit.domainType`: `"root"` | `"exact"` | `"wildcard"`

仅在 `key` 为 `dstDomain` / `srcIpDstDomain` 时可用，否则报错。决定目标域名如何归入同一个桶：

- `root`（默认，别名 `rootDomain`）：按可注册域名（eTLD+1）归并，例如 `a.b.example.co.uk` 计入 `example.co.uk`。
- `exact`（别名 `full`、`domain`）：按完整域名计数。
- `wildcard`（别名 `wild`、`suffix`、`pattern`）：按上一级通配归并，例如 `a.b.example.com` 计入 `*.b.example.com`，`example.com` 计入 `*.example.com`。

> `limit.mode`: `"activeConnections"` | `"newConnections"`

- `activeConnections`（默认，别名 `active`）：统计当前仍处于活跃状态的连接数。
- `newConnections`（别名 `new`）：统计滑动时间窗口内新建立的连接数。窗口计数保存在防火墙运行时中，重载防火墙规则时清空。

> `limit.windowSeconds`: number

`mode = "newConnections"` 时必填，表示时间窗口长度（秒）；`activeConnections` 下不能设置。

> `limit.maxConnections`: number

阈值，必须大于 `0`。当计数结果大于该值时，当前连接会被阻断。

## ConnectionTrigger

当 `action` 为 `trigger` 时，需要同时提供 `trigger` 对象。省略 `trigger.metric` 时保持原有的连接数触发器；设置为 `"bandwidth"` 时使用带宽触发器。连接数触发器默认对整条规则共用一个计数器；设置 `trigger.key` 后，可以按 TCP/UDP 四元组字段的任意非空组合建立独立计数桶。

```json
{
  "ip": ["geoip:telegram"],
  "action": "trigger",
  "ruleTag": "telegram-circuit-breaker",
  "trigger": {
    "key": "srcIpDstPort",
    "mode": "newConnections",
    "windowSeconds": 60,
    "maxConnections": 100,
    "sustain": "3m",
    "blockMinutes": 10
  }
}
```

- `key`：默认 `"ruleWide"`（别名 `rule`、`global`）。四元组字段按 `srcIp`、`srcPort`、`dstIp`、`dstPort` 的规范顺序组合，支持从单字段到 `"srcIpSrcPortDstIpDstPort"`（别名 `fourTuple`）的全部 15 种非空组合。
- `mode`：`"activeConnections"`（默认）或 `"newConnections"`。
- `windowSeconds`：仅在 `mode = "newConnections"` 时必填。
- `maxConnections`：必须大于 `0`；计数大于该值时进入触发条件。
- `sustain`：可选的连续超阈值观测时间，格式为正整数加 `ms`、`s`、`m`、`h` 或 `d`，例如 `"2ms"`、`"2s"`、`"2m"`、`"2h"`、`"2d"`。观测期间一旦恢复到阈值以内，计时立即清零；不配置时超阈值立即触发。
- 旧字段 `sustainSeconds`、`sustainMinutes` 继续兼容。旧字段只能设置一个，并且不能与 `sustain` 同时设置。
- `blockSeconds` / `blockMinutes`：必填的固定封禁时间，两种单位不能同时设置。配置了 `dynamicRule` 时，它表示动态规则的生效时长。
- `dynamicRule`：可选，见下文 [动态路由规则](#动态路由规则-dynamicrule)。

分桶触发时，运行时只中断被同一条规则选中、且属于同一个 key 桶的连接；`ruleWide` 保留中断整条规则全部匹配连接的旧行为。封禁期间，同桶的新匹配流量直接通过内存状态阻断，不重复扫描连接表，也不会延长本次封禁时间。

`port` / `sourcePort` 继续支持 `"1024-9999"` 这类范围，它们负责先筛选流量；key 中包含端口时按范围内的实际端口分别建桶，不包含端口时整个范围共用其他字段组成的桶。例如 `port: "1024-9999"` 配合 `key: "srcIpDstPort"` 表示“每个来源 IP、每个实际目标端口独立计数”。

`dynamicRule` 只支持 `key: "ruleWide"`，避免一个分桶触发意外激活覆盖全局的动态路由规则。

### 动态路由规则（dynamicRule）

连接数触发器可以在触发时临时启用一条路由规则，而不是封禁流量。`dynamicRule` 是一条完整的路由字段规则（写法同 [`routing.rules`](/config/routing.md#ruleobject)），必须带非空 `ruleTag`，并且必须有 `outboundTag` 或 `balancerTag` 目标（可以指向负载均衡器）。

- 只支持连接数触发器（不能与 `metric: "bandwidth"` 同用），且 `key` 必须是 `ruleWide`。
- 触发后，动态规则在 `blockSeconds` / `blockMinutes` 指定的时长内生效，优先于所有静态路由规则（包括 DNS 二次匹配）；生效期间触发器本身不阻断流量。
- 启用时会关闭命中该动态规则的现有报文类连接，使它们的下一个报文重新选路。
- 动态规则只保存在内存中，到期、重载或关闭防火墙时移除。生效中的动态规则出现在 Metrics `GET /rules` / `GET /rules/runtime` 的 `dynamicRules` 中。

::: tip
需要按来源、目标网段等值分别生效，插入防火墙规则，或者让规则跟随触发连接存在时，请使用独立的 [动态规则（dynamicRules）](/config/dynamicrules.md) 模块，两者的区别见 [对比](/config/dynamicrules.md#vs-firewall-trigger)。
:::

下面的例子平时让 ICMP 静默（blackhole），当匹配连接持续 10 秒超过 9 个时，改为 60 秒内由带回显的 blackhole 应答：

```json
{
  "outbounds": [
    { "tag": "icmp-silent", "protocol": "blackhole" },
    {
      "tag": "icmp-echo",
      "protocol": "blackhole",
      "settings": {
        "response": { "type": "icmp", "icmp": "echo-request", "delay": "1ms" }
      }
    }
  ],
  "routing": {
    "rules": [
      {
        "ruleTag": "static-icmp-silent",
        "sourceIP": ["172.19.0.111/32"],
        "network": "icmp",
        "outboundTag": "icmp-silent"
      }
    ]
  },
  "firewall": {
    "rules": [
      {
        "ruleTag": "icmp-echo-trigger",
        "sourceIP": ["172.19.0.111/32"],
        "network": "icmp",
        "action": "trigger",
        "trigger": {
          "mode": "activeConnections",
          "maxConnections": 9,
          "sustain": "10s",
          "blockSeconds": 60,
          "dynamicRule": {
            "ruleTag": "dynamic-icmp-echo",
            "sourceIP": ["172.19.0.111/32"],
            "network": "icmp",
            "outboundTag": "icmp-echo"
          }
        }
      }
    ]
  }
}
```

带 `sustain*` 的规则使用共享的截止时间队列；运行时定时器休眠到最近的窗口到期、持续时间到期或解封时间，不轮询全部连接。因此即使观测到期时没有新连接，也会按时触发。触发计数、观测计时和封禁状态都只保存在内存中；重新加载防火墙规则会清空这些状态。

连接触发器生效时，命中桶内的连接会被中断，并以强制结束原因立即从实时连接表终结。Dispatcher 的取消信号会传递到尚未完成的出站拨号，因此已接受的关闭不会作为 `SYN-SENT` 或仅 conntrack 可见的僵尸记录继续留存。

热重载防火墙配置时，现有活跃连接会按照新的终止型 `allow` / `block` 顺序重新检查。已经产生 `flow:*` 结果的连接若命中新加载的阻断规则，会在不等待新数据包的情况下关闭；排在其前面的终止型 `allow` 仍然优先。按 `position` 插入的 [dynamicRules](/config/dynamicrules.md) 规则族在这次检查里只能保留连接、不会让连接被关闭：只有静态规则本身就阻断的连接才会关闭，规则族的 `allow` 实例排在静态阻断之前时照样保护命中的连接。

重载使用连接准入时保存的匹配快照，包含属性、路由标签和标记、TTL、TCP 首段长度、VLESS route、关联域名以及已解析的目标 IP。保存快照不会额外发起 DNS 查询，每次规则求值的属性与标签写入互相隔离。如果外部或旧连接记录缺少前置规则所需的上下文，会停止对该连接的重载重判，不把“未知”当作“不匹配”而继续执行后面的阻断。

重载后仍然适用的未完成 flow 检测器保留当前连接已经采集的握手进度；MSE 的共享候选窗口和来源提升状态仍然清空，检测器改用新的共享状态。被删除的检测器在下次事件时退出。新增检测器仅对新流生效，不会把已有长连接的中段数据当作首段握手。

强制关闭会在取消转发之前确定最终结束原因；普通清理不会将其覆盖。实际连接关闭与回调均在防火墙和检测器锁外执行，已取消的拨号即使稍后返回连接，也会立即关闭该连接。

`GET /rules` 会把**正在生效**的防火墙触发桶放入独立的 `activeTriggers` 数组：连接数触发器处于封禁期的桶，以及带宽触发器正在限速或封禁的桶。内容包括来源规则、规范化分桶字段、触发时的计数/阈值或速率/阈值、触发时间、解除时间和剩余毫秒数。普通防火墙封禁不会出现在 **Dynamic Rules** 中。

带宽触发器还在测量、尚未触发的桶不会出现在 `activeTriggers` 里。一条带宽规则会测量它命中的每一条连接，按 `flow` 或四元组分桶时每条连接就是一个桶；把这些桶逐条列出，列表就等于全部连接。它们改为在 `bandwidthMonitors` 中按规则汇总，每条带宽规则一项：

| 字段 | 含义 |
| --- | --- |
| `ruleId`、`ruleTag`、`key` | 规则 ID、标签和分桶方式 |
| `buckets` | 这条规则当前的桶数，含正在生效的桶 |
| `flows` | 正在被测量的连接数 |
| `active` | 其中正在限速或封禁的桶数，与 `activeTriggers` 中这条规则的条目数相同 |
| `sampleIntervalMs` | 采样周期 |
| `degraded`、`degradedReason` | 达到容量上限或出现采样中断时为真，并给出原因 |

面板把 `activeTriggers` 显示在 Connections 页与 Live、Closed 同级的 **Blocked Rules** 视图，只列出真正在封禁或限速的桶。

面板轮询轻量的 `GET /rules/runtime`，该接口只返回 `dynamicRules`、`activeTriggers`、`bandwidthMonitors`、`updatedAt`，以及 [动态规则](/config/dynamicrules.md#observability) 的 `dynamicRuleFamilies`、`dynamicRulesTruncated`，不会每两秒重复克隆、序列化 `GET /rules` 中可能很大的静态规则集。`activeTriggers` 的长度随正在生效的桶数变化，`bandwidthMonitors` 随带宽规则数变化，都不随被测量的连接数增长。

### 带宽触发

带宽触发器按固定采样窗口读取现有连接累计字节数。它只测量已经命中带宽规则的连接，并在连接关闭事件中结算最后一段流量。普通和 splice 转发路径使用同一份连接字节计数，转发路径上不为测量额外做任何事。没有带宽规则时不会启动采样器。

采样的做法如下：

- 采样周期相同的桶挂在同一个时钟上。时钟走到周期边界时，把这些桶依次读一遍：读每条连接已有的原子字节计数，算出这个窗口的速率，与阈值比较。一轮不分配内存，也不为每个桶单独排定时器。
- 同一连接即使命中多条带宽规则，每轮也只读取一次字节计数。
- 桶触发后离开时钟，进入一个只存放生效中桶的到期队列，生效期间不再采样；到期后清空连续进度，回到时钟，从下一个窗口重新观察。没有成员的桶到期后直接删除。
- 采样线程醒来的时间取各时钟的下一个边界和到期队列的队首中较早的一个。时钟数等于配置里不同采样周期的个数，与连接数无关。

所以测量的开销是每个采样周期把被测量的连接读一遍，与连接数成正比；查询生效中的桶只看到期队列，与连接数无关。

顶层 `bandwidthMonitor.sampleInterval` 设置默认采样周期，默认为 `"1s"`：

```json
{
  "firewall": {
    "bandwidthMonitor": {
      "sampleInterval": "1s"
    },
    "rules": []
  }
}
```

采样周期必须在 `100ms` 到 `10s` 之间，并且是 `100ms` 的整数倍。规则内的 `trigger.sampleInterval` 可以覆盖顶层默认值。

`source`、`sourceIP`、`ip` 和 `localIP` 可以直接使用包含两端的 `起始IP-结束IP`
范围。下面的规则统计 `192.168.69.100` 到 `192.168.69.200` 的合计下载流量，
无需手工拆分为多个 CIDR。连续十个一秒窗口都高于 10 MiB/s 后，当前匹配连接会被关闭，同桶的新连接会被阻断一分钟：

```json
{
  "source": ["192.168.69.100-192.168.69.200"],
  "action": "trigger",
  "ruleTag": "range-download-trigger",
  "trigger": {
    "metric": "bandwidth",
    "key": "ruleWide",
    "direction": "download",
    "thresholdBps": 10485760,
    "sampleInterval": "1s",
    "sustain": "10s",
    "effect": {
      "action": "block",
      "duration": "1m"
    }
  }
}
```

范围两端必须是同一地址族，IPv4 和 IPv6 都支持。前置 `!` 可以反选整个范围，
例如 `"!192.168.69.100-192.168.69.200"`。单个 IP、CIDR、`geoip:`、
`ext:` / `ext-ip:` 及其原有反向匹配写法保持不变。
当 `limit` 或 `speed` 使用 `key: "srcPrefix"` / `"dstPrefix"` 时，作为分桶
来源的匹配项仍必须写成 CIDR，不能使用 `起始IP-结束IP` 范围。

- `metric`：带宽触发器必须为 `"bandwidth"`（别名 `rate`、`bps`）；省略或 `"connection"` 为连接数触发器。
- `key`：默认 `"ruleWide"`。支持连接触发器的 15 种四元组组合，按字段分桶后合计速率。对于 `effect.action: "speed"`，也可用 `"flow"`，按 Acore 跟踪的每条连接独立计量。
- `direction`：必填，可选 `"upload"`（`up`）、`"download"`（`down`）或 `"total"`（`both`、`sum`）；`total` 是两个方向的字节数之和。
- `thresholdBps`：必填的字节/秒阈值，必须大于 `0`。窗口平均速率严格大于该值才算超限。
- `sampleInterval`：可选的规则级采样周期；省略时继承顶层配置。
- `sustain`：可选的连续超限时间，必须是有效采样周期的整数倍。任一窗口等于或低于阈值会清零连续进度；省略时首个超限窗口触发。
- `effect.action`：`"block"`（也可写 `deny` / `reject`）或 `"speed"`。
- `effect.duration`：动作持续时间，格式和 `sustain` 相同，必须大于 `0`。

`block` 动作发布桶的封禁状态后关闭已有匹配连接，并阻断动作期内的新连接。`speed` 动作需要额外的限速配置，例如：

```json
"effect": {
  "action": "speed",
  "duration": "1m",
  "speed": {
    "uploadBps": 0,
    "downloadBps": 1048576,
    "burstBytes": 65536
  }
}
```

限速动作对已有连接和新连接生效，同桶连接在每个已配置方向共享一个令牌桶。它可以与静态 `speed` 规则及其他带宽限速动作同时工作，各作用域的令牌桶都会生效，等待时间取其中最长值而不是逐项相加。未激活的动态限速器直接走转发快路径。动作期内暂停该桶的带宽触发判断；到期后清空连续进度并从下一个完整窗口重新观察。

使用 `key: "flow"` 时，连接关闭会立即清除该流的采样和限速状态。即使新连接复用了同一四元组，也会从头采样。`effect.duration` 是流仍然存活时一次限速的最长持续时间。用规则的 `domain`、`network` 等匹配项选择哪些连接适用这条规则。

在 Linux 上，已走 splice 路径的限速连接会根据实测速率调整转发批量，同时遵守限速器允许的突发大小。扩容不可用时继续使用基础批量，无需额外配置。

重新加载防火墙会清空观测进度和正在执行的动作。若重载前建立的长连接没有挂载新配置的限速器，它会在新 `speed` 动作首次触发时按连接生命周期精确重连，避免绕过新限速。

带宽触发器不接受连接数专用的 `mode`、`maxConnections`、`windowSeconds`、`blockSeconds`、`blockMinutes`，也不支持 `dynamicRule`。调度发生延迟时，速率按实际经过时间计算；若跨过完整采样窗口，则连续超限进度重新开始，避免把一个长窗口推算成多个连续窗口。

## protocol

`firewall.rules.protocol` 支持与 [流量探测（Sniffing）](/config/sniffing.md) 相同的协议值，例如：

- `http`
- `tls`
- `quic`
- `gquic`（独立的旧版 Google QUIC CHLO 分类，不是 `flow:`）
- `bittorrent`
- `alpn`
- `alpn:h2`

也可以填写已启用的[自定义协议名称](/config/protocol-definitions.md)。匹配沿用路由的前缀和反选规则；`custom` 是嗅探器的分组选择名，不是所有自定义协议的通配匹配。协议定义不包含 `block` 等动作，动作仍写在防火墙规则中。

还支持 routing 共用的 [`unknown` / `!unknown`](/config/routing.md#protocol-unknown) 保留条件，
分别匹配本次判定时协议字段为空 / 非空。它们不是 `flow:` 检测器，不启动嗅探或双向观察，
也不会改写原始协议字段。嗅探关闭、超时或载荷不足也可能满足 `unknown`；
正常准入时即可据此执行 `block`，不要求 eBPF 或计时触发器。

除此之外，`firewall` 还额外支持以下双向流检测协议：

- `flow:trojan-tls-in-tls`
- `flow:shadowsocks`
- `flow:bittorrent-mse`

前两类规则依赖连接建立后的双向流量特征，因此即使路由已经完成，也可以在后续流量阶段执行 `block`。

`flow:bittorrent-mse` 同时有两条检测路径：

- eBPF 预拨号快路径：仅处理 TCP 高位目标端口、尚未被识别成其他协议、精确首个
  TCP payload 长度为 96–607 字节，并且已缓存前 96 字节符合 MSE/PE 768-bit
  DH 公钥范围与熵特征的连接。它按 `inbound + user + source IP` 隔离状态；同一来源
  10 秒内命中 3 个不同目标 IP 后，第三条连接在拨号前命中规则，前两条候选连接按
  精确 flow lifetime 关闭。该来源随后提升 2 分钟，期间后续符合首段特征的连接可
  直接在拨号前判定。
- 实时 flow 回退：继续观察分片、双向握手以及无法取得精确首段元数据的路径，在连接
  已开始转发后判定。它也是普通 TPROXY/redirect 模式可用的回退，但无法保证在无效
  对端长时间停留 `SYN-SENT` 时提前得到单向连接的关闭事件。

预拨号快路径**仅限 eBPF 模式**，并要求顶层全局嗅探已经缓存到至少 96 字节；缺少
精确 `tcp-first-length`、遇到 GRO/GSO 等歧义或没有缓存前缀时会无条件跳过，不会把
一次 `Read()` 的长度当成 TCP 包长度。96–607 的长度或高熵本身都不会单独构成
BitTorrent 判定。防火墙重载会清空候选窗口和 2 分钟提升状态，由新规则重新累计。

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

### 阻断流中识别出的 Trojan TLS in TLS / Shadowsocks / BitTorrent MSE

```json
{
  "firewall": {
    "rules": [
      {
        "protocol": ["flow:trojan-tls-in-tls", "flow:shadowsocks", "flow:bittorrent-mse"],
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

配合 [Metrics](/config/metrics.md) 可读取或更新 `firewall` 配置，并查询通用的原始连接计数器。

- `GET /config/firewall`
- `POST /config/firewall`（写入后用 `POST /core/hotreload` 的 `firewall` 目标生效）
- `GET /rules`、`GET /rules/runtime`：查看 `activeTriggers` 与 `dynamicRules`；`dynamicRules` 中 `source` 为 `"dynamicRules"` 的条目来自 [动态规则](/config/dynamicrules.md#observability) 模块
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

这些 `type` 与 IP / 前缀类 `limit.key` 的分组维度对应：

- `srcIp` 对应 `sourceIP`
- `dstIp` 对应 `destinationIP`
- `srcDstIp` 对应 `sourceIP + destinationIP`
- `srcPrefix` 对应 `sourcePrefix`
- `dstPrefix` 对应 `destinationPrefix`

端口四元组与域名类 `limit` 桶是按防火墙规则维护的内部状态，`/connections/counters` 不会枚举这些桶。
