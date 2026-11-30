# eBPF 透明代理（ebpfTproxy）

`ebpfTproxy` 是 Linux 下透明代理的 eBPF 快速路径：在网卡的 TC 钩子上对客户端流量做分类，把需要代理的 TCP / UDP / ICMP 报文直接分配给 Acore 的透明代理监听 socket，并在共享流表中记录协议、初始 TTL 等元数据。它是放在 nftables TPROXY 规则前面的“失败即放行”（fail-safe）加速层，而不是替代它：程序加载、FIB 策略、监听查找或 socket 分配任何一步失败时，报文都不带 Acore 标记，继续由原有的 nft 规则处理。

::: warning
仅支持 Linux（其他平台启用时报错 `ebpfTproxy is only supported on Linux`），并且需要加载 BPF 程序、修改 TC 与策略路由的权限。配置错误可能影响整机网络，建议先用 `dryRun` 检查将要执行的操作。
:::

依赖它的功能：

- [`packetTTL`](/config/packetttl.md) 的 TCP TTL 复制与 `tcpSynGateMaxTTL`（TCP traceroute / MTR）；
- 路由与防火墙的 `tcp-first-length` 匹配，以及 `flow:bittorrent-mse` 的拨号前快路径（见 [防火墙](/config/firewall.md)）；
- 透明代理下的 ICMP Echo 代理与 UDP traceroute 的 ICMP 错误还原。

## EbpfTproxyObject

```json
{
  "ebpfTproxy": {
    "enabled": true,
    "attachTc": true,
    "setupPolicyRoute": false,
    "setupTcpFwmarkAccept": false,
    "flowMapPath": "/sys/fs/bpf/acore/tproxy-flows-v1",
    "flowMapEntries": 262144,
    "profiles": [
      {
        "name": "main",
        "profileMark": 69,
        "inboundTag": "tproxy-in",
        "proxyPort": 7893,
        "ingressInterface": ["br-lan"],
        "wanInterface": ["eth1"],
        "proxyEgressInterface": ["eth1"],
        "ipv6": true
      }
    ]
  }
}
```

> `enabled`: true | false

是否启用。默认 `false`，此时整个对象不生效。启用时 `profiles` 不能为空。

> `attachTc`: true | false

是否挂载 TC 程序。

- `true` 且未设置 `objectPath`：使用 Acore **内置**的 TC 数据面（推荐）。Acore 自己创建流表、监听端口表和能力表，并把程序挂到各 profile 的接口上。`tcpSynGateMaxTTL`、`tcp-first-length`、ICMP 代理等功能都要求这种模式。
- `true` 且设置了 `objectPath`：在每个 `ingressInterface` 上执行 `tc qdisc replace ... clsact` 和 `tc filter replace ... bpf da obj <objectPath> sec <tcSection>`，挂载外部编译的 BPF 对象；同时打开（不存在时创建）`socketMapPath` 处的 socket 表并挂载 sk_lookup 程序。
- `false`：不挂 TC，只在设置了 `socketMapPath` 时打开 socket 表并挂载内置的 sk_lookup 程序。

> `objectPath`: string

外部 TC BPF 对象文件的路径，仅在 `attachTc: true` 时使用。

> `socketMapPath`: string

外部 TC / sk_lookup 模式使用的 socket 表的 bpffs 固定路径（pin path）。不存在时自动创建。非内置模式下留空时，监听 socket 不会写入 eBPF（会记录警告）。

> `flowMapPath`: string

流表的 bpffs 固定路径，例如 `/sys/fs/bpf/acore/tproxy-flows-v1`。设置后，内置模式会把流表固定在这里（已存在时复用并校验格式），供其他进程以 `observerOnly` 方式读取；留空时流表不固定。

> `flowMapEntries`: number

流表容量，默认 `262144`，上限 `4194304`。

> `observerOnly`: true | false

观察者模式：不安装路由、TC 过滤器和程序，只打开 `flowMapPath`（必填）处由另一个进程创建的流表和能力表，读取 TCP 初始 TTL 等元数据，并发布自己 profile 的 ICMP 监听能力。主进程尚未创建流表时会等待并在之后重试打开。用于“一个进程负责 TC、另一个进程只做代理”的双进程部署。

> `setupPolicyRoute`: true | false

是否由 Acore 为每个 profile 安装策略路由：`ip rule add pref <priority> fwmark <profileMark>/0xff table <table>` 与 `ip route replace local default dev lo table <table>`（`ipv6: true` 时同时安装 IPv6 版本），退出时删除。默认 `false`；策略路由已由 nft 脚本管理时应保持关闭。

