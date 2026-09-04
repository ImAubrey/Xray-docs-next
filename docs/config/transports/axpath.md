# AXPath

AXPath 是一种基于多条并行 TCP 子连接（subflow）的传输层。它把一个逻辑连接在用户态切分为不超过 `chunkSize` 的数据段（segment），并用连接级 Data Sequence Number（DSN，字节偏移）标记；发送端把 segment 条带化到 `subflows` 条 TCP 子连接上发送；接收端按 DSN 重排并拼接回连续字节流。

当前实现的组件关系、建连/重连时序、发送与接收状态机、资源边界和失败行为见仓库内
[`docs/AXPATH_ARCHITECTURE.md`](https://github.com/ImAubrey/acore/blob/366c7404e4f7786a9fba638a34913d664abe84a7/docs/AXPATH_ARCHITECTURE.md)。

- 调度：单一调度器按字节加权公平地选择路径，并以约 256 KiB 的短 burst 保持批处理效率；每条 subflow 仍由独立 writer 并行发送。
- 修复：各 subflow 的 TCP 负责正常可靠传输。SACK 明确证明后续字节已先到且路径 RTT 偏斜保护期结束后，AXPath 最多进行一次推测性跨路径修复；不会运行第二套全窗口 RTO 重传。
- 容错：单条 subflow 掉线不会中断逻辑连接；若修复所用的具体 subflow 实例再次明确断开，同一未确认段仍可继续迁移。每个 DSN 最多经历 16 次硬故障修复，耗尽后关闭逻辑会话，避免发送窗口永久卡洞。
- 路径健康：同路径 PING/PONG 测量 RTT；有效权重为 `静态容量权重 × 动态健康权重 / 1024`。ACK 停滞、RTT 膨胀和每路径排队字节会触发降权/暂停；控制帧与探测不受 DATA 暂停影响。
- 断流恢复：当所有 subflow 都断开时，在 `resumeTimeoutMs` 内如果有新的 subflow attach，逻辑连接继续；超时则关闭。
- 连接语义：支持读写 Deadline、`CloseWrite` 和 `CloseRead`。写半关闭携带最终 DSN，即使 CLOSE 控制帧跨路径先到，接收端也会先交付完整尾部数据再返回 EOF。
- 全局保护：进程内分别限制顺序未读数据与乱序数据各 512 MiB；服务端全局最多保留 1024 个 AXPath 会话，每个监听器最多并行处理 256 个握手。握手本身受 `joinTimeoutMs` 和上层 context deadline 约束。
- 安全：`streamSettings.security` 支持 `"none"` / `"tls"` / `"reality"`，当启用 TLS/REALITY 时每条 subflow 独立握手；`psk` 仅用于 HELLO 认证，不替代 TLS/REALITY。

AXPath 协议不向后兼容，两端必须使用同一代 AXPath 实现（同一 Xray 版本/构建），混用会在握手阶段失败。

两端的 `subflows`、`chunkSize`、`ackMaskBits` 等线协议参数必须兼容；`paths` 只控制本机如何拨出各条子路径，不会发送给对端，因此两端可以不同，纯服务端也可以省略。

## AXPathObject

`AXPathObject` 对应传输配置的 `axpathSettings` 项。

```json
{
  "subflows": 4,
  "chunkSize": 65536,
  "ackMaskBits": 1024,
  "maxInflightBytes": 134217728,
  "maxQueuePerFlow": 64,
  "joinTimeoutMs": 16000,
  "resumeTimeoutMs": 10000,
  "reconnect": true,
  "psk": "",
  "paths": [
    { "name": "wan-a", "direct": true, "interface": "eth0", "sourceAddress": "192.0.2.10", "mark": 100, "weight": 1024, "mode": "preferred" },
    { "name": "vless-a", "outboundTag": "vless-child-a", "weight": 800 },
    { "name": "trojan-b", "outboundTag": "trojan-child-b", "weight": 800 },
    { "name": "wan-b", "direct": true, "interface": "eth1", "weight": 1024, "mode": "booster", "activationThresholdBytes": 262144 }
  ]
}
```

> `subflows`: number

并行 TCP subflow 数量。取值范围 `1-16`（大于 16 会被截断为 16），默认值 `4`。四流是当前经过验证的聚合基线；增加路径数通常也会增加 TCP 竞争与乱序压力。

> `chunkSize`: number

单个数据段（segment）的最大大小（字节）。AXPath 会按不超过该值切分字节流。默认值 `65536`。

> `ackMaskBits`: number

SACK 容量（bit），必须为 8 的倍数。

每个 SACK block 占 128 bit（`start` + `end` 两个 `uint64`），因此单个 ACK 最多可携带约 `ackMaskBits/128` 个 block（上限 64）。默认值 `1024`（最多 8 个 block）。

> `maxInflightBytes`: number

单方向允许的最大未确认（in-flight）字节数，同时也是接收端未读取的顺序队列与乱序队列各自的硬上限。应用读取停滞时，接收端会暂停推进 ACK，使发送端在窗口耗尽后等待，从而形成端到端背压。默认值 `134217728`（128 MiB）；增大它会提高每连接的最坏内存占用。

> `maxQueuePerFlow`: number

每条 subflow writer 的最大 DATA 排队帧数。默认值 `64`，按默认 64 KiB segment 计算约为每路径 4 MiB；控制帧使用独立队列。

> `joinTimeoutMs`: number

客户端 Dial 时等待至少 1 条 subflow 就绪的超时时间（毫秒）。默认值 `16000`。

> `resumeTimeoutMs`: number

当所有 subflow 都断开后，保持会话可恢复的时间（毫秒）。默认值 `10000`。

> `reconnect`: true | false

客户端是否自动补齐/重连 subflows。默认值 `true`。

> `psk`: string

可选 PSK，用于 HELLO 认证。空字符串表示禁用。

> `paths`: array

可选的逐 subflow 拨号表；提供时长度必须等于 `subflows`，如果省略 `subflows` 则自动使用数组长度。每项支持：

- `name`：仅用于诊断日志。
- `outboundTag`：通过现有 outbound 作为 child path，可使用已注册且能提供 TCP 字节流的 VLESS、VMess、Trojan、Shadowsocks、SOCKS、WireGuard 隧道等协议。
- `direct`：清除从 `streamSettings.sockopt.dialerProxy` 继承的代理并直接拨号；不能与 `outboundTag` 同时设置。
- `interface` / `sourceAddress` / `mark`：覆盖本路径的系统网卡、IPv4/IPv6 源地址与 `SO_MARK`。对非 freedom child outbound，应在 child 自身的 `sockopt` 配置这些系统属性。
- `weight`：静态容量权重，范围 `1-1024`，默认 `1024`；调度时再乘动态健康权重，因此弱链路不会因静态配置而掩盖实时退化。
- `mode`：`regular`（默认）、`preferred` 或 `booster`。`preferred` 在虚拟服务量相同时优先；`booster` 在仍有可用非 booster 路径且发送压力低于阈值时保持空闲。
- `activationThresholdBytes`：仅用于 `booster`，按整个会话的未确认字节数激活；默认 `262144`，显式设为 `0` 表示始终参与。若所有非 booster 路径不可用，booster 会忽略阈值立即兜底。

不要让 `outboundTag` 指回当前 AXPath outbound 或形成 dialerProxy 环，否则会递归拨号。AXPath 本身仍聚合 TCP 字节流；UDP-only child 不能直接作为子路径，但可以使用能承载到服务端 TCP 连接的隧道型 outbound。

## 调参建议

- `maxInflightBytes`: 至少覆盖整条聚合链路的 BDP，建议按 `目标带宽(byte/s) × RTT(s) × 2` 估算；这是整个逻辑连接共享的窗口，不是每条 subflow 各一份。丢包/乱序/高 BDP 场景可适当增大，但会增加内存占用与重传队列压力。
- `ackMaskBits`: 乱序更严重时可增大以携带更多 SACK block；过小会让缺口定位与跨路径修复变慢。
- `chunkSize`: 降低可减小修复粒度与乱序缓存压力，但会增加帧开销与 CPU 开销。
- `subflows`: 默认 4。只有公网对单 TCP 存在限速/拥塞窗口约束、而四条 TCP 的合计可用带宽更高时，四流聚合才可能超过直连单 TCP；如果直连单 TCP 已跑满同一物理瓶颈，隧道无法凭空提高容量。

发送端由一个调度器维护字节级虚拟服务，避免并发 worker 争抢同一快速路径；每条 subflow 会批量写入最多 32 个 frame 或约 256 KiB。裸 TCP 使用向量写，TLS/包装连接使用池化连续缓冲合并，避免每个 AXPath segment 单独触发一次 TLS 写入。

## 调试

- 卡住：关注日志 `axpath: send window full`（通常表示 in-flight 达到 `maxInflightBytes` 且 `last_data_ack` 长时间不前进）；同时比较 `srtt`、`rto` 与 `last_ack_age`。
- 断线：关注 `axpath: subflow error` 与 `axpath: session closing` 的原因字段、每路径容量/有效权重、健康分和修复计数。
- 程序化观测：AXPath 连接实现 `Snapshot() axpath.SessionSnapshot`；返回会话/路径、队列、RTT、repair/drop 和全局接收预算的无密钥快照，可通过匿名接口断言接入指标系统。
- 开发场景下可参考 Xray-core 仓库内 `testing/scenarios/AXPATH_DEBUG.md` 的 1GiB 回环测试与故障注入用例。
