# TUN

TUN 入站创建（或接管）一个三层虚拟网卡，用 Acore 内置的用户态网络栈把进入网卡的 IP 包还原为 TCP/UDP 连接，再交给路由分流。适合不支持代理设置的程序或设备，以及路由器上的全局代理。

TUN 入站从 v2026.11.21-mux.1 起提供。

::: warning
TUN 工作在网络层，配置不当很容易形成路由环路（Acore 自己连接上游的流量又被路由回 TUN），导致整机断网。请先确认你了解目标系统的路由表与策略路由，再启用本入站。
:::

TUN 入站不监听任何端口，`listen`、`port` 可以省略。一个最小配置：

```json
{
  "inbounds": [
    {
      "tag": "tun-in",
      "protocol": "tun",
      "settings": {
        "name": "utun10",
        "mtu": 1500
      },
      "sniffing": {
        "enabled": true,
        "destOverride": ["http", "tls", "quic"]
      }
    }
  ]
}
```

默认只会把网卡建立起来；地址、系统路由、出站网卡绑定等需要用下面的字段显式开启，或者由系统自行管理这块网卡。

## 支持范围

- 协议：IPv4、IPv6，TCP、UDP，ICMP Echo（ping）。
- ICMP Echo Request 由 TUN 网络栈在本地应答，Echo Reply 不代表远端真实可达。系统发回 TUN 的“需要分片”（ICMPv4）/ Packet Too Big（ICMPv6）报文会让对应的 TCP 连接改用更小的分段；其他 ICMP 报文忽略。
- TCP 握手在本地完成：即使目标不存在，客户端也会先看到连接建立成功，之后才因上游失败被关闭。
- `sniffing` 可以正常使用。
- 平台：Linux、macOS（utun）、Android、iOS。其他平台（包括 Windows 和 FreeBSD）启动时报错 `Tun is not supported on your platform`。

## InboundConfigurationObject

```json
{
  "name": "utun10",
  "mtu": 1500,
  "gateway": ["192.168.100.1/30", "fc00::1/126"],
  "userLevel": 0,
  "autoSystemRoutingTable": ["0.0.0.0/0", "::/0"],
  "autoOutboundsInterface": "auto",
  "autoSystemDnsToGateway": false
}
```

> `name`: string

网卡名称。不填写、且没有通过 `acore.tun.fd` 传入 fd 时，自动选择一个当前未被占用的 `utunN`（N 在 10 到 1024 之间）。

- macOS：必须是 `utunN` 形式（N 为数字），例如 `utun10`。
- Linux：通过外部 fd 接管 TUN 时（见 [外部传入 TUN fd](#外部传入-tun-fd)），写了 `name` 就必须与该设备的实际名称一致；不写则不检查。

> `mtu`: number

网卡 MTU。默认 `1500`。

> `gateway`: \[string\]

网卡地址，CIDR 形式。

- Linux：把列表中的地址设置到网卡上。不填写时不设置地址。
- macOS：只使用列表中第一个 IPv4 前缀作为点对点地址：前缀中写出的地址作为对端（网关），下一个地址作为本端（该地址必须仍在前缀内，否则启动报错）。不填写时使用 `169.254.10.1/30`；填写了但其中没有 IPv4 前缀时启动报错。IPv6 条目不用于网卡地址，IPv6 路由走接口路由。

> `userLevel`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)（例如空闲超时）。默认 0。

> `autoSystemRoutingTable`: \[string\]

Acore 运行期间自动添加的系统路由（CIDR 列表），目标为这些网段的流量会被送进 TUN；退出时删除。支持 Linux（主路由表，metric 1）和 macOS。

macOS 上，`0.0.0.0/0`、`::/0` 不会替换系统默认路由，而是拆成 8 条更具体的路由（`1.0.0.0/8`、`2.0.0.0/7` …… `128.0.0.0/1`，IPv6 同理）添加，原默认路由保留，供选择出站网卡使用。

设置了该字段且没有写 `autoOutboundsInterface` 时，`autoOutboundsInterface` 自动取 `"auto"`，避免 Acore 自己的出站连接被路由回 TUN。

> `autoOutboundsInterface`: string

把 Acore 发出的出站连接绑定到指定网卡，防止它们进入 TUN 形成环路。

- `"auto"`：自动选择当前默认路由所在的物理网卡（不会选中 TUN 自身），并随系统路由变化更新。Android 不支持 `"auto"`，只能写网卡名。
- 网卡名，例如 `"eth0"`：固定绑定到该网卡；写 TUN 自身时找不到可用网卡，出站连接会失败。
- 不填写：不绑定（除非设置了 `autoSystemRoutingTable`，见上）。

