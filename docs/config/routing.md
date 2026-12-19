# 路由

Acore 的路由模块按规则把每条入站连接交给指定的出站或负载均衡器，实现按需分流。

常见用法是分流国内外流量：用域名、IP、端口、协议等条件识别连接，再发往不同的出站。

有关路由功能的入门讲解：[路由 (routing) 功能简析](/document/level-1/routing-lv1-part1.md)。

## RoutingObject

`RoutingObject` 对应配置文件的 `routing` 项。

```json
{
  "routing": {
    "domainStrategy": "AsIs",
    "domainRecover": [
      "srcip-resolver",
      "sniffer",
      "fallback-resolver"
    ],
    "rules": [],
    "balancers": []
  }
}
```

> `domainStrategy`: "AsIs" | "IPIfNonMatch" | "IPOnDemand"

域名解析策略。取值不区分大小写，缺省或无法识别时按 `"AsIs"` 处理。

- `"AsIs"`：不做额外解析，只用目标地址里的域名、嗅探或域名恢复得到的域名匹配。默认值；
- `"IPIfNonMatch"`：一整轮匹配结束后没有命中任何规则、且连接有路由域名时，用内置 DNS 把域名解析成 IP，再完整匹配一轮；
- `"IPOnDemand"`：匹配过程中遇到 IP 条件时，立即把路由域名解析成 IP 参与匹配。

解析细节：

- 规则内部最后才求值 IP 条件，因此只有真正遇到 IP 条件时才会解析，以降低延迟。
- 连接本身已带有目标 IP 时（原始目标就是 IP，域名来自 `routeOnly` 嗅探或 `domainRecover`；或透明代理已给出目标 IP），IP 条件直接使用这些 IP，不会再解析路由域名。只有目标地址本身是域名时才会查询 DNS。
- 查询类型跟随客户端地址族：来源地址是 IPv4 时只查 A 记录，是 IPv6 时只查 AAAA 记录，其他情况两者都查；结果还受内置 DNS 的 `queryStrategy` 限制。
- 解析出多个 IP 时，规则会依次尝试全部 IP，任意一个符合即视为该 IP 条件命中。解析失败时 IP 条件不命中。
- 内置 DNS 自身发出的查询会跳过 `IPIfNonMatch` / `IPOnDemand` 的解析，避免回环。

无论解析与否，路由都不会改写真实的连接目标，请求仍发往原始目标。需要按路由域名重新解析并拨号时，使用规则的 `reLookup`。

> `domainRecover`: string[]

纯 IP 目标的域名恢复器调度顺序。第一个返回有效域名的恢复器获胜，后续恢复器不再执行。字段不存在时默认值为：

```json
["srcip-resolver", "sniffer", "fallback-resolver"]
```

- `"srcip-resolver"`：查询当前源 IP 对目标 IP 的最近有效 DNS 应答。同一个目标 IP 可按客户端关联到不同域名；
- `"sniffer"`：使用当前连接自身的 SNI、HTTP Host 等嗅探结果。全局 sniffer 关闭、对应协议未启用或没有域名结果时直接跳过；
- `"fallback-resolver"`：按目标 IP 使用所有客户端中最近的有效 DNS 应答，供没有自行查询 DNS 的客户端回退；
- `[]`：关闭纯 IP 目标的域名恢复。

名称不区分大小写。旧字符串仍兼容，并严格映射为：

- `"off"` → `[]`；
- `"SnifferFirst"` → `["sniffer", "srcip-resolver", "fallback-resolver"]`；
- `"IPReDisCover"` → `["srcip-resolver", "fallback-resolver", "sniffer"]`。

为兼容旧配置，显式空字符串 `""` 和 `null` 仍按 `off` 处理；新配置应使用 `[]`。

说明：
- 该字段只影响纯 IP 目标。
- 数组中不能包含未知名称或重复项，否则配置加载失败。
- DNS 关联来自内置 DNS 的成功应答，以及经 [DNS 出站](/config/outbounds/dns.md) 返回给客户端的 A / AAAA 应答（劫持或 `direct` 转发均可）；后者还按客户端源 IP 单独记录，供 `srcip-resolver` 使用。关联按应答时间更新并受 DNS TTL 与缓存容量（`dns.cacheSize`）限制；读取关联不会刷新其新鲜度。
- 恢复出的域名写入路由目标（RouteTarget），用于路由、防火墙与连接统计，不会改写真实连接目标地址。
- 若命中的路由规则启用了 `reLookup`，后续行为仍遵循 `reLookup` 逻辑。

当存在多个候选域名时，纯 IP 目标下的优先级完全由 `domainRecover` 数组顺序决定。