> `setupTcpFwmarkAccept`: true | false

是否在启动时把 `net.ipv4.tcp_fwmark_accept` 设为 `1`，退出时恢复原值。默认 `false`，建议保持关闭：内置数据面在流表中保存 SYN 的初始 TTL，不依赖该内核选项，而开启它可能让 TCP 子连接的 SYN-ACK 被路由回 `lo`。

> `tcpTraceRouteMaxTTL`: number

旧字段，等同于 [`packetTTL.tcpSynGateMaxTTL`](/config/packetttl.md)，取值 0～255，只能用于内置 TC 数据面。新配置请写在 `packetTTL` 下。

> `dryRun`: true | false

演练模式：只在日志中输出将要执行的 `ip` / `tc` 命令和 BPF 表操作，不实际执行。

> `profiles`: \[[ProfileObject](#profileobject)\]

每个 profile 对应一组客户端接口和一个透明代理入站。

### ProfileObject

> `name`: string

profile 名称，用于日志。

> `profileMark`: number

**必填**，1～255，各 profile 之间不能重复。用作报文标记的低 8 位，也是默认的路由表号。

> `inboundTag`: string

对应的透明代理入站 `tag`。设置后，该入站的监听 socket 会自动登记到 eBPF。`inboundTag` 与 `proxyPort` 至少设置一个。

> `proxyPort`: number

透明代理监听端口（1～65535）。单进程部署时可以省略，由 `inboundTag` 自动发布内核分配的端口；TC 由一个进程负责、监听属于另一个进程时必须写固定端口。

> `ingressInterface`: \[string\]

客户端侧（LAN）接口，TC 程序挂在这些接口的 ingress 上。

> `wanInterface`: \[string\]

WAN 接口，用于处理回程方向的报文。为空时依次使用 `proxyEgressInterface`，或主路由表默认路由所在的接口。多个 profile 可以共用同一个 WAN 接口。

> `proxyEgressInterface`: \[string\]

可选的出口白名单：只有 `bpf_fib_lookup` 解析出的出口在此列表中的报文才会被分配给代理；为空时不限制。

> `table` / `priority`: number

`setupPolicyRoute` 使用的路由表号与规则优先级。`table` 默认等于 `profileMark`，`priority` 默认等于 `table`。

> `tcSection`: string

外部 BPF 对象中的程序段名，默认 `tc/tproxy`，仅在设置了 `objectPath` 时使用。

> `ipv6`: true | false

是否同时处理 IPv6（含 IPv6 策略路由与默认路由接口的探测）。

## 入站配置

与 profile 对应的入站仍是普通的透明代理 `dokodemo-door` 入站，`followRedirect: true`，`sockopt.tproxy` 使用 `tproxy` 或 `ebpf`：

```json
{
  "tag": "tproxy-in",
  "listen": "::",
  "port": 7893,
  "protocol": "dokodemo-door",
  "settings": {
    "network": "tcp,udp,icmp",
    "followRedirect": true
  },
  "streamSettings": {
    "sockopt": {
      "tproxy": "tproxy"
    }
  }
}
```

- `network` 中的 `icmp` 可选；未包含或 ICMP 监听启动失败时，TC 不会拦截该 profile 的 ICMP。
- `sockopt.tproxy: "ebpf"` 与 `tproxy` 一样按透明代理处理原始目标，另外：监听 socket 使用 `SO_REUSEADDR`（而不是 `SO_REUSEPORT`）；可以不写 `port`；普通 TCP（无 TLS 等安全层）的入站会读取 eBPF 记录的 TCP 首段长度，供 `tcp-first-length` 规则使用。`sockopt` 的完整说明见 [传输方式](/config/transport.md)。

## 注意事项

- `ebpfTproxy` 不在热重载范围内，修改后需要重启内核。
- 双进程部署时，只有一个进程（`attachTc: true`）拥有 TC 程序和表，另一个进程使用 `observerOnly: true` 并指向相同的 `flowMapPath`。
- 流表中 TCP / UDP / ICMP 条目的超时取自 `nf_conntrack_tcp_timeout_established`、`nf_conntrack_udp_timeout_stream`（或 `nf_conntrack_udp_timeout`）、`nf_conntrack_icmp_timeout`，读取失败时使用 432000 / 120 / 30 秒。

数据路径、双进程部署、UDP / ICMP 处理等细节见设计文档 [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md)，nftables 侧的配置见 [nftables 运维说明](https://github.com/ImAubrey/acore/tree/main/docs/ops/nftables)。
