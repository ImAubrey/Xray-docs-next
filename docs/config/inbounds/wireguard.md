# Wireguard

User-space Wireguard 协议实现。Acore 的 WireGuard 完全运行在用户态：使用 gVisor 网络栈，不创建系统网卡，也不使用内核 TUN 或 WireGuard 内核模块。

::: danger
**Wireguard 协议并非专门为翻墙而设计，若在最外层过墙，存在特征可能导致服务器被封锁**
:::

## InboundConfigurationObject

```json
{
  "secretKey": "PRIVATE_KEY",
  "address": [
    // optional, default ["10.0.0.1", "fd59:7153:2388:b5fd:0000:0000:0000:0001"]
    "10.0.0.1/32",
    "fd59:7153:2388:b5fd::1/128"
  ],
  "peers": [
    {
      "publicKey": "PUBLIC_KEY",
      "preSharedKey": "PRE_SHARED_KEY",
      "keepAlive": 0,
      "allowedIPs": ["10.0.0.2/32", "fd59:7153:2388:b5fd::2/128"],
      "userTag": "customer:alice"
    }
  ],
  "mtu": 1420 // optional, default 1420
}
```

> `secretKey`: string

私钥。必填。

本页所有密钥（`secretKey`、`publicKey`、`preSharedKey`）都可以写成 base64（标准或 URL 安全编码，可省略末尾 `=`）或 hex。可以用 `acore wg` 生成密钥对：输出中 `PrivateKey` 为私钥，`Password` 为对应的公钥；`acore wg -i "<私钥>"` 根据已有私钥计算公钥。

> `mtu`: int

Wireguard 底层 tun 的分片大小。默认 `1420`。

> `address`: string array

Wireguard 虚拟网卡（用户态网络栈）的接口地址列表。支持以下两种格式：

- IP：如 `"10.0.0.1"` / `"fd59:...::1"`
- CIDR：仅允许 `/32`（IPv4）或 `/128`（IPv6），如 `"10.0.0.1/32"` / `"fd59:...::1/128"`

不填写时默认 `["10.0.0.1", "fd59:7153:2388:b5fd:0000:0000:0000:0001"]`。地址中有无 IPv4/IPv6 也决定用内置 DNS 解析 peer `endpoint` 域名时是否查询 A/AAAA 记录。

<details>
<summary>MTU的计算方法</summary>

一个wireguard数据包的结构如下

```
- 20-byte IPv4 header or 40 byte IPv6 header
- 8-byte UDP header
- 4-byte type
- 4-byte key index
- 8-byte nonce
- N-byte encrypted data
- 16-byte authentication tag
```

`N-byte encrypted data`即为我们需要的MTU的值，根据endpoint是IPv4还是IPv6，具体的值可以是1440(IPv4)或者1420(IPv6)，如果处于特殊环境下再额外减掉即可(如家宽PPPoE额外-8)。

</details>

> `peers`: \[ [Peers](#peers) \]

peers 服务器列表，其中每一项是一个服务器配置。不同 peer 的 `publicKey` 不能相同，否则启动报错。

### Peers

```json
{
  "publicKey": "PUBLIC_KEY",
  "preSharedKey": "PRE_SHARED_KEY",
  "endpoint": "ENDPOINT_ADDR",
  "keepAlive": 0,
  "allowedIPs": ["10.0.0.2/32"], // optional, default ["0.0.0.0/0", "::0/0"]
  "userTag": "customer:alice"
}
```

> `publicKey`: string

公钥，用于验证

> `allowedIPs`: string array

允许的源 IP（WireGuard 的 AllowedIPs）。不填写时默认 `["0.0.0.0/0", "::0/0"]`。

::: warning
作为 WG 入站（服务端）时，强烈建议为每个 peer 明确设置其可用地址段（通常是 `/32` 或 `/128`），避免误路由；按 peer 区分用户（`userTag`）也依赖这一点。
:::

> `preSharedKey`: string

预共享密钥（可选）。

> `endpoint`: string

对端地址（可选）。通常为 `host:port`，例如 `example.com:51820` 或 `162.159.192.1:2408`。

> `keepAlive`: int

心跳包时间间隔，单位为秒。默认为 0 表示无心跳。

> `userTag`: string

该 peer 的用户标识，路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)）。可选；不填写时为 `<入站tag>:peer:<公钥指纹>`。WireGuard peer 没有 `email` 别名。格式限制见 [入站协议列表](/config/inbounds/)。

Acore 按连接的源 IP 选出 `allowedIPs` 中前缀最长的匹配 peer，作为该连接的用户。`/0` 默认路由不参与匹配；只有默认路由的 peer，或者同样长度的前缀匹配到不同 peer 时，连接保持匿名，不会被随意归给某个 peer。

## 说明

WG 入站与出站都只使用用户态 gVisor 网络栈，`noKernelTun` 字段可以解析但没有作用。

以下字段当前仅对 WireGuard 出站生效（WireGuard 入站会忽略）：

- `workers`
- `reserved`（必须为空或 3 字节，入站同样会校验）
- `domainStrategy`（入站同样会校验取值）
