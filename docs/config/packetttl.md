# 报文 TTL（packetTTL）

`packetTTL` 是全局的出站 TTL / Hop Limit 策略，决定 `freedom`（`direct`）出站发出的 TCP、UDP、ICMP 报文使用什么 TTL（IPv6 为 Hop Limit）。它主要用于透明代理网关：让经过代理的流量保留客户端原始的 TTL，使 traceroute / MTR 等诊断结果更接近直连。

只有 `dokodemo-door`（`tunnel`）入站能提供入站 TTL，只有 `freedom` / `direct` 出站会应用该策略；其他入站、出站不受影响。

## PacketTTLObject

推荐使用显式的三种模式：

```json
{
  "packetTTL": {
    "mode": "copy",
    "network": "tcp,udp,icmp"
  }
}
```

> `mode`: "system" | "copy" | "fixed"

- `system`（别名 `linux`、`default`）：不修改，使用操作系统默认 TTL。
- `copy`（别名 `inherit`）：把入站观察到的客户端 TTL / Hop Limit 原样（不减一）用于出站连接；拿不到入站 TTL 时使用系统默认。
- `fixed`（别名 `value`）：所有出站报文使用 `value` 指定的固定值。

无法识别的模式会报错。

> `value`: number

`fixed` 模式必填，取值 1～255。其他模式下不能设置。

> `network`: string | \[string\]

策略作用的网络，可以写逗号分隔的字符串或数组，取值 `tcp`、`udp`、`icmp`（也接受 `tcp4`、`udp6` 等写法，以及表示全部的 `all`）。默认三者都包含。别名：`networks`（两者都写时以 `networks` 为准）。

> `tcpSynGateMaxTTL`: number

可选，取值 1～255，只能在 `copy` 模式下使用，并且要求启用 [`ebpfTproxy`](/config/ebpftproxy.md) 的内置 TC 数据面（`enabled: true`、`attachTc: true`，且未设置 `objectPath`、不是 `observerOnly`）。

普通的 TCP 代理在客户端握手完成后才建立出站连接，仅复制 TTL 无法让 TCP traceroute 穿过代理。设置该值后，TTL / Hop Limit 在 1 到该值之间的客户端 TCP SYN 会在 TC 中被截获，由 Acore 以相同 TTL 发起探测，并把真实的 ICMP 应答或最终的 TCP RST/ACK 回送给客户端。读取端失效、环形缓冲区写满等任何异常都会退回普通代理路径（fail open）。

旧字段 `ebpfTproxy.tcpTraceRouteMaxTTL` 仍然可用，与本字段同时设置时两者必须相等；新配置请写在 `packetTTL` 下。

## 兼容写法

旧写法仍然接受，但不能与显式 `mode` 冲突：

- `"packetTTL": true`：等价于 `copy`；`"packetTTL": false`：等价于 `system`。
- 不写 `mode` 的对象使用 `enabled`、`inherit`、`fallback` 三个字段：
  - `inherit` 未写时，取 `enabled` 的值；两者都未写时为 `true`，因此 `"packetTTL": {}` 也等价于 `copy`。
  - `inherit: true` 为复制模式，此时 `fallback`（1～255）作为拿不到入站 TTL 时的替代值，这是显式模式无法表达的“复制 + 兜底”组合。
  - `inherit: false` 且设置了 `fallback` 时为固定值模式；都没有时为 `system`。
- 与显式 `mode` 同时出现时：`enabled: false` 只能配 `system`，`enabled: true` 不能配 `system`，写了 `inherit` 时必须与模式一致（`copy` 对应 `true`），`fixed` 模式下 `fallback` 可作为 `value` 的别名但两者不能不同。

## 与 TTL 路由规则的关系

[路由](/config/routing.md) 和 [防火墙](/config/firewall.md) 规则的 `ttl`（`hopLimit`）条件匹配入站观察到的 TTL。只要配置里存在这类规则（包括防火墙触发器的 `dynamicRule`，以及 [dynamicRules](/config/dynamicrules.md) 的 `trigger` 和 `rule`），Acore 就会自动为 `dokodemo-door` 入站开启 UDP / ICMP 的 TTL 接收，即使 `packetTTL` 是 `system` 模式；但这不会开启出站 TTL 复制。

若显式写了 `packetTTL.enabled: false` 又配置了 TTL 规则，启动时会报错，而不是静默忽略这些规则。

TCP 的入站 TTL 只能由 eBPF 数据面提供（内置 TC 程序在 SYN 时记录到共享流表），普通 TPROXY / redirect 下 TCP 连接没有 TTL 元数据。

## 注意事项

- `packetTTL` 本身不是热重载目标。它在构建配置时写入 `dokodemo-door` 入站和 `freedom` 出站的 socket 设置，因此修改后需要重启内核，或用 Metrics `/core/hotreload` 重载 `inbounds` 与 `outbounds`；`tcpSynGateMaxTTL` 属于 eBPF 数据面，修改后需要重启。
- `fixed` 模式只设置出站 socket，不会额外开启入站 TTL 接收。

设计说明见 `docs/design/EBPF_TPROXY.md`。
