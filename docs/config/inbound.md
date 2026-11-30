# 入站代理

入站连接用于接收发来的数据，可用的协议请见[入站协议](./inbounds/)。

## InboundObject

`InboundObject` 对应配置文件中 `inbounds` 项的一个子元素。

```json
{
  "inbounds": [
    {
      "listen": "127.0.0.1",
      "port": 1080,
      "udpIdleTimeout": 120,
      "protocol": "协议名称",
      "settings": {},
      "streamSettings": {},
      "tag": "标识",
      "sniffing": {
        "enabled": true,
        "destOverride": ["http", "tls"]
      }
    }
  ]
}
```

> `listen`: address | [address]

监听地址，可以是 IP 地址、`"localhost"`、网卡名或 Unix domain socket。不填时监听所有地址（等同 `"0.0.0.0"`），表示接收所有网卡上的连接。

可以指定一个系统可用的 IP 地址。

v2026.11.25 起，`listen` 也可以写成非空数组，为同一个入站指定多个地址，例如 `"listen": ["192.168.69.1", "fc69:19:1:69::8888"]`。每个 IP 都监听同一组端口，并共用入站的 `tag`、`sniffing`、路由和统计。数组中重复的地址只监听一次；空数组会报错。数组里的 Unix domain socket 不使用 `port`。

v2026.11.25 起，也可以直接填网卡名，例如 `"listen": "br-lan"` 或 `"listen": ["127.0.0.2", "br-lan"]`。凡是不能解析为 IP、不是 `"localhost"`、也不是 Unix domain socket 路径的字符串，都按网卡名处理，同样需要 `port`。创建入站时，Acore 读取该网卡当前已分配的 IPv4 和 IPv6 地址并逐个监听，跳过需要作用域的 IPv6 链路本地地址和组播地址，并与其他地址去重。找不到该网卡，或网卡上没有可用地址时，入站创建失败，错误信息中带有网卡名。网卡地址在入站创建之后发生变化时，需要重新创建入站（例如重启或热重载入站）才会读取新地址。只有部分地址需要对外服务时，请显式列出这些 IP。

更早的发布只接受单个地址：填写 `"localhost"` 以外的域名会报错（`unable to listen on domain address`）。

也可以写成 `"env:变量名"`，从环境变量读取监听地址（变量名的点分形式与大写下划线形式均可）。该变量必须已设置且非空：v2026.11.25 起，解析为空字符串时加载配置报错（`invalid inbound listen interface`）；更早的版本会在加载配置时崩溃。

`"::"` 等价于 `"0.0.0.0"`，两者都会同时监听 IPv6 和 IPv4。如果只想监听 IPv6，可以将 `sockopt` 的 `v6only` 设置为 `true`。如果只想监听 IPv4，可以用 `ip a` 等命令查看网卡上的具体 IP（通常直接就是机器的公网 IP 地址或者一个类似 10.x.x.x 的内网地址）然后监听，对于 IPv6 也可以这么做。

注意，因为 UDP 不是面向连接的，如果入站基于 UDP 且网卡上存在多个 IP 地址，而外部连接的是网卡上的非首选地址，Acore 会错误地使用首选地址而非外部连接的目标作为源地址回复，导致连接不通。解决办法是不要监听 `0.0.0.0`，而是监听网卡上具体的 IP 地址。

