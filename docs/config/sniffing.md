# 流量探测（Sniffing / Sniffer）

本页只讲 3 件事：

- 什么时候会嗅探
- 嗅探怎么分支执行
- 嗅探结果如何影响路由与目标地址

配置入口：见 [入站代理 / SniffingObject](./inbound.md#sniffingobject)。

## 1. 执行链路

嗅探发生在路由前，主路径如下：

- 入口：`app/dispatcher/default_dispatch.go`
- 读取缓存：`app/dispatcher/default_cached_reader.go`
- sniffer 组装：`app/dispatcher/sniffer.go`
- 嗅探循环：`app/dispatcher/default_sniffing.go`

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

  subgraph TCPB["TCP Branch (parallel probes; id only)"]
    direction TB
    TG["TCP packet + tlsGate precheck"]
    TG --> T1{"T-01 tls(tlsOnly) and tlsGate hit?"}
    TG --> T2{"T-02 http1/http2 hit?"}
    TG --> T6{"T-06 dns(tcp,opt) active and hit?"}
    TG --> T7{"T-07 ech(tlsOnly,opt) and tlsGate and hit?"}
    TG --> T3{"T-03 socks4 hit?"}
    TG --> T4{"T-04 socks5 hit?"}
    TG --> T5{"T-05 ssh hit?"}
    TG --> T8{"T-08 mtproto(opt) active and hit?"}
    TG --> T9{"T-09 rdp hit?"}
    TG --> T10{"T-10 mqtt hit?"}
    TG --> T11{"T-11 postgres family hit?"}
    TG --> T12{"T-12 trojan(tlsOnly) and tlsGate and hit?"}
    TG --> T13{"T-13 bittorrent hit?"}
    TG --> T14{"T-14 stun/turn(tcp) hit?"}

    T1 -- yes --> RT1["result: tls"]
    T2 -- yes --> RT2["result: http1/http2"]
    T3 -- yes --> RT3["result: socks4"]
    T4 -- yes --> RT4["result: socks5"]
    T5 -- yes --> RT5["result: ssh"]
    T6 -- yes --> RT6["result: dns(tcp)"]
    T7 -- yes --> RT7["result: ech"]
    T8 -- yes --> RT8["result: mtproto"]
    T9 -- yes --> RT9["result: rdp"]
    T10 -- yes --> RT10["result: mqtt"]
    T11 -- yes --> RT11["result: postgres*"]
    T12 -- yes --> RT12["result: trojan"]
    T13 -- yes --> RT13["result: bittorrent(tcp)"]
    T14 -- yes --> RT14["result: stun/turn(tcp)"]
    TG --> TFAIL["no TCP sniffer hit / NeedMoreData -> FERRT"]
  end

  subgraph UDPB["UDP Branch (parallel probes; id only)"]
    direction TB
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

    UG --> U1
    UG --> U7
    UG --> U2
    UG --> U3
    UG --> U4
    UG --> U5
    UG --> U6
    UG --> U8
    UG --> U9

    U1 -- yes --> RU1["result: dns(udp)"]
    U2 -- yes --> RU2["result: zerotier"]
    U3 -- yes --> RU3["result: wireguard"]
    U4 -- yes --> RU4["result: ntp"]
    U5 -- yes --> RU5["result: ikev2"]
    U6 -- yes --> RU6["result: dtls"]
    U7 -- yes --> RU7["result: quic"]
    U8 -- yes --> RU8["result: stun/turn(udp)"]
    U9 -- yes --> RU9["result: utp"]
    UG --> UFAIL["no UDP sniffer hit / NeedMoreData -> FERRU"]
  end

  N -- TCP --> TG
  N -- UDP --> UG
  TFAIL --> FERRT
  UFAIL --> FERRU

  RT1 --> PSTART["Post-processing (parallel conditional branches)"]
  RT2 --> PSTART
  RT6 --> PSTART
  RT7 --> PSTART
  RU1 --> PSTART
  RU7 --> PSTART

  PSTART --> PALPN{"ALPN branch: protocol in http/tls/ech/quic and ALPN non-empty?"}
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
  PJA4W --> PJTAG{"JA4 label branch: attrs.ja4 routing enabled and LookupJA4Tag hit?"}
  PJTAG -- yes --> PJTAGW["write attrs.ja4_tag (label)"]
  PJTAG -- no --> PJTAGN["JA4 label branch done"]

  PSTART --> PDOM{"Domain branch: domain non-empty and sniffing.enabled and shouldOverride?"}
  PDOM -- yes --> PDOMW["write Target/RouteTarget (routeOnly-aware) and end"]
  PDOM -- no --> PDOMN["Domain branch done (no override)"]

```

说明：`opt` 表示该 sniffer 由上下文条件启用（例如 DNS/ECH/MTProto）。后处理分支是并列条件判断，不是串行依赖链。ALPN 仅在 `http/tls/dot/ech/quic` 进入。`T-xx/U-xx` 仅为映射编号，不代表执行顺序（实际为并发探测）。

## 2. 启用条件（结构化）

| 场景 | 是否依赖 `sniffing.enabled` | 说明 |
| --- | --- | --- |
| 入站主动嗅探 | 是 | `sniffing.enabled=true` 时执行完整内容嗅探 |
| 路由驱动协议嗅探 | 否 | 为匹配 `routing.rules.protocol` 可被动启用 |
| DNS 嗅探 | 是 | 需同时满足：`sniffing.enabled=true` 且路由需要 `protocol:"dns"` |
| ECH 嗅探 | 否 | 路由需要 `protocol:"ech"` 时启用 |
| JA4 计算 | 否 | 路由规则存在 `attrs.ja4` 时启用（含空值） |
| `metadataOnly` | 是 | 仅执行 metadata sniffer，不读 payload |

当前路由驱动支持协议：

- `wireguard` / `mtproto` / `zerotier` / `ech` / `dot` / `rdp` / `mqtt` / `ntp` / `postgres` / `ikev2` / `dtls` / `trojan`

## 3. 分支与 Sniffer 清单

| 分支 | 已注册协议 |
| --- | --- |
| TCP 常规 | `http` `socks4` `socks5` `ssh` `rdp` `mqtt` `postgres` `bittorrent` `stun` |
| TCP TLS-only | `tls`（始终） `dot`（始终，命中看 ALPN/853） `trojan`（始终） `ech`（路由需要时） |
| UDP | `zerotier` `wireguard` `ntp` `ikev2` `dtls` `quic` `stun` `utp` |
| Metadata | `fakedns`（可用时） |

可选动态加入：

- `dns`（TCP/UDP）
- `mtproto`（TCP）

## 4. 超时与重试策略

| 项目 | 当前行为 |
| --- | --- |
| 基础预算 | 200ms |
| TLS-like 扩展预算 | 最长 2s |
| QUIC-like/UDP 扩展预算 | 最长 500ms |
| `ErrNoClue` | 最多 2 次尝试 |
| `ErrProtoNeedMoreData` | 不消耗尝试次数，继续读取 |
| `NeedMoreDataLen` | 触发一次定向补读（补到至少 N 字节） |

## 5. 输出与路由影响

### `SniffResult`

- `Protocol()`：用于 `routing.rules.protocol`
- `Domain()`：用于 `destOverride` / `routeOnly`

<a id="sniffing-attrs-section"></a>

### attrs（路由可读）

| attr | 来源 | 用途 |
| --- | --- | --- |
| `alpn` | `http/tls/quic/ech` | `routing.rules.protocol` 的 `alpn:*` 匹配 |
| `tls_sni` | TLS 嗅探 | 是否含 SNI（`1`/`0`） |
| `tls_version` | TLS 嗅探 | TLS 版本匹配 |
| `ja4` | TLS 嗅探 + `attrs.ja4` 触发 | JA4 指纹匹配 |
| `:method` `:path` + headers | HTTP 嗅探 | `routing.rules.attrs` 匹配 |

`attrs` 字段定义见 [`routing.rules.attrs`](./routing.md#routing-attrs-field)。

### 关键协议产出字段（TLS / HTTP / QUIC）

| 协议 | `SniffResult` 产出 | attrs 产出 | 备注 |
| --- | --- | --- | --- |
| `tls` | `protocol=tls`<br>`domain=SNI(可空)`<br>`ALPN(可空)`<br>`TLSVersion(可空)`<br>`JA4(可空)` | `alpn`、`tls_sni`、`tls_version`、`ja4`、`ja4_tag(label, 条件)` | `ja4` 仅在路由存在 `attrs.ja4` 意图时计算；`ja4_tag` 需 `LookupJA4Tag` 命中 |
| `http1` | `protocol=http1`<br>`domain=Host`<br>`ALPN=http/1.1` | `alpn`、`:method`、`:path`、HTTP headers | `:method/:path/headers` 仅在 `content.Attributes` 初始为空时写入 |
| `http2` | `protocol=http2`<br>`domain=空`<br>`ALPN=h2` | `alpn` | 仅识别 HTTP/2 preface |
| `quic` | `protocol=quic`<br>`domain=SNI(可空)`<br>`ALPN(可空)`<br>`JA4(可空)` | `alpn`、`ja4`、`ja4_tag(label, 条件)` | `ja4`/`ja4_tag` 条件与 TLS 相同 |
| `ech` | `protocol=ech`<br>`domain=空`<br>`ALPN(可空)` | `alpn` | ECH 设计上不产出域名 |

`ja4_tag(label)` 触发条件（代码路径）：`app/dispatcher/default_dispatch_sniff.go` 中 `maybeSetJA4TagFromDB`。

<a id="sniffing-alpn-section"></a>

### ALPN 匹配

- 写法：`protocol: ["alpn:h2"]`
- 可用反向：`!alpn:h2`
- 字段定义：[`routing.rules.protocol`](./routing.md#protocol-string)

### `destOverride` / `routeOnly`

1. 仅在 `sniffing.enabled=true` 时允许目标重置。  
2. `routeOnly=true` 时只写 `RouteTarget`，真实连接目标 `Target` 不变。  
3. DNS 嗅探只影响 `RouteTarget`，不直接改实际拨号目标。  

## 6. 支持协议（结构化清单）

按代码索引编号列出，与上方流程图节点一一对应。编号仅用于定位，不代表执行先后（实际为并发探测）。

| <span style="white-space: nowrap; display: inline-block; min-width: 7em;">匹配顺序</span> | 协议 | 网络 | 是否产出域名 | 是否产出 ALPN | 关键产出字段 | 额外启用条件 |
| --- | --- | --- | --- | --- | --- | --- |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>M-01</code></span> | `fakedns` | metadata | ✅ | ❌ | `domain` | FakeDNS 引擎可用 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01</code></span> | `tls` | TCP (tlsOnly) | ✅（有 SNI 时） | ✅ | `domain` `alpn` `tls_sni` `tls_version` `ja4` `ja4_tag` | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01a</code></span> | `dot` | TCP (tlsOnly) | ❌ | ✅ | `alpn` `tls_version` `ja4` `ja4_tag` | ALPN=`dot/dns` 或 853 端口 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-02</code></span> | `http1` / `http2` | TCP | `http1` ✅ / `http2` ❌ | ✅ | `alpn`；`http1` 另含 `domain` `:method` `:path` `headers` | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-03</code></span> | `socks4` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-04</code></span> | `socks5` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-05</code></span> | `ssh` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-06</code></span> | `dns`（TCP） | TCP | ✅ | ❌ | `domain` | `sniffing.enabled=true` 且路由需要 `protocol:"dns"` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-07</code></span> | `ech` | TCP (tlsOnly) | ❌ | ✅ | `alpn` | 路由需要 `protocol:"ech"` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-08</code></span> | `mtproto` | TCP | ❌ | ❌ | - | 路由需要 `protocol:"mtproto"` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-09</code></span> | `rdp` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-10</code></span> | `mqtt` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-11</code></span> | `postgres*` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-12</code></span> | `trojan` | TCP (tlsOnly) | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-13</code></span> | `bittorrent` | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-14</code></span> | `stun` / `turn`（TCP） | TCP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-01</code></span> | `dns`（UDP） | UDP | ✅ | ❌ | `domain` | `sniffing.enabled=true` 且路由需要 `protocol:"dns"` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-02</code></span> | `zerotier` | UDP | ❌ | ❌ | - | 路由需要 `protocol:"zerotier"` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-03</code></span> | `wireguard` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-04</code></span> | `ntp` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-05</code></span> | `ikev2` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-06</code></span> | `dtls` | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-07</code></span> | `quic` | UDP | ✅（有 SNI 时） | ✅ | `domain` `alpn` `ja4` `ja4_tag` | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-08</code></span> | `stun` / `turn`（UDP） | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-09</code></span> | `utp`（BitTorrent） | UDP | ❌ | ❌ | - | 无 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>R-EX</code></span> | `fakedns+others` | 结果合成 | ✅ | 取决于合成协议 | 取决于合成协议 | FakeDNS in-pool 且“其它协议”命中时返回 |

## 7. 配置模板（逐协议）

### 7.1 前置（入站）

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
  "type": "field",
  "protocol": ["http1"],
  "outboundTag": "http1-out"
}
```

#### `http2`

- 用途：匹配 HTTP/2 流量
- 规则：

```json
{
  "type": "field",
  "protocol": ["http2"],
  "outboundTag": "http2-out"
}
```

#### `tls`

- 用途：匹配 TLS 流量（可配合 `attrs.tls_sni/tls_version/ja4`）
- 规则：

```json
{
  "type": "field",
  "protocol": ["tls"],
  "outboundTag": "tls-out"
}
```

#### `dot`

- 用途：匹配 DNS over TLS（DoT）
- 说明：`dot` 只用于协议选路，不产出 `domain`，不用于 `destOverride`
- 规则：

```json
{
  "type": "field",
  "protocol": ["dot"],
  "outboundTag": "dot-out"
}
```

#### `trojan`

- 用途：匹配 Trojan-like TLS 握手特征
- 规则：

```json
{
  "type": "field",
  "protocol": ["trojan"],
  "outboundTag": "trojan-out"
}
```

#### `ech`

- 用途：匹配 ECH（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["ech"],
  "outboundTag": "ech-out"
}
```

#### `quic`

- 用途：匹配 QUIC 流量
- 规则：

```json
{
  "type": "field",
  "protocol": ["quic"],
  "outboundTag": "quic-out"
}
```

#### `dns`

- 用途：匹配 DNS 嗅探结果（需 `sniffing.enabled=true` 且存在 DNS 规则）
- 规则：

```json
{
  "type": "field",
  "protocol": ["dns"],
  "outboundTag": "dns-out"
}
```

#### `fakedns` / `fakedns+others`

- 用途：匹配 FakeDNS 反查结果
- 规则：

```json
{
  "type": "field",
  "protocol": ["fakedns", "fakedns+others"],
  "outboundTag": "fakedns-out"
}
```

#### `socks4` / `socks5`

- 用途：匹配 SOCKS 握手流量
- 规则：

```json
{
  "type": "field",
  "protocol": ["socks4", "socks5"],
  "outboundTag": "socks-out"
}
```

#### `ssh`

- 用途：匹配 SSH 流量
- 规则：

```json
{
  "type": "field",
  "protocol": ["ssh"],
  "outboundTag": "ssh-out"
}
```

#### `mtproto`

- 用途：匹配 MTProto（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["mtproto"],
  "outboundTag": "mtproto-out"
}
```

