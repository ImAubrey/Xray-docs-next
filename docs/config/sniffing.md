# 流量探测（Sniffing / Sniffer）

本页只讲 3 件事：

- 什么时候会嗅探
- 嗅探怎么分支执行
- 嗅探结果如何影响路由与目标地址

协议识别由顶层 `sniffer` 统一配置，对**所有入站**的连接生效，与入站的 `sniffing.enabled`
无关。入站的 `sniffing` 对象只控制 `destOverride`、`routeOnly` 等目标改写行为，不再负责启动协议识别。

全局嗅探开启且选中了读取载荷的协议时，每条新连接在路由前都会等待首包（见
[超时与重试策略](#_4-超时与重试策略)）。服务端先发数据的协议（如 MySQL、SMTP）会因此等满预算；
不需要协议识别的部署可以设置 `"enabled": false` 或缩小 `protocols`。

## SnifferObject

`SnifferObject` 对应配置文件的顶层 `sniffer` 项。

```jsonc
{
  "sniffer": {
    "enabled": true,
    "protocols": ["tls", "http", "quic", "bittorrent"],
    "excludeProtocols": ["quic"],
    "attributes": ["ja4"],
    "excludeAttributes": []
  }
}
```

> `enabled`: true | false

是否开启全局协议识别。`sniffer` 或 `enabled` 缺省时开启。`false` 关闭全部识别器（包括 FakeDNS 元数据识别）；
路由与防火墙规则只消费识别结果，不能重新开启识别器。

> `protocols`: \[string\]

启用的协议识别器。缺省时启用所有已注册协议及自定义协议组；字段存在时只启用数组中的协议；`[]` 表示不启用协议。
显式白名单中需要包含 `"custom"` 才会启用所有自定义定义，不要把单个自定义协议名写入此数组。

> `excludeProtocols`: \[string\]

最后执行并优先于 `protocols`，从选中集合中移除。
`"excludeProtocols": ["custom"]` 会关闭整个自定义协议组，不删除已保存的定义。

> `attributes` / `excludeAttributes`: \[string\]

附加属性计算，使用与 `protocols` / `excludeProtocols` 相同的缺省、空数组和排除规则。当前可选属性只有 `ja4`
（TLS / QUIC ClientHello 的 JA4 指纹），缺省即开启。

选择器名称不区分大小写。未知名称和同一数组内的重复名称会使配置加载失败。多个配置文件都写了 `sniffer` 时，后加载的整体覆盖先加载的。

可配置协议名为：`bittorrent`、`dns`、`dot`、`dtls`、`ech`、`fakedns`、
`gquic`、`http`、`ikev2`、`libp2p`、`mmtls`、`mqtt`、`mtproto`、`ntp`、
`pcdn`、`pcdn-xyp`、`pcdn-baidu`、`pcdn-tencent`、`pcdn-bilibili`、`pcdn-ali`、`pcdn-iqiyi`、
`postgres`、`quic`、`rdp`、`redis`、`socks`、`ssh`、`stun`、`tls`、
`wireguard`、`wps-msgcenter`、`wps-office`、`zerotier`。输出中的 `http1/http2` 和 `socks4/socks5` 由
对应的 `http`、`socks` 协议组控制。

`custom` 是选择自定义识别器的分组名，不是识别结果；定义、启用示例和限制见
[自定义协议识别](/config/protocol-definitions.md)。

其中 `ech` 不是识别器，只为旧配置保留：ECH 嗅探已停用，写在 `protocols` 或 `excludeProtocols` 中都能加载，但编译时总是被移除，
不会启用任何解析，也不再产出 `attrs.ech` / `tls_outer_sni`，见 [`ech`](#ech)。

### PCDN 识别

默认识别，不会自动创建拦截规则。路由和防火墙的 `protocol` 使用前缀匹配。`["pcdn"]` 匹配六个分类，`["pcdn", "!pcdn-baidu"]` 排除百度。保留当前全部嗅探器时，不需要新增 `sniffer.protocols`。已有协议白名单的配置可追加 `pcdn` 或单项名称。`excludeProtocols` 中的 `pcdn` 关闭整个组，单项名称只关闭对应分类。

| 分类 | 识别依据 |
| --- | --- |
| `pcdn-xyp` | 网心 XYVodSDK 的 XYP 数据报，校验头字段、长度、类型、填充与校验和。也检查专用调度、NAT 主机以及可见的配置或调度路径。该 SDK 可供多个应用使用。 |
| `pcdn-baidu` | 百度网盘两个种子服务主机，能看到 HTTP 时仅匹配 `/seed`、`/pop/query_pop`。 |
| `pcdn-tencent` | 腾讯视频专用 PeerLogin、NAT 主机。普通视频 CDN、统计和通用 STUN 不据此标记。 |
| `pcdn-bilibili` | B 站播放器 Tracker 主机、`mcdn.bilivideo.cn` 及其子域。共享 API 主机还必须匹配明文调度路径，聊天服务不在内。 |
| `pcdn-ali` | 优酷 PCDN NG 专用预推主机 `prepush-youku.com`。HTTP 还必须匹配 `/prepush/pull`。不按整个阿里 CDN、夸克或优酷主机归类。 |
| `pcdn-iqiyi` | 共享主机 `policy.video.iqiyi.com` 加明文路径 `/policy.hcdnlivenet.json.blf` 或 `/vodservercfg.blf`，分别为 HCDN 直播策略和点播 Tracker 策略。仅凭该主机的 TLS/QUIC SNI 或已知目标不匹配。 |

爱奇艺样本使用 HTTPS 取得上述策略；网关看不到加密路径时不命中 `pcdn-iqiyi`，这不是完整 HCDN 检测。抖音国内版的 `X-PCDN-FRange-Size`、`X-PCDN-FRange-Sec` 是播放器参数，不能证明 PCDN 或唯一厂商；缺少专用可见证据，暂不注册 `pcdn-bytedance`。这些参数、上传量及共享 CDN 均不会触发现有 `pcdn` 阻断规则。

识别发生在路由前，不等待服务器回包。PCDN 复用 HTTP Host、TLS 和 QUIC SNI 解析。显式排除某个载体会停用对应解析入口。专用服务名也可来自未能识别其他协议的显式目标或 FakeDNS。不会用共享 IP 的反查结果、固定端口、连接数量或普通 uTP、STUN、KCP 推断厂商。没有可用服务名时，百度、腾讯、哔哩哔哩、阿里、爱奇艺的私有 UDP 包不做猜测。命中只表示协议或服务线索，不证明上传或应用身份。

属性 `:pcdn_evidence` 标识证据来源。HTTP 为 `http`，TLS 或 QUIC 为 `sni`，已知目标为 `target`。XYP 首包可识别为 `xyp-nat`、`xyp-handshake`、`xyp-control` 或 `xyp-transfer`。一个会话只按嗅探时取得的样本分类。`:pcdn_transport` 记录原 HTTP、TLS 或 QUIC 协议，原有载体协议匹配和域名改写仍可用。规则按既有顺序判定，需优先区分 PCDN 时把对应规则放在宽泛的放行规则前。

下例仅演示路由匹配，使用时将 `destination` 换成已有出站。不要给调度识别统一加上 `network: udp`，否则会遗漏 TCP 控制请求。

```json
{
  "type": "field",
  "protocol": ["pcdn-xyp", "pcdn-baidu", "pcdn-tencent", "pcdn-bilibili", "pcdn-ali", "pcdn-iqiyi"],
  "destination": "my-outbound"
}
```

### 协议为空（`unknown`）与连接展示

规则中的 [`protocol: ["unknown"]`](/config/routing.md#protocol-unknown) 是“判定时协议为空”的
保留条件，不是可配置的嗅探器。它不启动嗅探、不增加读取或等待，也不向协议字段写入
`unknown`；嗅探关闭、未启用相应协议、超时或载荷不足时同样可能满足该条件。
不得将 `unknown` / `!unknown` 放入 `sniffer.protocols` 或 `sniffer.excludeProtocols`。

连接管理的 HTTP/SSE、gRPC 与界面使用相同的协议语义：当前协议为空时，展示字段
`metadata.type` 为 `unknown`；非空时保留协议原值，包括 `flow:*` 识别结果。
该映射仅用于展示，不向底层协议字段写入 `unknown`，不会增加读取或影响后续流识别。
入站协议名称放在独立的 `metadata.inboundName`（界面的 `Inbound Type` 列），
不再用 `dokodemo-door`、`socks` 等入站名称代替未识别协议。

连接详情和协议统计共用标签格式，例如 `TCP · unknown`。
同组全部为未知时显示 `unknown`，已知与未知混合时显示 `mixed`；每条连接仍保留自己的分类。
连接后来被识别后会展示新协议，标签表达当前状态，不代表历史路由判定时的状态。

## 1. 执行链路

嗅探发生在路由前，主路径如下：

- 入口：`app/dispatcher/default_dispatch.go`
- 全局配置编译：`app/dispatcher/sniffer_config.go`（启动时编译共享识别计划；自定义定义保存后切换计划）
- 结果发布与目标改写：`app/dispatcher/default_dispatch_sniff.go`
- 读取缓存：`app/dispatcher/default_cached_reader.go`、`app/dispatcher/sniffer_reader.go`
- sniffer 组装：`app/dispatcher/sniffer.go`
- 嗅探循环：`app/dispatcher/default_sniffing.go`

每条连接的分支：全局未选中任何识别器时跳过嗅探，只做 `domainRecover`；其余情况走下图的普通嗅探，再做 `domainRecover`，然后选路。
只选中 `fakedns` 时只检查 FakeDNS 元数据，不读取载荷（图中的 `metadataOnly`）。

<a id="sniffing-decision-flow"></a>

### 判定流程图（从任意流量进入）

```mermaid
flowchart LR
  A["sniffer(ctx,cReader,metadataOnly,network)"] --> B["NewSniffer(ctx)"]
  B --> M0{"M-01 FakeDNS metadata hit?"}
  M0 -- yes --> RM0["result: fakedns (metadata)"]
  M0 -- no --> C{"metadataOnly"}
  RM0 --> C
  C -- yes --> M1["return metadata result / error"]
  C -- no --> D["read payload and call Sniffer.Sniff (parallel probes)"]
  D --> N{"network"}

  FERRT["return ErrNoClue / unknown content / NeedMoreData"]
  FERRU["return ErrNoClue / unknown content / NeedMoreData"]

  subgraph TCPB["TCP Branch (MMTLS/Redis/MTProto/libp2p fast gates + parallel probes; id only)"]
    direction TB
    TG["TCP packet + MMTLS/tlsGate precheck"]
    TG --> TM0{"T-00 MMTLS f1 04 record prefix and structure valid?"}
    TM0 -- yes --> RTM0["result: mmtls"]
    TG --> T0{"T-00a non-TLS and RESP '*' prefix?"}
    T0 -- yes --> RT0["result: redis (validated first command)"]
    TG --> T1{"T-01 tls(tlsOnly) and tlsGate hit?"}
    TG --> T2{"T-02 http1/http2 hit?"}
    TG --> T6{"T-06 dns(tcp,opt) active and hit?"}
    TG --> T3{"T-03 socks4 hit?"}
    TG --> T4{"T-04 socks5 hit?"}
    TG --> T5{"T-05 ssh hit?"}
    TG --> T8{"T-08 mtproto(opt) active and hit?"}
    TG --> T9{"T-09 rdp hit?"}
    TG --> T10{"T-10 mqtt hit?"}
    TG --> T11{"T-11 postgres family hit?"}
    TG --> T13{"T-13 bittorrent hit?"}
    TG --> T14{"T-14 stun/turn(tcp) hit?"}

    T1 -- yes --> RT1["result: tls"]
    T2 -- yes --> RT2["result: http1/http2"]
    T3 -- yes --> RT3["result: socks4"]
    T4 -- yes --> RT4["result: socks5"]
    T5 -- yes --> RT5["result: ssh"]
    T6 -- yes --> RT6["result: dns(tcp)"]
    T8 -- yes --> RT8["result: mtproto"]
    T9 -- yes --> RT9["result: rdp"]
    T10 -- yes --> RT10["result: mqtt"]
    T11 -- yes --> RT11["result: postgres*"]
    T13 -- yes --> RT13["result: bittorrent(tcp)"]
    T14 -- yes --> RT14["result: stun/turn(tcp)"]
    TG --> TFAIL["no TCP sniffer hit / NeedMoreData -> FERRT"]
  end

  subgraph UDPB["UDP Branch (gQUIC fast gate + parallel probes; id only)"]
    direction TB
    U0{"U-00 gquic enabled and first datagram CHLO/checksum valid?"}
    U0 -- yes --> RU0["result: gquic"]
    U0 -- no --> UG
    UG["UDP packet"]
    U1{"U-01 dns(udp,opt) active and hit?"}
    U7{"U-07 quic hit?"}
    U2{"U-02 zerotier hit?"}
    U3{"U-03 wireguard hit?"}
    U4{"U-04 ntp hit?"}
    U5{"U-05 ikev2 hit?"}
    U6{"U-06 dtls hit?"}
    U8{"U-08 stun/turn(udp) hit?"}
    U9{"U-09 utp hit?"}
    U10{"U-10 Mainline DHT hit?"}

    UG --> U1
    UG --> U7
    UG --> U2
    UG --> U3
    UG --> U4
    UG --> U5
    UG --> U6
    UG --> U8
    UG --> U9
    UG --> U10

    U1 -- yes --> RU1["result: dns(udp)"]
    U2 -- yes --> RU2["result: zerotier"]
    U3 -- yes --> RU3["result: wireguard"]
    U4 -- yes --> RU4["result: ntp"]
    U5 -- yes --> RU5["result: ikev2"]
    U6 -- yes --> RU6["result: dtls"]
    U7 -- yes --> RU7["result: quic"]
    U8 -- yes --> RU8["result: stun/turn(udp)"]
    U9 -- yes --> RU9["result: bittorrent"]
    U10 -- yes --> RU10["result: bittorrent"]
    UG --> UFAIL["no UDP sniffer hit / NeedMoreData -> FERRU"]
  end

  N -- TCP --> TG
  N -- UDP --> U0
  TFAIL --> CT{"custom TCP match?"}
  UFAIL --> CU{"custom UDP match / sequence?"}
  CT -- match --> RC["result: custom protocol"]
  CU -- match --> RC
  CT -- no match / need more --> FERRT
  CU -- no match / next datagram --> FERRU

  RT1 --> PSTART["Post-processing (parallel conditional branches)"]
  RTM0 --> PSTART
  RT0 --> PSTART
  RT2 --> PSTART
  RT6 --> PSTART
  RU1 --> PSTART
  RU0 --> PSTART
  RU7 --> PSTART
  RC --> PSTART

  PSTART --> PALPN{"ALPN branch: ALPN provider and non-empty value?"}
  PALPN -- yes --> PAW["write attrs.alpn"]
  PALPN -- no --> PAWN["ALPN branch done"]

  PSTART --> PHTTP{"HTTP attrs branch: http1 and attrs writable?"}
  PHTTP -- yes --> PHTTPW["write :method/:path/headers"]
  PHTTP -- no --> PHTTPN["HTTP attrs branch done"]

  PSTART --> PTLS{"TLS attrs branch: protocol is tls?"}
  PTLS -- yes --> PTLSW["write attrs.tls_sni + attrs.tls_version"]
  PTLS -- no --> PTLSN["TLS attrs branch done"]

  PSTART --> PJA4{"JA4 branch: protocol in tls/quic and JA4 non-empty?"}
  PJA4 -- yes --> PJA4W["write attrs.ja4"]
  PJA4 -- no --> PJA4N["JA4 branch done"]
  PJA4W --> PJTAG{"JA4 label branch: global ja4 attribute enabled and LookupJA4Tag hit?"}
  PJTAG -- yes --> PJTAGW["write attrs.ja4_tag (label)"]
  PJTAG -- no --> PJTAGN["JA4 label branch done"]

  PSTART --> PDOM{"Domain branch: domain non-empty and sniffing.enabled and shouldOverride?"}
  PDOM -- yes --> PDOMW["write Target/RouteTarget (routeOnly-aware) and end"]
  PDOM -- no --> PDOMN["Domain branch done (no override)"]

```

说明：图中列出内置识别路径；没有内置已判定结果时，还会尝试启用的自定义定义。自定义定义使用独立索引，内置已判定的载体和 PCDN 结果优先，部分 QUIC 载体结果也不会被自定义结果覆盖。`opt` 表示该 detector 可由顶层协议数组选择。后处理分支是并列条件判断，不是串行依赖链。ALPN 从提供该属性的结果中提取。ECH 嗅探已停用，TLS 解析把 `0xfe0d` 扩展视为普通扩展（仍计入 JA4），不再有 ECH 分支。`T-xx/U-xx` 仅为映射编号。

## 2. 启用条件（结构化）

| 场景 | 控制来源 | 说明 |
| --- | --- | --- |
| 全局协议嗅探 | `sniffer.enabled` | 缺省开启；关闭后规则不能重新开启 |
| 单个协议 detector | `protocols` / `excludeProtocols` | 实例启动时编译，连接期间不扫描 routing/firewall 规则 |
| 自定义协议 | `custom` 分组及独立定义集 | 白名单需显式选择 `custom`；定义更新后新嗅探使用新计划 |
| DNS/MTProto 等选择项 | 对应全局协议名 | 与其他项使用同一启用规则 |
| `ech` | 仅名称兼容 | 嗅探已停用，写入数组也不会启用任何解析 |
| JA4 计算 | `attributes` / `excludeAttributes` | 默认开启，可显式排除 `ja4`；与规则是否引用 `attrs.ja4` 无关 |
| 目标地址改写 | 入站 `sniffing` | 只控制是否采用嗅探域名改写，不控制 detector；入站 `metadataOnly` 已不影响识别 |

## 3. 分支与 Sniffer 清单

| 分支 | 已注册协议 |
| --- | --- |
| TCP 常规 | `http` `socks4` `socks5` `ssh` `dns` `rdp` `mqtt` `postgres` `bittorrent` `stun` `wps-msgcenter` `wps-office` |
| TCP 快速门控 | `mmtls`（固定 record 前缀、长度及类型结构校验） `redis`（仅非 TLS、RESP `*` 前缀、首个命令校验通过） `mtproto`（固定传输标记） `libp2p`（multistream-select 前导） |
| TCP TLS-only | `tls` `dot`（命中看 ALPN `dot`/`dns` 或 853 端口） |
| UDP | `dns` `zerotier` `wireguard` `ntp` `ikev2` `dtls` `quic`（含 QUIC 上的 `libp2p`） `stun` `bittorrent`（uTP / Mainline DHT） |
| UDP 快速门控 | `pcdn-xyp`（完整数据报的结构和校验和） `gquic`（单数据报完整 CHLO、标签表及 FNV 校验） |
| Metadata | `fakedns`（可用时） |
| 自定义 | 按定义中的 TCP 字节特征或 UDP 数据报、序列识别；仅输出自定义协议名 |

`dns`（TCP/UDP）和 `mtproto`（TCP）也由全局数组直接选择，不再由路由规则动态加入。

`wps-msgcenter` 与 `wps-office` 均校验首个 TCP 帧的固定头和长度，只在该帧体内查找带长度的完整标记。前者匹配消息中心，后者匹配通用 Office 标记。IP 和端口都不能单独触发这两个标签。识别结果可用于 `protocol` 匹配，域名仍由 DNS 缓存等来源单独恢复。

### 3.1 Protocol Sniffer 与 Firewall Flow 的边界

本页清单中的 protocol sniffer 都在路由前运行，并且只依据当前连接的预读
payload/metadata 判定。凡是必须结合上下行双向流量、连接时序或同一来源的多条
连接才能判定的特征，统一归入 Firewall Flow，不注册成 protocol sniffer。

例如 BitTorrent 明文握手可由 `bittorrent` sniffer 在路由前确定；MSE/PE 加密
握手缺少稳定魔数，需要流量行为证据，因此由防火墙发布
`flow:bittorrent-mse`。该标签通过 firewall rule 的 `protocol` 字段匹配，但
`flow:` 是独立命名空间，不会把连接的嗅探协议改写成 `bittorrent`。

Firewall Flow 在路由选定 outbound 后观察实际传输，因此可以标记、限速或关闭
当前连接，但不能回溯修改这条连接的分流结果。检测期间已有少量数据通过属于
预期行为；单条孤立、仅单向的加密首段只作为候选，不直接产生该标签。

`flow:bittorrent-mse` 只观察目标端口 `>=1024` 的 TCP；内置候选范围为单方向
`96..607 B`，只保留前 `96 B` 检查 DH 值与随机性，Shannon entropy 阈值为
`5.75 bits/byte`，并先排除 TLS、HTTP、MMTLS 和平凡/越界 DH 值。单连接必须
以上行为首方向，双向均满足时在下一次方向切换或关闭时确认。跨连接只累计
upload-only 且已经关闭的候选，download-only 不计；同一 `inbound + user`
（无 user 时为 `inbound + sourceIP`）在 `10s` 内到达至少 `3` 个不同目标 IP
才确认。首次这 `3` 条单向证据都要等 close 才进入统计。

来源确认状态保留 `2min`。提升后，后续连接只要收齐前 `96 B` 上行数据并通过
DH/熵校验即可立即命中，不等待 padding、方向切换或 close，以便 Firewall 尽早
阻断后续单向失败连接。这些阈值为内置检测策略，不是 routing 规则，也不提供
outbound 分流能力。重载 Firewall 配置会清空聚合/提升状态，旧配置创建的
observer 不会触发新配置规则。

只在 `firewall.rules` 中使用，例如：

```json
{
  "firewall": {
    "rules": [
      {
        "network": "tcp",
        "protocol": ["flow:bittorrent-mse"],
        "action": "block",
        "ruleTag": "bittorrent-mse-block"
      }
    ]
  }
}
```

## 4. 超时与重试策略

| 项目 | 当前行为 |
| --- | --- |
| 基础预算 | 通常从开始嗅探起 200ms |
| TCP 80、443 的首字节 | 最多等 5 秒，适用于网页预连接 |
| TCP 21、22、23、25、110、119、143、220、587、873、3306 和 5900–5999 的首字节 | 保留 200 毫秒，避免常见服务端问候延迟 |
| 其余 TCP 端口的首字节 | 最多等 1 秒，收到数据就开始判断 |
| TCP 已有部分报头且候选需要更多数据 | 预算最多延至 1 秒，TLS 使用下一行的预算 |
| TCP：首字节像 TLS 握手（`16 03`） | 总预算延长到 2s |
| UDP：数据报像 QUIC Initial 且 ClientHello 未收齐 | 总预算延长到 500ms |
| UDP：自定义序列首步命中 | 在当前基础预算内继续等待同流后续数据报；遇到不匹配或超时不判定 |
| UDP：其他未命中的数据报 | 立即结束，不等待后续数据报 |
| 首次读取为空 | 允许再读一次 |
| TCP `ErrNoClue` / `ErrProtoNeedMoreData` | 在预算内继续读取，只有读到新字节才重新判定 |
| `NeedMoreDataLen` | 读到至少 N 字节再判定 |
| 采样上限 | 32767 字节；UDP 序列累计计算，达到上限仍未识别则结束 |
| 上下文截止时间更早时 | 以截止时间为准 |

首字节长等待结束后，从第一批有效数据重新计算解析时间。延长首字节等待可能让运行在非常规端口、由服务端先发数据的服务稍晚建立出口。

对于嗅探超时且仍无协议的受跟踪 TCP 连接，出站转发时可以追加一次有界的识别过程，适用于所有端口。只观察正常转发已有的上行数据，最多 32 次读取、32767 字节。首段之后最多在 2 秒内继续判断，不额外阻塞转发。后续识别结果在连接面板标为 `late`，不会重新选路、改变已执行的防火墙决定或改写既有目标地址。完全没有应用数据时无法判断具体协议。

首次选路前预算用完或连接结束仍未识别时，协议留空（规则中可用 [`unknown`](/config/routing.md#protocol-unknown) 匹配），已读取的数据原样交给出站。

## 5. 输出与路由影响

### `SniffResult`

- `Protocol()`：用于 `routing.rules.protocol`
- `Domain()`：用于 `destOverride` / `routeOnly`

<a id="sniffing-attrs-section"></a>

### attrs（路由可读）

| attr | 来源 | 用途 |
| --- | --- | --- |
| `alpn` | 提供 ALPN 的 HTTP/TLS/DoT/QUIC 结果 | `routing.rules.protocol` 的 `alpn:*` 匹配 |
| `tls_sni` | TLS 嗅探 | 是否观察到明文 SNI（`1`/`0`）；明文 SNI 只是观察值，不保证是真实目标 |
| `tls_version` | TLS 嗅探 | TLS 版本匹配 |
| `ech`、`tls_outer_sni` | 已停用 | ECH 嗅探停用后不再写入，见 [`ech`](#ech) |
| `ja4` | TLS/QUIC 嗅探 + 全局 `attributes` 选择 | JA4 指纹匹配 |
| `ja4_tag` | `ja4.db` 标签查询 | 指纹对应的标签，供展示和 `attrs` 匹配 |
| `:method` `:path` + headers | HTTP 嗅探（仅 HTTP/1.x），或 HTTP 入站的非 CONNECT 请求 | `routing.rules.attrs` 匹配；头名为小写 |

`attrs` 字段定义见 [`routing.rules.attrs`](/config/routing.md#routing-attrs-field)。

### 关键协议产出字段（TLS / HTTP / QUIC）

| 协议 | `SniffResult` 产出 | attrs 产出 | 备注 |
| --- | --- | --- | --- |
| `tls` | `protocol=tls`<br>`domain=SNI(可空)`<br>`ALPN(可空)`<br>`TLSVersion(可空)`<br>`JA4(可空)` | `alpn`、`tls_sni`、`tls_version`、`ja4`、`ja4_tag(label, 条件)` | `ja4` 由全局属性选择；`ja4_tag` 需 `LookupJA4Tag` 命中 |
| `http1` | `protocol=http1`<br>`domain=Host`<br>`ALPN=http/1.1` | `alpn`、`:method`、`:path`、HTTP headers | `:method/:path/headers` 仅在 `content.Attributes` 初始为空时写入 |
| `http2` | `protocol=http2`<br>`domain=空`<br>`ALPN=h2` | `alpn` | 仅识别 HTTP/2 preface |
| `quic` | `protocol=quic`<br>`domain=SNI(可空)`<br>`ALPN(可空)`<br>`JA4(可空)` | `alpn`、`ja4`、`ja4_tag(label, 条件)` | 支持 QUIC v1/v2；已验证 Initial 但 ClientHello 未收齐时保留 `quic` |
| `gquic` | `protocol=gquic`<br>`domain=SNI(可空)` | 无 TLS/ALPN/JA4 属性 | 旧版 Google QUIC Q034–Q043；完整客户端 CHLO；不与 `quic` 自动合并 |
| `mmtls` | `protocol=mmtls`<br>`domain=空` | - | 识别 TCP Longlink 的 `15/16/17/19 f1 04` record；不解密内容，也不识别 HTTP body 内的 Shortlink |
| `redis` | `protocol=redis`<br>`domain=空` | - | 明文 RESP 首个命令；不识别 TLS Redis 或裸 inline command |
| `libp2p` | `protocol=libp2p`<br>`domain=空`（QUIC 入口保留 SNI） | QUIC 入口保留 `alpn`、`ja4` | TCP multistream、QUIC ALPN=`libp2p`，或 STUN USERNAME 含 `libp2p+webrtc` |

`ja4_tag(label)` 写入条件（代码路径：`app/dispatcher/default_sniffing.go` 中 `maybeSetJA4TagFromDB`）：已有 `ja4` 属性、全局 `attributes` 选中 `ja4`，且能在 `ja4.db` 中查到标签（先查规则引用的标签，再按库内标签自动选择）。规则的 `attrs.ja4` 按标签命中时也会写入命中的标签。

<a id="sniffing-alpn-section"></a>

### ALPN 匹配

- 写法：`protocol: ["alpn:h2"]`
- 可用反向：`!alpn:h2`
- 字段定义：[`routing.rules.protocol`](/config/routing.md#protocol-string)；也可用规则的 `alpn` 字段简写（`"alpn": ["h2"]`）
- iroh 示例：`protocol: ["alpn:iroh-qad/0"]`。该规则匹配 QUIC/TLS ClientHello 已提取到的 ALPN；没有捕获 Initial 的 QUIC short-header 无法可靠提供 ALPN。

### `destOverride` / `routeOnly`

入站 `sniffing` 对象的完整字段见 [入站代理 / SniffingObject](/config/inbound.md#sniffingobject)，这里只说明它与全局识别的关系：

1. 仅在入站 `sniffing.enabled=true` 时允许目标重置；协议识别本身不受该开关影响。  
2. 嗅探结果的协议名与 `destOverride` 中某一项互为前缀时（例如 `http` 对 `http1`），才用嗅探域名改写目标；`domainsExcluded` 中的域名不改写（逐项不区分大小写完全匹配，或以 `regexp:` 开头按正则匹配）。  
3. `routeOnly=true` 时只写 `RouteTarget`，真实连接目标 `Target` 不变。  
4. DNS 嗅探只影响 `RouteTarget`，不直接改实际拨号目标。  
5. FakeDNS 例外：域名来自 FakeDNS，或原目标是 FakeDNS 假 IP 时，即使 `routeOnly=true` 也会改写 `Target`（假 IP 无法直接连接）。`destOverride` 含 `fakedns` 且原目标在假 IP 池中时，即使 FakeDNS 没有记录，也会采用其他识别器嗅到的域名（BitTorrent 除外）。  
6. 入站的 `metadataOnly` 仍可写，但已不影响识别；只想检查 FakeDNS 元数据时，在全局配置 `"protocols": ["fakedns"]`。  

嗅探改写目标后，`routing.domainRecover` 仍按其顺序为原本的纯 IP 目标恢复路由域名，见 [路由 / domainRecover](/config/routing.md#routingobject)。

## 6. 支持协议（结构化清单）

按代码索引编号列出，与上方流程图节点一一对应。编号仅用于定位，不代表执行先后（实际为并发探测）。

| <span style="white-space: nowrap; display: inline-block; min-width: 7em;">匹配顺序</span> | 协议 | 网络 | 是否产出域名 | 是否产出 ALPN | 关键产出字段 | 额外启用条件 |
| --- | --- | --- | --- | --- | --- | --- |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>M-01</code></span> | `fakedns` | metadata | ✅ | ❌ | `domain` | FakeDNS 引擎可用 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01</code></span> | `tls` | TCP (tlsOnly) | ✅（有 SNI 时） | ✅ | `domain` `alpn` `tls_sni` `tls_version` `ja4` `ja4_tag` | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-00</code></span> | `mmtls` | TCP | ❌ | ❌ | - | 固定 `15/16/17/19 f1 04` record 前缀、长度和类型结构；由全局 `mmtls` 选择 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-00a</code></span> | `redis` | TCP | ❌ | ❌ | - | 非 TLS RESP 首个命令；由全局 `redis` 选择 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01a</code></span> | `dot` | TCP (tlsOnly) | ❌ | ✅ | `alpn` `tls_version` `ja4` `ja4_tag` | ALPN=`dot/dns` 或 853 端口 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-02</code></span> | `http1` / `http2` | TCP | `http1` ✅ / `http2` ❌ | ✅ | `alpn`；`http1` 另含 `domain` `:method` `:path` `headers` | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-03</code></span> | `socks4` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-04</code></span> | `socks5` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-05</code></span> | `ssh` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-06</code></span> | `dns`（TCP） | TCP | ✅ | ❌ | `domain` | 由全局 `dns` 选择 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-07</code></span> | ECH 扩展证据 | - | - | - | - | **已停用**，不产出任何字段，见 [`ech`](#ech) |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-08</code></span> | `mtproto` | TCP | ❌ | ❌ | - | 由全局 `mtproto` 选择 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-09</code></span> | `rdp` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-10</code></span> | `mqtt` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-11</code></span> | `postgres*` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-13</code></span> | `bittorrent` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-14</code></span> | `stun` / `turn` / `libp2p`（TCP） | TCP | ❌ | ❌ | - | STUN `USERNAME` 含 `libp2p+webrtc` 时为 `libp2p` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-01</code></span> | `dns`（UDP） | UDP | ✅ | ❌ | `domain` | 由全局 `dns` 选择 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-00</code></span> | `gquic` | UDP 快速门控 | ✅（安全 SNI） | ❌ | `domain` | 由全局 `gquic` 选择；完整首数据报 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-02</code></span> | `zerotier` | UDP | ❌ | ❌ | - | 由全局 `zerotier` 选择 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-03</code></span> | `wireguard` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-04</code></span> | `ntp` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-05</code></span> | `ikev2` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-06</code></span> | `dtls` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-07</code></span> | `quic` | UDP | ✅（有 SNI 时） | ✅ | `domain` `alpn` `ja4` `ja4_tag` | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-08</code></span> | `stun` / `turn` / `libp2p`（UDP） | UDP | ❌ | ❌ | - | STUN `USERNAME` 含 `libp2p+webrtc` 时为 `libp2p` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-09</code></span> | `bittorrent`（uTP） | UDP | ❌ | ❌ | - | uTP 固定头及时间戳校验 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-10</code></span> | `bittorrent`（Mainline DHT） | UDP | ❌ | ❌ | - | 严格解析完整 BEP 5 bencode；支持查询、响应和标准错误 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>R-EX</code></span> | 载荷协议 + FakeDNS 域名 | 结果合成 | ✅（取 FakeDNS） | 取决于载荷协议 | 协议值为载荷协议，域名来源为 `fakedns` | FakeDNS 元数据与载荷识别同时命中时返回；不会产出 `fakedns+others` |

## 7. 配置模板（逐协议）

### 7.1 前置（入站）

下面的协议规则只需要全局 `sniffer` 启用对应协议（缺省全部启用）。入站 `sniffing` 只在需要用嗅探到的域名改写目标、按域名分流时配置，例如：

```json
{
  "inbounds": [
    {
      "port": 10808,
      "protocol": "socks",
      "settings": {},
      "sniffing": {
        "enabled": true,
        "destOverride": ["http", "tls", "quic", "dns"],
        "routeOnly": true
      }
    }
  ]
}
```

### 7.2 协议模板（每个协议一个规则）

以下片段都是 `routing.rules` 内的单条规则模板。

#### `http1`

- 用途：匹配 HTTP/1 流量
- 规则：

```json
{
  "protocol": ["http1"],
  "destination": "http1-out"
}
```

#### `http2`

- 用途：匹配 HTTP/2 流量
- 规则：

```json
{
  "protocol": ["http2"],
  "destination": "http2-out"
}
```

#### `tls`

- 用途：匹配 TLS 流量（可配合 `attrs.tls_sni/tls_version/ja4`）
- 规则：

```json
{
  "protocol": ["tls"],
  "destination": "tls-out"
}
```

#### `dot`

- 用途：匹配 DNS over TLS（DoT）
- 说明：`dot` 只用于协议选路，不产出 `domain`，不用于 `destOverride`
- 规则：

```json
{
  "protocol": ["dot"],
  "destination": "dot-out"
}
```

#### `ech`

- 状态：**ECH 嗅探已停用**。`0xfe0d` 扩展存在、外层结构合法都不能证明使用了真实 ECH（GREASE 同样满足），因此不再据此分类、改写 SNI 或生成标签。
- 全局 `sniffer.protocols` / `excludeProtocols` 中的 `ech` 仍可加载，但编译时总是被移除；只写 `ech` 不会激活其他识别器或读取数据。
- 嗅探器不再写入 `attrs.ech` 与 `tls_outer_sni`。规则中的 `ech:present`（旧写法 `ech`）保留以兼容旧配置，但正向条件不会因嗅探结果命中；`!ech:present` / `!ech` 基本总是成立，不能理解为“已证明没有 ECH”。
- TLS 解析把该扩展当作普通扩展：仍校验扩展边界、仍计入 JA4 指纹，不改写转发字节；明文 SNI、ALPN、TLS 版本照常输出，并按普通 TLS / QUIC 的域名覆盖规则处理。
- 不影响 TLS 传输自身的 ECH 配置（`streamSettings.tlsSettings`）。停用嗅探不等于在网络上禁用 ECH。

#### `quic`

- 用途：匹配 IETF QUIC 流量，不自动包含旧版 `gquic`
- 规则：

```json
{
  "protocol": ["quic"],
  "destination": "quic-out"
}
```

#### `gquic`

- 入口：`common/protocol/gquic/sniff.go` → `SniffGQUIC`；分类名为 `gquic`，与 `quic` 独立。
- 全局 `sniffer.protocols` 缺省时默认开启；已有显式数组需要添加 `gquic`。`excludeProtocols:["gquic"]` 单独关闭它；`enabled:false` 关闭全部嗅探。路由规则不能重新开启它。
- 支持旧版 Google QUIC Q034–Q043：要求版本位和完整 CID，验证包号字段、offset=0 的 STREAM-1、完整 CHLO、严格递增且无重复的标签、非递减且不越界的值偏移、VER 标签，以及整个数据报的 96 位 FNV 校验和。Q037 起校验含 `Client` 后缀，Q039 起传输字段改为大端，Crypto 标签表仍为小端。
- 安全 SNI 转小写并去除末尾点，交给既有 `routing.domainRecover` 顺序使用，不改 DNS 关联优先级。二进制、控制字符、非法 hostname 和 IP literal 不写入域名；结构及校验通过时仍可仅输出 `gquic`。不生成 TLS 版本、ALPN 或 JA4。
- 只读取**首个 UDP 数据报**，即使一次批量读取了多包，也不会将它们拼起来校验。完整 CHLO 必须位于一个 STREAM frame；允许前后 PADDING/PING。跨 frame/跨数据报分片、ACK 等其它 frame、Q033 及更老版本、Q044+ 混合格式不在本次覆盖范围。
- 4096 B 数据报、128 个 CHLO 标签是实现的资源预算，不是协议规范上限。快速门控未命中或校验失败时继续现有 UDP 分支；不新增每协议 goroutine、payload 副本、计时器或 Flow 状态，也不为残缺 gQUIC 数据报申请补读。
- 适用于普通 TProxy 和 eBPF 等保留 UDP 数据报的入口，**不依赖 eBPF**。已进入加密阶段或迁移后看不到 CHLO 的连接不会因 `0c/18` 包头、端口或长度而命中；双向/多包行为关联不属于这个 protocol sniffer，本次未新增 `flow:gquic`。
- FNV 是公开校验算法，不是密码学身份认证。`gquic` 也不能证明具体应用、HTTP/3 或某个厂商。

匹配旧版 gQUIC 的路由规则示例（`gquic-out` 替换为实际出站标签）：

```json
{
  "protocol": ["gquic"],
  "destination": "gquic-out"
}
```

需要两种 QUIC 都匹配时显式写 `"protocol": ["quic", "gquic"]`。
旧规则 `protocol:["quic"]`、`excludeProtocols:["quic"]` 的范围不扩大。

格式参考：[Chromium ClientHello 解析说明](https://docs.google.com/document/d/1GV2j-PGl7YGFqmWbYvzu7-UNVIpFdbprtmN9tt6USG8/preview)、[QUIC Crypto 标签格式](https://docs.google.com/document/d/1g5nIXAIkN_Y-7XJW5K45IblHd_L2f5LTaDUDwvZ5L6g/preview)、[Chromium 历史 NullEncrypter](https://github.com/chromium/chromium/blob/58.0.3029.110/net/quic/core/crypto/null_encrypter.cc)。

#### `dns`

- 用途：匹配 DNS 嗅探结果（需全局启用 `dns` detector）
- 校验入口：`common/protocol/dns/sniff.go`。只识别客户端普通 QUERY：`QR=0`、`OPCODE=0`、`QDCOUNT=1`，允许 RD/AD/CD；响应、无 Question 的查询、UPDATE/NOTIFY、多 Question mDNS 等不在此 detector 的识别范围。不命中不等于报文被防火墙阻断。
- 先检查头部，再验证完整 QNAME、QTYPE/QCLASS、记录数量、资源记录边界和 EDNS 选项长度；必须恰好消费本份 DNS 报文，不能仅因第一个 Question 可以解码就成功。Authority 仅接受 IXFR 的单条 SOA。
- UDP 按完整数据报校验，不用下一数据报补齐；TCP 按 2 字节长度前缀验证第一份报文，支持分段与粘包。只有未完整且当前头部仍可能有效的 TCP 报文才返回 `ErrProtoNeedMoreData`，不会新建超时器。
- 支持 EDNS(0)/OPT、DO、Cookie、ECS、Padding 及长度合法的未知选项；拒绝重复 OPT、越界/循环压缩指针、错误 RDLENGTH 和尾随垃圾。压缩名称展开上限为 255 字节，128 次指针跳转是检测器的资源预算，不是 DNS 标准限制。
- 查询名使用单次 ASCII 校验与小写转换，保留 `_service._tcp`、Punycode 等路由名称。合法根查询或含二进制标签的 DNS 仍可标记 `dns`，但 `Domain` 为空，不把控制字符、转义标签或乱码写作路由域名。
- 普通查询、OPT 及常见附加记录在发布结果前不分配对象；其他已知复杂 RDATA 复用已有 DNS 解析器。只做结构识别，不验证 DNSSEC 签名或 TSIG MAC，也不认证 DNS Cookie。
- 不依赖目标端口 53，不限 eBPF 模式；全局开关、resolver 顺序和 DNS 仅影响 `RouteTarget` 的语义不变。
- 规则：

```json
{
  "protocol": ["dns"],
  "destination": "dns-out"
}
```

#### `fakedns`

- 用途：匹配“目标假 IP 能在 FakeDNS 中查到域名、且载荷识别器都没有命中”的连接。
- 假 IP 命中且载荷也被识别时，协议值是载荷协议（如 `tls`），域名取 FakeDNS 记录；此时 `protocol: ["fakedns"]` 不会命中。
- 需要全局 `sniffer` 选中 `fakedns`（缺省即选中）并配置 [FakeDNS](/config/fakedns.md)。`fakedns+others` 只作为入站 `destOverride` 的兼容写法（等同 `fakedns`），不会作为协议值出现。
- 规则：

```json
{
  "protocol": ["fakedns"],
  "destination": "fakedns-out"
}
```

#### `socks4` / `socks5`

- 用途：匹配 SOCKS 握手流量
- 规则：

```json
{
  "protocol": ["socks4", "socks5"],
  "destination": "socks-out"
}
```

#### `ssh`

- 用途：匹配 SSH 流量
- 规则：

```json
{
  "protocol": ["ssh"],
  "destination": "ssh-out"
}
```

#### `mtproto`

- 用途：匹配 MTProto
- 规则：

```json
{
  "protocol": ["mtproto"],
  "destination": "mtproto-out"
}
```

#### `rdp`

- 用途：匹配 RDP
- 规则：

```json
{
  "protocol": ["rdp"],
  "destination": "rdp-out"
}
```

#### `mqtt`

- 用途：匹配 MQTT
- 规则：

```json
{
  "protocol": ["mqtt"],
  "destination": "mqtt-out"
}
```

#### `postgres` / `postgres+ssl` / `postgres+gssenc` / `postgres+cancel`

- 用途：匹配 Postgres 系列
- 规则（全匹配）：

```json
{
  "protocol": ["postgres"],
  "destination": "pg-out"
}
```

- 规则（只匹配 SSL）：

```json
{
  "protocol": ["postgres+ssl"],
  "destination": "pg-ssl-out"
}
```

#### `redis`

- 用途：匹配明文 Redis RESP 客户端请求
- 识别限制：首个请求必须是 RESP Array，首个 Bulk String 命令需为常用 Redis 命令；不按 6379 端口判断。
- 规则：

```json
{
  "network": "tcp",
  "protocol": ["redis"],
  "destination": "redis-out"
}
```

#### `mmtls`

- 用途：匹配微信 MMTLS TCP Longlink record
- 识别限制：只检查 record 层特征和结构，不解密业务内容；封装在 HTTP body 内的 Shortlink 不在此分支识别。
- 规则：

```json
{
  "network": "tcp",
  "protocol": ["mmtls"],
  "destination": "mmtls-out"
}
```

#### `libp2p`

- 用途：匹配 TCP multistream、QUIC ALPN `libp2p` 或 libp2p WebRTC STUN。
- 规则：

```json
{
  "protocol": ["libp2p"],
  "destination": "libp2p-out"
}
```

#### `bittorrent`

- 用途：匹配 BitTorrent TCP 明文握手、uTP 和 UDP Mainline DHT（BEP 5）。
- DHT 查询严格校验事务 ID、消息类型、20 字节节点 ID，以及各方法必需的
  `target` / `info_hash` / `token` / `port` 字段；仅出现 `get_peers` 字符串不会命中。
- 规则：

```json
{
  "protocol": ["bittorrent"],
  "destination": "bt-out"
}
```

#### `stun` / `turn`

- 用途：匹配 STUN/TURN
- 规则：

```json
{
  "protocol": ["stun", "turn"],
  "destination": "stun-turn-out"
}
```

#### `zerotier`

- 用途：匹配 ZeroTier
- 规则：

```json
{
  "protocol": ["zerotier"],
  "destination": "zerotier-out"
}
```

#### `wireguard`

- 用途：匹配 WireGuard
- 规则：

```json
{
  "protocol": ["wireguard"],
  "destination": "wireguard-out"
}
```

#### `ntp`

已知 UDP/123 目标时可识别只填写首字节的简化请求。嗅探负责分类，授时由 NTP 出站处理。

- 用途：匹配 NTP
- 规则：

```json
{
  "network": "udp",
  "port": 123,
  "protocol": ["ntp"],
  "destination": "ntp-out"
}
```

#### `ikev2`

- 用途：匹配 IKEv2
- 规则：

```json
{
  "protocol": ["ikev2"],
  "destination": "ikev2-out"
}
```

#### `dtls`

- 用途：匹配 DTLS
- 规则：

```json
{
  "protocol": ["dtls"],
  "destination": "dtls-out"
}
```

### 7.3 attrs 模板（TLS 相关常用）

#### JA4 标签匹配

`routing.rules.attrs.ja4` 的匹配规则：

1. 值是标准 JA4 指纹：按指纹精确匹配。  
2. 值不是指纹：按 `ja4.db` 标签匹配（命中该标签下任一指纹即匹配）。  
3. 标签匹配大小写不敏感（内部会归一化为小写）。

直接写标签本身。旧写法 `ja4:xxx` / `ext-ja4:xxx` 不再解析，整串会被当作标签名查找。

```json
{
  "attrs": {
    "ja4": "threat:malware"
  },
  "destination": "block"
}
```

或匹配更细标签：

```json
{
  "attrs": {
    "ja4": "ua:family:chromium-597"
  },
  "destination": "proxy"
}
```

#### TLS 版本 + 是否有 SNI

```json
{
  "attrs": {
    "tls_version": "^1\\.3$",
    "tls_sni": "^1$"
  },
  "destination": "direct"
}
```

## 8. 排错（最常见）

1. DNS 不生效：确认全局 `protocols` 包含 `dns`，且未被 `excludeProtocols` 排除。
2. JA4 不生效：确认全局 `attributes` 未排除 `ja4`，且 TLS/QUIC detector 已启用；按标签匹配时还需资源目录中有 `ja4.db`。
   同时确认未使用旧写法 `ja4:xxx` / `ext-ja4:xxx`（旧写法整串会被当作标签名查找；当前直接写标签，如 `threat:malware`）。  
3. 命中率低：先检查是否走错网络分支（TCP/UDP），再看首包是否过短导致超时。  