支持填写 Unix domain socket，格式为绝对路径，形如 `"/dev/shm/domain.socket"`，可在开头加 `@` 代表 [abstract](https://www.man7.org/linux/man-pages/man7/unix.7.html)，`@@` 则代表带 padding 的 abstract。

填写 Unix domain socket 时，`port` 将被忽略。支持 Unix domain socket 的入站协议为 VLESS、VMess、Trojan、HTTP，以及 `network` 中包含 `unix` 的 dokodemo-door。底层传输可以是 RAW、XHTTP、WebSocket、gRPC、HTTPUpgrade；mKCP、Hysteria 等基于 UDP 的传输，以及 AXPath 的旧写法 `"network": "axpath"`，只能监听 IP 地址。

填写 Unix domain socket 时，可以写成 `"/dev/shm/domain.socket,0666"` 的形式，即 socket 后加逗号及八进制访问权限，用于指定 socket 文件的访问权限，解决默认情况下出现的 socket 访问权限问题。

> `is-dns-inbound`: true | false

v2026.11.29 起提供。专用 DNS 入站（例如把 53 端口转给 `dns` 出站的 dokodemo-door）可设为 `true`，默认值为 `false`。

启用后，Acore 跳过该入站客户端 UDP 流的连接跟踪：这些流不出现在 [Metrics](/config/metrics.md) 的连接列表和连接计数器中，也不计入依赖连接跟踪的流量统计、[访问历史](/config/accesshistory.md)和 [flowExport](/config/flowexport.md)。TCP 上的 DNS 仍正常跟踪。UDP 回复仍按客户端地址和端口交付。此开关只影响 Acore 内部的连接跟踪，不修改系统防火墙的 conntrack。

<a id="udpidletimeout"></a>

> `udpIdleTimeout`: number

（v2026.11.29 之后加入）该入站上客户端 UDP 会话的空闲时限，单位为秒。不设置或设为 `0` 时使用内置时限：会话在第一个回复送达客户端之前 30 秒没有收发即关闭，之后 120 秒没有收发即关闭。

设置后，它取代上面的 120 秒；尚未得到回复的会话取 30 秒与该值中较小的一个。时限作用于该入站在 UDP 端口上接收的所有客户端会话（如 dokodemo-door、SOCKS 的 UDP、Shadowsocks、WireGuard），不区分其中承载的协议，设得过短会切断 QUIC 等靠间歇保活维持的会话。ICMP 会话、`tun` 入站，以及 VLESS、VMess、Trojan 等在流式连接里承载的 UDP 请求不受此项影响；Hysteria 的 UDP 会话由 [`hysteriaSettings.udpIdleTimeout`](/config/transports/hysteria.md) 控制。

会话在两处中先到的一处结束：这里的入站时限，或处理该会话的出站自己的时限。DNS 出站对 UDP 会话有单独的 [`udpIdleTimeout`](/config/outbounds/dns.md#udpidletimeout)，默认 5 秒，所以缩短 DNS 会话不需要改这一项。其它出站按 [本地策略](/config/policy.md#levelpolicyobject) 的 `connIdle`（默认 300 秒）结束空闲会话，把这里设得比它更长时以出站为准。

> `port`: number | "env:variable" | string

端口。接受的格式如下：

- 整型数值：实际的端口号。
- 环境变量：以 `"env:"` 开头，后面是一个环境变量的名称，如 `"env:PORT"`。Acore 会以字符串形式解析这个环境变量（变量值也可以是 `"5-10"` 这样的范围；变量名的点分形式与大写下划线形式均可）。
- 字符串：可以是一个数值类型的字符串，如 `"1234"`；或者一个数值范围，如 `"5-10"` 表示端口 5 到端口 10，这 6 个端口。可以使用逗号进行分段，如 `11,13,15-17` 表示端口 11、端口 13、端口 15 到端口 17 这 5 个端口。

当只有一个端口时，Acore 会在此端口监听入站连接。当指定了一个端口范围时，范围内的端口都会由 Acore 监听。

以下情况可以不填 `port`：

- `tun` 入站（从网卡读取数据，不监听端口）；
- `network` 只有 `icmp` 的 dokodemo-door；
- `streamSettings.sockopt.tproxy` 为 `"ebpf"` 的 dokodemo-door（由内核分配端口，配合顶层 [`ebpfTproxy`](/config/ebpftproxy.md) 使用，见 [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md)）。

除此之外（以及监听 Unix domain socket 时），不填 `port` 会报错。

注意，监听一个端口是相当昂贵的操作，监听端口范围太大可能造成占用显著提高甚至导致 Acore 无法正常工作，一般来说监听数量接近四位数时可能就会开始出现问题。要使用一个很大的范围，请考虑使用 iptables/nftables 进行重定向，而不是在这里设置。

> `protocol`: "dokodemo-door" | "tunnel" | "http" | "shadowsocks" | "socks" | "mixed" | "tun" | "vless" | "vmess" | "trojan" | "wireguard" | "hysteria"

连接协议名称，可选的协议列表见左侧 [入站协议](./inbounds/)。

::: tip
`tunnel` 是 `dokodemo-door` 的别名；`mixed` 是 `socks` 的别名；`hysteria2`、`hy2` 是 `hysteria` 入站的别名（它们同时也是出站协议名和 `streamSettings.network` 中 Hysteria 传输的别名，三处各自注册）。协议名不区分大小写。
:::

> `settings`: InboundConfigurationObject

具体的配置内容，视协议不同而不同。详见每个协议中的 `InboundConfigurationObject`。

> `streamSettings`: [StreamSettingsObject](./transport.md#streamsettingsobject)

底层传输方式（transport）是当前 Acore 节点和其它节点对接的方式。

> `tag`: string

此入站连接的标识，用于在其它的配置中定位此连接，例如路由与防火墙规则的 `inboundTag`。

::: danger
当其不为空时，其值必须在所有入站的 `tag` 中**唯一**，重复时启动失败（`existing tag found`）。
:::

> `sniffing`: [SniffingObject](#sniffingobject)

流量探测主要作用于透明代理等用途，比如一个典型流程如下：

1. 如有一个设备上网，去访问 abc.com，首先设备通过 DNS 查询得到 abc.com 的 IP 是 1.2.3.4，然后设备会向 1.2.3.4 去发起连接。
2. 如果不做目标重置，Acore 收到的连接请求是 1.2.3.4，并不能用于域名规则的路由分流。
3. 当 `sniffing.enabled` 为 `true` 且 `destOverride` 包含对应协议时，Acore 处理此连接的流量时，会把从流量数据中嗅探出的域名（即 abc.com）用于这个连接。
4. Acore 会把 1.2.3.4 重置为 abc.com。路由就可以根据域名去进行路由的域名规则的分流。

因为变成了一个向 abc.com 请求的连接，就可以做更多的事情，除了路由域名规则分流，还能重新做 DNS 解析等其他工作。

::: tip 协议识别与目标重置是两件事
Acore 的协议识别由顶层 [`sniffer`](./sniffing.md) 在整个实例范围内统一启用（缺省开启），识别结果（如 `bittorrent`、`tls`、`quic`）供路由和防火墙的 `protocol`、`attrs` 条件使用，与入站是否设置 `sniffing` 无关。入站的 `sniffing` 只决定是否用嗅探到的域名改写本连接的目标（`enabled`、`destOverride`、`routeOnly`、`domainsExcluded`）。
:::

注意：较新的浏览器可能使用 ECH 加密 Client Hello，此时 Acore 只能看到 Outer Hello 中的域名（ECH 的公开名称），可能需要考虑劫持 DNS 或者手动在浏览器配置关闭 ECH。

#### 嗅探协议与结果

可识别的协议、各协议能否产出域名、写入路由 `attrs` 的字段（如 `alpn`、`tls_sni`、`tls_version`、`ja4`、HTTP 请求头）以及启用方式，见 [流量探测（Sniffing）](./sniffing.md)。其中能产出域名、可用于目标重置的只有 `destOverride` 中列出的几类。

`routing.rules.attrs` 常见示例：

- 检测 HTTP GET：`{":method": "GET"}`
- 检测 HTTP Path：`{":path": "/test"}`
- 检测 Content Type：`{"accept": "text/html"}`
- 检测 TLS 无 SNI：`{"tls_sni": "^0$"}`
- 检测 TLS 有 SNI：`{"tls_sni": "^1$"}`
- 检测 TLS 1.3：`{"tls_version": "^1\\.3$"}`

### SniffingObject

```json
{
  "enabled": true,
  "destOverride": ["http", "tls", "fakedns"],
  "domainsExcluded": [],
  "routeOnly": false
}
```

> `enabled`: true | false

是否允许用嗅探结果改写本入站连接的目标。默认值为 `false`。

<a id="sniffing-destoverride-routeonly"></a>

> `destOverride`: \["http" | "tls" | "quic" | "dns" | "fakedns"\]

当流量为指定类型时，按其中包括的目标地址重置当前连接的目标。

- `http`：HTTP/1.x 的 `Host`。匹配按前缀进行，`http` 可匹配 `http1` / `http2`，但 `http2` 嗅探不产出域名。
- `tls`：TLS ClientHello 的 SNI（无 SNI 时不重置）。也可写作 `https`、`ssl`。
- `quic`：QUIC Initial 中的 SNI。
- `dns`：DNS 查询中的域名。命中时只写入路由目标（`RouteTarget`），不改实际拨号目标。
- `fakedns`：目标 IP 位于 FakeDNS 地址池时，换回对应域名。需启用 [FakeDNS](./fakedns.md)。也可写作 `fakedns+others`。

另外也接受 `"trojan"`，但 trojan 识别不产出域名，不会重置目标。其他取值会使配置加载失败。

::: tip
Acore 只会使用 `destOverride` 中协议嗅探到的域名改写目标。如果只想用作路由而不想重置目标地址（如使用 Tor 浏览器时，重置目标地址会导致无法连接），请在这里添加对应的协议并启用 `routeOnly`。
:::

::: tip
对应的识别器必须由顶层 [`sniffer`](./sniffing.md) 启用（缺省时全部启用）。例如 `sniffer.protocols` 中没有 `dns` 时，`destOverride` 里的 `dns` 不会生效。
:::

> `metadataOnly`: true | false

保留字段：可以写，但目前不按入站生效。是否只用连接元数据（FakeDNS）判断、而不读取载荷，由顶层 [`sniffer`](./sniffing.md) 决定：只选中 `fakedns` 时不读取载荷，也不等待客户端先发数据。

::: warning
载荷嗅探需要客户端先发送数据。对需要服务器首先发起第一个消息的协议（如 SMTP），嗅探会等到超时后才继续。
:::

> `domainsExcluded`: [string]

一个域名列表，如果流量探测结果在这个列表中时，将 **不会** 重置目标地址。

支持直接的域名（精确匹配，不区分大小写），或 `regexp:` 开头后接正则表达式。

::: warning 条目会整体转为小写
加载配置时，每个条目都会整体转为小写，包括 `regexp:` 后面的正则表达式。`\D`、`\S`、`\W`、`\B`、`[A-Z]` 这类依赖大写的写法会因此变成 `\d`、`\s`、`\w`、`\b`、`[a-z]`，含义随之改变；`\P{…}` 等写法可能变成无法编译的正则（无法编译的条目被跳过）。匹配时域名按原样与正则比较，不再转换大小写。请只用小写书写正则，需要忽略大小写时在开头加 `(?i)`。
:::

::: tip
填写一些域名，可能解决 iOS 推送通知、米家智能设备、某些游戏（彩虹六号）语音问题。<br>
如果需要排查某些问题的原因，可以通过关闭 `"sniffing"` 或者启用 `"routeOnly"` 来测试。
:::

```json
"domainsExcluded": [
    "courier.push.apple.com", // iOS 推送通知
    "Mijia Cloud", // 米家智能设备
    "dlg.io.mi.com"
]

```

::: warning
目前，`domainsExcluded` 不支持类似路由中的域名匹配方式（如 `domain:`、`geosite:`）。此选项未来可能会改变，不保证跨版本兼容。
:::

> `routeOnly`: true | false

将嗅探得到的域名仅用于路由，代理目标地址仍为 IP。默认值为 `false`。

此项需要开启 `destOverride` 使用。来自 FakeDNS 的结果（或目标是 FakeDNS 地址池中的 IP）不受此项影响，仍会改写实际目标，因为假 IP 无法直接连接。

::: tip
在能保证 **被代理连接能得到正确的 DNS 解析** 时，使用 `routeOnly` 且开启 `destOverride` 的同时，将路由匹配策略 `domainStrategy` 设置为 `AsIs` 即可实现全程无 DNS 解析进行域名及 IP 分流。此时遇到 IP 规则匹配时使用的 IP 为域名原始 IP。
:::

#### destOverride / routeOnly 运行时行为

- 只有当入站 `sniffing.enabled=true` 时，才会根据 `destOverride` 进行目标地址重置（`DefaultDispatcher.shouldOverride`）。
- 若 `routeOnly=true`，则嗅探到的域名只会写入 `RouteTarget` 供路由使用，实际出站仍连接原始 IP（`Target` 不变）；FakeDNS 结果除外。
- DNS 嗅探为特殊情况：即使命中，也只会写入 `RouteTarget`，避免把“DNS 查询域名”当成真实 dial 目标。
- `domainsExcluded` 命中的域名不会触发重置。

相关代码路径与协议细节见 [流量探测（Sniffing）](./sniffing.md)。