#### `rdp`

- 用途：匹配 RDP（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["rdp"],
  "outboundTag": "rdp-out"
}
```

#### `mqtt`

- 用途：匹配 MQTT（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["mqtt"],
  "outboundTag": "mqtt-out"
}
```

#### `postgres` / `postgres+ssl` / `postgres+gssenc` / `postgres+cancel`

- 用途：匹配 Postgres 系列（路由驱动）
- 规则（全匹配）：

```json
{
  "type": "field",
  "protocol": ["postgres"],
  "outboundTag": "pg-out"
}
```

- 规则（只匹配 SSL）：

```json
{
  "type": "field",
  "protocol": ["postgres+ssl"],
  "outboundTag": "pg-ssl-out"
}
```

#### `bittorrent`

- 用途：匹配 BitTorrent（含 uTP）
- 规则：

```json
{
  "type": "field",
  "protocol": ["bittorrent"],
  "outboundTag": "bt-out"
}
```

#### `stun` / `turn`

- 用途：匹配 STUN/TURN
- 规则：

```json
{
  "type": "field",
  "protocol": ["stun", "turn"],
  "outboundTag": "stun-turn-out"
}
```

#### `zerotier`

- 用途：匹配 ZeroTier（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["zerotier"],
  "outboundTag": "zerotier-out"
}
```

#### `wireguard`

- 用途：匹配 WireGuard（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["wireguard"],
  "outboundTag": "wireguard-out"
}
```

