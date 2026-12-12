# 动态规则（dynamicRules）

`dynamicRules` 是与 `routing`、`firewall` 并列的顶层模块。一条连接满足**触发条件**（`trigger`）时，它会"插入"一条路由规则或防火墙规则。插入的规则可以引用触发连接自己的值，例如"这条连接的来源 IP"或"这条连接的目标 IP 所在的 /24"，因此只对之后值相同的连接生效。规则保留多久由 `keepTime` 决定：可以是固定时长，也可以跟着触发它的连接一起存在。

典型用途：

- 某个来源一出现 BitTorrent 流量，接下来 10 分钟它的全部 TCP/UDP 连接都改走慢速出口；
- 某个来源连上游戏服务器后，它到同一 /24 网段的连接都限速或固定出口，直到游戏连接断开后再保留 30 秒；
- 某个来源打开特定连接期间，禁止它访问其他端口。

::: tip 一句话理解
每条 `dynamicRules` 配置在加载时就编译成一条普通的路由或防火墙规则，放在规则列表里固定的位置（`position`）上。触发不会增删规则，只是登记一个绑定了具体值的**实例**。之后有连接走到这个位置时，有实例的值与它相同就**执行**这条规则，否则**跳过**。
:::

## 与防火墙 `trigger.dynamicRule` 的区别 {:#vs-firewall-trigger}