> `rules`: \[[RuleObject](#ruleobject)\]

对应一个数组，数组中每一项是一个规则。

对于每一个连接，路由将根据这些规则从上到下依次进行判断。当遇到第一个**带目标**且生效的规则时，即将这个连接转发至它所指定的 `destination`（可指向出站或负载均衡器）。

规则也可以**不带目标**，仅用于写入 `ruleTag`（规则标记），供后续 `requireRuleTag` 规则进行链式匹配。

求值顺序：

1. 先求值防火墙触发器激活的动态路由规则（[`firewall` 触发器的 `dynamicRule`](/config/firewall.md#connectiontrigger)），按激活顺序；
2. 再按配置顺序求值静态规则。[动态规则（dynamicRules）](/config/dynamicrules.md) 中 `target: "routing"` 的规则族按各自的 `position` 插在静态规则之间（默认在全部静态规则之前），走到时，当前连接有对应的实例就执行，否则跳过。实际顺序可以从 Metrics `GET /rules` 的 `ruleOrder` 查看。

核心会按 `inboundTag` 与 `network` 为规则建立候选索引，以减少大规则集的开销；索引不会改变上述顺序，也不缓存选路结果。

::: tip
当没有匹配到任何规则时，流量由默认出站（`outbounds` 中的第一个）发出。

规则指定的出站标识不存在时，连接会被直接关闭，不会改走默认出站（例如反向代理的 portal 尚未就绪时）。
:::

> `balancers`: \[ [BalancerObject](/config/balancer.md) \]

一个数组，数组中每一项是一个负载均衡器的配置。

当一个规则指向一个负载均衡器时，Acore 会通过此负载均衡器选出一个出站，然后由它转发流量；负载均衡器选不出出站时，连接走默认出站。详见 [负载均衡（Balancer）](/config/balancer.md)。

::: tip
出站与负载均衡器共享 `destination` 命名空间：两者的 tag 不能相同。加载或热更新路由时，负载均衡器 tag 与已有出站 tag 冲突会报错；新增出站时，其 tag 与已有负载均衡器冲突也会报错。

负载均衡器的 `selector` 与 `fallbackTag` 可以指向另一个负载均衡器（嵌套），启动和重载时会检测环路（如 `A -> B -> A`），存在环路则报错。
:::

### RuleObject

```json
{
  "domain": ["baidu.com", "qq.com", "geosite:cn"],
  "ip": ["0.0.0.0/8", "10.0.0.0/8", "fc00::/7", "fe80::/10", "geoip:cn"],
  "port": "53,443,1000-2000",
  "sourcePort": "53,443,1000-2000",
  "localPort": "53,443,1000-2000",
  "network": "tcp",
  "ttl": "1-64",
  "sourceIP": ["10.0.0.1"],
  "localIP": ["192.168.0.25"],
  "user": ["customer:alice"],
  "vlessRoute": "53,443,1000-2000",
  "inboundTag": ["tag-vmess"],
  "protocol": ["http", "tls", "quic", "bittorrent"],
  "alpn": ["h2"],
  "attrs": { ":method": "GET" },
  "process": ["curl"],
  "destination": "direct",
  "ruleTag": "+rule name",
  "requireRuleTag": ["mark-a", "!blocked"],
  "reLookup": false
}
```

::: danger
当多个属性同时指定时，这些属性需要**同时**满足，才可以使当前规则生效。
:::

规则至少要包含一个匹配条件（`requireRuleTag` 也算；使用 `vlessRoute` 快速目标数组的规则除外），只有 `destination` / `ruleTag` / `reLookup` 而没有任何条件的规则会使配置加载失败。需要兜底规则时，可写 `"network": "tcp,udp"` 等明显匹配全部流量的条件。

上游配置中的 `"type": "field"` 不是 Acore 的字段，写了会被忽略，可以省略。

> `domain`: \[string\]

一个数组，数组内每一项是一个域名的匹配。当某一项匹配目标域名时，此规则生效。目标域名取路由目标（嗅探、`domainRecover` 或 `routeOnly` 得到的域名），没有时取连接目标里的域名。有以下几种形式：

- 纯字符串：同下面的子串，但可以省略前面的 `"keyword:"` 开头。
- 正则表达式：由 `"regexp:"` 开始，余下部分是一个正则表达式。当此正则表达式匹配目标域名时，该规则生效。例如 "regexp:\\\\.goo.\*\\\\.com\$" 匹配 "www.google.com"、"fonts.googleapis.com"，但不匹配 "google.com"。
- 子域名 (推荐)：由 `"domain:"` 开始，余下部分是一个域名。当此域名是目标域名或其子域名时，该规则生效。例如 "domain:example.com" 匹配 "www.example.com" 与 "example.com"，但不匹配 "wexample.com"。
- 子串：由 `"keyword:"` 开始，余下部分是一个字符串。当此字符串匹配目标域名中任意部分，该规则生效。例如 "keyword:sina.com" 可以匹配 "sina.com"、"sina.com.cn" 和 "www.sina.com"，但不匹配 "sina.cn"。
- 完整匹配：由 `"full:"` 开始，余下部分是一个域名。当此域名完整匹配目标域名时，该规则生效。例如 "full:example.com" 匹配 "example.com" 但不匹配 "www.example.com"。
- 无点域名：由 `"dotless:"` 开头，余下部分是一个不能含有 `.` 的字符串。当域名不含 `.` 且此字符串匹配目标域名中任意部分，该规则生效。例如 "dotless:pc-" 可以匹配 "pc-alice"、"mypc-alice"，适用于内网 NetBIOS 域等。
- 预定义域名列表：由 `"geosite:"` 开头，余下部分是一个分类名，如 `geosite:google` 或者 `geosite:cn`。名称及域名列表参考 [预定义域名列表](#预定义域名列表)。
  - 属性筛选：`geosite:分类@属性`，例如 `geosite:google@cn`；`@a@b` 要求同一条记录同时具备两项属性。
  - 反选语法：`geosite:!cn` 表示“非 cn”。
  - `geosite:all` 匹配数据文件中任意分类的域名，`geosite:!all` 匹配不属于任何分类的非空域名；即使数据文件没有 `ALL` 分类也可使用。
- 从文件中加载域名：形如 `"ext:file:tag"`，必须以 `ext:`（小写）开头，后面跟文件名和分类名，文件存放在 [资源目录](/config/features/env.md#资源文件路径) 中，文件格式与 `geosite.dat` 相同，分类必须在文件中存在。`ext-domain:file:tag` 是等价写法。
  反选语法：`ext:file:!tag`。
- 空域名：单独一项 `"!"` 匹配“没有路由域名”的连接（纯 IP 目标且未恢复出域名）。与其他项同时出现时，没有域名的连接直接命中，有域名的连接按其他项匹配。

::: tip
`"ext:geosite.dat:cn"` 等价于 `"geosite:cn"`。
:::

::: tip
匹配前目标域名会被转为小写，`full:` 与 `domain:` 的写法也会转为小写；`regexp:`、`keyword:`（及纯字符串）与 `dotless:` 不做转换，请用小写书写。
:::

别名: `domains`

::: tip
反向域名规则（如 `geosite:!cn` 或 `ext:file:!tag`）会作为排除项，优先于正向匹配；如果仅配置反向规则，则表示“除这些域名以外全部匹配”。没有路由域名的连接不会命中 `geosite:` 类条件。
:::

> `ip`: \[string\]

一个数组，数组内每一项代表一个 IP 范围。当某一项匹配目标 IP 时，此规则生效。有以下几种形式：

- IP：形如 `"127.0.0.1"`。
- [CIDR](https://en.wikipedia.org/wiki/Classless_Inter-Domain_Routing)：形如 `"10.0.0.0/8"`，也可以用 `"0.0.0.0/0"` `"::/0"` 来指定所有 IPv4 或者 IPv6.
- 包含两端的 IP 范围：形如 `"192.168.69.100-192.168.69.200"`。两端必须属于同一地址族，IPv4 和 IPv6 均支持；前置 `!`（例如 `"!192.168.69.100-192.168.69.200"`）表示反选。该写法同样适用于 `source`、`sourceIP` 和 `localIP`。
- 预定义 IP 列表：发布包中附带 `geoip.dat`（来自 [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)）。使用方式形如 `"geoip:cn"`，必须以 `geoip:`（小写）开头，后面跟双字符国家代码或数据文件中的其他分类名，分类名不区分大小写，不存在的分类会使配置加载失败。
  - 特殊值：`"geoip:private"`，包含所有私有地址，如 `127.0.0.1`。
  - 反选 `!` 功能，`"geoip:!cn"` 表示非 geoip:cn 中的结果。多个反选项之间是 `AND` 关系，而正选项、正选项和所有的反选项之间是 `OR` 关系，例如 `ip: ["geoip:!cn", "geoip:!us", "geoip:telegram"]` 匹配非美国并且非中国的 IP，或者是 telegram 的 IP。
- 反选 IP/CIDR：`"!1.2.3.4"` 或 `"!10.0.0.0/8"` 表示排除该 IP/网段。同一列表里所有自写的反选 IP/CIDR/范围合为一组“不在其中”的条件，与正选项之间同样是 `OR` 关系；需要“某网段中排除一小段”时，请把排除的小段写成更靠前的规则。
- 从文件中加载 IP：形如 `"ext:file:tag"`，必须以 `ext:`（小写）开头，后面跟文件名和分类名，文件存放在 [资源目录](/config/features/env.md#资源文件路径) 中，文件格式与 `geoip.dat` 相同，分类必须在文件中存在。`ext-ip:file:tag` 是等价写法，支持 `ext:file:!tag` 反选。

::: tip
`"ext:geoip.dat:cn"` 等价于 `"geoip:cn"`。
:::

> `port`：number | string

目标端口范围，有三种形式：

- `"a-b"`：a 和 b 均为正整数，且小于 65536。这个范围是一个前后闭合区间，当目标端口落在此范围内时，此规则生效。
- `a`：a 为正整数，且小于 65536。当目标端口为 a 时，此规则生效。
- 以上两种形式的混合，以逗号 "," 分隔。形如：`"53,443,1000-2000"`。

> `sourcePort`：number | string

来源端口，有三种形式：

- `"a-b"`：a 和 b 均为正整数，且小于 65536。这个范围是一个前后闭合区间，当来源端口落在此范围内时，此规则生效。
- `a`：a 为正整数，且小于 65536。当来源端口为 a 时，此规则生效。
- 以上两种形式的混合，以逗号 "," 分隔。形如：`"53,443,1000-2000"`。

> `localPort`：number | string

本地入站的端口，格式和 `port`/`sourcePort` 一致，在入站监听一个端口范围时可能有用。

> `network`: "tcp" | "udp" | "icmp" | "tcp,udp,icmp"

可选值包含 `tcp`、`udp` 和 `icmp`，可用逗号组合，也可写成字符串数组；当连接方式是指定类型时规则生效。

一个仅包含 `"network": "tcp,udp,icmp"` 条件的路由可用于 catch all 匹配当前支持的网络类型。

当然其他很明显能匹配任何流量的写法比如指定 1-65535 的 port 或者 0.0.0.0/0 + ::/0 的 ip 也有类似作用

> `tcp-first-length`: number | string

例如 `"tcp-first-length": "96-607"`，按内置 TC 入站首次观测到的可解析 TCP 数据段载荷长度匹配。
支持 1–65535 的整数、闭区间和逗号分隔并集；`null`、空串、零、反向区间和超范围值会被拒绝。
只匹配 TCP：省略 `network` 时也只匹配 TCP，显式配置其他网络会报错。

**仅限 eBPF 模式**：需升级内置 TC owner，
并使用普通 TCP、无外层传输加密的 `dokodemo-door` 入站及 `sockopt.tproxy: "ebpf"`。
未知、旧 owner、多段聚合或不受支持路径不命中；不会用 `Read()` 长度替代。
采集在选路之前，必要时最多等待首段 200 ms，随后按原有规则顺序选出口。
这只是长度分组，不是 BT/MSE 协议识别；正常 Telegram 等业务也可能落入相同范围。
只热更新规则不能让旧 eBPF owner 开始采集。该条件与 [防火墙](/config/firewall.md) 共用，
完整定义见设计文档 `docs/design/TCP_FIRST_LENGTH.md`。

> `ttl`: number | string

匹配入站首包观察到的 IPv4 TTL 或 IPv6 Hop Limit。支持单值、范围和逗号组合，例如 `64`、`"1-32"`、`"1,32,64-128"`；所有值必须在 1 到 255 之间。`hopLimit` 是等价别名，但同一规则不能同时配置两个字段。该条件同样适用于 firewall、trigger 的 `dynamicRule`，以及 [dynamicRules](/config/dynamicrules.md) 的 `trigger` 和 `rule`。存在 TTL 规则时会自动启用 UDP/ICMP 入站 TTL 接收，但不会自动启用出站 TTL 继承；若显式配置顶层 [`packetTTL.enabled: false`](/config/packetttl.md)，启动时会拒绝 TTL 规则。TCP TTL 仅在入站/eBPF 数据路径能提供该元数据时可匹配。无法获得 TTL 元数据时该条件不会匹配。

> `sourceIP`: \[string\]

一个数组，数组内每一项代表一个 IP 范围，形式有 IP、CIDR、IP 范围、GeoIP 和从文件中加载 IP。当某一项匹配来源 IP 时，此规则生效。

别名: `source`（同时配置时以 `sourceIP` 为准）

> `localIP`: \[string\]

格式同其他 IP, 用以指定本地入站使用的 IP(使用 0.0.0.0 监听全部IP时不同的实际进入 IP 将产生不同的 localIP).

对 UDP 无效(UDP 面向报文的原因无法跟踪), 总是看到 listen 的 IP；配置该条件时启动日志会给出提示。

> `user`: \[string\]

一个数组，数组内每一项是一个用户标识。当某一项与来源用户完全一致（区分大小写）时，此规则生效。

用户标识是入站用户的 `userTag`（`email` 是它的兼容别名）。VLESS、VMess、Trojan、Shadowsocks 的 `clients`，SOCKS / HTTP 的 `accounts`，以及 WireGuard 的 `peers` 都可以设置 `userTag`；未设置时 Acore 会在知道入站 tag 后生成稳定的默认标识（如 `<inboundTag>:client:<指纹>`），不暴露密码或 UUID。未认证的 SOCKS / HTTP 请求没有用户标识。详见设计文档 `docs/design/USER_ROUTING.md`。

以 `regexp:` 开头的项按正则表达式匹配（同样需要把 `\` 写成 `\\`，见 domain 部分的解释），语法错误的正则项会被忽略。

> `vlessRoute`: number | string | \[string\]

VLESS 入站会允许配置的 UUID 第七和第八个字节被客户端修改为任何字节，服务端路由会将其作为 vlessRoute 数据，允许用户不更改任何外部字段的情况下根据需求自定义部分服务端路由。

```
--------------↓↓↓↓------------------
xxxxxxxx-xxxx-0000-xxxx-xxxxxxxxxxxx
```

配置中使用的是大端序编码为uint16后的数据(听不懂的话，把这四位当成一个十六进制数并化为十进制) 如 `0001→1` `000e→14` `38b2→14514`. 这么做的原因是这里的写法同 `port`, 可以像指定 port 一样自由指定许多段进行路由。

vlessRoute 的另一个来源：Hysteria 入站在用户 `auth` 是 UUID 格式时，同样取其第七、八字节。

**快速目标数组**：`vlessRoute` 也可以写成 `"端口表:出站标识"` 字符串数组，按 vlessRoute 值直接选出站：

```json
{
  "inboundTag": ["vless-in"],
  "ruleTag": "vless-fast",
  "vlessRoute": [
    "53:direct",
    "443,1000-2000:proxy"
  ]
}
```

- 每项冒号前的端口表语法同 `port`（单值、逗号、区间），冒号后是出站标识；
- 当前 vlessRoute 值落在某一项的端口表内时，直接使用该项的出站；
- 没有任何一项命中时，这条规则本身不选择出站，只记录 `ruleTag`，后续规则继续匹配（可用 `requireRuleTag` 承接）；
- 数组模式下不能再设置 `destination` / `outboundTag` / `balancerTag`；数组中的目标按出站标识解析，不支持负载均衡器；
- 数组模式只影响选路；需要改写发往下一跳的 VLESS UUID 字节时，用 `destination` 对象形式的 `vlessRoute`。

> `inboundTag`: \[string\]

一个数组，数组内每一项是一个标识。当某一项匹配入站协议的标识时，此规则生效。内置 DNS 发出的查询使用 `dns.tag`，反向代理 bridge 发出的连接使用 bridge 的 `tag`，同样可以在这里匹配。

> `protocol`: \[string\]

<a id="protocol-string"></a>

一个数组，数组内每一项表示一种协议。当某一个协议匹配当前连接的协议类型时，此规则生效。

协议类型通常来自流量探测（sniffing）。协议识别由顶层 `sniffer` 统一控制；路由规则只消费结果，不会启动或重新开启被禁用的嗅探器。

支持的协议值、启用条件以及各协议的嗅探过程与代码执行逻辑，见 [流量探测（Sniffing）](/config/sniffing.md)。

启用[自定义协议识别](/config/protocol-definitions.md)后，可在这里使用定义的 `protocol` 名称；定义本身只描述识别特征，不创建路由动作。与内置名称一样，匹配使用下述前缀规则。已有 `sniffer.protocols` 白名单时还需加入 `custom` 分组。

额外语法：

- 匹配采用前缀策略（区分大小写），例如 `http` 会匹配 `http1` / `http2`，`postgres` 会匹配 `postgres+ssl`；
- `alpn` / `alpn:xxx` / `alpn=xxx`：基于嗅探写入的 `attrs["alpn"]`。
- `alpn`：只要连接提取到任意 ALPN 即命中；
- `alpn:xxx` / `alpn=xxx`：前缀匹配（不区分大小写），例如 `alpn:h2`、`alpn:apns-security-v3`；
- `ech:present`（旧写法 `ech`）：匹配 `attrs["ech"] == "present"`。ECH 嗅探目前已停用，嗅探器不再写入该属性，因此正向条件不会因嗅探结果命中，`!ech:present` 也不能证明没有 ECH；
- `!` 反匹配：支持 `!http`、`!alpn:h2` 等写法。匹配语义为：
  - 同时含正向与反向项时：至少命中一个正向项，且不能命中任一反向项；
  - 仅含反向项时：只要不命中反向项即命中。

`ech:present` 保留在规则语法中，只为旧配置能继续加载；它与防火墙共用匹配器，不是全局 sniffer 协议名。
停用原因与兼容说明见 [ECH 扩展证据](/config/sniffing.md#ech)。

<a id="protocol-unknown"></a>

#### `unknown`：匹配当前协议为空

`"protocol": ["unknown"]` 是规则匹配器的保留值，精确表示本次规则判定时
`routing.Context.GetProtocol()` 返回空字符串。`"protocol": ["!unknown"]`
表示协议字段非空。该关键字必须写为小写 `unknown`，不是普通协议名前缀；
不会匹配字面量 `unknown`、`unknown-wire` 等非空协议值。

| 配置 | 匹配条件 |
| --- | --- |
| `["unknown"]` | 协议为空 |
| `["!unknown"]` | 协议非空 |
| `["unknown", "bittorrent"]` | 协议为空，或者已识别为 BitTorrent |
| `["!unknown", "!tls", "!http"]` | 协议非空，且不是 TLS / HTTP |
| `["unknown", "!unknown"]` | 永不命中，反向排除优先 |

- 正常分发在全局嗅探完成或跳过、域名恢复之后进行路由匹配。不为 `unknown`
  延长采样、读取额外数据或等待双向流量，也不因此对已建立连接重新分流。
- 嗅探关闭、协议未启用、超时、载荷不足或未命中都可能留下空协议。
  `unknown` **不保证所有识别器已充分检查，也不表示恶意流量**。
- 连接管理将空协议展示为 `unknown`，不会写回底层协议字段；入站名称独立展示。
  非空的 `flow:*` 仍是非空协议，不归入 `unknown`。混合分组显示 `mixed`，应查看单条连接。
- 域名、ALPN / JA4 属性、入站类型与空协议独立。DNS 关联出域名并不代表已识别协议；
  如需同时限定无域名，另加 `"domain": ["!"]`。
- `fakedns` 等已写入的非空分类不属于 `unknown`。面板的 `dokodemo-door`
  是入站类型回退显示，不能用来替代空协议条件。
- 这是 routing / firewall 共用的规则条件，不是 sniffer 或 `flow:` 检测器；
  不能放入 `sniffer.protocols` / `sniffer.excludeProtocols`。内部协议仍保持空字符串，
  不会被改写成 `unknown`，以保留现有 flow 检测的准入逻辑。
- 适用于 TCP、UDP 和普通 TProxy，不要求 eBPF。匹配不增加连接状态、计时器、锁或协程；
  只有规则包含 `alpn` 条件时才读取属性表。

把 `["!tls", "!http"]` 改为 `["unknown"]` 会缩小范围：已识别的 SSH、MMTLS、
BitTorrent 等不再由该条件命中。需要拦截明确 BT 时，保留 BT 规则或使用上表的并集写法。

完整 ALPN 示例与说明见 [流量探测（Sniffing）/ ALPN 匹配](/config/sniffing.md#sniffing-alpn-section)。

示例（匹配“非 h2 ALPN”）：

```json
{
  "routing": {
    "rules": [
      {
        "protocol": ["!alpn:h2"],
        "destination": "non-h2-upstream"
      }
    ]
  }
}
```

> `alpn`: \[string\]

ALPN 条件的简写。每一项会自动补上 `alpn:` 前缀（已写成 `alpn`、`alpn:xxx`、`alpn=xxx` 的保持原样），支持 `!` 反选，然后**并入本规则的 `protocol` 列表**。例如 `"alpn": ["h2", "!h3"]` 等价于在 `protocol` 里追加 `"alpn:h2", "!alpn:h3"`。

由于并入同一个列表，`alpn` 中的正向项与 `protocol` 中的正向项是 `OR` 关系，反向项仍会否决整条协议条件。需要“TLS 且 ALPN 为 h2”时，用 `protocol: ["tls"]` 加 `attrs: {"alpn": "^h2$"}`。空项或只有 `!` 的项会使配置加载失败。

> `attrs`: object

<a id="routing-attrs-field"></a>

一个 json object，键名字和值皆为字符串，用于匹配连接的属性表。属性表中包含所有指定的键、并且每个键的值都匹配对应的正则表达式时，命中此规则。键大小写不敏感；值是正则表达式（RE2 语法），按“包含匹配”求值，需要精确匹配时写成 `^...$`。值必须是合法的正则表达式。

`attrs` 是路由规则本身的匹配条件（配置在 `routing.rules.attrs`）；属性值由入站、嗅探与 dispatcher 在运行时写入：

- HTTP 请求头（键为小写头名）与伪头部 `:method`、`:path`：HTTP 入站的非 CONNECT 请求直接提供；其他入站需要全局 sniffer 启用 `http` 并识别出 HTTP/1.x 请求（HTTP/2 不提供请求头）；
- `alpn`：TLS / DoT / QUIC / HTTP 嗅探结果中的 ALPN；
- `tls_sni`（`1`：ClientHello 包含 SNI；`0`：无 SNI）与 `tls_version`（如 `1.2` / `1.3`）：TLS 嗅探写入，可用于细分 TLS 版本路由；
- `ja4`：TLS / QUIC ClientHello 的 JA4 指纹，在全局 `sniffer.attributes` 选中 `ja4` 时计算（缺省即选中），与规则是否引用无关；
- `ja4_tag`：JA4 指纹在 `ja4.db` 中的标签（规则引用的标签优先，其次自动选择）。

#### `attrs.ja4` 匹配语义（当前实现）

`routing.rules.attrs.ja4` 现在统一按以下规则解析：

1. 如果值是标准 JA4 指纹（形如 `t13d1516h2_8daaf6152771_e5627efa2ab1`），按**指纹精确匹配**（不区分大小写）。
2. 如果值不是指纹，则按**标签匹配**处理，默认从资源目录的 `ja4.db` 查询该标签对应的指纹集合（哈希匹配，不走大范围正则扫描）。
3. 如果值已经是内部编码引用（`acore.internal.ja4db...`），则按编码内容直接匹配（高级用法）。

说明：

- 标签匹配大小写不敏感（内部会归一化为小写）。
- 旧写法 `ja4:tag` / `ext-ja4:file:tag` 不再解析，整串会被当作标签名查找；直接写标签本身即可。
- 例如写 `"ja4": "threat:malware"`，即表示“匹配 `ja4.db` 中 `threat:malware` 标签下的全部指纹”。
- 空字符串 `""` 匹配任何带有 JA4 指纹的连接。
- `ja4.db` 不在发布包中，需要自行提供预先编译好的二进制 JA4 数据库：放进资源目录，或通过 [`subscription.database`](/config/subscription.md#ja4-subscription-compile-flow) 的 `ja4` 类型下载。订阅只校验并原样写入二进制文件，不会把 JSON 或文本编译成 `ja4.db`（`sourceType: "json"` 会报错，见 `common/ja4db` 的 `PrepareForSubscription`）。规则引用的标签在 `ja4.db` 中不存在或文件缺失时，配置加载失败。

示例：

```json
{
  "attrs": {
    "ja4": "t13d1516h2_8daaf6152771_e5627efa2ab1"
  },
  "destination": "direct"
}
```

```json
{
  "attrs": {
    "ja4": "threat:malware"
  },
  "destination": "block"
}
```

```json
{
  "attrs": {
    "ja4": "ua:family:chromium-597"
  },
  "destination": "proxy"
}
```

`routing.rules.attrs` 的完整来源说明与示例（含 TLS/JA4）见 [流量探测（Sniffing）/ attrs：路由可读](/config/sniffing.md#sniffing-attrs-section) 页面，建议配合阅读。

> `process`: \[string\]

如果连接来自本机，匹配其进程。如果不来自本机则直接视作匹配失败。仅支持 TCP / UDP 连接。

目前只在 Android 上可用：需要由嵌入 Acore 的应用注册进程查询回调，此时进程名是所属应用的 UID（十进制字符串）。其他平台（包括 Linux 和 Windows）查不到连接所属的进程，该条件总是匹配失败，并在日志中记录 `unable to find local process`。

该选项为一个数组，数组内每一项有三种匹配模式。

1. 不包含斜杠，匹配进程名字。
2. 包含斜杠，不以斜杠结尾，匹配绝对路径。
3. 包含斜杠，以斜杠结尾，匹配文件夹，该文件夹下的进程都视为命中。

注：

- 所有选项均大小写敏感。
- 路径统一使用普通斜杠 `/`。
- 使用进程名匹配时核心会自动删去 `.exe` 后缀，使用绝对路径时不会。

特殊语法糖

- `self/` 用于匹配当前 Acore 进程自身（按 PID），对于避免回环路由非常有用。

> `destination`: string | object

路由目标，指向一个出站或负载均衡器的标识。核心先按负载均衡器查找，找不到再作为出站标识。

两种写法：

- 字符串：`"destination": "proxy"`；
- 对象：`"destination": { "tag": "proxy", "vlessRoute": "0xffff" }`。
  - `tag`：必填，出站或负载均衡器标识；
  - `vlessRoute`：可选，0–65535。最终选中的出站是 VLESS 时，发送请求前把该值以大端序写入 UUID 的第七、八字节，供下一跳按 `vlessRoute` 分流；最终出站不是 VLESS 时无效。可写成数字或字符串，字符串可用 `0x` 前缀的十六进制（JSON 中十六进制必须加引号）。字符串按前缀识别进制：`0x` 十六进制、`0o` 或前导 `0` 八进制、`0b` 二进制，其余为十进制，因此照抄 UUID 里的四位十六进制时要加 `0x`（`"0010"` 是八进制 8，`"0x0010"` 才是 16）。

省略 `vlessRoute` 时，对象写法与字符串写法等价。

兼容字段：`outboundTag` / `balancerTag` 仍可用，解析顺序为 `destination` → `outboundTag` → `balancerTag`。同一规则里同时填写且取值不同会使配置加载失败；`balancerTag` 指向不存在的负载均衡器时也会报错。

如果三者均未设置（且没有使用 `vlessRoute` 快速目标数组），则必须填写 `ruleTag`（用于规则链标记）。

> `ruleTag`: string

可选，用于标识这条规则的名字，并可在规则链中被 `requireRuleTag` 依赖。

如果设置，则命中带目标的规则时会在 Info 等级输出 `Hit route rule: [ruleTag] ...`，用于调试路由具体命中了哪条规则；连接管理中也会显示命中的 `ruleTag`。

规则标记语法：

- `ruleTag` 以 `+` 开头时，会在匹配后**标记**路由链，后续仅处理包含 `requireRuleTag` 的规则；记录和引用时使用去掉 `+` 的名字；
- `ruleTag` 不允许以 `!` 开头（`!` 用于 `requireRuleTag` 的排除语义），否则配置加载失败。
- 启动配置中多条规则可以使用同一个 `ruleTag`（它们共享同一个标记）；但通过 API（`acore api adrules`）添加或替换规则，以及经 [metrics](/config/metrics.md) 的 `/core/hotreload` 热重载路由时，`ruleTag` 不能与已有或同批规则重复，重复会被拒绝。需要热重载的配置请保持 `ruleTag` 唯一。`acore api rmrules <ruleTag>` 按 `ruleTag` 删除规则。

> `requireRuleTag`: \[string\]

依赖先前规则命中的 `ruleTag`，支持排除语义：

- `["tagA"]`：需要命中过 tagA
- `["tagA", "tagB"]`：任意一个命中即可
- `["!tagB"]`：要求未命中过 tagB
- 混合使用：`["tagA", "!tagB"]`

> `reLookup`: bool

为 `true` 且命中本规则时，如果路由目标（RouteTarget）是域名，就把出站的真实目标改成这个域名，由出站在拨号前重新解析（出站未设置 `domainStrategy` 时按 `UseIP` 解析）。常用于 `routeOnly` 或 `domainRecover` 得到域名、但希望按域名的最新解析结果连接的场景。

路由目标不是域名时无效。

### 负载均衡

负载均衡配置详见 [负载均衡（Balancer）](/config/balancer.md)。

### 规则链示例（ruleTag / requireRuleTag）

```json
{
  "routing": {
    "rules": [
      {
        "domain": ["geosite:google"],
        "ruleTag": "mark-google"
      },
      {
        "domain": ["geosite:openai"],
        "ruleTag": "+mark-openai"
      },
      {
        "requireRuleTag": ["mark-openai", "!blocked"],
        "destination": "direct",
        "ruleTag": "final"
      },
      {
        "requireRuleTag": ["!final"],
        "destination": "proxy"
      }
    ]
  }
}
```

说明：

- 无 `destination` 的规则仅用于标记 `ruleTag`；
- `+ruleTag` 命中后仅继续评估带 `requireRuleTag` 的规则；
- `requireRuleTag` 支持 `!tag` 反向条件。

### 预定义域名列表

发布包中附带 `geosite.dat`（来自 [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)，基于 [v2fly/domain-list-community](https://github.com/v2fly/domain-list-community)），放在资源目录中。这个文件包含了一些常见的域名，使用方式：`geosite:分类名`，如 `geosite:google` 表示对文件内符合 `google` 内包含的域名，进行路由筛选或 DNS 筛选。

常见的域名有：

- `category-ads`：包含了常见的广告域名。
- `category-ads-all`：包含了常见的广告域名，以及广告提供商的域名。
- `cn`：相当于 `geolocation-cn` 和 `tld-cn` 的合集。
- `apple`：包含了 Apple 旗下绝大部分域名。
- `google`：包含了 Google 旗下绝大部分域名。
- `microsoft`：包含了 Microsoft 旗下绝大部分域名。
- `facebook`：包含了 Facebook 旗下绝大部分域名。
- `twitter`：包含了 Twitter 旗下绝大部分域名。
- `telegram`：包含了 Telegram 旗下绝大部分域名。
- `geolocation-cn`：包含了常见的大陆站点域名。
- `geolocation-!cn`：包含了常见的非大陆站点域名。
- `tld-cn`：包含了 CNNIC 管理的用于中国大陆的顶级域名，如以 `.cn`、`.中国` 结尾的域名。
- `tld-!cn`：包含了非中国大陆使用的顶级域名，如以 `.tw`（台湾）、`.jp`（日本）、`.sg`（新加坡）、`.us`（美国）`.ca`（加拿大）等结尾的域名。

除数据文件中的分类外，Acore 还提供虚拟分类 `all`（见上文 `domain` 一节）。

GeoSite 在配置阶段构建共享索引，每条有域名的流量只分类一次，路由、防火墙、DNS 与连接统计复用同一份分类结果。替换数据文件后需要重新加载配置或重启。实现细节见设计文档 `docs/design/GEOSITE_CLASSIFICATION.md` 与 `docs/design/GEOIP_CLASSIFICATION.md`。

你也可以在这里查看完整的域名列表 [Domain list community](https://github.com/v2fly/domain-list-community)。