#### `ntp`

- 用途：匹配 NTP（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["ntp"],
  "outboundTag": "ntp-out"
}
```

#### `ikev2`

- 用途：匹配 IKEv2（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["ikev2"],
  "outboundTag": "ikev2-out"
}
```

#### `dtls`

- 用途：匹配 DTLS（路由驱动）
- 规则：

```json
{
  "type": "field",
  "protocol": ["dtls"],
  "outboundTag": "dtls-out"
}
```

### 7.3 attrs 模板（TLS 相关常用）

#### JA4 标签匹配

`routing.rules.attrs.ja4` 的匹配规则：

1. 值是标准 JA4 指纹：按指纹精确匹配。  
2. 值不是指纹：按 `ja4.db` 标签匹配（命中该标签下任一指纹即匹配）。  
3. 标签匹配大小写不敏感（内部会归一化为小写）。

推荐直接写标签本身，不再推荐旧写法 `ja4:xxx` / `ext-ja4:xxx`。

```json
{
  "type": "field",
  "attrs": {
    "ja4": "threat:malware"
  },
  "outboundTag": "block"
}
```

或匹配更细标签：

```json
{
  "type": "field",
  "attrs": {
    "ja4": "ua:family:chromium-597"
  },
  "outboundTag": "proxy"
}
```

#### TLS 版本 + 是否有 SNI

```json
{
  "type": "field",
  "attrs": {
    "tls_version": "^1\\.3$",
    "tls_sni": "^1$"
  },
  "outboundTag": "direct"
}
```

## 8. 排错（最常见）

1. 看不到图：确认不是四反引号包裹的纯代码块。  
2. DNS 不生效：确认 `sniffing.enabled=true` 且 routing 中存在 `protocol:["dns"]` 规则。  
3. JA4 不生效：确认 routing 里存在 `attrs.ja4` 规则。  
   同时确认未使用旧写法 `ja4:xxx` / `ext-ja4:xxx`（当前推荐直接写标签，如 `threat:malware`）。  
4. 命中率低：先检查是否走错网络分支（TCP/UDP），再看首包是否过短导致超时。  
