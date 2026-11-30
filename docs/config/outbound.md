# 出站代理（Mux、XUDP）

出站连接用于发送数据，可用的协议请见 [出站协议](./outbounds/)。

## OutboundObject

`OutboundObject` 对应配置文件中 `outbounds` 项的一个子元素。

::: tip
列表中的第一个元素作为主 outbound。当路由匹配不存在或没有匹配成功时，流量由主 outbound 发出。
:::

```json
{
  "outbounds": [
    {
      "sendThrough": "0.0.0.0",
      "protocol": "协议名称",
      "settings": {},
      "tag": "标识",
      "streamSettings": {},
      "mux": {},
      "targetStrategy": "AsIs",
      "tcpConcurrent": true,
      "tcpConcurrentTimeout": 250
    }
  ]
}
```

> `sendThrough`: address | \[ [SendThroughItem](#sendthroughitem) \]

用于发送数据的 IP 地址，当主机有多个 IP 地址时有效，默认值为 `"0.0.0.0"`。

允许在其中填入 CIDR 块（如 `114:514:1919:810::/64`），Acore 将会使用地址块中随机的 IP 地址对外发起连接。
需要正确配置网络接入方式、路由表以及内核参数，以允许 Acore bind 至地址块内的任意 IP。

支持哈希稳定映射语法：

- `hash:IP/前缀`（例如 `hash:114.5.14.0/24`、`hash:2001:db8::/64`）：按目标地址（domain/IP）进行稳定映射，同一个目标会命中同一个出站源 IP。
- `src-hash:IP/前缀`：哈希键同时包含目标地址和入站来源 IP，同一来源访问同一目标时命中同一个出站源 IP。

`hash:` / `src-hash:` 必须与 CIDR 一起使用，且仅适用于 IP 地址，不支持 `origin` / `srcip`。

对于使用 ndp 接入的网络，不建议设置小于 /120 的子网，否则可能会造成 NDP flood 导致路由器邻居缓存被占满等一系列问题。

特殊值 `origin` 若使用该值，将使用本机被连接的 IP 发出请求。

例如机器上存在一整段 IPv4 `11.4.5.0/24` 且监听 0.0.0.0（网卡上的全部 IPv4 与 IPv6），若客户端通过 `11.4.5.14` 连接到本机，那么出站也会通过 `11.4.5.14` 发送对外请求；如果使用 `11.4.5.10` 连接到本机，那么出站就会通过 `11.4.5.10` 发送请求。同样适用于机器上有整段/复数个 IPv6 的情况。

和入站介绍的一样，因为 UDP 的无连接特性，Acore 无从得知这个请求进入核心的原目标 IP（举个例子，在同一个 QUIC 连接里它甚至可能变动），所以这个功能对 UDP 无法生效。

可选特殊值：

- `origin`：使用入站连接的本地 IP 作为出站源地址。
- `srcip`：使用入站连接的来源 IP 作为出站源地址（需配合透明代理/防火墙设置）。
- `interface-prefix`：从 `streamSettings.sockopt.interface` 的全局地址读取当前前缀，并在前缀内随机选择源地址。IPv4/IPv6 侧均可使用；不能与 CIDR/hash 组合。

`interface` 与 `interface-prefix-pd` 只能用于 `sendThrough6`，写在 `sendThrough` 中会报错。

::: warning
设置了 `streamSettings.sockopt.dialerProxy` 时，本出站的 `sendThrough` / `sendThrough6` 不生效，源地址由 `dialerProxy` 指向的出站决定。
:::

#### SendThroughItem

`sendThrough` 也可以写成数组，用一份出站模板展开出多个只有源地址不同的出站：

```json
{
  "tag": "egress",
  "protocol": "freedom",
  "sendThrough": [
    { "tag": "egress-a", "v4": "192.0.2.10", "v6": "2001:db8::10" },
    { "tag": "egress-b", "v4": "192.0.2.11" }
  ]
}
```

- `tag`：必填，展开后这一项出站的标识。
- `v4`：这一项的 `sendThrough`，写法同上。
- `v6`：这一项的 `sendThrough6`；填写 `v6` 时必须同时填写 `v4`。

展开在加载配置时进行：每一项复制一份当前出站（`protocol`、`settings`、`streamSettings` 等保持不变），换上自己的 `tag` 和源地址。外层 `tag` 非空且与第一项不同时，会额外保留一个使用外层 `tag`、设置与第一项相同的出站，供原有规则继续引用。数组不能为空，也不能与 `sendThrough6` 同时使用（请写在各项的 `v6` 中）。`acore run -dump` 输出的是展开后的结果。

> `sendThrough6`: address

为双栈场景提供的 IPv6 出站源地址设置（与 `sendThrough` 配合使用）。

- 接受 IPv6 地址、`srcip`、`interface`、`interface-prefix` 或 `interface-prefix-pd`（不支持 `origin`）。
- 当设置 `sendThrough6` 时，必须同时设置 `sendThrough`，且 `sendThrough` 必须为 IPv4 或特殊值（`origin` / `srcip` / `interface-prefix`）。
- 支持 IPv6 CIDR，如 `2001:db8::/64`。
- 支持哈希稳定映射 CIDR，如 `hash:2001:db8::/64`（同目标稳定命中同一源 IP）、`src-hash:2001:db8::/64`。
- `interface`：不绑定固定 IPv6 源地址，由 `streamSettings.sockopt.interface` 指定的接口选择当前有效地址。该模式必须配置 `sockopt.interface`，适合 DHCPv6/StarLink 等前缀会变化，或委派前缀不能直接作为 WAN 源地址的链路；不支持 CIDR/哈希组合。
- `interface-prefix`：读取指定接口上当前全局 IPv6 地址的前缀，并在其中随机选择源地址。
- `interface-prefix-pd`：Linux 专用的 IPv6 模式，从指定接口的 source-specific 路由自动发现 DHCPv6-PD；存在多个候选时优先选择最宽的委派前缀，并在整个 PD 中随机选择源地址。例如接口路由为 `from 2406:2d40:308d:1b00::/56` 时，随机范围就是完整 `/56`。

三个 `interface*` 模式都要求 `streamSettings.sockopt.interface`，缺少时配置报错。两个随机前缀模式在配置构建时自动启用 outbound TProxy socket，并补充 `0x8000` outbound socket role（保留已有非角色 mark 位）；发现结果缓存 30 秒，前缀临时刷新失败时继续使用上一次有效值，不会回退到错误的默认源地址。已有 mark 若占用 front/冲突角色会直接拒绝配置。透明回包路径仍须由当前系统的 TProxy/eBPF 路由闭环提供。

当 `sendThrough` 与 `sendThrough6` 同时存在时，核心会依据目标地址族选择使用 IPv4 或 IPv6 出站源地址；目标仍是域名时，按 `targetStrategy`（未设置时参考 `sockopt.domainStrategy`）的地址族偏好选择。

::: tip 透明代理内网同端口传递
当入站处于透明代理模式且出站为 `freedom` 时，可以在出站的 `streamSettings.sockopt` 中启用 `sourcePortSync`，优先把出站源端口绑定为入站来源端口。源 IP 仍由 `sendThrough` 决定，因此同时支持 `srcip` 地址保留和不同源 IP 的端口保留 NAT。Linux 对已确定源 IP 的 TCP 会在 bind 成功、发送 SYN 之前发布内核实际本地端点，因此即使未启用 `sourcePortSync`，连接处于 SYN-SENT 时 API 的 `Acore src` 也可见；连接成功后再以 connected socket 的值覆盖。TCP 遇到本地端口占用类错误时，连接会保留源 IP 并回退到随机源端口，避免复用旧 TCP 四元组；其他绑定错误仍会返回。若后续 SNAT 规则会改写端口，仍需在防火墙侧保证端口保留。相同五元组的透明前后腿必须由 conntrack zone 隔离。
:::

> `protocol`: "blackhole" | "block" | "dns" | "freedom" | "direct" | "http" | "loopback" | "shadowsocks" | "socks" | "trojan" | "vless" | "vmess" | "wireguard" | "hysteria"

连接协议名称，可选的协议列表见左侧 [出站协议](./outbounds/)。

::: tip
`direct` 是 `freedom` 的别名；`block` 是 `blackhole` 的别名；`hysteria2`、`hy2` 是 `hysteria` 的别名。
:::

> `settings`: OutboundConfigurationObject

具体的配置内容，视协议不同而不同。详见每个协议中的 `OutboundConfigurationObject`。

> `tag`: string

此出站连接的标识，用于在其它的配置中定位此连接。

::: danger
当其不为空时，其值必须在所有出站的 `tag` 中 **唯一**。出站与[负载均衡](./balancer.md)共用同一个标识命名空间，出站 `tag` 与负载均衡 `tag` 重名时启动失败。
:::

> `subscription`: string

订阅管理标记，值为订阅名（`subscription.outbound.name`）。带有该标记的出站由对应订阅接管：下一次订阅拉取并应用时，会先移除同名订阅管理的 outbounds，再合并本次结果（订阅中的删除/新增/更新均可生效）。订阅生成的出站会自动写入 `managed`；也可以手动设置该字段，使该 outbound 受某个订阅名管理。详见 [订阅](./subscription.md)。

> `managed`: string | { "subscription": string, "rewrite": {} }

订阅管理标记的另一种写法。写成字符串时与 `subscription` 等价；写成对象时：

- `subscription`：订阅名。
- `rewrite`：一个 JSON 对象，订阅每次重新生成同 `tag` 的出站时合并进去（例如改写 `mux`、`streamSettings.sockopt`）。对象逐层合并，数组和其他值整体替换；`tag` 不能被改写，值为 `null` 的键会被忽略。

`subscription` 与 `managed` 同时存在时以 `subscription` 为准。

> `streamSettings`: [StreamSettingsObject](./transport.md#streamsettingsobject)

底层传输方式（transport）是当前 Acore 节点和其它节点对接的方式。

> `proxySettings`: [ProxySettingsObject](#proxysettingsobject)

保留字段，Acore 不使用。链式转发请用 [sockopt.dialerProxy](./transport.md#sockoptobject)。

> `mux`: [MuxObject](#muxobject)

Mux 相关的具体配置。

> `targetStrategy`: "AsIs" | "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4" | "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

如果此出站尝试发送一个域名请求，控制其是否被解析/如何解析为 IP 并发送。取值不区分大小写，未知取值会使配置加载失败。

默认值为 `AsIs` 即保持原样发送到远端服务器。所有参数含义均约等于 [sockopt](./transport.md#sockoptobject) 中的 `domainStrategy`。

Acore 另外接受以下等价写法（Freedom 的 `domainStrategy` 同样接受）：

| 写法 | 等价于 |
| --- | --- |
| `resolve` | `UseIP` |
| `resolve-prefer4` | `UseIPv4v6` |
| `resolve-prefer6` | `UseIPv6v4` |
| `resolve-only4` | `UseIPv4` |
| `resolve-only6` | `UseIPv6` |
| `resolve-strict` | `ForceIP` |
| `resolve-prefer4-strict` | `ForceIPv4v6` |
| `resolve-prefer6-strict` | `ForceIPv6v4` |
| `resolve-only4-strict` | `ForceIPv4` |
| `resolve-only6-strict` | `ForceIPv6` |

::: tip
这里控制的是**被代理的请求**，如果出站代理服务器的地址是域名，并需要为这个域名本身选择解析策略，则应配置 [sockopt](./transport.md#sockoptobject) 中的 `domainStrategy`。
:::

> `tcpConcurrent`: true | false

是否启用 TCP 并发拨号（类似 Happy Eyeballs）。当目标为域名且解析出多个 IP 时，会并发尝试连接并以最快成功者为准。

默认开启（不填即为 `true`）。仅作用于 TCP。

当 `targetStrategy` 使用 `UseIPv6v4` / `UseIPv4v6`（或对应 `Force` 版本）时，会先并发尝试首选地址族，未在超时内成功则进入回退族。

::: tip
Acore 没有上游 Xray-core 的 `sockopt.happyEyeballs`（写了会被静默忽略），请使用 `tcpConcurrent` / `tcpConcurrentTimeout`。
:::

> `tcpConcurrentTimeout`: number

并发拨号“抢跑”超时（毫秒）。默认 `250`（不填或 ≤0 时使用该值）。每一轮（首选/回退）均使用该超时。

### ProxySettingsObject

```json
{
  "transportLayer": false
}
```

上游的 `proxySettings.tag`（把本出站的数据交给另一个出站发出）在 Acore 中已移除：`tag` 会被当作未知字段忽略，`transportLayer` 可以解析但不产生效果，配置不会报错，但也不会转发。

请改用 [SockOpt.dialerProxy](./transport.md#sockoptobject)：它经过底层传输方式（REALITY/XHTTP/gRPC...），并且可以指向负载均衡。

### MuxObject

Mux 功能是在一条 TCP 连接上分发多个 TCP 连接的数据。实现细节详见 [Mux.Cool](../development/protocols/muxcool.md)。Mux 是为了减少 TCP 的握手延迟而设计，而非提高连接的吞吐量。使用 Mux 看视频、下载或者测速通常都有反效果。Mux 只需要在客户端启用，服务器端自动适配。Mux 的第二个用途是分发多个 UDP 连接，即 XUDP。

`MuxObject` 对应 `OutboundObject` 中的 `mux` 项。

```json
{
  "enabled": true,
  "concurrency": 8,
  "xudpConcurrency": 16,
  "xudpProxyUDP443": "reject"
}
```

> `enabled`: true | false

是否启用 Mux 转发请求，默认值 `false`。

> `concurrency`: number

最大并发连接数。最小值 `1`，最大值 `128`。省略或者填 `0` 时都等于 `8`，大于 `128` 的值都将视为 128，因为当一个连接达到最大复用次数 128 后其将不会再被分配任何新的子连接。

这个数值表示了一个 TCP 连接上最多承载的子连接数量。比如设置 `concurrency=8` 时，当客户端发出了 8 个 TCP 请求，Acore 只会发出一条实际的 TCP 连接，客户端的 8 个请求全部由这个 TCP 连接传输。

当全部 Mux 连接的最大子连接连接都已被占满，核心将发出新的连接承载子连接。如果短时间内并发大量子连接后续逐渐减少，核心内部调度器将倾向于将请求分配至 2 个连接交替使用并闲置其他连接等待它们的所有子连接自然结束后将其关闭以节约资源。如果总子连接数继续长时间低于 `concurrency` 则在其中一条达到最大复用次数后核心将回到单连接状态。

::: tip
填负数时，如 `-1`，不使用 Mux 模块承载 TCP 流量。
:::

> `xudpConcurrency`: number

使用新 XUDP 聚合隧道（也就是另一条 Mux 连接）代理 UDP 流量，填写最大并发子 UoT 数量。最小值 `1`。代码不限制上限（字段为 16 位整数），但与 `concurrency` 一样，每条 Mux 连接最多承载 128 个子连接，所以大于 `128` 的值与 `128` 效果相同。
省略或者填 `0` 时，将与 TCP 流量走同一条路，也就是传统的行为。

::: tip
填负数时，如 `-1`，不使用 Mux 模块承载 UDP 流量。将使用代理协议原本的 UDP 传输方式。例如 `Shadowsocks` 会使用原生 UDP，`VLESS` 会使用 UoT。
:::

> `xudpProxyUDP443`: string

控制 Mux 对于被代理的 UDP/443（QUIC）流量的处理方式：

- 默认 `reject` 拒绝流量（一般浏览器会自动回落到 TCP HTTP2）
- `allow` 允许走 Mux 连接。
- 填 `skip` 时，不使用 Mux 模块承载 UDP 443 流量。将使用代理协议原本的 UDP 传输方式。例如 `Shadowsocks` 会使用原生 UDP，`VLESS` 会使用 UoT。

其他取值会使配置加载失败。

::: tip AXPath 出站强制启用 Mux
传输使用 [AXPath](./transports/axpath.md) 的出站总是启用 Mux：未配置 `mux` 或 `enabled: false` 时自动启用，并把 `concurrency` 设为 `64`（`enabled: false` 时写的 `concurrency` 也会被替换）；`enabled: true` 时，`concurrency` 未设置或 ≤0 改为 `64`，正数保持不变。XUDP 相关设置按原样使用，`xudpProxyUDP443` 未设置时为 `reject`。因为 XTLS Vision 不能与 Mux 共用，使用 AXPath 的 VLESS 出站不能设置 `xtls-rprx-vision` flow，否则配置报错。
:::
