# FakeDNS

FakeDNS 通过伪造 DNS 以获取目标域名，能够降低 DNS 查询时的延迟、配合透明代理获取目标域名。

::: warning
FakeDNS 有可能会污染本地 DNS，导致 Acore 关闭后“无法访问网络”。
:::

## FakeDNSObject

`FakeDNSObject` 对应配置文件的 `fakeDns` 项。

```json
{
  "fakeDns": {
    "ipPool": "198.18.0.0/15",
    "poolSize": 65535
  }
}
```

`FakeDNSObject` 亦可配置为一个包含多个 FakeIP Pool 的数组。当收到 DNS 查询请求时，FakeDNS 会返回一组同时由多个 FakeIP Pool 得到的一组 FakeIP（A 查询只从 IPv4 池取，AAAA 查询只从 IPv6 池取）。

```json
{
  "fakeDns": [
    {
      "ipPool": "198.18.0.0/15",
      "poolSize": 65535
    },
    {
      "ipPool": "fc00::/18",
      "poolSize": 65535
    }
  ]
}
```

> `ipPool`: CIDR

FakeDNS 将使用此选项指定的 IP 块分配地址。必填。

> `poolSize`: int

指定 FakeDNS 储存的 域名-IP 映射的最大数目。当映射数超过此值后，会按照 LRU 规则淘汰映射。显式配置 `fakeDns` 时必填且不能为 0，否则启动失败（报错 `invalid fakeDNS setting`）；需要默认池时不要写 `fakeDns`，见下方提示。

::: warning
`poolSize` 必须小于 `ipPool` 对应的地址总数（例如 `/15` 的 IPv4 池共 131072 个地址），否则启动失败（报错 `LRU size is bigger than subnet size`）。
:::

::: tip
若配置文件中 `dns` 项设置了 `fakedns` 但配置文件没有设置 `FakeDNSObject`（`fakeDns`），Acore 会根据 DNS 组件的 `queryStrategy` 来初始化 `FakeDNSObject`。

`queryStrategy` 为 `UseIP`（或 `UseSystem`、未设置）时，初始化的 FakeIP Pool 相当于

```json
[
  {
    "ipPool": "198.18.0.0/15",
    "poolSize": 32768
  },
  {
    "ipPool": "fc00::/18",
    "poolSize": 32768
  }
]
```

`queryStrategy` 为 `UseIPv4` 时，初始化的 FakeIP Pool 相当于

```json
{
  "ipPool": "198.18.0.0/15",
  "poolSize": 65535
}
```

`queryStrategy` 为 `UseIPv6` 时，初始化的 FakeIP Pool 相当于

```json
{
  "ipPool": "fc00::/18",
  "poolSize": 65535
}
```

:::

### 如何使用？

FakeDNS 本质上是一个 [DNS 服务器](/config/dns.md#dnsserverobject)，能够与任意 DNS 规则配合使用。

只有将 DNS 查询路由到 FakeDNS，才能使其发挥作用：FakeDNS 只回答经 [DNS 出站](/config/outbounds/dns.md) 劫持进内置 DNS 的 A / AAAA 查询。Acore 自身发起的解析（路由的 `IPIfNonMatch` / `IPOnDemand`、`freedom` 的 `domainStrategy` 等）会跳过 FakeDNS，改用其他服务器。

```json
{
  "dns": {
    "servers": [
      "fakedns", // fakedns 排在首位
      "8.8.8.8"
    ]
  },
  "outbounds": [
    {
      "protocol": "dns",
      "tag": "dns-out"
    }
  ],
  "routing": {
    "rules": [
      {
        "inboundTag": ["dns-in"], // 劫持来自 DNS 查询入口的 DNS 流量，或劫持来自透明代理入站的 DNS 流量。
        "port": 53,
        "destination": "dns-out"
      }
    ]
  }
}
```

当外部 DNS 请求进入 FakeDNS 组件时，它会返回位于自己 `ipPool` 内的 IP 地址作为域名的虚构解析结果，并记录该域名与虚构解析结果之间的映射关系。映射只保存在内存中，重启后清空。

另外，客户端连接假 IP 时，需要把假 IP 还原成域名：

- 全局 [`sniffer`](/config/sniffing.md) 需要选中 `fakedns`（缺省即选中）。这样路由能看到还原出的域名；载荷未被其他识别器识别时，协议值为 `fakedns`，可用 `protocol: ["fakedns"]` 匹配；
- 在**客户端**接收需代理流量的入站中开启 `sniffing`，并在 `destOverride` 中加入 `fakedns`，才会把连接目标改写为域名。目标是假 IP 时，即使开启 `routeOnly` 也会改写（假 IP 无法直接连接）。

```json
"sniffing": {
  "enabled": true,
  "destOverride": ["fakedns"] // 使用 "fakedns"，或与其它 sniffer 搭配使用，如 ["fakedns", "http", "tls", "quic"]
}
```

`destOverride` 中写 `"fakedns+others"` 与 `"fakedns"` 等价。目标在假 IP 池内但 FakeDNS 查不到记录（例如映射已被淘汰或重启后）时，会改用其他识别器嗅到的域名。

配置了 `fakedns` 服务器、但没有任何入站在 `destOverride` 中启用 `fakedns` 时，启动日志会给出警告。

::: warning
如果 FakeIP 没有被正确的还原为域名，将无法连接到服务器。
:::

### 与其它类型 DNS 搭配使用

#### 与 DNS 分流共存

使用 DNS 分流时，为了使 `fakedns` 拥有高优先级，需要对其增加与其他类型 DNS 相同的 `domains`。

```json
{
  "servers": [
    {
      "address": "fakedns",
      "domains": [
        // 与下方分流所用的内容一致
        "geosite:cn",
        "domain:example.com"
      ]
    },
    {
      "address": "1.2.3.4",
      "domains": ["geosite:cn"],
      "expectedIPs": ["geoip:cn"]
    },
    {
      "address": "1.1.1.1",
      "domains": ["domain:example.com"]
    },
    "8.8.8.8"
  ]
}
```

#### FakeDNS 黑名单

如不希望某些域名使用 FakeDNS，则可在其它类型的 DNS 配置中添加 `domains` 配置，使指定域名在匹配时其它 DNS 服务器拥有比 FakeDNS 更高的优先级，进而实现 FakeDNS 的黑名单机制。

```json
{
  "servers": [
    "fakedns",
    {
      "address": "1.2.3.4",
      "domains": ["domain:do-not-use-fakedns.com"]
    }
  ]
}
```

#### FakeDNS 白名单

如希望仅某些域名使用 FakeDNS，则可在 `fakedns` 增加 `domains` 配置，使指定域名在匹配时 `fakedns` 拥有比其它 DNS 服务器更高的优先级，进而实现 FakeDNS 的白名单机制。

```json
{
  "servers": [
    "1.2.3.4",
    {
      "address": "fakedns",
      "domains": ["domain:only-this-use-fakedns.com"]
    }
  ]
}
```