连接回环地址（`127.0.0.0/8`、`::1`、`localhost`）时不绑定。找不到可用网卡时出站连接失败；macOS 上未设置 `autoSystemRoutingTable` 时例外，此时不绑定网卡，照常连接。

> `autoSystemDnsToGateway`: true | false

仅 Linux 有效（不含 Android），默认 `false`。为 `true` 时，Acore 通过 `resolvectl` 把系统解析器（systemd-resolved）的 DNS 指向 TUN 网关地址的下一个地址（第一个 IPv4 `gateway`，没有时取第一个 IPv6 `gateway`；例如 `192.168.100.1/30` 对应 `192.168.100.2`），使系统 DNS 查询进入 TUN。需要同时满足：

- 设置了 `gateway`，否则配置报错；
- 系统使用 systemd，`resolvectl` 在 `PATH` 中，systemd-resolved 已启用并正在管理 DNS，版本不低于 240；
- 路由规则能把 TUN 上发往 53 端口的查询交给 [DNS 出站](/config/outbounds/dns.md)，例如：

```json
{
  "routing": {
    "rules": [
      { "inboundTag": ["tun-in"], "port": 53, "outboundTag": "dns-out" }
    ]
  }
}
```

- 内置 DNS 的上游不能经由系统解析器解析（例如未配置任何 DNS 服务器、使用 `localhost`、或用主机名写的 DoH 上游依赖系统解析器解析自身），否则会形成环路。

接管前 Acore 会做一次预检：从网卡地址向上述 DNS 地址发出的查询必须被路由到具备 DNS 能力的出站，否则不修改系统 DNS 并拒绝启动。条件不满足的环境（无 systemd-resolved 的 Alpine、OpenWrt、容器，或由 dnsmasq/unbound/静态 `resolv.conf` 管理 DNS 的系统等）请保持关闭。正常退出时还原设置；进程被 `SIGKILL` 杀死时不会还原，需要手动执行 `resolvectl revert <网卡名>`。

> `desc`: string

> `dns`: \[string\]

> `autoSystemWfpBlockLeak`: \[ "dns" | "misconfigtun" \]

这三个字段面向 Windows（Wintun 适配器类型、适配器 DNS、WFP 防泄漏筛选器）。Acore 的 TUN 入站不支持 Windows，它们可以写进配置并会被解析，但在支持的平台上不起作用。`autoSystemWfpBlockLeak` 只接受 `"dns"`、`"misconfigtun"`，写其他取值时配置报错。

## 外部传入 TUN fd

在 Linux、Android、macOS/iOS 上，可以由外部程序（例如 Android 的 VpnService、iOS 的 NetworkExtension、Linux 上预先创建好 TUN 的守护进程）打开 TUN 设备，再把文件描述符交给 Acore。启动 Acore 前设置环境变量 `acore.tun.fd`（等价写法 `ACORE_TUN_FD`）为该 fd 的编号即可（见 [环境变量](/config/features/env.md#tun-文件描述符)）。旧的 `xray.tun.fd` / `XRAY_TUN_FD` 不会被读取。

- Android：必须通过该环境变量提供 fd，Acore 在 Android 上不会自行创建网卡。fd 由 VpnService 持有，Acore 只关闭自己复制出的描述符。
- iOS / macOS：设置了该变量时直接使用传入的 utun fd，不再自行创建 utun，也不设置地址与系统路由。
- Linux：可选。fd 必须不小于 3，必须是以 `IFF_TUN` 且带 `IFF_NO_PI` 方式打开的 TUN 设备；写了 `name` 时设备名必须等于 `name`，未写 `name` 时不生成名字，也不检查名称。接管模式下 Acore 不会启用网卡、不修改网卡 MTU（`mtu` 仍用于用户态网络栈）、不设置 `gateway` 地址、不添加 `autoSystemRoutingTable` 路由，也不监听路由变化（`autoOutboundsInterface: "auto"` 选出的网卡不随路由变化更新），这些由提供 fd 的一方负责。

## 平台说明

### Linux

创建 TUN 需要 `CAP_NET_ADMIN`（[标准 systemd 单元](/document/install.md#systemd-服务) 已授予）。复杂的路由策略（独立路由表、`ip rule`、防火墙放行 TUN 网卡等）建议交给系统网络配置（systemd-networkd、netplan、NetworkManager 等）在网卡出现时完成。使用双路由表时，内核可能把从 TUN 返回的包当作 martian 包丢弃，需要正确配置 `rp_filter` 和各路由表的路由。

### macOS

使用 utun，`name` 必须为 `utunN`。可以用 `autoSystemRoutingTable` 让 Acore 自动维护路由，也可以手动添加，例如：

```bash
sudo route add -net 1.1.1.0/24 -iface utun10
```
