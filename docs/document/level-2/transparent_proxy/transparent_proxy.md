# 透明代理入门

## 什么是透明代理

透明代理简单地说就是不让被代理的设备感觉到自己被代理了。简单地说就是，被代理的设备上不需要运行任何代理软件(比如 Acore、v2rayNG 等)，当你连接上网络时，你的设备已经被代理了。

这也意味着，代理的软件运行在别的地方，比如运行在路由器中，通过路由器上网的设备就自动被代理了。

## 透明代理的实现

透明代理的实现目前主要有两种方式：

### tun2socks

可用 Windows/Linux(包括安卓)实现。因为实现过程比较简单，很少有教程，我这里简单描述一下。

::: tip
Acore 自带 [TUN 入站](/config/inbounds/tun)（`protocol: "tun"`），在 Linux、macOS、Android、iOS 上可以直接创建虚拟网卡接管流量，不一定需要另装 tun2socks 类软件；Windows 上 Acore 的 TUN 入站不可用。下面介绍的是借助第三方客户端的做法。
:::

**Windows**

1. 安装 **[Netch](https://github.com/NetchX/Netch/releases)** ，使用模式`[3] [TUN/TAP] 绕过局域网`启动。

2. 开启热点

3. 打开`控制面板`->`网络和 Internet`->`网络和共享中心`->`更改适配器设置`，找到`TAP-Windows Adapter`和`Microsoft Wi-Fi Direct Virtual Adapter`。

4. 鼠标右键点击`TAP-Windows Adapter`，`属性`->`共享`，勾选`允许其他网络用户通过此计算机的 Internet 连接来连接`，在`家庭网络连接`中选择`Microsoft Wi-Fi Direct Virtual Adapter`的那个网络连接，点击确定。

**Android**

1. 配置连接 v2rayNG

2. 开启热点

3. 热点设置 -> 允许热点使用 VPN(部分安卓系统可能没有这个选项)

### iptables/nftables

iptables 与 nftables 实现透明代理的原理相同，下文统一使用 iptables。

基于 iptables 的透明代理实现只能用于 Linux 系统(包括 openwrt/安卓)。由于其比 tun2socks 更高效率以及适合在路由器中配置而广泛使用。

现存的三篇白话文透明代理教程其实讲的都是基于这种方案的透明代理实现，它们是： **[新 V2Ray 白话文指南-透明代理](https://guide.v2fly.org/app/transparent_proxy.html)** 、 **[新 V2Ray 白话文指南-透明代理(TPROXY)](https://guide.v2fly.org/app/tproxy.html)** 、 **[透明代理（TProxy）配置教程](/document/level-2/tproxy)** 。其中第一篇是基于 iptables-redirect 模式，已经过时了，不建议使用，仅供参考。第二篇和第三篇讲的都是基于 iptables-tproxy 模式的透明代理实现。

## iptables 实现透明代理原理

Linux 使用`Netfilter`来管理网络，`Netfilter`模型如下：

![Netfilter](./netfilter.png)

**假设使用路由器作为网关(即我们平时的上网方式)，那么：**

局域网设备通过路由器访问互联网的流量方向：

`PREROUTING链->FORWARD链->POSTINGROUTING链`

局域网设备访问路由器的流量(如登陆路由器 web 管理界面/ssh 连接路由器/访问路由器的 dns 服务器等)方向：

`PREROUTING链->INPUT链->网关本机`

路由器访问互联网的流量方向：

`网关本机->OUTPUT链->POSTINGROUTING链`

**通过使用 iptables 操控`PREROUTING链`和`OUTPUT链`的流量走向，转发到 Acore，就可以代理局域网设备和网关本机。**

## 透明代理难在哪里

透明代理的难点就在于路由，所谓路由，就是区分哪些流量是直连的，哪些该被代理，所以我个人认为叫做**分流**更加合适。

我们可以把路由由易到难分为以下几个阶段：

1. 代理全部请求

2. 本地局域网 IP/组播 IP 请求直连，其它请求代理

3. 在 2 的基础上直连 Acore 发起的连接请求

4. 在 3 的基础上直连指向中国大陆 IP 的连接请求，并对国内外域名选择国内外 DNS 服务器解析。

上面说的三篇教程，都是在第四阶段。所以新手直接阅读可能显得有点难懂。

## 从零开始一步步实现基于 iptables-tproxy 的透明代理

### 在开始之前，你需要有一定的基础知识：

1. 大概知道什么是 TCP/IP 协议、域名和 DNS 服务器

2. 知道什么是 WAN 口，LAN 口，LAN_IP，WAN_IP 以及 DHCP 服务器。对于旁路由，只有一个网口，这里称其为 LAN 口

3. 对 Linux 系统有最基础的了解(知道怎么运行命令)

4. 能够手写客户端 json 文件配置，至少要能看懂

### 前期准备工作

::: warning
在开始操作前，记得使用 `sysctl -w net.ipv4.ip_forward=1` 打开linux ipv4封包转发
:::
**1. 准备一个运行 Linux 系统的网关**

比如，刷了 OpenWRT 的路由器

**2. 在网关(路由器)准备好 Acore 可执行文件以及配置文件**

安装方法见 [下载安装](/document/install)。

配置文件监听 12345 端口，开启 tproxy（`sockopt.tproxy` 的取值见 [下文](#sockopt-tproxy-的取值)）：

```json
{
  "log": {
    "loglevel": "warning"
  },
  "inbounds": [
    {
      "port": 12345,
      "protocol": "dokodemo-door",
      "settings": {
        "network": "tcp,udp",
        "followRedirect": true
      },
      "streamSettings": {
        "sockopt": {
          "tproxy": "tproxy"
        }
      }
    }
  ],
  "outbounds": [
    {
      你的服务器配置
    }
  ]
}
```

我们由易到难，不写 routing，只写一个 inbound 一个 outbound。

### 首先，我们先试试做到第一阶段

::: warning
如果你不能接受你的机器需要重启，最好先开一个虚拟机进行练习
:::

将所有`PREROUTING链`的流量，都转发到 Acore 中。

运行 Acore，执行以下指令：

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE
```

当你输入完之后，如果你是使用 ssh 连接到网关上的，你会发现 ssh 的连接断开了(不用紧张，断电重启即可恢复)，并且透明代理无法上网；如果你是的网关是虚拟机，你会发现网关本身也无法上网，并且 Acore 的访问日志（`log.access`）中出现许多源地址为目标地址，目标地址为 WAN_IP 的请求。

理论上网关本机访问公网只会经过`OUTPUT链`和`POSTROUTING链`，为什么操控`PREROUTING链`会导致网关无法上网呢？这是因为网络通讯往往是双向的，虽然网关访问公网 IP 不需要经过`PREROUTING链`，但被访问的服务器向网关返回信息时要经过`PREROUTING链`，且这部分被转发到 Acore 了，因此出现了日志中的反向请求。

我们修改一下规则，源 IP 不是来自局域网的则返回。重启网关，运行 Acore，执行以下指令：

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE
# "网关LAN_IP地址段" 通过运行命令"ip address | grep -w "inet" | awk '{print $2}'"获得，是其中的一个
iptables -t mangle -A ACORE ! -s 网关LAN_IP地址段 -j RETURN
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE
```

然后你会发现，虽然 ssh 连接断开了，但是透明代理已经可用了。只要我们修改系统 dns 为公共 dns，就能正常上网了(因为现在网关访问不了，所以 dns 设置为网关是不行的)。

至此，第一阶段就完成了。之所以无法访问网关，是因为代理规则代理了全部流量，包括访问网关的流量。试想在 VPS 上访问你本地的网关，肯定是访问不了的，所以我们要对这部分流量直连，请看第二阶段：

### 第二阶段

重启网关，运行 Acore，执行以下指令：

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE

# 所有目标地址在网关所在网段的请求直连
# 通过运行命令"ip address | grep -w "inet" | awk '{print $2}'"获得，一般来说有多个
iptables -t mangle -A ACORE -d 网关所在网段1 -j RETURN
iptables -t mangle -A ACORE -d 网关所在网段2 -j RETURN
...

# 目标地址为组播IP/E类地址/广播IP的请求直连
iptables -t mangle -A ACORE -d 224.0.0.0/3 -j RETURN

iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE
```

使用这条规则后，上一条规则`iptables -t mangle -A ACORE ! -s 网关LAN_IP地址段 -j RETURN`便成为了多余规则，可以删去。

至此，第二阶段完成。网关已经可以访问，ssh 不会断开。

### 第三阶段

我们平时用的 DNS 一般来自路由器，但这个 iptables 规则只代理了局域网中的设备，却没有代理网关本机，这样返回的 DNS 查询结果可能是错误的或者污染的。

iptables-tproxy 不支持对`OUTPUT链`操作，但是我们可以通过配置`策略路由`，把`OUTPUT链`中相应的包重新路由到`PREROUTING链`上。

```bash
# 添加策略路由: 标记为1的包，走路由表100
ip rule add fwmark 1 table 100
# 添加路由条目到路由表100: 所有包路由到本地
ip route add local 0.0.0.0/0 dev lo table 100
```

通过配置上述`策略路由`，我们只需要在`OUTPUT链`中给包打标记为`1`，相应的包就会路由到网关本机，即`PREROUTING链`上。所以我们就给网关本机需要代理的请求在`OUTPUT链`上标记`1`即可。

如果要代理网关本机发出的的全部请求，就会引入一个问题，Acore 运行在网关，Acore 向代理服务端发送请求，这个请求又被代理了，就形成了回环。

因此要代理网关本机，就要避免回环发生，即代理规则中规避 Acore 请求的流量。

**常见的方法有三种：**

1. 直连目标地址为 VPS 的流量

重启网关，运行 Acore，执行以下指令：

```bash
#代理局域网设备
#继承上一个阶段的成果
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE
iptables -t mangle -A ACORE -d 网关所在网段1 -j RETURN
iptables -t mangle -A ACORE -d 网关所在网段2 -j RETURN
...
iptables -t mangle -A ACORE -d 224.0.0.0/3 -j RETURN
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE

#代理网关本机
iptables -t mangle -N ACORE_MASK
iptables -t mangle -A ACORE_MASK -d 网关所在网段1 -j RETURN
iptables -t mangle -A ACORE_MASK -d 网关所在网段2 -j RETURN
...
iptables -t mangle -A ACORE_MASK -d 224.0.0.0/3 -j RETURN
iptables -t mangle -A ACORE_MASK -d VPS公网ip/32 -j RETURN
iptables -t mangle -A ACORE_MASK -j MARK --set-mark 1
iptables -t mangle -A OUTPUT -p tcp -j ACORE_MASK
iptables -t mangle -A OUTPUT -p udp -j ACORE_MASK
```

但是这么配置有个缺点，如果使用 CDN 或者 VPS 很多的话，就不好写规则了。

2. 通过 mark 规避

三个白话文教程都是使用这种方法规避，自行参考，这里不再赘述。注意 Acore 出站开启 `sockopt.tproxy` 时会自动给 mark 置上 `0x8000` 位，见 [下文](#出站-mark-的保留位)。

3. 通过 gid 规避(推荐)

参考 **[[透明代理]通过 gid 规避 Acore 流量](/document/level-2/iptables_gid)**

这样就完成了第三阶段的代理，也就是平时说的全局代理。但是记得把网关的 DNS 服务器设置为国外的 DNS 服务器，否则可能依然返回被污染的结果。

### 第四阶段

其实，并不是所有人都需要实现第四阶段。全局代理对于大部分情况已经适用。

特别是对于旁路由而言。需要代理时，将网关调成旁路由的 IP，不需要代理时，将网关换回主路由 IP。

至于第四阶段的具体实现，那三篇白话文教程讲的都是。在理解了上面的内容后，再去看那三篇白话文教程，就比较容易理解了。

### 代理 ipv6

上面的规则只对 ipv4 生效，如果还想要代理 ipv6 请求，则使用 ip6tables 命令，用法与 iptables 基本相同。参考 **[[透明代理]通过 gid 规避 Acore 流量 - 设置 iptables 规则](/document/level-2/iptables_gid#_4-设置-iptables-规则)**

# iptables 透明代理的其它注意事项

1. 如果作为代理的网关作为主路由，要在`PREROUTING链`规则中加一条`iptables -t mangle -A ACORE ! -s 网关LAN_IP地址段 -j RETURN`，即在第一阶段使用、第二阶段被删除的指令。如果不写，WAN 口中同网段的其它人可以将网关填写成你的 WAN_IP，从而蹭你的透明代理用，还可能带来一定的危险性。

2. **[新 V2Ray 白话文指南-透明代理(TPROXY)#设置网关](https://guide.v2fly.org/app/tproxy.html#设置网关)** 中的第三条说：`手动配置 PC 的网络，将默认网关指向树莓派的地址即 192.168.1.22。此时 PC 应当能正常上网（由于还没设置代理，“正常”是指可以上国内的网站）`。实际上，Ubuntu、CentOS、debian 等系统就算开启了 IP 转发，PC 也不能正常上网，这是正常的。事实上只有 OpenWRT 能做到文中所描述的那样，据 **[@BioniCosmos](https://github.com/BioniCosmos)** 点拨，这是由于一般的 Linux 系统没有 MASQUERADE 规则。

3. **[too many open files 问题](https://guide.v2fly.org/app/tproxy.html#解决-too-many-open-files-问题)** ，解决方法见 **[[透明代理]通过 gid 规避 Acore 流量 - 配置最大文件打开数&运行 Acore 客户端](/document/level-2/iptables_gid#_3-配置最大文件打开数-运行-acore-客户端)**。按 [下载安装](/document/install) 中的 systemd 单元运行时，`LimitNOFILE=1000000` 已经设置好。

4. 避免已有连接的包二次通过 TPROXY：可以用 `-m socket` 把已有透明 socket 的包直接打标记放行，示例见 [TProxy 透明代理（ipv4 and ipv6）配置教程](/document/level-2/tproxy_ipv4_and_ipv6) 中的 DIVERT 规则；更进一步的 nftables 方案见下文 [nftables 双实例方案](#nftables-双实例方案)。

5. 主路由、单臂路由与旁路由，待补充...

# Acore 透明代理补充说明

## `sockopt.tproxy` 的取值

透明入站在 `streamSettings.sockopt.tproxy` 中选择模式（字段说明见 [SockoptObject](/config/transport#sockoptobject)）：

| 取值 | 说明 |
| --- | --- |
| `"tproxy"` | TPROXY 模式，配合 iptables/nftables 的 `TPROXY` 规则使用，支持 TCP 和 UDP。原始目标地址取自被透明接收的 socket 的本地地址。 |
| `"redirect"` | REDIRECT 模式，配合 `-j REDIRECT` 使用，原始目标地址通过 `SO_ORIGINAL_DST` 读取，用于 TCP。 |
| `"ebpf"` | Acore 独有。原始目标地址的获取方式与 `"tproxy"` 相同，用于配合下文的 eBPF 快速路径：监听 socket 使用 `SO_REUSEADDR` 而不是 `SO_REUSEPORT`；可以不写 `port`，由内核分配端口，再通过入站 tag 登记给 `ebpfTproxy`；路由和防火墙的 `tcp-first-length` 条件只在该模式的普通 TCP（无 TLS 等外层加密）入站上可用。 |
| `"off"` 或不写 | 不启用。但 dokodemo-door 设置了 `"followRedirect": true` 时，`tproxy` 为 `"off"` 或未设置都会按 `"redirect"` 处理。 |

取值不区分大小写；写了不认识的取值不会报错，而是按 `"off"` 处理，请注意拼写。

除 `"off"` 外，这些模式都会给 socket 设置 `IP_TRANSPARENT`，所以 Acore 需要 root 或 `CAP_NET_ADMIN` 权限。

## 出站 mark 的保留位

Acore 用 socket mark 的 `0xc000` 两位区分透明代理 socket 的角色：`0x4000` 表示接收客户端流量的前端 socket，`0x8000` 表示出站 socket。出站的 `streamSettings.sockopt.tproxy` 为非 `"off"`（或 `sendThrough`/`sendThrough6` 使用 `interface-prefix`、`interface-prefix-pd`，此时会自动开启）时：

- 若 `sockopt.mark` 中这两位为 0，Acore 会自动加上 `0x8000`。例如写 `"mark": 255`，实际生效的是 `0x80ff`。
- 若这两位已经是 `0x8000`，保持不变；若是 `0x4000` 或 `0xc000`，配置会报错（`transparent outbound requires outbound socket mark role 0x8000`）。

普通教程里的出站不开启 `tproxy`，mark 不受影响。如果出站开启了 `tproxy`，又要用 mark 规避 Acore 流量，防火墙规则应按掩码匹配，例如 `-m mark --mark 0xff/0xff`（iptables）或 `meta mark & 0xff == 0xff`（nftables）。

## eBPF TProxy 快速路径（可选）

在 Linux 上，Acore 可以通过顶层配置 [`ebpfTproxy`](/config/ebpftproxy.md) 加载内置的 TC eBPF 程序，作为 TPROXY 规则前面的快速路径。它**不替代**防火墙规则：

- 命中时，TC 直接把包分配给 Acore 的透明 socket（`bpf_sk_assign`），并写入只有 Acore 程序才能生成的 skb mark，nftables 只需校验这个 mark，不必重复查找 socket 和执行 TPROXY。
- 程序加载、监听器查找、socket 校验或分配等任何一步失败，包都保持未标记，由原有的 nftables/iptables 规则照常处理。因此原有透明代理规则必须保留，它同时承担逐步切换、监听器重启和不支持报文的兜底。
- 对应的透明入站仍是普通的 dokodemo-door 透明监听器，`profiles[].inboundTag` 指向这个入站。只有一个 Acore 进程时，入站可以用 `"tproxy": "ebpf"` 且不写 `port`，由 `inboundTag` 登记内核分配的端口；TC 程序要选中另一个进程的监听器时（双实例），该入站必须使用固定端口，并在 profile 中写 `proxyPort`。
- 入站 `network` 可以加入 `icmp`（Acore 扩展，见 [Tunnel](/config/inbounds/tunnel)）。启用快速路径时，TC 只在对应 profile 的 ICMP 监听器已成功登记后才把 ICMP Echo 交给 Acore；未配置 `icmp`、监听器没有启动或进程退出时，ICMP 不会被拦截，照常由内核和防火墙处理。
- 非 Linux 平台启用会报错 `ebpfTproxy is only supported on Linux`；`enabled` 为 `true` 但没有任何 profile 时也会报错。

主要字段：

| 字段 | 说明 |
| --- | --- |
| `enabled` | 启用 `ebpfTproxy`。 |
| `attachTc` | 由 Acore 在接口上挂载 TC 程序。`objectPath` 为空时使用内置程序；否则通过 `tc` 加载指定的外部对象文件（段名为 `profiles[].tcSection`）。 |
| `profiles` | 每个透明代理实例一个 profile：`name`；`profileMark`（1–255，不能重复，用作 skb mark 低 8 位和策略路由 mark）；`inboundTag` 或 `proxyPort`（至少填一个）；`ingressInterface`（客户端侧接口）；`wanInterface`（WAN 侧接口，使用内置程序时留空会先取 `proxyEgressInterface`，再取主路由表默认路由所在接口）；`proxyEgressInterface`（可选的出口接口白名单，留空表示不限制）；`ipv6`；`table`/`priority`（策略路由表号与优先级，默认都等于 `profileMark`）。 |
| `setupPolicyRoute` | 由 Acore 为每个 profile 添加 `fwmark <profileMark>/0xff` 策略路由和 `local default dev lo` 路由；由防火墙脚本管理路由时保持 `false`。 |
| `flowMapPath` / `flowMapEntries` | 固定（pin）流表的路径与容量，默认 262144 项，上限 4194304。 |
| `observerOnly` | 只打开另一进程已创建的共享流表读取元数据，不挂载任何程序；必须设置 `flowMapPath`。用于双实例中的第二个进程。 |
| `socketMapPath` | 不使用内置程序时（未开 `attachTc`，或用 `objectPath` 指定外部程序），Acore 把透明 socket 写入固定（pin）在该路径的 socket map（不存在时自动创建）；留空时只告警，socket 不会登记到 eBPF。 |
| `setupTcpFwmarkAccept` | 启动时把 `net.ipv4.tcp_fwmark_accept` 设为 1，退出时恢复。设计文档建议保持 `false`。 |
| `dryRun` | 只在日志中打印要执行的 `ip`/`tc` 命令和 map 操作，不实际修改系统。 |

TTL 相关的 `packetTTL`（含依赖内置 TC 程序的 `tcpSynGateMaxTTL`）见 [配置说明](/config/packetttl.md)；`ebpfTproxy.tcpTraceRouteMaxTTL` 是旧写法，新配置应放到 `packetTTL` 中。路由/防火墙中的 `tcp-first-length` 条件（仅 `"ebpf"` 模式）和 TCP 连接的 `ttl` 条件（需要 eBPF 提供首包 TTL）见 [路由](/config/routing) 与 [防火墙](/config/firewall)。

完整的设计、mark 编码、TCP/UDP/ICMP 处理流程和双进程配置见 [eBPF TProxy 设计文档](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md)，配置模板见 [`acore-ebpf-owner.jsonc`](https://github.com/ImAubrey/acore/blob/main/go-main/config/acore-ebpf-owner.jsonc)（持有 TC 程序的主进程）和 [`acore-ebpf-observer.yaml`](https://github.com/ImAubrey/acore/blob/main/go-main/config/acore-ebpf-observer.yaml)（只读观察进程）。

## nftables 双实例方案

[nftables 运维文档](https://github.com/ImAubrey/acore/blob/main/docs/ops/nftables/README.md) 记录了一套在 OpenWrt 上同时运行两个透明代理实例的 nftables 规则（v5）。它的要点：

- 普通直连和走 nft 回落路径的客户端段留在默认 conntrack，保证 DNAT、状态防火墙和 flow offload 正常；Acore 出站段经 socket mark 与 cgroup 双重校验后才 `notrack`（启用 eBPF 快速路径时，已由 eBPF 成功分配的代理包也会提前 `notrack`）。
- 透明入站 `sockopt.mark` 设为 `16384`（`0x4000`，前端角色），透明出站设为 `32768`（`0x8000`，出站角色）；进程由 init 放入各自的 cgroup v2。
- 已建立的 TCP 连接和已 connect 的 UDP 流直接投递到对应 socket，不再重复 TPROXY；WAN 回包只做一次 socket 查找。
- 不创建随连接数增长的 nft set/map，规则数量固定；可以与上面的 eBPF 快速路径叠加，eBPF 未命中时回落到这些规则。

规则文件、启动脚本和测试脚本在仓库的 [`go-main/config/`](https://github.com/ImAubrey/acore/tree/main/go-main/config) 目录下（`acore-nft*.nft`、`acore-nft*.sh`）。这套方案针对特定的 OpenWrt 双实例拓扑（接口名、端口、mark、cgroup 路径都是固定值），用于其他环境前需要按文档逐项调整。注意脚本和规则沿用了最初部署时的实例名：nft 表名 `xray` / `xray-home`、cgroup 路径 `services/xray` / `services/xray-home` 等都是实例标识而不是软件名；按其他服务名（如 `acore`）部署时，要同时修改脚本开头的 cgroup 变量和 `.nft` 文件里的 `cgroupv2` 路径，否则 socket 校验不会命中，详见运维文档开头的命名说明。