防火墙的 [连接数触发器](/config/firewall.md#connectiontrigger) 也能临时启用一条路由规则（`trigger.dynamicRule`）。两者互不影响，`trigger.dynamicRule` 的写法和行为保持不变。

| | 防火墙 `trigger.dynamicRule` | `dynamicRules` |
| --- | --- | --- |
| 什么时候触发 | 规则命中的连接数（活跃或窗口内新建）持续超过阈值 | 任意一条连接满足 `trigger` 就触发，不计数 |
| 插入什么 | 一条路由规则 | 一条路由规则，或一条防火墙规则（`mark` / `allow` / `block` / `limit` / `speed`） |
| 规则内容 | 全部写死 | 可以用简写引用触发连接的值；不同的值各成一个实例 |
| 作用范围 | 只支持 `key: "ruleWide"`，全局一条 | 按绑定的值区分：每个来源、每个网段…… |
| 持续时间 | `blockSeconds` / `blockMinutes` | 固定时长（再次触发向后顺延），或跟随触发连接（可加延时） |
| 位置 | 始终在全部路由规则最前面 | 由 `position` 指定：最前、最后、某条静态规则之前或之后 |
| 生效时的已有连接 | 关闭命中这条规则的现有报文类连接 | 不关闭任何已有连接 |
| 重载 | 重载防火墙时清除 | 重载路由、防火墙时保留；只有 `dynamicRules` 段本身变了才清除 |

## 工作过程 {:#how-it-works}

1. **加载。** 每条配置成为一个**规则族**。解析 JSON 时，`rule` 里写了简写（`current…`）的字段被取出来，记为"绑定"；剩下的是一条普通的路由或防火墙规则，用原有的解析器和编译器编译一次，按 `position` 放进路由器或防火墙的规则列表。这条规则额外带一个匹配器，负责查实例表。
2. **触发。** 每条连接在路由选好出站之后、防火墙判定之前，调度器（dispatcher）先把连接交给 `dynamicRules`。它按配置顺序检查每个规则族的 `trigger`。匹配时，按绑定从这条连接上取值（例如来源 IP），处理（取前缀、转小写、取可注册域名）后组成实例的键，然后创建实例，或刷新已有的实例。
3. **生效。** 之后路由器或防火墙在规则列表里走到这条规则时，先判断规则中写死的条件。条件成立，再从当前连接上读取**对应字段**的值，按同样方式拼出键，去实例表里查。查到就执行这条规则（选出站、阻断、限速……）；查不到就当作没匹配，继续看下一条。
4. **失效。** 实例到期，或者持有它的最后一条连接关闭，实例就被删除，规则又回到"跳过"。规则族本身一直留在列表里。

### 触发连接本身会怎样 {:#triggering-flow}

触发检查在选路之后、防火墙之前，所以：

- `target: "firewall"`：防火墙紧接着判定这条连接，插入的防火墙规则**对触发连接本身也生效**。例如触发连接本身就会被限速或阻断。
- `target: "routing"`：触发连接已经选好路，插入的路由规则**从下一条连接开始**生效。
- 两种目标都不会关闭已有连接，已经建立的连接保持原来的出站和防火墙结果。
- 触发检查早于防火墙判定，所以随后被防火墙阻断的连接也照样会触发。

## DynamicRulesObject

`DynamicRulesObject` 对应配置文件中的 `dynamicRules` 项。

```json
{
  "dynamicRules": {
    "rules": [
      {
        "ruleTag": "bt-source-quarantine",
        "enable": true,
        "trigger": { "protocol": ["bittorrent"], "inboundTag": ["tproxy-in"] },
        "target": "routing",
        "action": "insertRule",
        "rule": { "source": ["current-source-ip"], "network": "tcp,udp", "outboundTag": "slow-exit" },
        "keepTime": "10m",
        "maxInstances": 1024
      },
      {
        "ruleTag": "game-pin",
        "trigger": { "domain": ["domain:example-game.com"], "network": "tcp" },
        "target": "firewall",
        "rule": {
          "source": ["current-source-ip"],
          "ip": ["current-ip/24"],
          "action": "speed",
          "speed": { "key": "srcIp", "downloadBps": 1048576 }
        },
        "keepTime": "follow-flow+30s"
      }
    ]
  }
}
```

> `rules`: \[[RuleObject](#ruleobject)\]

规则族列表。触发条件按这个顺序检查；多个规则族放在同一位置时，也按这个顺序排列。

`dynamicRules` 也可以直接写成数组：`"dynamicRules": [ ... ]`。

- 配置里没有 `dynamicRules` 时，内核仍会安装一个空的运行时，之后可以直接用热重载（目标 `dynamicRules`）添加规则族，不用重启。没有规则族时，每条连接只多一次函数调用和一次原子读（约 2 ns），另有一个空闲等待的后台协程。
- 多个配置文件都写了 `dynamicRules` 时，后加载的整体替换前面的（与 `firewall` 相同）。
- YAML / TOML 配置使用相同的字段名。

## RuleObject {:#ruleobject}

```json
{
  "ruleTag": "bt-source-quarantine",
  "enable": true,
  "trigger": { "protocol": ["bittorrent"], "inboundTag": ["tproxy-in"] },
  "target": "routing",
  "action": "insertRule",
  "rule": { "source": ["current-source-ip"], "network": "tcp,udp", "outboundTag": "slow-exit" },
  "keepTime": "10m",
  "maxInstances": 1024,
  "position": "first"
}
```

> `ruleTag`: string

必填，规则族的名字，在全部 `dynamicRules` 中唯一。日志、Metrics 和面板都用它指代这个规则族。前后不能有空格，不能以 `!` 或 `+` 开头（需要 `+` 标记语义时，写在 `rule.ruleTag` 里）。

> `enable`: true | false

可选。只有 `"enable": false` 会在加载时丢弃这一项；被丢弃的项不再做其他检查（与防火墙相同）。

> `trigger`: object

必填，触发条件。写法与 [`routing.rules`](/config/routing.md#ruleobject) 的匹配字段相同，平铺书写，不需要包装层。可用字段包括：`domain` / `domains`、`ip`、`port`、`network`、`ttl` / `hopLimit`、`tcp-first-length`、`source` / `sourceIP`、`sourcePort`、`user`、`vlessRoute`、`inboundTag`、`protocol`（含 `alpn:…`、`unknown`）、`alpn`、`attrs`、`localIP`、`localPort`、`process`、`requireRuleTag`。

- 不能为空：空条件会匹配所有连接，加载时报错。
- 不能写 `outboundTag`、`balancerTag`、`destination`、`ruleTag`、`"reLookup": true` 和 `vlessRoute` 快速目标数组。触发条件只负责挑选连接。
- 不能写 `flow:*` 协议（取反也不行）。这些标签由防火墙的流检测器在转发过程中产生，触发检查时还不存在。
- 不能写简写（`current…`），简写只在 `rule` 里有意义。
- `requireRuleTag` 能看到路由阶段写入的规则标记：触发检查在路由之后，用的是即将交给防火墙的同一个上下文。防火墙规则写入的标记此时还没有。
- `ttl` / `hopLimit` 与路由规则一样，会自动开启入站 TTL 接收，见 [报文 TTL](/config/packetttl.md)。
- `ip` 条件和防火墙规则里的 `ip` 条件完全一样，读取同一个上下文中的目标 IP。路由 `domainStrategy` 为 `IPOnDemand` 时，这一步可能触发域名解析（结果缓存在上下文中，随后的防火墙直接复用）。只想按域名触发时，用 `domain` 条件即可避免。

> `target`: "routing" | "firewall"

插入的规则放进哪个模块，不区分大小写。可以省略，这时按 `rule` 的内容推断：

- `rule` 中有 `outboundTag`、`balancerTag` 或 `destination`：`routing`；
- `rule` 中有 `action`、`limit`、`speed` 或 `trigger`：`firewall`；
- 两类都有、都没有，或者与写明的 `target` 矛盾：加载报错。

> `action`: "insertRule"

插入规则。目前只有这一个取值，也是默认值。`insert` 是别名；不区分大小写，`-` 和 `_` 可以省略。写其他值会报错，这样以后增加新动作时，旧版本不会把它误当成插入。

> `rule`: object

插入的规则模板。

`target` 为 `routing` 时，按 [路由规则](/config/routing.md#ruleobject) 书写：

- 必须用 `outboundTag`、`balancerTag` 或 `destination` 指定目标，可以指向负载均衡器。只有 `vlessRoute` 快速目标数组不行。
- 匹配字段、`requireRuleTag` 与 `+` 标记链、负载均衡、DNS 二次匹配（`IPIfNonMatch`）、连接上报的 `ruleTag`，都与同一位置上的静态路由规则相同。

`target` 为 `firewall` 时，按 [防火墙规则](/config/firewall.md#ruleobject) 书写：

- `action` 可以是 `mark`、`allow`、`block`、`limit`、`speed`（包括防火墙原有的别名），对应的 `limit` / `speed` 对象写法不变。不支持 `trigger` 动作。省略 `action` 时按 `mark` 处理。
- `limit` / `speed` 的 `key` 为 `srcPrefix` 时需要在 `source` 里写明 CIDR 列表，为 `dstPrefix` 时需要在 `ip` 里写明。这个字段写了 IP 简写时，简写已经从模板里取出，所以对应的前缀键会报错。按来源或目标分组请用 `srcIp` / `dstIp`。

两种模板通用的规则：

- `ruleTag` 可以省略，默认等于外层的 `ruleTag`。也可以写自己的标签，包括以 `+` 开头的标记标签，语义与静态规则相同。
- 不能写 `enable`，请用外层的 `enable`。
- 可以完全不含简写。这时规则族只有一个全局实例，相当于一个开关：任意一条连接满足 `trigger` 就打开，到期关闭。
- 可以只由简写和目标（或动作）组成，例如 `{"source": ["current-source-ip"], "action": "speed", "speed": {…}}`。

> `keepTime`: string

必填，实例保留多久。见下文 [keepTime](#keeptime)。

> `maxInstances`: number

可选，1 到 65536，默认 1024。这个规则族同时存在的实例上限。到达上限后，新的激活被丢弃，已有实例照常刷新；Metrics 中规则族显示 `degraded: true`，`dropped` 计数增加。

> `position`: string | object

可选，默认 `"first"`。规则族在目标模块规则列表中的位置。见下文 [position](#position)。

## 简写（current…） {:#shortcuts}

简写是写在 `rule` 匹配字段的值位置上的特殊字符串，表示"触发连接的某个值"。

### 书写规则

- 一个字段用了简写，就只能有这一个值，不能再混写其他值。`source` 与 `sourceIP`、`domain` 与 `domains` 算同一个字段。
- 每个字段最多一个简写；不同字段可以各写一个。
- 不区分大小写，`_` 与 `-` 等价：`CURRENT_SOURCE_IP` 与 `current-source-ip` 相同。
- 在可以写简写的字段里，形如 `current`，或 `current-` 后跟字母和连字符（可带 `/…` 后缀）的值，一律按简写解析；写错会报错，不会被当成字面值。确实要匹配这种形式的字面域名时，加 `full:`、`domain:` 或 `keyword:` 前缀。
- `protocol`、`alpn`、`process`、`requireRuleTag` 不支持简写。

### 简写一览

| 简写 | 取触发连接的 | 可以写在 |
| --- | --- | --- |
| `current-ip`（别名 `current-dst-ip`、`current-destination-ip`） | 目标 IP | `ip`、`source` / `sourceIP`、`localIP` |
| `current-source-ip`（别名 `current-src-ip`、`current-source`） | 来源 IP | 同上 |
| `current-local-ip` | 本地（入站）IP | 同上 |
| `current-port`（别名 `current-dst-port`、`current-destination-port`） | 目标端口 | `port`、`sourcePort`、`localPort` |
| `current-source-port`（别名 `current-src-port`） | 来源端口 | 同上 |
| `current-local-port` | 本地端口 | 同上 |
| `current-domain` | 目标域名，完整匹配（转小写，去掉末尾的点） | `domain` / `domains` |
| `current-root-domain` | 目标域名的可注册域名（eTLD+1，与防火墙 `domainType: "root"` 相同） | `domain` / `domains` |
| `current-user` | 用户（email） | `user` |
| `current-inbound-tag`（别名 `current-inbound`） | 入站标签 | `inboundTag` |
| `current-network` | 网络（`tcp`、`udp`…） | `network` |

还有一个跟随字段的写法 `current`，表示"触发连接在**这个字段**上的值"：

| 字段 | `current` 等同于 |
| --- | --- |
| `ip` | `current-ip` |
| `source` / `sourceIP` | `current-source-ip` |
| `localIP` | `current-local-ip` |
| `port` | `current-port` |
| `sourcePort` | `current-source-port` |
| `localPort` | `current-local-port` |
| `domain` / `domains` | `current-domain` |
| `user` | `current-user` |
| `inboundTag` | `current-inbound-tag` |
| `network` | `current-network` |

类型不符时加载报错，例如把 `current-ip` 写进 `port`，或把 `current-user` 写进 `domain`。

### 值从哪里来，和什么比较

每个简写都有两面：

- **激活时**，从触发连接上读取简写**指定**的值。`current-ip` 读的是目标 IP，不管它写在哪个字段里。
- **匹配时**，从之后的连接上读取简写**所在字段**的值（写在 `source` 里就读来源 IP），按同样方式处理后与实例比较。

所以 `"ip": ["current-ip"]` 的意思是"目标 IP 与触发连接的目标 IP 相同"；`"source": ["current-ip"]` 则是跨字段绑定，意思是"来源 IP 等于触发连接的**目标** IP"，例如对方反向连回来的连接。

取值细节（与防火墙 `limit` / `speed` 的分组键用的是同一套事实）：

- **目标 IP**：连接记录的目标；如果嗅探把目标改写成了域名，就取改写前的原始目标 IP。客户端直接用域名请求的连接（例如 SOCKS/HTTP 代理收到的是域名）没有目标 IP，即使之后被解析成 IP，也不会激活需要目标 IP 的简写。
- **目标域名**：依次取路由目标（嗅探 `routeOnly` 或 `domainRecover` 得到的域名）、连接目标、原始目标中的域名。
- **来源 IP**：入站记录的第一个来源 IP。IPv4 映射的 IPv6 地址（`::ffff:a.b.c.d`）按 IPv4 处理。
- 匹配时，`ip` 字段和同一位置上的静态 `ip` 条件读法相同，逐个尝试连接的目标 IP（最多 8 个）：路由 `domainStrategy` 为 `IPOnDemand` 时，以及 `IPIfNonMatch` 的第二轮匹配中，路由器会把连接的域名解析成 IP 再比较，和静态 `ip` 规则在这里的做法一样（每条连接最多解析一次，结果与其他规则共用）；其他情况只看已经知道的 IP。`source`、`localIP` 同样最多尝试 8 个。
- **域名长度**：超过 253 字节（DNS 名称的上限）的域名不算有值，既不激活也不匹配。嗅探到的 Host、SNI 可能很长，这样一个实例的键不会占用过多内存。

触发连接缺少某个简写需要的值（没有域名、没有目标 IP、没有用户……）时，这个规则族对这条连接什么也不激活，只记一条 debug 日志。**激活时从不为简写发起 DNS 查询。**

### IP 前缀

IP 简写（包括写在 IP 字段里的 `current`）可以带前缀长度，把同一网段的地址归为一个实例：

| 写法 | IPv4 | IPv6 |
| --- | --- | --- |
| `current-ip`（无后缀） | /32，单个地址 | /128，单个地址 |
| `current-ip/24` | /24 | /64（默认） |
| `current-ip/24/56` | /24 | /56 |
| `current-source-ip/48`（单个数字大于 32） | /32，单个地址 | /48 |
| `current/16`（写在 `ip`、`source` 或 `localIP` 里） | /16 | /64 |

- 只写一个 `/N` 时：N ≤ 32 是 IPv4 前缀，IPv6 使用 /64；32 < N ≤ 128 只可能是 IPv6 前缀，IPv4 保持单个地址。
- `/N/M`：IPv4 用 /N（N ≤ 32），IPv6 用 /M（M ≤ 128）。
- 前缀只能用在 IP 简写上，给端口、域名等加前缀会报错。

### 写法示例 {:#shortcut-examples}

以下是 `rule` 模板的片段：

```jsonc
// 目标 IP 直接写 current-ip：之后访问同一个目标 IP 的连接
{ "ip": ["current-ip"], "outboundTag": "proxy" }

// 目标所在的 /24 网段（IPv6 为 /64），不限来源
{ "ip": ["current-ip/24"], "outboundTag": "slow-exit" }

// 两个字段各绑一个值：同一来源访问同一 /24 网段
{ "source": ["current-source-ip"], "ip": ["current-ip/24"],
  "action": "speed", "speed": { "key": "srcIp", "downloadBps": 1048576 } }

// 跨字段：来源 IP 等于触发连接的目标 IP
{ "source": ["current-ip"], "outboundTag": "direct" }

// 同一可注册域名的所有子域名，并且只限同一用户
{ "domain": ["current-root-domain"], "user": ["current"], "outboundTag": "proxy" }

// 简写与写死的条件混用：只阻断同一来源访问 443 端口的连接
{ "source": ["current-source-ip"], "port": "443", "action": "block" }
```

## keepTime {:#keeptime}

| 写法 | 含义 |
| --- | --- |
| `"10m"` | 定时：实例在最后一次触发后保留这么久。 |
| `"follow-flow"` | 跟随连接：只要还有一条触发它的连接开着，实例就保留；最后一条关闭时立即删除。 |
| `"follow-flow+30s"` | 跟随连接加延时：最后一条触发连接关闭后，再保留 30 秒。 |

时长格式与防火墙的 `sustain` 相同：正整数加小写单位 `ms`、`s`、`m`、`h`、`d`，例如 `500ms`、`30s`、`10m`、`2h`、`1d`。不支持 `1m30s` 这种组合，也不能为 0。`follow-flow` 也可以写作 `followFlow` 或 `flow`，不区分大小写。只有跟随连接的写法能带 `+时长`；`follow-flow+0s` 会报错，直接写 `follow-flow` 即可。

### 定时，再次触发时顺延

实例创建时，截止时间设为"现在 + 时长"。同一个键再次被触发，截止时间顺延为"新的现在 + 时长"，只会往后推，不会提前。到期后实例立即停止匹配：匹配时会检查截止时间，即使后台清理还没轮到它，也不会多生效。之后实例被后台清理掉。

调度器可能对同一条连接检查不止一次。同一条连接（以连接跟踪中的记录为准）紧接着重复触发时只顺延截止时间，不重复计入 `activations`。

### 跟随连接，可以多条连接共同持有

跟随连接的实例记录着"哪些连接触发了我"，这些连接称为持有者。

- 同一个键被多条连接触发时，它们都是这个实例的持有者，实例保留到最后一条持有者关闭为止。Metrics 中的 `flows` 就是持有者数量。
- 同一条连接重复触发，只登记一次。
- 持有者依靠连接跟踪（conntrack）识别。连接跟踪里没有记录的连接不能持有实例，它不会激活跟随连接的规则族（记一条 debug 日志）。
- 持有者关闭时，连接跟踪的结束事件通知到这里，处理代价只与这条连接持有的实例数有关。如果连接在登记的那一刻已经结束，也会被立即识别并释放。

### 延时与复活

写成 `follow-flow+延时` 时，最后一条持有者关闭后，实例进入延时期并获得一个截止时间，延时期间仍然生效。延时内又有连接触发同一个键，实例就**复活**：截止时间取消，重新由持有者维持，原来的截止时间到了也不会影响它。

## position {:#position}

| 写法 | 位置 |
| --- | --- |
| `"first"`（默认） | 在全部静态规则之前 |
| `"last"` | 在全部静态规则之后 |
| `"before:<ruleTag>"` 或 `{ "before": "<ruleTag>" }` | 紧挨在这条静态规则之前 |
| `"after:<ruleTag>"` 或 `{ "after": "<ruleTag>" }` | 紧挨在这条静态规则之后 |

锚点是**目标模块**中一条**静态规则**的 `ruleTag`：`target` 为 `routing` 时在 `routing.rules` 里找，为 `firewall` 时在 `firewall.rules` 里找。静态规则标签开头的 `+` 在比较时忽略，所以锚定 `+mark-cn` 写 `before:mark-cn` 即可。`before` 和 `after` 不能同时写。`first`、`last`、`before`、`after` 不区分大小写。

### 位置在加载时就已经确定

路由器和防火墙在编译规则列表时（启动、重载、规则族安装或移除时）就把规则族插到各自的位置，得到一份合并好的顺序，路由器按 `inboundTag` + `network` 建的候选索引也基于这份顺序。查找时只沿这份预先编好的列表走，不会每次重新计算位置。触发和过期只改变实例表，不改变规则列表。

在这个位置上，规则族与一条静态规则的行为完全相同：

- 排在它前面并且已经命中的静态规则优先（路由规则选定了目标，或者防火墙执行了 `allow`、`block`、超限的 `limit` 这类终结动作）；
- 前面写入的 `ruleTag` 和 `+` 标记，它都看得到；它写入的标记，后面的规则也看得到；
- 规则族执行防火墙的终结动作时，评估在这里结束。

另外：

- 路由中，防火墙 `trigger.dynamicRule` 激活的规则仍然排在最前面，`first` 的规则族排在它们之后、全部静态规则之前。
- 同一个锚点标签出现在多条静态规则上时，`before` 放在第一条之前，`after` 放在最后一条之后。
- 多个规则族放在同一位置时，按 `dynamicRules` 中的配置顺序排列。

### 示例 {:#position-example}

```json
{
  "routing": {
    "rules": [
      { "ruleTag": "lan", "inboundTag": ["lan-in"], "outboundTag": "direct" },
      { "ruleTag": "default", "network": "tcp,udp", "outboundTag": "direct" }
    ]
  },
  "dynamicRules": [
    {
      "ruleTag": "quarantine",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "rule": { "source": ["current-source-ip"], "outboundTag": "slow-exit" },
      "keepTime": "10m",
      "position": { "before": "default" }
    }
  ]
}
```

加载后，路由实际按这个顺序判断：

```text
1. lan          静态规则
2. quarantine   规则族：当前来源有实例时执行（走 slow-exit），没有时跳过
3. default      静态规则
```

来源 S 触发之前和之后，同样的连接会这样走：

| 连接 | 触发之前 | S 触发之后 |
| --- | --- | --- |
| 来自 S，经 `lan-in` | `lan` 命中，走 `direct` | 不变：`lan` 排在前面，先命中 |
| 来自 S，经其他入站 | `quarantine` 没有实例，跳过；`default` 命中，走 `direct` | `quarantine` 查到 S 的实例，执行，走 `slow-exit` |
| 来自其他来源 | `quarantine` 跳过；走 `direct` | 不变：没有这个来源的实例 |

规则列表本身在两种情况下完全一样，变的只是实例表里有没有 S。`GET /rules` 的 `ruleOrder` 会显示这份顺序（见 [查看运行状态](#observability)）。

### 锚点不存在时 {:#missing-anchor}

- 加载整份配置时，锚点在目标模块的静态规则里找不到，加载报错。
- 只热重载 `dynamicRules` 时，锚点按**正在运行**的路由器或防火墙检查。找不到，这次重载失败，原有规则族和实例都不变。
- 热重载前，整份配置先按上面第一条完整校验。所以如果文件里的 `dynamicRules` 仍引用某个锚点，又在同一份配置里删掉了这条静态规则，那么不管重载哪个目标都会被拒绝，需要同时修改两处。
- 如果路由或防火墙重载时用的配置不含 `dynamicRules` 段（例如请求体只带 `routing`），而新规则里没有这个锚点，规则族就会**脱开**（detached）：它仍然安装着，但不参与匹配，实例保留，并记一条错误日志。Metrics 中显示 `detached: true` 和原因，例如 `anchor routing rule default not found`。之后的重载把锚点带回来时，它自动重新挂上。
- 路由规则族指向的负载均衡器被路由重载删掉时，规则族同样脱开，负载均衡器回来后重新挂上。

## 上限与开销 {:#limits}

| 项 | 上限 | 到达上限后 |
| --- | --- | --- |
| 每个规则族的实例数 | `maxInstances`，默认 1024，最大 65536 | 新的激活被丢弃，已有实例照常刷新；规则族 `degraded`，`dropped` 增加 |
| 一条连接持有的跟随连接实例 | 64 | 这条连接多出的持有被拒绝，计入对应规则族的 `dropped`，但不把规则族标为 `degraded` |
| 全部跟随连接的持有关系 | 524288（2^19，约 50 MiB），由各个跟随连接规则族平分 | 用完自己份额的规则族拒绝新的持有并标为 `degraded`（原因写明是本规则的份额）；其他规则族不受影响 |
| 一次匹配尝试的 IP | 每个多值字段 8 个，合计 32 次查找 | 多出的不再尝试 |
| 绑定的域名 | 253 字节 | 更长的域名不激活、不匹配 |
| 一次 Metrics 响应列出的实例 | 500 | 其余的计入 `dynamicRulesTruncated`；规则族的 `instances` 仍是准确总数 |

`degraded` 表示规则族**此刻**正因为上限而拒绝新激活；实例数降回上限以下后它就恢复为 `false`。`dropped` 是加载以来被拒绝的激活总数。

开销：下表是 `go-main/app/dynamicrules/runtime_bench_test.go` 在 AMD Ryzen 7 7840HS 单核（`-cpu 1`）上的结果，除最后一行外都不分配内存。

| 情形 | 每次耗时 |
| --- | --- |
| 没有规则族时，每条连接的检查 | 约 1.6 ns |
| 一个规则族，触发条件不满足 | 约 8 ns |
| 触发并刷新已有实例 | 约 110 ns |
| 路由或防火墙走到规则族，但它没有实例 | 约 1.7 ns |
| 1 万个实例，查到 | 约 91 ns |
| 1 万个实例，查不到 | 约 77 ns |
| 1 万个实例，连接带 4 个目标 IP，都查不到 | 约 265 ns |
| 根域名绑定，1 万个实例，查不到 | 约 190 ns |
| 根域名绑定，1 万个实例，查到（分配一次 48 B） | 约 255 ns |

实例按哈希表查找，查找时间与实例数量无关。根域名绑定匹配时不先计算连接域名的 eTLD+1（公共后缀库计算一次就要分配内存），而是用域名末尾 2 到 5 个标签组成的后缀逐个去查实例，查到了再用公共后缀列表核对；超过 5 个标签的域名直接计算 eTLD+1。

## 安全与注意事项 {:#safety}

- **键的取值由连接决定，可能受攻击者控制**（例如伪造大量来源地址）。所有随取值增长的内存都有上限（见上表），到达上限时丢弃新的激活而不是继续增长，Metrics 会显示出来。按来源绑定的规则族请设置合适的 `maxInstances`。
- **激活不做 DNS 查询。** 简写的取值只读触发连接已有的信息。匹配时，绑定在 `ip` 字段上的规则族和同一位置的静态 `ip` 规则一样，在 `IPOnDemand` 下和 `IPIfNonMatch` 第二轮匹配时可能解析连接的域名；`trigger` 中的 `ip` 条件与防火墙的 `ip` 条件相同，在 `IPOnDemand` 下也可能解析（见 [trigger](#ruleobject)）。
- **不关闭已有连接。** 实例生效后，只有新的选路和新的防火墙判定才会用到它。防火墙热重载会按新的规则顺序重新检查活跃连接（见 [防火墙](/config/firewall.md)），规则族在这次检查里只能保留连接，不会让连接被关闭：只有静态规则本身就阻断的连接才会关闭；规则族的 `allow` 实例排在静态阻断之前时，命中的连接照样保留。
- **跟随连接的阻断规则不要阻断触发连接自己。** 防火墙目标对触发连接本身生效：如果 `follow-flow` 的 `block` 模板也匹配触发连接，触发连接立刻被阻断、关闭，实例随之消失，规则几乎不起作用。让模板避开触发连接（例如下文示例 3 只阻断 443 端口），或者改用定时 `keepTime`。
- **位置决定能否生效。** 前面已经命中的静态规则优先。防火墙的 `speed` 只取规则顺序中第一条命中的 `speed` 规则，所以限速规则族要放在可能同时命中的静态 `speed` 规则之前（默认的 `first` 就是如此）。
- **`hits` 是匹配次数，不是连接数。** 防火墙对同一连接会做多次判定（准入、限速），路由也可能做 DNS 二次匹配，防火墙热重载重新检查活跃连接时也会计入，所以同一条连接通常被计入不止一次。它反映规则的活跃程度，不是连接数。
- **防火墙限速桶。** 规则族的 `speed` / `limit` 按 `key` 分组的令牌桶和计数器，与静态规则一样靠空闲清理回收，没有单独的数量上限；只有命中实例的流量才会创建它们。
- 每个实例占用几百字节内存，默认上限 1024 个实例时不到 1 MiB。

## 热重载 {:#hot-reload}

- Metrics 的 `POST /core/hotreload` 目标 `dynamicRules`（也可写 `dynamicrules`）只替换这一段。`all` 包含它，并排在 `routing`、`firewall` 之后，因为锚点要在新的静态规则里找。gRPC 的 `HotReload` 同样接受这个目标。
- 段落内容没有变化：什么也不做，实例保留。这在 `all` 重载时很常见。
- 内容变了：先装好新的规则族，再拆掉旧的；之后**全部实例清空**，哪怕只改了一个规则族。新规则族装不上（锚点不存在、模板被拒绝）时，这次重载整体失败，原有规则族和实例都不变。
- 去掉 `dynamicRules` 段再重载：删除全部规则族。
- 路由、防火墙热重载：规则族和实例都保留，位置按新的静态规则重新计算；锚点的变化按上文 [锚点不存在时](#missing-anchor) 处理。
- 启动时没有配置 `dynamicRules` 的内核也可以直接热重载加入规则族；`all` 重载时，规则族可以锚定同一次重载新增的路由规则。
- 回滚：`all` 这类多段重载的后续部分失败时，其他各段（包括 `routing`、`firewall`）先换回去，`dynamicRules` 最后换回原来的配置，所以即使同一次重载连锚点一起改了，原来的规则族也能挂回原来的位置。已经清空的实例回不来，`/core/restart/status` 中 `rollbackOk` 为 `false` 并写明丢了多少实例。
- 配置读写：`GET /config/dynamicRules` 读取，`POST /config/dynamicRules` 写入。写入接受 `{"dynamicRules": {"rules": [...]}}`、`{"dynamicRules": [...]}` 或直接 `{"rules": [...]}`，只检查结构，写入后用热重载生效，内容在热重载时完整校验。读取总是返回对象形式 `{"rules": [...]}`。

## 查看运行状态 {:#observability}

### Metrics 接口

[Metrics](/config/metrics.md#路由与规则) 的 `GET /rules/runtime`（适合轮询）和 `GET /rules` 都包含：

- `dynamicRuleFamilies`：每个规则族一项，按配置顺序；
- `dynamicRules`：生效中的实例，排在防火墙触发器的条目之后；
- `dynamicRulesTruncated`：因为 500 条上限没有列出的实例数。

`GET /rules` 还有 `ruleOrder`：路由规则的实际判断顺序（只在有规则族插入时出现）。

`dynamicRuleFamilies` 的字段：

| 字段 | 含义 |
| --- | --- |
| `ruleTag`、`target` | 规则族名字，`routing` 或 `firewall` |
| `keepTime` | 规范写法，如 `10m`、`follow-flow`、`follow-flow+30s` |
| `position` | `first`、`last`、`before <ruleTag>`、`after <ruleTag>` |
| `detached`、`detachedReason` | 是否脱开（不参与匹配）及原因：锚点不存在、负载均衡器不存在、目标模块不支持等 |
| `instances`、`maxInstances` | 当前实例数和上限 |
| `degraded`、`degradedReason`、`dropped` | 见 [上限与开销](#limits) |
| `outboundTag` / `balancerTag`，或 `action` | 路由模板的目标，或防火墙模板的动作 |
| `trigger`、`rule` | 编译后的触发条件和模板（proto JSON，简写字段已经取出） |

`dynamicRules` 中规则族实例的字段（防火墙触发器的条目保持原来的字段不变）：

| 字段 | 含义 |
| --- | --- |
| `id` | `dynamicRules:<ruleTag>:<字段>=<值>…`，唯一 |
| `source` | 固定为 `"dynamicRules"`，用来与防火墙触发器的条目区分 |
| `ruleTag` | 所属规则族 |
| `target` | `routing` 或 `firewall` |
| `targetTag`、`outboundTag`、`balancerTag` | 路由模板的目标 |
| `action` | 防火墙模板的动作 |
| `bindings` | 字段到绑定值，如 `{"source": "192.0.2.7", "ip": "198.51.100.0/24"}` |
| `keepTime` | 规范写法 |
| `activatedAt` | 实例创建时间 |
| `expiresAt`、`remainingMs` | 截止时间和剩余毫秒数；跟随连接的实例在仍有持有者时没有 `expiresAt`，`remainingMs` 为 0 |
| `flows` | 持有者连接数，定时实例为 0 |
| `activations` | 触发（创建或刷新）次数 |
| `hits` | 插入规则的匹配次数，见 [安全与注意事项](#safety) |

下面是本地运行时 `GET /rules/runtime` 的一段输出，地址换成了文档示例地址，`dynamicRuleFamilies` 只保留了第一项。第一个实例属于定时的路由规则族，第二个属于仍被一条连接持有的防火墙规则族：

```json
{
  "dynamicRules": [
    {
      "ruleTag": "quarantine",
      "targetTag": "slow-exit",
      "outboundTag": "slow-exit",
      "activatedAt": "2026-12-12T03:24:42.55731966Z",
      "expiresAt": "2026-12-12T03:34:42.55731966Z",
      "remainingMs": 598493,
      "id": "dynamicRules:quarantine:source=192.0.2.7",
      "source": "dynamicRules",
      "target": "routing",
      "bindings": { "source": "192.0.2.7" },
      "keepTime": "10m",
      "flows": 0,
      "activations": 1,
      "hits": 1
    },
    {
      "ruleTag": "pin-dst",
      "activatedAt": "2026-12-12T03:24:42.557328687Z",
      "remainingMs": 0,
      "id": "dynamicRules:pin-dst:ip=198.51.100.0/24",
      "source": "dynamicRules",
      "target": "firewall",
      "action": "speed",
      "bindings": { "ip": "198.51.100.0/24" },
      "keepTime": "follow-flow+30s",
      "flows": 1,
      "activations": 1,
      "hits": 4
    }
  ],
  "dynamicRuleFamilies": [
    {
      "ruleTag": "quarantine",
      "target": "routing",
      "keepTime": "10m",
      "position": "before default",
      "detached": false,
      "instances": 1,
      "maxInstances": 1024,
      "degraded": false,
      "outboundTag": "slow-exit",
      "trigger": { "inbound_tag": ["trigger-in"] },
      "rule": { "tag": "slow-exit", "rule_tag": "quarantine" }
    }
  ],
  "dynamicRulesTruncated": 0
}
```

`GET /rules` 的 `ruleOrder`（对应上文 [position 示例](#position-example)）：

```json
"ruleOrder": [
  { "rule": 0, "ruleTag": "lan" },
  { "ruleTag": "quarantine", "dynamicRule": "quarantine", "instances": 1 },
  { "rule": 1, "ruleTag": "default" }
]
```

- `rule` 是静态规则在 `rules` 数组中的下标，`rules` 本身保持原样，只列静态规则。
- `dynamicRule` 是插在这里的规则族，`instances` 是它当前的实例数。
- 脱开的规则族不出现在 `ruleOrder` 中。
- `ruleOrder` 只描述路由；防火墙规则族的位置看 `dynamicRuleFamilies[].position`。
- `ruleOrder` 和 `rules` 分两次读取路由器，两次读取之间恰好发生重载时，这一次响应里两者可能对不上。

### 面板

面板（acore-dash）的 **Dynamic rules** 卡片在防火墙页（窗口足够宽、规则与防火墙并排显示时也在同一页），每两秒轮询一次 `GET /rules/runtime`：

- **Configured** 部分每个规则族一行：启用开关、`routing` / `firewall`、实例数与上限，以及目标或动作、`keepTime`、`position`；规则族 `degraded` 或脱开（**detached**）时显示警告和原因。
- **Runtime** 部分列出生效中的实例和防火墙触发器的规则。规则族实例显示绑定值、目标、`keepTime`、`hits`、创建和到期时间。跟随连接的实例在被持有时显示 **Held · N flows**，持有者全部关闭后显示 **Linger** 倒计时；定时实例显示剩余时间。实例超过 500 条时，标题旁显示没有列出的数量。
- 卡片也可以新增、编辑和删除规则族。修改写入 `/config/dynamicRules`，需要再点热重载才会生效。
- 规则页的路由规则列表和防火墙页的规则列表里，规则族以 **dynamic** 标记显示在它实际插入的位置，并带实例数；脱开的规则族和搜索时不显示。

面板的显示随 acore-dash 版本更新。需要完整字段时，以 `/rules/runtime` 的原始输出为准；展开 **Runtime rule JSON** 也能看到。

### 日志

- 锚点不存在而脱开时，路由器或防火墙记一条 error，例如 `dynamic routing rule [quarantine] of dynamicRules (before default) is detached and will not match: anchor routing rule default not found`；重新挂上时记一条 info。
- 规则族因为目标模块不支持而被停用时记 error。
- 触发但缺少简写需要的值、或者跟随连接的规则族遇到未被跟踪的连接时，只在 debug 级别记录。

## 实现与代码位置 {:#implementation}

**为什么不为每个实例插一条规则。** 如果每个来源都插一条路由规则，大量不同来源会让每次选路都变成逐条比较，耗时随实例数线性增长。现在每个配置项只对应**一条**规则，实例都放在这条规则自己的哈希表里，选路时最多多走一条规则、做一次查表。

**规则族与实例表。**

- 规则族中，写死的部分在加载时编译成普通规则条件。简写部分编译成"槽位"：记录它在哪个字段，从触发连接上读什么值，用哪种处理（原样、IP 前缀、转小写、取可注册域名）。
- 实例的键是一个由各槽位的值组成的定长结构体，没有绑定的字段为零值，完全不含简写的规则族只有一个空键。构造这个键不分配内存。
- 实例表分成 32 个分片，每片一把读写锁。匹配时只对一个分片加读锁、查一次表；规则族有一个原子计数，计数为 0 时直接返回，不做任何其他工作。
- 写入（创建、刷新、持有者变化、到期）由一把锁串行化，只在真正改表时短暂获取分片写锁。

**生命周期。**

- 所有截止时间放在一个按时间排序的堆中，由一个后台协程负责：它睡到最早的截止时间，醒来删除到期实例，从不轮询全部实例。
- 匹配时还会检查截止时间，所以后台协程稍晚一点也不会让实例多生效。
- 跟随连接的实例有一个从连接到实例的反向索引；连接跟踪的结束事件只需处理这条连接持有的实例。
- 没有跟随连接的规则族时，不注册连接跟踪的事件监听。

**安装位置。** 规则族通过路由器的 `DynamicRuleManager` 以"常驻"规则安装，或者通过防火墙的 `DynamicRuleInstaller` 安装为"standing rule"，匹配器就是规则族本身。路由器和防火墙在重建规则列表时把这些规则按位置拼进静态顺序，从不接触实例。防火墙给规则族的规则分配负数下标和与静态规则不冲突的 ID，所以限速桶、限制计数器在防火墙重载后仍然对得上。

代码位置（`go-main/` 下）：

| 位置 | 内容 |
| --- | --- |
| `infra/conf/dynamic_rules.go` | JSON 解析：取出简写字段、推断目标、解析 `keepTime` / `position` |
| `app/dynamicrules/config.proto` | 编译后的配置结构（`Rule`、`Binding`、`KeepTime`、`Position`） |
| `app/dynamicrules/validate.go` | 简写对照表、前缀规则、配置校验 |
| `app/dynamicrules/runtime.go` | 运行时：安装与移除规则族、`Observe`、重载、快照 |
| `app/dynamicrules/family.go` | 规则族与实例表、`MatchContext` |
| `app/dynamicrules/values.go` | 实例键、取值与处理（与防火墙的取值方式一致） |
| `app/dynamicrules/lifetime.go` | 定时、跟随连接、延时与复活、截止时间堆 |
| `app/dispatcher/default_dispatch_firewall.go` | 每条连接在防火墙判定前调用 `Observe` |
| `app/router/dynamic.go` | 路由器中常驻规则的位置拼接、脱开与重新挂上 |
| `app/firewall/standing_rules.go` | 防火墙中规则族的安装、位置与身份 |
| `app/reload/actions.go` | 热重载目标 `dynamicRules` |
| `app/metrics/rules.go` | `/rules`、`/rules/runtime` 的输出 |
| `features/dynamicrules/dynamicrules.go` | 模块接口与快照结构 |
| `app/dynamicrules/e2e_test.go` | 下文示例对应的端到端测试 |

## 示例 {:#examples}

以下示例都由 `go-main/app/dynamicrules/e2e_test.go` 中的端到端测试验证：配置经 JSON 解析后启动真实的内核，连接经真实的调度器、路由器、防火墙和连接跟踪。为便于观察，测试使用 `trigger-in` 入站和 6881 等端口作为触发条件，并把 `direct`、`slow-exit` 两个出站换成记录用的出站。

### 1. 按来源隔离一段时间（路由，定时）

对应 `TestE2ERoutingTimedFamily`（测试把 `keepTime` 缩短为 `300ms`，以便观察到期）。

```json
{
  "dynamicRules": [
    {
      "ruleTag": "quarantine",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "target": "routing",
      "rule": { "source": ["current-source-ip"], "network": "tcp,udp", "outboundTag": "slow-exit" },
      "keepTime": "10m"
    }
  ]
}
```

- 来源 S 访问 6881 端口的触发连接本身仍走 `direct`：它在触发前已经选好路。
- 之后来自 S 的 TCP 和 UDP 连接都走 `slow-exit`；其他来源不受影响。
- 实例的 `bindings` 为 `{"source": "S"}`；到期后路由恢复，实例被清理。

### 2. 按目标网段改道（`current-ip/24`）

对应 `TestE2ERoutingCurrentIPPrefix`。

```json
{
  "dynamicRules": [
    {
      "ruleTag": "dst-net",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6882" },
      "rule": { "ip": ["current-ip/24"], "outboundTag": "slow-exit" },
      "keepTime": "10m"
    }
  ]
}
```

- 省略了 `target`，由 `outboundTag` 推断为 `routing`。
- 触发连接访问 `198.51.100.7` 后，任何来源访问 `198.51.100.0/24` 都走 `slow-exit`，`198.51.101.1` 不受影响。
- 触发连接访问 IPv6 `2001:db8:1::5` 后，按默认 /64 绑定 `2001:db8:1::/64`。
- 两个实例的 `bindings` 分别是 `ip=198.51.100.0/24` 和 `ip=2001:db8:1::/64`。

### 3. 连接存在期间阻断（防火墙，跟随连接，多连接持有）

对应 `TestE2EFirewallFollowFlowTwoHolders`。

```json
{
  "dynamicRules": [
    {
      "ruleTag": "hold-block",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6883" },
      "target": "firewall",
      "rule": { "source": ["current-source-ip"], "port": "443", "action": "block" },
      "keepTime": "follow-flow"
    }
  ]
}
```

- 来源 S 打开一条触发连接后，S 访问 443 端口的新连接被阻断；其他来源不受影响。
- S 再打开第二条触发连接，仍然只有一个实例，`flows` 为 2。
- 关掉第一条，`flows` 变为 1，阻断继续；关掉第二条，实例消失，阻断解除。
- 模板只阻断 443 端口，没有阻断触发连接自己（见 [安全与注意事项](#safety)）。

### 4. 按来源限速，触发连接本身也被限速（防火墙，定时）

对应 `TestE2EFirewallSpeedFamily`。

```json
{
  "dynamicRules": [
    {
      "ruleTag": "speed-pin",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6884" },
      "rule": {
        "source": ["current-source-ip"],
        "action": "speed",
        "speed": { "key": "srcIp", "downloadBps": 1048576 }
      },
      "keepTime": "10m"
    }
  ]
}
```

- 由 `action` 推断为 `firewall`。
- 触发连接本身就得到 1 MiB/s 的下载限速：防火墙紧接在触发之后判定。
- 之后来自同一来源的连接仍走原来的出站，但带上这个限速，限速规则的标签是 `speed-pin`；其他来源没有限速。

### 5. 游戏连接期间固定网段限速，断开后保留 30 秒

对应 `TestE2EBriefExampleConfigStarts`，即本页开头的配置。

```json
{
  "ruleTag": "game-pin",
  "trigger": { "domain": ["domain:example-game.com"], "network": "tcp" },
  "target": "firewall",
  "rule": {
    "source": ["current-source-ip"],
    "ip": ["current-ip/24"],
    "action": "speed",
    "speed": { "key": "srcIp", "downloadBps": 1048576 }
  },
  "keepTime": "follow-flow+30s"
}
```

- 客户端直接以域名 `play.example-game.com` 请求的连接满足触发条件，但没有目标 IP，因此不激活任何实例，也不会为此解析域名。
- 透明代理场景：连接目标是 IP `198.51.100.10`，嗅探（`routeOnly`）得到 HTTP Host `play.example-game.com`。它触发 `game-pin`，绑定 `ip=198.51.100.0/24`、`source=192.0.2.7`，触发连接本身得到限速。
- 之后 `192.0.2.7` 访问 `198.51.100.99` 也被限速；访问 `198.51.101.1`，或者其他来源访问 `198.51.100.99`，都不受影响。
- 游戏连接关闭后，`flows` 变为 0，实例获得 30 秒的截止时间，期间仍然限速。延时内再次触发会让实例复活（`TestE2EFollowFlowLingerAndRevive` 验证了这一点）。

### 6. 指定位置，并在重载中保留

对应 `TestE2EReloadKeepsOrDropsInstances`。

```json
{
  "routing": {
    "rules": [
      { "ruleTag": "lan", "inboundTag": ["lan-in"], "outboundTag": "direct" },
      { "ruleTag": "default", "network": "tcp,udp", "outboundTag": "direct" }
    ]
  },
  "firewall": {
    "rules": [
      { "ruleTag": "fw-static", "inboundTag": ["nobody"], "action": "block" }
    ]
  },
  "dynamicRules": [
    {
      "ruleTag": "route-fam",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "rule": { "source": ["current-source-ip"], "outboundTag": "slow-exit" },
      "keepTime": "10m",
      "position": { "before": "default" }
    },
    {
      "ruleTag": "fw-fam",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "rule": { "source": ["current-source-ip"], "port": "443", "action": "block" },
      "keepTime": "10m",
      "position": "after:fw-static"
    }
  ]
}
```

- 一条触发连接同时激活两个规则族：之后来自同一来源的连接走 `slow-exit`，访问 443 端口的被阻断。
- 重载 `routing`、重载 `firewall`、`dynamicRules` 段不变的 `all` 重载之后，两个实例都还在（`activatedAt` 不变），规则族也都挂着。
- 用不含 `dynamicRules` 段的配置重载路由并删掉 `default`：`route-fam` 脱开，实例保留；再重载回来，它重新挂上并继续生效。
- 只重载 `dynamicRules`、但锚点写成不存在的标签：重载失败，原有规则族和实例都不变。
- 修改 `dynamicRules` 段（例如把 `keepTime` 改成 `20m`）再重载：实例全部清空，新的规则族可以重新触发。
- 去掉 `dynamicRules` 段再重载：两个规则族都被删除。
