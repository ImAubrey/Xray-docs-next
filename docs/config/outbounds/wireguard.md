# Wireguard

标准 Wireguard 协议实现。Acore 的 WireGuard 完全运行在用户态：使用 gVisor 网络栈，不创建系统网卡，也不使用内核 TUN 或 WireGuard 内核模块。

::: danger
**Wireguard 协议并非专门为翻墙而设计，若在最外层过墙，存在特征可能导致服务器被封锁**
:::

## OutboundConfigurationObject

```json
{
  "secretKey": "PRIVATE_KEY",
  "address": [
    // optional, default ["10.0.0.1", "fd59:7153:2388:b5fd:0000:0000:0000:0001"]
    "IPv4_CIDR",
    "IPv6_CIDR",
    "and more..."
  ],
  "peers": [
    {
      "endpoint": "ENDPOINT_ADDR",
      "publicKey": "PUBLIC_KEY"
    }
  ],
  "mtu": 1420, // optional, default 1420
  "reserved": [1, 2, 3],
  "workers": 2, // optional, default 1
  "domainStrategy": "ForceIP"
}
```

::: tip
WireGuard 出站自己发出的是 UDP 报文，`streamSettings` 中的传输方式（`network`）与 TLS/REALITY 等安全层对它没有作用；`sockopt`（如 `dialerProxy`、`mark`、`interface`）仍然作用于这些 UDP 连接。
:::

> `secretKey`: string

用户私钥。必填。

本页所有密钥（`secretKey`、`publicKey`、`preSharedKey`）都可以写成 base64（标准或 URL 安全编码，可省略末尾 `=`）或 hex。可以用 `acore wg` 生成密钥对：输出中 `PrivateKey` 为私钥，`Password` 为对应的公钥；`acore wg -i "<私钥>"` 根据已有私钥计算公钥。

> `address`: string array

本端在 WireGuard 隧道内使用的一个或多个 IP 地址，支持 IPv6。Acore 在用户态网络栈中使用这些地址，不会在系统中创建网卡。

支持以下两种格式：

- IP：如 `"10.0.0.1"` / `"fd59:...::1"`
- CIDR：仅允许 `/32`（IPv4）或 `/128`（IPv6），如 `"10.0.0.1/32"` / `"fd59:...::1/128"`

> `noKernelTun`: true | false

为兼容旧配置而保留，可以解析但没有作用：Acore 始终使用用户态 gVisor 网络栈，不会检测或使用系统虚拟网卡，也不会占用系统路由表。

> `mtu`: int

Wireguard 底层 tun 的MTU大小。默认 `1420`。

<details>
<summary>MTU 的计算方法</summary>

一个 Wireguard 数据包的结构如下

```
- 20-byte IPv4 header or 40 byte IPv6 header
- 8-byte UDP header
- 4-byte type
- 4-byte key index
- 8-byte nonce
- N-byte encrypted data
- 16-byte authentication tag
```

`N-byte encrypted data` 即为我们需要的 MTU 的值，根据 endpoint 是 IPv4 还是 IPv6，具体的值可以是 1440(IPv4) 或者 1420(IPv6)，如果处于特殊环境下再额外减掉即可 (如家宽 PPPoE 额外 -8)。

</details>

> `reserved` \[ number \]

Wireguard 保留字节，按需填写。必须为空或恰好 3 字节，否则启动报错。

> `workers`: int

Wireguard 接收数据使用的协程数，不填写或小于等于 0 时为 1。

> `peers`: \[ [Peers](#peers) \]

Wireguard 服务器列表，其中每一项是一个服务器配置。不同 peer 的 `publicKey` 不能相同，否则启动报错。

> `domainStrategy`: "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4" | "ForceIP"

当 Wireguard 服务器地址为域名、被代理流量目标地址是域名时，控制它们的域名解析策略。取值不区分大小写，其他取值启动报错。

不像绝大多数代理协议，Wireguard 不允许传递域名作为目标，所以如果传入目标为一域名需要解析为 IP 地址后传送，这会经由 Acore 内置 DNS 处理，此处字段含义见 `Freedom` 出站的 `domainStrategy`，默认值为 `ForceIP`。

`Freedom` 出站的 `domainStrategy` 包含诸如 `UseIP` 的选项，在这里不提供，因为 Wireguard 必须获取一个可用的 IP，不能执行 `UseIP` 解析失败后回落为域名的行为。<br>
注意：作用于被代理流量时，此选项还受 `address` 选项的约束，比如你设置了 ForceIPv6v4 但是 address 中没有设置 IPv6 地址，尽管目标域名有 AAAA 记录也不会解析。

### Peers

```json
{
  "endpoint": "ENDPOINT_ADDR",
  "publicKey": "PUBLIC_KEY",
  "preSharedKey": "PRE_SHARED_KEY", // optional
  "keepAlive": 0, // optional, default 0
  "allowedIPs": ["0.0.0.0/0"] // optional, default ["0.0.0.0/0", "::0/0"]
}
```

> `endpoint`: address

服务器地址, 必填。

URL: 端口 格式，例如 `engage.cloudflareclient.com:2408`<br>
IP: 端口 格式，例如 `162.159.192.1:2408` 或 `[2606:4700:d0::a29f:c001]:2408`

> `publicKey`: string

服务器公钥，用于验证, 必填。

> `preSharedKey`: string

额外的对称加密密钥（可选）。

> `keepAlive`: int

心跳包时间间隔，单位为秒，默认为 0 表示无心跳。

> `allowedIPs`: string array

Wireguard 仅允许特定源 IP 的流量。
