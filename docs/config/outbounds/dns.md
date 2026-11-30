# DNS

DNS 是一个出站协议，用于接收 routing 送入的传统 UDP/TCP DNS 查询，并按规则转发或处理。DoH、DoT、DoQ 不适用于此出站。

## OutboundConfigurationObject

该对象写在 DNS `OutboundObject` 的 `settings` 中：

```json
{
  "protocol": "dns",
  "settings": {
    "rewriteNetwork": "udp",
    "rewriteAddress": "1.1.1.1",
    "rewritePort": 53,
    "userLevel": 0,
    "udpIdleTimeout": 5,
    "rules": [
      {
        "action": "drop",
        "qType": 65
      },
      {
        "action": "hijack",
        "qType": "1,28"
      },
      {
        "action": "direct"
      }
    ]
  },
  "tag": "dns_out"
}
```

上例直接丢弃 HTTPS(65) 查询，不返回 DNS 响应；A/AAAA 使用 `hijack` 交给内置 DNS；其它记录由最后一条 `direct` 规则正常转发。该策略会让发出 HTTPS 查询的客户端等待自身超时后再回退，但不会阻断 TXT、MX、NS 等其它记录。

### rewriteNetwork / rewriteAddress / rewritePort

重写 DNS 查询发往的目标协议、地址和端口。未配置的字段保持原始目标。`rewriteNetwork` 可取 `"tcp"` 或 `"udp"`。旧字段 `network`、`address`、`port` 仍兼容（同时写时旧字段优先），但新配置应使用 `rewrite*`。

### userLevel

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。默认 0。

### udpIdleTimeout

（v2026.11.29 之后加入）UDP 客户端会话的空闲时限，单位为秒，默认值为 `5`；不填或填 `0` 时使用默认值。

Acore 每隔该时限的一半检查一次会话：自上次检查以来没有查询也没有应答（内置 DNS 给出的应答也算）的会话即被关闭。因此一个客户端端口上最后一次查询或应答之后，经过该时限的一半到全部，会话被关闭；只问一次并得到应答的会话在时限到达时关闭。DNS 的 UDP 交互在应答后即告结束，而客户端通常每个查询换一个源端口，按普通连接的空闲时间保留只会让大量已结束的会话占用内存。同一端口之后再发查询会建立新会话，不影响解析。

该时限不应小于上游解析通常需要的时间：会话关闭时仍未返回的应答会被丢弃。它只作用于 UDP 来源的会话；TCP 来源的会话仍使用 `userLevel` 对应[本地策略](/config/policy.md#levelpolicyobject)的 `connIdle`。

入站另有作用于其客户端 UDP 会话的 [`udpIdleTimeout`](/config/inbound.md#udpidletimeout)（不设置时，已得到回复的会话为 120 秒）；两处中先到的一处结束会话。

### rules

规则按配置顺序匹配，`qType` 与 `domain` 同时存在时为 AND 关系。第一个命中的规则决定动作。

若没有规则命中，内置补偿策略为：

- A(1) 和 AAAA(28)：`hijack` 到内置 DNS；
- 其它类型：`return`，RCODE 默认为 `0`，即空响应。

### RuleObject

```json
{
  "action": "drop",
  "qType": 65,
  "domain": ["domain:example.com"]
}
```

`action` 支持（不区分大小写，其他取值启动报错）：

- `direct`：将原查询直接发往目标 DNS；出站级 `rewrite*` 仍生效；命中[响应缓存](#响应缓存)时直接由缓存应答；
- `hijack`：交给 [内置 DNS](/config/dns.md)，目前仅支持 IN 类 A/AAAA；对其他类型命中 `hijack` 时返回 `rCode` 指定的空响应并在日志中报错；
- `drop`：丢弃且不响应；
- `return`：立即返回 `rCode` 指定的 DNS 响应。

`qType` 可以是整数、数字字符串或范围，例如 `65`、`"1,28"`、`"5-10,65"`。省略时匹配全部类型。

`rCode` 取值范围为 `0..65535`，超出范围启动报错；用于 `return`（以及 `hijack` 遇到非 A/AAAA 时的空响应），省略时默认为 `0`。

`domain` 的写法与路由规则一致，支持 `domain:`、`full:`、`regexp:`、`geosite:` 和外部 geosite 数据。省略时匹配全部域名。

旧 `nonIPQuery` 与 `blockTypes` 会自动转换成等价规则（启动时给出弃用警告），但不能和 `rules` 混用，后续应迁移到规则写法。转换方式：

- `blockTypes` 中的类型：`nonIPQuery` 为 `"reject"`（默认）时 `return` RCODE 5（REFUSED），否则 `drop`；
- 然后 A/AAAA 一律 `hijack`；
- 其余类型：`"reject"` 为 `return` RCODE 5，`"drop"` 为 `drop`，`"skip"` 为 `direct`。

### 响应缓存

DNS 出站自带一个响应缓存（Acore 扩展，不可配置）：

- `direct` 转发后收到的上游响应，以及 `hijack` 由内置 DNS 生成的 A/AAAA 响应，按「`rewrite*` 目标 + 域名 + 记录类型 + 类」缓存；TTL 取响应中各记录的最小 TTL，为 0 的响应不缓存。
- 之后 `direct`、`hijack` 遇到相同的查询时直接用缓存应答（替换查询 ID，TTL 改写为剩余秒数），不再查询上游；条目过期后仍以 TTL 1 应答。
- 缓存在进程内所有 DNS 出站之间共享，按 `rewrite*` 目标隔离；最多 4096 条，满时淘汰最早过期的条目。
