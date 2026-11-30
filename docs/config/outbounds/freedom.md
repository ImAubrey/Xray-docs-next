# Freedom（fragment、noises）

Freedom 是一个出站协议，可以用来向任意网络发送（正常的） TCP 或 UDP 数据。`protocol` 写 `"freedom"` 或 `"direct"` 均可。

## OutboundConfigurationObject

```json
{
  "domainStrategy": "AsIs",
  "redirect": "127.0.0.1:3366",
  "userLevel": 0,
  "testpre": 3,
  "preConKeep": "25s",
  "fragment": {
    "packets": "tlshello",
    "length": "100-200",
    "interval": "10-20", // 单位ms
    "maxSplit": "2-4"
  },
  "noises": [
    {
      "type": "base64",
      "packet": "7nQBAAABAAAAAAAABnQtcmluZwZtc2VkZ2UDbmV0AAABAAE=",
      "delay": "10-16",
      "applyTo": "ip"
    }
  ],
  "proxyProtocol": 0
}
```

> `domainStrategy`: "AsIs"<br>
> "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4"<br>
> "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

默认值 `"AsIs"`。取值不区分大小写，未知取值启动报错。

所有参数含义均约等于 [sockopt](/config/transport.md#sockoptobject) 中的 domainStrategy：`UseIP*` 用内置 DNS 解析目标域名，解析失败时仍按域名连接；`ForceIP*` 解析失败时断开连接；带两个地址族的取值（如 `UseIPv6v4`）先用前一个地址族，没有结果时回退到后一个。

Acore 还接受一组等价的新名称：

| 新名称 | 等价于 |
| --- | --- |
| `resolve` | `UseIP` |
| `resolve-prefer4` / `resolve-prefer6` | `UseIPv4v6` / `UseIPv6v4` |
| `resolve-only4` / `resolve-only6` | `UseIPv4` / `UseIPv6` |
| `resolve-strict` | `ForceIP` |
| `resolve-prefer4-strict` / `resolve-prefer6-strict` | `ForceIPv4v6` / `ForceIPv6v4` |
| `resolve-only4-strict` / `resolve-only6-strict` | `ForceIPv4` / `ForceIPv6` |

在这里使用 AsIs 才可以把域名交给后面的 sockopt 模块，如果在这里设置非 AsIs 导致域名被解析为具体 IP 会使后续的 sockopt.domainStrategy 不再生效。（如果不调整这两个设置则没有负面影响）

::: tip AsIs 与 TCP 并发拨号
出站的 `tcpConcurrent` 在 Acore 中默认开启（见 [OutboundObject](/config/outbound.md#outboundobject)）。此时即使 `domainStrategy` 为 `AsIs`，Freedom 也会先用内置 DNS 解析域名目标（解析失败时仍按域名连接），再对得到的多个 IP 并发拨号，选取最快成功的连接；设置了 `sendThrough` 等源地址选择时同样如此。若希望 `AsIs` 把域名原样交给系统解析，请在该出站设置 `"tcpConcurrent": false`。并发拨号的超时由 `tcpConcurrentTimeout` 控制（毫秒，默认 `250`）。
:::

Freedom 逐包发送 UDP 时，包的目标若为域名，不使用 sockopt 中的 domainStrategy：设置了非 AsIs 的 `domainStrategy`/`targetStrategy` 时按该策略用内置 DNS 解析（`ForceIP*` 解析失败时丢弃该包），否则用系统解析器解析，默认偏好 IPv4。

> `targetStrategy`: "AsIs"<br>
> "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4"<br>
> "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

与 `domainStrategy` 含义相同，但优先级更高；当未设置 `targetStrategy` 时会回落使用 `domainStrategy`。

### TCP 并发拨号（类 Happy Eyeballs）

`tcpConcurrent` 与 `tcpConcurrentTimeout` 是 [OutboundObject](/config/outbound.md#outboundobject) 的字段（与 `settings` 同级），对所有出站生效，不写时 `tcpConcurrent` 为 `true`。对 Freedom 而言：目标为域名时，Acore 先解析出全部 IP 并同时向首选地址族的地址拨号，以最快成功者为准；若域名解析策略为带回退的策略（如 `UseIPv6v4` / `UseIPv4v6` 及对应 `Force`）或为不区分地址族的策略，首选地址族在 `tcpConcurrentTimeout`（毫秒，默认 `250`）内未成功时，再向另一族拨号。AXPath 传输不使用并发拨号。

示例：

```json
{
  "outbounds": [
    {
      "tag": "direct",
      "protocol": "freedom",
      "settings": {
        "domainStrategy": "UseIPv6v4"
      },
      "tcpConcurrent": true,
      "tcpConcurrentTimeout": 250
    }
  ]
}
```

> `redirect`: address_port

Freedom 会强制将所有数据发送到指定地址（而不是 inbound 指定的地址）。

其值为一个 `host:port` 字符串，样例：`"127.0.0.1:80"`，`":1234"`。格式不合法时启动报错。

当地址不指定时，如 `":443"`，Freedom 不会修改原先的目标地址（地址写 `0.0.0.0` 或 `::` 也视为不修改）。
当端口为 `0` 时，如 `"example.com:0"`，Freedom 不会修改原先的端口。

地址部分可以写成 CIDR，例如 `"192.0.2.0/24:443"`、`"[2001:db8::/64]:443"`：每次连接从该网段中随机选取一个地址。

> `testpre`: number

预连接（pre-connect）数量。大于 `0` 时，Freedom 会尝试预先建立并缓存 `testpre` 条到目标的连接，以减少真实请求的建连耗时。连接池在第一次使用时建立；在等待时间（该用户等级的 [握手超时](/config/policy.md#levelpolicyobject) `handshake`）内取不到可用的预连接时，回退为普通拨号。设置了 `proxyProtocol` 时，在取用预连接时写入 PROXY protocol 头。

::: warning
`testpre` 仅在 `redirect` 同时指定了有效的 **地址** 与 **端口** 时生效；否则会被跳过并回退为普通拨号。
:::

> `preConKeep`: bool | number | string

预连接连接的 TCP keepalive（仅对 `testpre` 产生的预连接有意义，默认启用并使用 `25s`）。

- `true` / `0` / `"0"`：启用并使用默认值（`25s`）
- `false` / 负数：禁用
- 正数：按秒设置（例如 `30` 表示 30 秒）
- duration 字符串：例如 `"25s"` / `"1m"`

> `userLevel`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。

userLevel 的值, 对应 [policy](/config/policy.md#policyobject) 中 `level` 的值。 如不指定, 默认为 0。

> `fragment`: map

一些键值对配置项，用于控制发出的 TCP 分片，在某些情况下可以欺骗审查系统，比如绕过 SNI 黑名单。只作用于 TCP，并且只作用于由本出站自己转发的连接：其他出站经 `sockopt.dialerProxy` 指向本出站时不分片（见下方提示）。

`"length"`、`"interval"`、`"maxSplit"` 均为 [Int32Range](/development/intro/guide.md#int32range) 类型。

`"packets"`：支持以下分片方式

- `"tlshello"`：TLS 握手包切片。只处理第一次写出的 TLS 握手记录，把 Client Hello 切成多个 TLS 记录。
- `"1-3"` 这样的范围：TCP 的流切片，应用于客户端第 1 至第 3 次写数据。起始值不能为 0。
- 不写或空字符串：对每一次写数据都做 TCP 流切片。

`"length"`：分片包长 (byte)，必填，最小值不能为 0。

`"interval"`：分片间隔（ms），必填。

当其为 0 且设置 `"packets": "tlshello"` 时，被分片的 Client Hello 将会在一个TCP包中发送（如果其原始大小未超过MSS或MTU导致被系统自动分片）

`"maxSplit"`：最大分片次数（可选，两种分片方式都生效）。达到该次数后，剩余数据作为最后一片一次写出；不写或为 0 时不限制。

> `noises`: array

UDP noise, 用于在发出UDP连接前发出一些随机数据作为“噪声”，出现该结构体则视为启用，可能可以欺骗嗅探器，也可能破坏正常连接。Use at your own risk. 噪声只在每个 UDP 会话第一次发送数据之前发出；当 `redirect` 把端口改为 53 时不发送噪声，以免破坏 DNS。

旧的单对象 `noise` 写法已移除，写了会报错，请改为 `noises` 数组。

为一个数组，可以定义多个要发出的噪声数据包，数组中单个元素定义如下

`"type"`: 噪声数据包类型，目前支持 `"rand"`（随机数据）、`"str"`（用户自定义字符串）、`"hex"`（hex 编码的自定义二进制数据）、`"base64"`（base64 编码过的自定义二进制数据）

`"packet"`: 基于前面的 `type` 要发送的数据包内容

- 当 `type` 为 rand 时，这里指定随机数据的长度 可以是固定值 `"100"` 或者浮动值 `"50-150"`，最小值不能为 0
- 当 `type` 为 str 时，这里指定要发送的字符串
- 当 `type` 为 hex 时，这里指定以 hex 形式表示的的二进制数据
- 当 `type` 为 base64 时，这里指定 base64 过的二进制数据（标准或 URL 安全编码，可省略末尾 `=`）

`"delay"`: 延迟，单位毫秒。发送该噪声包后会等待该时间后再发送下一个噪声包或真实数据，默认不等待，为 [Int32Range](/development/intro/guide.md#int32range) 类型

`"applyTo"`: 可选，决定该噪声包对哪些 IP 类型生效：`"ip"`（默认，含 IPv4/IPv6，也可写 `"all"`）、`"ipv4"`、`"ipv6"`。

::: tip 来自上游 Xray 26 的 finalmask
上游 Xray-core 26 在 `streamSettings.finalmask` 中为任意出站配置 TCP 分片与 UDP 噪声，Acore 没有该字段。Acore 的 `fragment` / `noises` 只作用于由这个 Freedom 出站自己转发的连接（路由直接把流量交给它时）。

其他出站通过 `sockopt.dialerProxy` 指向 Freedom 出站时，Acore 只采用该 Freedom 出站的 `sockopt`、`sendThrough`、`targetStrategy`、`domainStrategy` 与 `redirect`，然后直接拨号，不执行 Freedom 的转发流程，所以 `fragment`、`noises`、`proxyProtocol` 都**不会生效**（见 [SockoptObject](/config/transport.md#sockoptobject) 的 `dialerProxy`）。

设置环境变量 `ACORE_XRAY26_COMPAT=1` 后，适配器会把 finalmask 的分片与噪声改写成 tag 为 `acore-fragment`、`acore-fragment-2`…… 的 Freedom 出站，再让原出站的 `dialerProxy` 指向它。由于上一段的原因，这样改写后同样没有分片和噪声效果。另外，该改写只在把 JSON 以字节流交给内核的入口（嵌入调用、移动端绑定和运行时订阅刷新）生效，`acore run -c` 读取配置文件时不改写。见 [环境变量](/config/features/env.md#xray-26-配置兼容)。
:::

> `proxyProtocol`: number

PROXY protocol 通常配合 `redirect` 重定向到开启了 PROXY protocol 协议的 Nginx 或其他后端服务中。如果后端服务不支持 PROXY protocol 协议，连接将会被断开。只对 TCP 生效。

proxyProtocol 的值为 PROXY protocol 版本号，可选 `1` 或 `2`，如不指定，默认为 `0` 不启用（其他取值也视为不启用）。
