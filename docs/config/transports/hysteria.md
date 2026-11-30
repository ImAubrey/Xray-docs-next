# Hysteria

Hysteria 传输是 Hysteria 2 的 QUIC 底层在 Acore 中的实现：基于 HTTP/3 的认证握手、Brutal 拥塞控制、UDP 端口跳跃、Salamander 混淆和伪装站点。在 Acore 中，Hysteria 的代理协议与底层传输是分开的：客户端通常搭配 [Hysteria 出站](/config/outbounds/hysteria.md)，服务端搭配 [`hysteria` 入站](/config/inbounds/hysteria.md)。

`network` 取值 `hysteria`（别名 `hysteria2`、`hy2`），配置项为 `hysteriaSettings`。`security` 必须为 `tls`，否则无法建立连接。客户端固定请求 ALPN `h3`；服务端未填写 `tlsSettings.alpn` 时 TLS 默认只提供 `h2` 和 `http/1.1`，握手会失败，因此服务端请填写 `"alpn": ["h3"]`。

服务端的认证方式：

- 使用 `hysteria` 入站并配置了 `clients` 时，按客户端的 `auth` 匹配用户，`hysteriaSettings.auth` 不生效。
- 否则使用 `hysteriaSettings.auth`。其他入站协议（如 VLESS）使用 Hysteria 传输时必须填写 `auth`。

只有 `hysteria` 入站与出站之间会使用 QUIC 数据报承载 UDP；其他代理协议只使用 QUIC 流。

## HysteriaObject

`HysteriaObject` 对应传输配置的 `hysteriaSettings` 项。

```json
{
  "version": 2,
  "auth": "password",
  "congestion": "",
  "up": "0",
  "down": "0",
  "udphop": {
    "port": "20000-30000",
    "interval": "25-35"
  },
  "obfs": "salamander",
  "obfsPassword": "obfs-password",
  "initStreamReceiveWindow": 8388608,
  "maxStreamReceiveWindow": 8388608,
  "initConnectionReceiveWindow": 20971520,
  "maxConnectionReceiveWindow": 20971520,
  "maxIdleTimeout": 30,
  "keepAlivePeriod": 0,
  "disablePathMTUDiscovery": false,
  "maxIncomingStreams": 1024,
  "udpIdleTimeout": 60,
  "masquerade": {
    "type": "proxy",
    "url": "https://www.example.com",
    "rewriteHost": true
  }
}
```

> `version`: number

Hysteria 版本，必须为 `2`，否则配置报错。

> `auth`: string

Hysteria 认证密码。客户端在握手中发送；服务端的使用方式见上文。

> `congestion`: "" | "brutal" | "force-brutal" | "bbr" | "reno"

仅客户端。客户端发送方向（上传）的拥塞控制：

- 省略或 `"brutal"`：按 Brutal 速率发送，速率取 `up`；服务端通告了接收上限（服务端的 `down`）且更小时取服务端的值。`up` 为 `0` 时改用 BBR。
- `"force-brutal"`：始终按 `up` 的速率使用 Brutal，不受服务端限制。必须填写 `up`，否则配置报错。
- `"bbr"`：始终使用 BBR。
- `"reno"`：使用 quic-go 默认的拥塞控制。其他未识别的取值按 `"reno"` 处理。

> `up`: string

> `down`: string

带宽，默认值为 `"0"`（不限制）。必须写成字符串。

格式为数字加可选单位，支持小数，大小写不敏感，数字和单位之间可以有空格，例如 `"100 mbps"`、`"20mb"`、`"1g"`、`"500000"`。单位 `b`/`bps`、`k`/`kb`/`kbps`、`m`/`mb`/`mbps`、`g`/`gb`/`gbps`、`t`/`tb`/`tbps` 都按比特每秒计（进位为 1024），无单位时为 bps。非零值不能低于 512 kbps（即每秒 65536 字节），否则配置报错。

两端含义不同，注意服务端的上传是客户端的下载：

- 客户端 `up`：自己的上传速率，用于上面的 Brutal 发送。客户端 `down`：在握手中告知服务端自己的接收速率。
- 服务端 `up`：服务端发送（客户端下载）速率上限。客户端告知了接收速率时，服务端取两者中较小的值按 Brutal 发送（服务端 `up` 为 `0` 时直接取客户端的值）；两者都为 `0` 时使用 BBR。
- 服务端 `down`：在握手中告知客户端的接收上限，限制客户端的 Brutal 速率；为 `0` 时不限制。

> `udphop`: \{"port": string, "interval": number | string\}

仅客户端。UDP 端口跳跃配置。

