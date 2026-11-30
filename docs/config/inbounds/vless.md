# VLESS（XTLS Vision Seed）

VLESS 是一个无状态的轻量传输协议，它分为入站和出站两部分，可以作为 Acore 客户端和服务器之间的桥梁。

与 [VMess](/config/inbounds/vmess.md) 不同，VLESS 不依赖于系统时间，认证方式同样为 UUID。

## InboundConfigurationObject

```json
{
  "flow": "xtls-rprx-vision",
  "testseed": [900, 500, 900, 256],
  "clients": [
    {
      "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
      "level": 0,
      "userTag": "customer:alice",
      "reverse": {}
    }
  ],
  "decryption": "none",
  "fallbacks": [
    {
      "dest": 80
    }
  ]
}
```

> `clients`: \[ [ClientObject](#clientobject) \]

一个数组，代表一组服务端认可的用户.

其中每一项是一个用户 [ClientObject](#clientobject)。不同用户的 `id`（按映射后的 UUID 比较）不能相同，否则启动报错。

> `flow`: string

为此入站设置一个默认的 `flow`（可被单个用户的 `flow` 覆盖）。

- 无 `flow` 或者 空字符：不启用 Vision
- `xtls-rprx-vision`：启用 Vision（包含内层握手随机填充）
- `none`：等价于空字符（用于显式清空）

其他取值启动报错。

> `testseed`: \[number\]

Vision 的随机填充参数（至少 4 个 `uint32`）。当用户的 `testseed` 长度不足 4 时，会回落使用此处的 `testseed`；仍不足 4 时使用默认值 `[900, 500, 900, 256]`。

> `decryption`: "none" | string

[VLESS 加密](https://github.com/XTLS/Xray-core/pull/5067)（上游讨论）设置。不能留空，禁用需显式设置为 `"none"`，否则启动报错。

推荐大多数用户使用 `acore vlessenc` 自动生成该字段确保编写不会出错：它会输出两组配对的 `decryption`/`encryption`（X25519 认证与 ML-KEM-768 认证各一组），任选一组使用，不要混用。下方详细配置仅推荐高级用户阅读。

其格式为一串字段由 `.` 连接的详细配置。 如 `mlkem768x25519plus.native.600s.100-111-1111.75-0-111.50-0-3333.ptjHQxBQxTJ9MWr2cd5qWIflBSACHOevTauCQwa_71U`. 本文档将用点分开的单独部分称之为一个块

- 第1个块为握手方式，目前有且仅有 `mlkem768x25519plus`. 要求服务端与客户端一致
- 第2个块为加密方式，可选 `native`/`xorpub`/`random`, 分别对应: 原始格式数据包/原始格式+混淆公钥部分/全随机数（类似 VMess/Shadowsocks）。要求服务端与客户端一致
- 第3个块为会话恢复（0-RTT）票据有效时间。格式为 `600s` 或 `100-500s`. 前者将在该时长和该时长的一半之间随机一个时间(如 `600s`=`300-600s`)，后者则手动指定随机范围。写 `0s` 表示不签发票据，此时服务端拒绝 0-RTT 连接，客户端只能使用 1-RTT

往后为 padding, 连接建立后服务端发送一些垃圾数据用以混淆长度特征，无需与客户端相同(出站的相同部分为客户端向服务端方向发送的 padding)，属于可变长部分，格式为 `padding.delay.padding`+`(.delay.padding)`\*n（可插入多个 padding, 要求两个 padding 块之间必须包含一个 delay 块） 比如可以写一个超长的 `padding.delay.padding.delay.padding.delay.padding.delay.padding.delay.padding`

- `padding` 格式为 `probability-min-max` 如 `100-111-1111` 含义为 100% 发送一个长度 111~1111 的padding.
- `delay` 格式同样为 `probability-min-max` 如 `75-0-111` 含义为 75% 的概率等待 0~111 毫秒

第一个 padding 块存在特殊要求：概率必须为 100，最小长度与最大长度都不能小于 35；所有 padding 块的最大长度之和不能超过 65553。若不存在任何 padding, Acore 自动使用 `100-111-1111.75-0-111.50-0-3333` 作为 padding 设置。padding 块必须写在认证参数之前。

最后的块会被识别为认证客户端使用的参数，可用 `acore x25519`（使用 PrivateKey 部分） 或 `acore mlkem768`（使用 Seed 部分） 生成，要求与客户端对应。`mlkem768` 属于后量子算法，可以防止（未来）客户端参数泄露后被量子计算机破解出私钥并冒充服务端。该参数仅用于验证，握手过程无论如何都是后量子安全的，现有的加密数据无法被未来出现的量子计算机破解。

`decryption` 不为 `"none"` 时不能同时配置 `fallbacks`，否则启动报错。该字段包含私钥；取值无法解析时，启动报错（`unsupported "decryption"`）会原样带出该字段的内容，分享日志前请注意。

> `plainVision`: true | false

（v2026.11.29 之后加入）为 `true` 时，在没有 TLS、REALITY、VLESS 加密的 RAW 连接上也接受 `xtls-rprx-vision`。RAW 连接指 TCP 或 Unix socket，可带 PROXY 协议，但不能带 [HTTP 伪装头](/config/transports/raw.md#httpheaderobject)；Linux 抽象地址（`@` 开头）的 Unix socket 只在开启 PROXY 协议时才算。默认 `false`：Vision 只在 TLS、REALITY 或 VLESS 加密之上可用。开启后只放宽 RAW 连接；WebSocket、gRPC 等非 RAW 传输上，没有 VLESS 加密的 Vision 仍被拒绝，连接报错 `XTLS only supports TLS and REALITY directly for now.`。配置加载时不检查传输和 `flow`。

该项本身不启用 Vision：用户的 `flow`（或入站 `settings.flow`）仍须为 `xtls-rprx-vision`，其余 Vision 规则不变。`decryption` 不为 `"none"` 时该项不起作用，因为 VLESS 加密之上本来就接受 Vision；带 TLS 或 REALITY 的连接也照旧处理（TLS 仍须协商出 TLS 1.3）。

只用于受信内部链路喂入的入站，例如中继用透明垫片库终结了 VLESS 加密、把明文 VLESS 交给本入站的落地服务（此时 `decryption` 为 `"none"`）。明文 Vision 就是明文 VLESS，Vision 本身不提供保密性。设计与限制见 [TRANSPARENT_SHIM.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md)。

> `fallbacks`: \[ [FallbackObject](/config/features/fallback.md) \]

一个数组，包含一系列强大的回落分流配置（可选）。
fallbacks 的具体配置请点击 [FallbackObject](/config/features/fallback.md#fallbacks-配置)

### ClientObject

```json
{
  "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
  "level": 0,
  "userTag": "customer:alice",
  "flow": "xtls-rprx-vision",
  "testseed": [900, 500, 900, 256],
  "reverse": {}
}
```

> `id`: string

VLESS 的用户 ID，可以是任意不超过 30 字节的字符串, 也可以是一个合法的 UUID.
自定义字符串和其映射的 UUID 是等价的, 这意味着你将可以这样在配置文件中写 id 来标识同一用户,即

- 写 `"id": "我爱🍉老师1314"`,
- 或写 `"id": "5783a3e7-e373-51cd-8642-c83782b807c5"` (此 UUID 是 `我爱🍉老师1314` 的 UUID 映射)

其映射标准在 [VLESS UUID 映射标准：将自定义字符串映射为一个 UUIDv5](https://github.com/XTLS/Xray-core/issues/158)（上游讨论）

你可以使用命令 `acore uuid -i "自定义字符串"` 生成自定义字符串所映射的的 UUID。

> 也可以使用命令 `acore uuid` 生成随机的 UUID.

UUID 的第 7、8 个字节可以被客户端改写，服务端认证时忽略这两个字节，并把它们作为路由条件 [`vlessRoute`](/config/routing.md#ruleobject) 的数据。

> `level`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。

level 的值, 对应 [policy](/config/policy.md#policyobject) 中 `level` 的值。 如不指定, 默认为 0。

> `userTag`: string

该用户的标识，路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)），也会体现在日志、统计和用户管理 API 中。可选；不填写时为 `<入站tag>:client:<指纹>`。`email` 是它的兼容别名，两者同时写时必须相同。格式限制见 [入站协议列表](/config/inbounds/)。

::: danger
同一个入站内，各用户的 `userTag`（或 `email`）不可以重复（不区分大小写），否则启动失败。
:::

> `flow`: string

流控模式，用于选择 XTLS 的算法。

未填写时会继承入站 `settings.flow`。

目前入站协议中有以下流控模式可选：

- 无 `flow` 或者 空字符： 继承入站 `settings.flow`
- `none`：不使用 Vision，即使入站 `settings.flow` 设置了 Vision
- `xtls-rprx-vision`：使用新 XTLS 模式 包含内层握手随机填充

用户的 `flow` 为 `xtls-rprx-vision` 时，客户端不使用 Vision 发起的 TCP 请求会被拒绝；Vision 不承载原生 UDP 请求（UDP 请走 Mux/XUDP）。

XTLS 仅在以下搭配下可用

- TCP+TLS/Reality 此时将直接在底层对拷加密后的数据（若传输的是 TLS 1.3）。
- VLESS Encryption 无底层传输限制，若底层不支持直接对拷（见上）则仅穿透 Encryption.
- 开启 `plainVision` 时的 RAW 明文连接（见上）。

> `testseed`: \[number\]

Vision 的随机填充参数（至少 4 个 `uint32`）。当该用户的 `testseed` 长度不足 4 时，会回落使用入站 `settings.testseed`；仍不足 4 时使用默认值 `[900, 500, 900, 256]`。

> `reverse`: struct

VLESS 极简反向代理配置，和 Acore 内部自带的通用反向代理作用相同但是配置更简单。

存在此项代表来自该用户的连接可以被用作可以用于建立反向代理隧道。

当前写法

```json
"reverse": {
  "tag": "r-outbound"
}
```

`tag` 为该反向代理的出站代理 tag，不能为空。使用路由将流量路由到该出站将会透过反向代理转发到连入的客户端路由系统中(客户端配置详见 [VLESS 出站](/config/outbounds/vless.md))。

当有多个不同的连接(可以来自不同的设备)接入时会对每个请求随机选择一条派发反向代理数据。

用户对象中不能写 `encryption`（那是出站字段），写了会报错。
