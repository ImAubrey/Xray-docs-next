# AXPath

> AXPath 是 Acore 独有的多路径层，两端都必须是 Acore，与上游 Xray-core 不互通。当前线协议为 HELLO v4，协议与资源契约见 [`docs/design/AXPATH_V4_CREDIT.md`](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md)。本页描述 v4 的行为；旧版（v2）机制只在“协议细节”末尾的历史说明中列出。

AXPath 把一个逻辑连接承载在多条并行的 TCP 子连接（subflow）上。发送端在用户态把字节流切分为不超过 `chunkSize` 的数据段（segment），用连接级 Data Sequence Number（DSN，字节偏移）标记，按估计的到达时间把每个数据段交给最合适的子流；接收端按 DSN 重排并拼接回连续的字节流。

## 启用 AXPath

在客户端和服务端的 `streamSettings` 里设置 `"axpath": true`。用 `network` 选择每条子流使用的传输方式，支持 `raw`、`ws` 和 `httpupgrade`，其他传输与 AXPath 组合时配置报错。每条子流先建立选定的传输和 TLS 等安全层，再进行 AXPath 握手，代理协议使用 AXPath 重组后的字节流。

`"axpath": true` 写法、地址组（`serverGroup`）、[入口组](#入口组)（`serverGroups`）和[冗余子流与低质量入口排除](#冗余子流与低质量入口排除)从 v2026.11.21-mux.1 起提供；v2026.11.13 只支持旧写法 `"network": "axpath"`。

- 只写 `axpathSettings` 而不写 `"axpath": true` 时，AXPath 不会启用（旧写法 `"network": "axpath"` 除外）。
- 安全层沿用所选传输的规则：TLS 可用于所有子流传输；REALITY 只能与 `raw` 组合。
- 旧配置中的 `"network": "axpath"`（别名 `ax-path`、`ax_path`）仍可读取：子流为 TCP 连接，由 AXPath 自己完成 TLS/REALITY 握手，效果相当于 `raw` 承载。
- 出站使用 AXPath 时会强制启用 Mux：未配置或关闭 Mux、或 `concurrency` 不大于 0 时，按并发 `64` 启用，`xudpProxyUDP443` 未填写时为 `"reject"`；显式的正数 `concurrency` 保留。VLESS 出站的 `flow` 为 XTLS Vision 时配置报错，因为 Vision 不能承载 Mux。
- 启用 AXPath 时，子流使用的 `ws`、`httpupgrade` 不使用 Early Data（`ed`），`ws` 也不经过 Browser Dialer。

以下是客户端的 `streamSettings` 示例。服务端使用相同的传输、路径和 AXPath PSK，可省略出站专用的 `serverGroup`。

```json
{
  "network": "ws",
  "security": "tls",
  "wsSettings": { "path": "/multipath" },
  "axpath": true,
  "axpathSettings": {
    "subflows": 6,
    "serverGroup": {
      "members": [
        { "address": "192.0.2.10", "port": 443 },
        { "address": "192.0.2.11", "port": 8443 },
        { "address": "2001:db8::10", "port": 443 }
      ]
    }
  }
}
```

### 地址组与双栈

地址组 `serverGroup` 列出同一个 AXPath 服务端监听器的多个入口，成员的 `address` 可以是 IP 或域名。每个入口只替换实际拨号使用的地址和端口。节点地址继续用于默认 TLS SNI 和 HTTP Host，可通过对应传输或安全配置覆盖。所有入口须汇聚到共享同一会话表的 AXPath 监听器，例如多条 CDN 或中转线路指向同一个入站。入口多于一个（无论来自地址组还是下文的 DNS 解析），或地址组中有域名成员（解析后地址可能增加）时，客户端校验服务端返回的监听器标识后才让子流承载数据，所以两端都需要支持监听器标识扩展的 Acore（v2026.11.21-mux.1 起）；这样的会话也不使用 0-RTT 早期数据。`serverGroup` 相当于只有一组的 [`serverGroups`](#入口组)。

省略 `serverGroup` 和 `serverGroups` 时，内核按 DNS 策略解析节点域名，并使用解析得到的 A/AAAA 地址和节点端口，最多保留 4 个去重后的 IP/端口，双栈时至少保留各一项。使用地址组时没有这个限制，每个地址族最多使用与该族拨号子流数（`subflows` 加冗余子流）相同数量的地址。子流在各自族内按列表轮询。单栈保持 `subflows` 条，双栈每族各保持 `subflows` 条，所以上例保持 IPv4 6 条、IPv6 6 条；每轮补齐时每族另拨 3 条冗余子流，筛选后回到 6 条（见[冗余子流与低质量入口排除](#冗余子流与低质量入口排除)）。重连可尝试该族的其他入口，已就绪子流按估计的到达时间调度。逐子流 `paths` 配置按同样的顺序应用到两个地址族。

## 入口组

客户端可以用 `serverGroups` 为同一个 AXPath 监听器配置多个入口组。每组是一组入口地址（IP 或域名）和端口，例如位于不同网络的中转：

```json
"axpathSettings": {
  "subflows": 6,
  "serverGroups": [
    { "members": [ { "address": "hk-entry.example.com", "port": 443 }, { "address": "198.51.100.10", "port": 443 } ] },
    { "members": [ { "address": "jp-entry.example.com", "port": 8443 } ] },
    { "members": [ { "address": "2001:db8::20", "port": 443 } ] }
  ]
}
```

- 一个会话只使用一个入口组。全部子流，包括冗余、补齐和重连，都只拨该组的地址，不跨组；路径质量也只在组内比较。
- 客户端对每组最多 3 个地址做一次握手计时：使用 TLS 或 REALITY 时只记录安全层握手本身的耗时，不含 DNS 解析和 TCP 连接；没有安全层时记录 TCP 连接耗时。连接测完即关闭。各组取中位数排序。计时每 10 分钟重做一次，某组建立会话失败后也会尽快重做。
- 组数多于 `keepGroups`（默认 2）时，只保留最快的 `keepGroups` 组。首次计时最多等待约 8 秒，其余组的结果在后台补齐。掉出保留集合的组，其会话不再接收新流，空闲后关闭。
- 组数不超过 `keepGroups` 时全部保留，首次建连不等待计时，计时在后台进行，只用于排序和观测。
- 新会话进入保留组中现有会话最少的一组，相同时选更快的组。
- 域名入口由客户端 DNS 同时解析两个地址族。补齐子流时重新解析，新结果在前、已知地址在后合并。解析失败的域名按名称拨号，交给子出站或系统解析。
- 单组的 `serverGroup` 继续可用。两者同时存在时以 `serverGroups` 为准。

## 冗余子流与低质量入口排除

客户端每一轮补齐都比 `subflows` 多拨 `sparePercent`（默认 50%，向上取整；每个地址族连同冗余最多 16 条）。`subflows` 为 6 时拨 9 条。本轮结束、路径传输 10 秒后，按 RTT、速率、重传退避和 low 标记关闭最差的多余路径，回到 6 条。关闭的多余槽位不会单独重拨。会话低于 `subflows` 条时才开始下一轮：可能增加地址的会话先重新解析并合并地址，再补齐到 9 条，然后再次筛选。配置了 `paths` 或关闭 `reconnect` 时不拨冗余子流。

服务端在自身 `subflows` 基础上多接受 50% 的子流（向上取整，每个地址族最多 16 条），这一比例固定，与服务端的 `sparePercent` 无关。旧版或上限更小的服务端拒绝时，客户端立即按 `subflows` 条重拨，并在 30 分钟内不再向该服务端尝试冗余。

`excludeLowQuality`（默认开启）每 5 秒比较一次会话内的路径，比较前先刷新各路径的内核计数。路径在一个周期内满足以下任一条件即记一次 low：

- RTT 超过会话中位数 2 倍且高出 20 ms；
- 内核卡在重传退避（已超过第一次超时，或本周期内没有任何字节被确认）；
- 迟到补洞（其他路径等它送达缺口超过 4 个最短路径 RTT、至少 100 ms）不少于 2 次。

low 记的是连续周期数，一个周期正常就清零。一个入口地址的多数路径 low，就算该地址 low；超过一半的地址同时 low（只有一个地址时为多数路径 low）视为共享瓶颈，不关闭任何路径。否则连续 low 至少 2 次且高于会话平均值的路径会被关闭，其入口地址在本入口组内排除 10 分钟，重复排除依次加倍，最长 1 小时。排除期内补齐不再拨该地址，过期后在下一次补齐时重新参与筛选。不会排除最后一个可用地址；这种地址（例如只有一个入口地址）上的路径因 low 被关闭后，30 秒内不再关闭它的其他路径，避免受限速的单地址链路每个周期都换子流。没有入口组时，排除只对当前会话生效。

以上是 v2026.11.29 的判定规则。v2026.11.29 修正了低 RTT 链路和共享限速链路上把正常路径判为 low 的问题，并改为按入口地址判断共享瓶颈；更早的发布在这些链路上可能频繁替换子流。

## 协议细节

当前实现的组件关系、建连/重连时序、发送与接收状态机、资源边界和失败行为见
[`docs/design/AXPATH_ARCHITECTURE.md`](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md)。

- 握手：每条子流先完成所选传输与安全层，再交换 64 字节的 HELLO（v4）。服务端按会话 ID 把子流归入同一会话，首条子流创建会话；之后加入的子流必须与会话的线协议参数一致。
- 0-RTT：只有一个入口时，新会话的客户端写出 HELLO 后不等服务端回复即可发送首个数据段，服务端回复确定接收额度后再继续；对端不支持时退回为等待回复后再发送。
- 调度：每个数据段交给估计最早到达对端的子流。估计来自内核的 TCP_INFO（投递速率、未发出字节、在途字节、RTO 退避）；明显更慢的子流保持连接但暂不分配数据，其积压明显迟到时整体搬到更快的子流。
- 重发：丢包首先由各子流自己的 TCP 恢复。AXPath 只在三种情况下再发一个数据段：承载它的子流断开；它所在子流的积压被搬走；它是对端累计确认等待的队头，且比估计到达晚了约 4 个最短 RTT（轻载小帧为 1 个）。接收端丢弃后到的副本。
- 接收额度（credit）：接收端预先预留接收内存，并向发送端通告可写入的 DSN 右缘；应用读取后才释放新的额度。应用停止读取时发送端阻塞，形成端到端背压。
- 拥塞控制：客户端子流在未设置 `sockopt.tcpCongestion` 时请求内核使用 bbr（不可用时保持系统默认）。Linux 服务端加载了 TCP Brutal 内核模块时，默认对每条子流按恒定速率发送，见 `down` 与 `brutal`。
- 断流恢复：所有子流都断开时，会话在 `resumeTimeoutMs` 内保留，期间有新子流加入则逻辑连接继续，超时则关闭。服务端会在一段时间内（`2 × resumeTimeoutMs`，至少 20 秒）拒绝已关闭会话的重连子流。
- 连接语义：支持读写 Deadline、`CloseWrite` 和 `CloseRead`。写半关闭携带最终 DSN，即使 CLOSE 帧跨路径先到，接收端也会先交付完整尾部数据再返回 EOF。完整 `Close` 立即返回，会话在后台继续发送，直到对端确认全部数据并明确确认 FIN；两个阶段各以 `resumeTimeoutMs` 为限。
- 空闲收缩：客户端 Mux 报告没有活动流时，会话只保留 1 条子流（`booster` 路径最先关闭），有新流时立即并行补齐。保留条数由环境变量 `ACORE_AXPATH_IDLE_SUBFLOWS` 设置（0–255，`0` 表示不收缩），只在客户端启用 `reconnect` 时生效。
- 全局保护：进程内接收额度预算默认 1 GiB，服务端全局最多 1024 个会话，每个监听器最多并行处理 256 个握手，分别由 `ACORE_AXPATH_RECEIVE_CREDIT_MB`、`ACORE_AXPATH_MAX_SERVER_SESSIONS`、`ACORE_AXPATH_MAX_PENDING_HANDSHAKES` 调整（见[调参建议](#调参建议)）。握手本身受 `joinTimeoutMs` 和上层 context deadline 约束。
- 安全：TLS/REALITY 在每条子流上独立握手；`psk` 只用于 HELLO 认证，不加密也不认证之后的数据，不能替代 TLS/REALITY。

服务端只接受 v4 的 HELLO。客户端只在一种情况下退回 v3：使用旧写法 `"network": "axpath"`、没有配置 `serverGroup` / `serverGroups`、且节点地址只对应一个入口时，如果对端关闭了 v4 握手（EOF）或以 `unsupported hello version` 拒绝，客户端改用 v3 HELLO 重拨，并在进程内记住该服务端地址使用 v3。v3 会话不使用接收额度、冗余子流和 0-RTT 早期数据。`"axpath": true` 写法和多入口会话没有这一回退，两端都必须使用 AXPath v4 的 Acore。

服务端的 `subflows` 和 `chunkSize` 是对客户端取值的上限：客户端声明的子流数超过服务端 `subflows` 加 50%（为冗余子流预留，每族最多 16 条），或 `chunkSize` 超过服务端的值时，握手被拒绝；服务端省略时上限分别为每族 16 条和 1 MiB。`paths` 只控制本机如何拨出各条子流，不会发送给对端，因此两端可以不同，纯服务端也可以省略。

::: info 历史说明（v2）
以下机制属于旧版 AXPath，已在 v3/v4 中移除，只为阅读旧日志和旧分析保留：SACK（`ackMaskBits`）、同路径 PING/PONG 与“静态容量权重 × 动态健康权重”的调度、`weight`/`mode`/`activationThresholdBytes` 参与的 preferred/booster 调度、每路径 `maxQueuePerFlow` 帧队列与 32 帧 / 256 KiB 批量写、SACK 驱动的推测性跨路径修复与“每个 DSN 最多 16 次硬故障修复”、进程内顺序/乱序数据各 512 MiB 的共享预算。对应的配置字段仍会被解析以兼容旧配置，但不再影响 v4 的行为。
:::

## AXPathObject

`AXPathObject` 对应传输配置的 `axpathSettings` 项。

```json
{
  "subflows": 4,
  "chunkSize": 65536,
  "maxInflightBytes": 134217728,
  "joinTimeoutMs": 16000,
  "resumeTimeoutMs": 10000,
  "reconnect": true,
  "psk": "",
  "fec": "auto",
  "fecDataShards": 16,
  "fecParityShards": 1,
  "down": "100 mbps",
  "brutal": true,
  "qualityRotation": false,
  "qualityGroups": [[0, 1], [2, 3]],
  "serverGroup": {
    "members": [
      { "address": "192.0.2.10", "port": 443 }
    ]
  },
  "keepGroups": 2,
  "sparePercent": 50,
  "excludeLowQuality": true,
  "splitDirection": false,
  "paths": [
    { "name": "wan-a", "direct": true, "interface": "eth0", "sourceAddress": "192.0.2.10", "mark": 100 },
    { "name": "vless-a", "outboundTag": "vless-child-a" },
    { "name": "trojan-b", "outboundTag": "trojan-child-b" },
    { "name": "wan-b", "direct": true, "interface": "eth1" }
  ]
}
```

示例同时列出了客户端与服务端字段，实际配置时按字段说明分别填写。

> `subflows`: number

每个可用地址族保持的并行子流数量，范围 `1-16`（大于 16 按 16），默认 `4`（开启 `splitDirection` 且未显式配置时默认 `8`，即上行与下行各 4 条）。双栈会话最多 32 条子流。客户端补齐时另拨 `sparePercent` 的冗余子流，见[冗余子流与低质量入口排除](#冗余子流与低质量入口排除)。服务端按该值加 50% 接受客户端的子流，见上文。

> `chunkSize`: number

单个数据段（segment）的最大字节数，范围 `1024-1048576`（超出时取边界值），默认 `65536`。服务端的值是允许客户端使用的上限。

> `maxInflightBytes`: number

本端每个会话接收额度预留的上限，范围 1 MiB–512 MiB（超出时取边界值），默认 `134217728`（128 MiB）。

会话实际预留 `min(maxInflightBytes, 子流数 × max(4 MiB, 64 × chunkSize))`，默认 4 条子流时为 16 MiB，因此调大该值超过这个乘积不会增加额度；调小可以降低服务大量会话时的内存占用。预留在会话存续期间不释放；进程预算不足时新会话的预留逐次减半，不足一个 `chunkSize` 时建立失败。发送窗口按各子流的速率和 RTT 动态计算，不受该值直接控制。

> `joinTimeoutMs`: number

客户端 Dial 时等待至少 1 条子流就绪的超时时间（毫秒），也是两端每条子流完成安全层与 HELLO 握手的时限。范围 `500-600000`，默认值 `16000`。

> `resumeTimeoutMs`: number

所有子流都断开后保持会话可恢复的时间（毫秒），同时限制关闭时等待对端确认的时长。最大 `600000`，默认值 `10000`。

> `reconnect`: true | false

仅客户端。是否自动补齐/重连子流。默认值 `true`。客户端会在 HELLO 中声明自己会重连，服务端只对这样的客户端做质量轮换；空闲收缩也只在启用时生效。

> `psk`: string

可选 PSK，用于 HELLO 认证（截断为 16 字节的 HMAC-SHA256），两端必须一致。空字符串表示禁用。

> `fec`: "auto" | "on" | "off"

跨子流前向纠错（补包），默认 `auto`。也接受 `always`（同 `on`）和 `none`（同 `off`），不区分大小写。在 HELLO 中协商：任一端为 `off` 时整条会话不使用 FEC 帧。每端按自己的 `fec`、`fecDataShards`、`fecParityShards` 决定自己发送的校验帧。

发送端把新数据帧按最多 `fecDataShards` 个一组，组满或空闲约 1/4 个最短 RTT 后为本组发送 `fecParityShards` 个校验帧（GF(2^8) Cauchy 系统码，第一个校验帧为 XOR）。成员和校验帧都按预计到达时间选子流，已带本组成员的子流晚算半个 RTT，所以它们会尽量分散到不同子流，但不会为此去等一条慢子流。某条子流因内核重传卡住时，接收端用其他子流上的成员与校验帧直接重建缺失的帧，不必等待该 TCP 的重传。校验帧不确认、不重传。

- `auto`：只在出现丢包信号（内核重传计数增长、累计确认迟到约两个 RTT、队头重发、接收端缺口超过一个 RTT）后约 32 个最短 RTT 内，且会话没有占满链路时发送校验帧；无丢包时不产生额外流量（数据帧只多 6 字节组标记）。
- `on`：每组都发送校验帧。
- `off`：不协商 FEC。限速链路上校验帧会占用一部分发送速率，更看重吞吐的节点可以关闭。

另外，会话轻载时，不超过 `chunkSize / 4` 的小帧（例如交互式的小请求和小响应）会在其他子流上再发 1 份，占用极低时再发第 2 份，接收端按 DSN 去重。这一复制只看本端模式：`on` 时始终进行，`auto` 时只在丢包信号期间进行，`off` 时不进行；不需要协商。

只有 1 条可用子流时不发送校验帧。

> `fecDataShards`: number

每组数据帧数，范围 `1-32`，默认 `16`。超出范围时配置报错。

> `fecParityShards`: number

每组校验帧数，范围 `1-8`，默认 `1`。超出范围时配置报错。一组内任意不超过该数量的迟到帧都可重建；开销约为 `fecParityShards / fecDataShards`，默认组合约 6%。实验室（20% 丢包、100 ms）里 6+2 会让吞吐下降 15% 以上，16+1 与关闭 FEC 持平。

> `down`: string

仅客户端。本链路的下载带宽，格式与 [Hysteria](/config/transports/hysteria.md) 的 `up`/`down` 相同，例如 `"100 mbps"`。在 HELLO 中告知服务端；服务端启用 TCP Brutal 时按该速率向此客户端发送（低于 500 kbps 按 500 kbps，最高 8 Gbps），不随丢包退让。省略时服务端自动测量速率。

> `brutal`: true | false

仅服务端。是否用 TCP Brutal 发送，默认开启。只在 Linux 且加载了 TCP Brutal 内核模块时生效，否则保持系统的拥塞控制；设为 `false` 关闭。每条子流单独测速和限速；客户端未通告 `down` 时，服务端根据实际投递情况自动选择速率。

> `qualityRotation`: true | false

仅服务端。下行质量轮换，默认关闭。开启后，服务端在同一组可比较的子流中，把单位忙碌时间投递量远低于同伴、且有对应症状（无进展、重传明显偏多或延迟明显偏高）的子流按断开处理：数据搬到其他子流，客户端重新拨号，从而换一条新的 TCP 连接。整组同时变差时视为共享瓶颈，不轮换；同一会话一次最多轮换一条，被轮换的子流有冷却时间。只对启用 `reconnect` 的客户端生效，需要内核提供 TCP_INFO 的发送受限统计（Linux 4.10 及以上）。

开启时必须同时填写 `qualityGroups`，否则配置报错。

> `qualityGroups`: [[number]]

仅服务端。质量轮换的可比较分组，每组是若干子流 ID（从 0 开始，与客户端 `paths` 的顺序一致；双栈时 IPv6 子流的 ID 为 `subflows` 到 `2 × subflows - 1`）。只把共用同一出口、同一速率等级和容量的子流放在一组。每组至少 2 个不同的 ID，一个 ID 只能属于一组，最多 16 组；不在任何组中的子流不参与比较。服务端不会根据地址推断分组。

> `serverGroup`: \{"members": [\{"address": string, "port": number\}]\}

仅客户端。同一 AXPath 服务端监听器的多个入口，见[地址组与双栈](#地址组与双栈)。`address` 为 IP 地址或域名（字母、数字和连字符组成的各级标签），`port` 范围 `1-65535`；填写 `serverGroup` 时至少要有一个成员。成员超过 16 个时只使用前 16 个，并打印告警。同时设置了 `serverGroups` 时忽略本字段。

> `serverGroups`: [\{"members": [\{"address": string, "port": number\}]\}]

仅客户端。入口组列表，见[入口组](#入口组)。最多 8 组，每组 1～16 个成员，超出时配置报错；成员写法同 `serverGroup`。一个会话只使用其中一组。

> `keepGroups`: number

仅客户端。组数多于该值时，按握手计时保留的组数，范围 `1-8`，默认 `2`，超出范围时配置报错。

> `sparePercent`: number

仅客户端。每轮补齐比 `subflows` 多拨的子流比例（百分比，向上取整），范围 `0-100`，默认 `50`，`0` 表示关闭，超过 100 时配置报错。配置了 `paths` 或 `reconnect` 为 `false` 时不生效。

> `excludeLowQuality`: true | false

仅客户端。是否关闭低质量路径并排除其入口地址，默认 `true`。规则见[冗余子流与低质量入口排除](#冗余子流与低质量入口排除)。

> `splitDirection`: true | false

仅客户端。上下行分离模式（积极避开 + 拥塞退路），默认 `false`。开启后客户端和服务端积极将本方发送的帧保留在本方向子流上：偶数槽位优先承载上行（客户端的数据、校验帧及对下行的确认与额度帧），奇数槽位优先承载下行（服务端发出的帧）；当同一地址族存在至少 2 个服务端入口地址时，上行与下行子流优先拨号互不重叠的两半地址（本方向地址全部不可达时回退到另一半），正常工况下避免同一连接或同一入口 IP 同时出现双向往返特征。当本方向子流全部出现拥塞（内核 RTO 退避、低质量标记、重度排队延迟、发送队列持续阻塞）或暂时断开时，调度器自动借用对端方向的普通子流作为退路保障吞吐与不断流，拥塞解除或重拨恢复后立即切回本方向子流。未显式指定 `subflows` 与 `paths` 时默认使用 `8` 条子流（4 上 4 下），至少需要 2 条 `subflows`（设为 1 时配置报错），开启后不再多拨 `sparePercent` 冗余子流，空闲收缩至少保留上行与下行各 1 条子流。服务端无需额外配置（且仅在下行子流上启用 TCP Brutal）；遇到旧版服务端时自动回退为双向子流。

> `paths`: array

可选的逐子流拨号表；提供时长度必须等于 `subflows`（最多 16 项），省略 `subflows` 时自动使用数组长度。双栈时同一张表按顺序应用到两个地址族。每项支持：

- `name`：仅用于诊断日志和快照。
- `outboundTag`：通过现有出站作为子路径，与 `sockopt.dialerProxy` 的解析规则相同，可以填出站标签或负载均衡标签。可使用能提供 TCP 字节流的 VLESS、VMess、Trojan、Shadowsocks、SOCKS、WireGuard 隧道等协议。
- `direct`：清除从 `streamSettings.sockopt.dialerProxy` 继承的代理并直接拨号；不能与 `outboundTag` 同时设置。
- `interface` / `sourceAddress` / `mark`：覆盖本路径的系统网卡、IPv4/IPv6 源地址与 `SO_MARK`。对非 freedom 的子出站，应在子出站自身的 `sockopt` 配置这些系统属性。
- `weight`（`1-1024`，默认 `1024`）、`mode`（`regular`（默认）、`preferred` 或 `booster`）、`activationThresholdBytes`（只能与 `booster` 一起使用）：仍会校验并出现在日志和快照中，但 v4 不再用它们调度。`mode` 目前唯一的作用是空闲收缩时优先关闭 `booster` 路径。

不要让 `outboundTag` 指回当前 AXPath 出站或形成 dialerProxy 环；直接指回当前出站链的会被拒绝，经过多个中间出站的间接递归仍需自行避免。AXPath 本身聚合 TCP 字节流；只能承载 UDP 的子出站不能直接作为子路径，但可以使用能承载到服务端 TCP 连接的隧道型出站。

> `ackMaskBits`: number

已废弃。v2 的 SACK 容量；v4 不再使用 SACK，该字段仍可解析，但不影响行为。

> `maxQueuePerFlow`: number

已废弃。v2 的每子流 DATA 队列长度；v4 每条子流固定为 2 帧深的 DATA 队列加控制队列，该字段仍可解析，但不影响行为。

## 调参建议

- `subflows`：默认 4。只有公网对单条 TCP 存在限速或拥塞窗口约束、而多条 TCP 的合计可用带宽更高时，聚合才可能超过直连单 TCP；如果单 TCP 已跑满同一物理瓶颈，多路径无法凭空提高容量，路径越多乱序压力越大。
- 接收额度：默认 4 条子流时每会话 16 MiB。高 BDP 链路需要更大额度时，增加 `subflows` 或 `chunkSize` 才会增大预留；服务大量客户端的服务端可以调小 `maxInflightBytes` 来降低每会话内存。
- 服务大量客户端：默认预算只够 64 个默认会话的完整预留，之后的新会话预留逐次减半。需要时调大 `ACORE_AXPATH_RECEIVE_CREDIT_MB`（1–1048576，单位 MiB）、`ACORE_AXPATH_MAX_SERVER_SESSIONS`（1–1048576）和 `ACORE_AXPATH_MAX_PENDING_HANDSHAKES`（1–65536）。这三个环境变量只在进程启动时读取一次；超过上限按上限取，0、负数或非整数使用默认值，两种情况启动时都会告警。限制触发时最多每 10 秒告警一次。预算是记账上限，不是预先分配的内存，调大之前要按并发大流会话数估算实际内存。
- `chunkSize`：降低可减小单个数据段的排队与重建粒度，但会增加帧开销与 CPU 开销。
- `fec`：丢包链路保持默认 `auto`；限速链路上更看重吞吐时可设为 `off`。
- 丢包严重的下行：在 Linux 服务端加载 TCP Brutal 内核模块，并在客户端填写 `down`。

## 调试

- 会话关闭：日志 `axpath: session closing: sid=… role=… reason=… err=…` 带有已发送/已确认 DSN、窗口、重发字节、子流替换次数、接收进度和 FEC 计数。
- 子流：debug 级日志 `axpath: subflow attached`（`id`、`replaced`、本地/远端地址、路径名）与 `axpath: subflow closed`（`op`、`err`、搬走的数据段数）。
- 资源限制：接收额度不足、会话数或握手数达到上限时输出 warning，并提示应调大的环境变量。
- 入口组与低质量排除：info 级日志 `axpath: ingress groups timed` 列出每次计时的排名与保留组；`axpath: path … closed for low quality` 给出被关闭路径的 low 次数、平均值、RTT 和被排除的地址。
- 程序化观测：AXPath 连接实现 `Snapshot() axpath.SessionSnapshot`；返回会话/路径、发送窗口与对端额度、按原因分类的等待、队头重发与搬移计数、FEC、内核视图和 Brutal 状态等无密钥快照，可通过匿名接口断言接入指标系统。快照还包含会话所在的入口组、保持的路径数、各路径的入口地址、TCP 连接耗时和 low 标记。`axpath.IngressSnapshots()` 返回各入口组的排名、是否保留、握手耗时、会话数和被排除的地址。
- Metrics：使用入口组的 AXPath 出站如果没有被 [observatory](/config/observatory.md) 观测，[`GET /nodes`](/config/metrics.md#节点-负载均衡-观测) 的 `statuses` 用入口组计时结果填充它的状态：最快的保留组的握手耗时作为延迟；没有任何组完成握手时标记为不可用。
- 开发场景下可参考仓库内 [`go-main/testing/scenarios/AXPATH_DEBUG.md`](https://github.com/ImAubrey/acore/blob/main/go-main/testing/scenarios/AXPATH_DEBUG.md) 的 1GiB 回环测试与故障注入用例，以及在 Linux 上用网络命名空间和 netem 构造真实丢包环境的 `go-main/testing/axlab/lab.sh`。