`port` 为跳跃的端口范围，可以是单个端口，如 `"1234"`（也可以写成数字）；或者一个范围，如 `"1145-1919"` 表示端口 1145 到 1919 共 775 个端口；可以用逗号分段，如 `"11,13,15-17"` 表示端口 11、13、15、16、17。客户端从中随机选取初始端口（替代出站的端口），之后定期换到另一个端口。`port` 无法解析时不启用端口跳跃。

`interval` 为跳跃间隔（秒），可以是整数，或 `"最小-最大"` 形式的范围（每次在范围内随机取值），不能小于 `5`。启用端口跳跃时必须显式填写大于 0 的 `interval`：当前版本省略 `interval`（或最小值为 `0`）时，默认间隔换算有误，客户端会在首次拨号时崩溃。

服务端不处理 `udphop`，需要用其它方式（如防火墙端口转发）把整个端口段指向入站端口。

> `obfs`: "" | "salamander"

Salamander 混淆。启用后对每个 UDP 包做混淆，两端必须同时启用并使用相同的 `obfsPassword`。其他取值会使配置报错。

> `obfsPassword`: string

Salamander 混淆密码，至少 4 字节。过短时加载配置不报错，但入站启动失败、出站建立连接失败。

> `initStreamReceiveWindow`: number

> `maxStreamReceiveWindow`: number

> `initConnectionReceiveWindow`: number

> `maxConnectionReceiveWindow`: number

这四个为具体的 QUIC 窗口参数，**除非你完全明白自己在做什么，否则不建议修改这些值**。默认值依次为 `8388608`、`8388608`、`20971520`、`20971520`，填写时不能小于 `16384`。如果要改，建议保持流接收窗口与连接接收窗口的比例为 2:5。

> `maxIdleTimeout`: number

最长空闲超时时间（秒）。多长时间没有收到对端任何数据后关闭连接，范围为 4~120 秒，默认为 30 秒。

> `keepAlivePeriod`: number

仅客户端。QUIC KeepAlive 间隔（秒），范围为 2~60 秒。默认为 `0`，即不发送。

> `disablePathMTUDiscovery`: true | false

是否禁用路径 MTU 发现。默认值为 `false`。

> `maxIncomingStreams`: number

仅服务端。每个 QUIC 连接允许对端同时打开的流数量，不能小于 `8`，默认为 `1024`。

> `udpIdleTimeout`: number

仅服务端。UDP 会话的空闲超时（秒），范围为 2~600 秒，默认为 `60`。

> `masquerade`: [MasqueradeObject](#masqueradeobject)

仅服务端。未通过认证的 HTTP/3 请求（例如浏览器或探测程序的访问）交给伪装站点处理。

### MasqueradeObject

```json
{
  "type": "string",
  "dir": "",
  "url": "",
  "rewriteHost": false,
  "insecure": false,
  "content": "hello",
  "headers": {
    "content-type": "text/plain"
  },
  "statusCode": 200
}
```

> `type`: "" | "404" | "file" | "proxy" | "string"

- 省略或 `"404"`：返回 404。
- `"file"`：以 `dir` 为根目录提供静态文件。
- `"proxy"`：反向代理到 `url`。
- `"string"`：返回 `content`、`headers` 和 `statusCode`。

其他取值会使入站启动失败。

> `dir`: string

`file` 类型的根目录。

> `url`: string

`proxy` 类型的上游地址。上游出错时返回 502。

> `rewriteHost`: true | false

`proxy` 类型使用。`true` 时把请求的 Host 改为上游地址的主机名；`false` 时保留原请求的 Host。

> `insecure`: true | false

`proxy` 类型使用。`true` 时不校验上游的 TLS 证书。

> `content`: string

`string` 类型返回的响应体。

> `headers`: map \{string: string\}

`string` 类型返回的响应头。

> `statusCode`: number

`string` 类型返回的状态码，默认为 `200`。

## 与 Xray 26 风格配置的兼容

Acore 的配置里没有上游 Xray-core 新版的 `finalmask` 和 `quicParams`，直接写入不会生效。设置环境变量 `ACORE_XRAY26_COMPAT=1` 时，出站里 Xray 26 风格的 `finalmask.quicParams`（`congestion`、`brutalUp`、`brutalDown`、`udpHop`、QUIC 窗口与超时等）和 `finalmask.udp` 中的 `salamander` 会被改写为上面的 `hysteriaSettings` 字段，无法表达的项会报错或给出警告。适配器只认 `"network": "hysteria"`，写别名 `hysteria2`、`hy2` 时这两项会报错。按当前代码，改写只在把 JSON 以字节流交给内核的入口（嵌入调用、移动端绑定和运行时订阅刷新）生效，`acore run -c` / `-confdir` 加载文件时不改写（可能是代码缺陷，已另行报告），见 [环境变量](/config/features/env.md#xray-26-配置兼容)。
