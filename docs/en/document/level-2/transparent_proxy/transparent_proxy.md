# Introduction to Transparent Proxy

## What is a Transparent Proxy?

Simply put, a transparent proxy means that the proxied device does not realize it is being proxied. In other words, no proxy software (such as Acore, v2rayNG, etc.) needs to be run on the proxied device itself. When you connect to the network, your device is automatically proxied.

This also implies that the proxy software is running elsewhere, for example, on a router. Devices accessing the Internet through this router are automatically proxied.

## Implementation of Transparent Proxy

There are two main ways to implement a transparent proxy:

### tun2socks

This can be implemented on Windows/Linux (including Android). Since the implementation process is relatively simple, there are few tutorials available. I will briefly describe it here.

::: tip
Acore has a built-in [TUN inbound](/en/config/inbounds/tun) (`protocol: "tun"`) that can create a virtual network interface and take over traffic directly on Linux, macOS, Android and iOS, so you do not necessarily need separate tun2socks-style software; Acore's TUN inbound is not available on Windows. The steps below use third-party clients.
:::

**Windows**

1. Install **[Netch](https://github.com/NetchX/Netch/releases)** and start it using the mode `[3] [TUN/TAP] Bypass LAN`.

2. Enable the Mobile Hotspot.

3. Open `Control Panel` -> `Network and Internet` -> `Network and Sharing Center` -> `Change adapter settings`. Find `TAP-Windows Adapter` and `Microsoft Wi-Fi Direct Virtual Adapter`.

4. Right-click on `TAP-Windows Adapter`, select `Properties` -> `Sharing`. Check `Allow other network users to connect through this computer's Internet connection`. Under `Home networking connection`, select the network connection corresponding to the `Microsoft Wi-Fi Direct Virtual Adapter`, and click OK.

**Android**

1. Configure and connect v2rayNG.

2. Enable Hotspot.

3. Hotspot Settings -> Allow hotspot to use VPN (some Android systems may not have this option).

### iptables/nftables

The principle of implementing a transparent proxy with iptables and nftables is the same. The text below will unify the description using iptables.

Transparent proxy implementation based on iptables can only be used on Linux systems (including OpenWrt/Android). It is widely used because it is more efficient than tun2socks and is suitable for configuration in routers.

The three existing "Plain Language" transparent proxy tutorials are actually all based on this scheme. They are: **[New V2Ray Plain Guide - Transparent Proxy](https://guide.v2fly.org/app/transparent_proxy.html)**, **[New V2Ray Plain Guide - Transparent Proxy (TPROXY)](https://guide.v2fly.org/app/tproxy.html)**, and **[Transparent Proxy (TProxy) Configuration Tutorial](/en/document/level-2/tproxy)**. The first one is based on the iptables-redirect mode, which is obsolete and not recommended (for reference only). The second and third ones discuss transparent proxy implementation based on the iptables-tproxy mode.

## Principle of iptables-based Transparent Proxy

Linux uses `Netfilter` to manage the network. The `Netfilter` model is as follows:

![Netfilter](./netfilter.png)

**Assuming a router is used as the gateway (which is our usual way of accessing the Internet):**

Traffic direction for LAN devices accessing the Internet via the router:

`PREROUTING Chain -> FORWARD Chain -> POSTROUTING Chain`

Traffic direction for LAN devices accessing the router itself (e.g., logging into the router web UI / SSH connection to router / accessing the router's DNS server):

`PREROUTING Chain -> INPUT Chain -> Gateway Local Process`

Traffic direction for the router accessing the Internet:

`Gateway Local Process -> OUTPUT Chain -> POSTROUTING Chain`

**By using iptables to manipulate the traffic flow in the `PREROUTING Chain` and `OUTPUT Chain` and forwarding it to Acore, we can proxy both LAN devices and the gateway itself.**

## Where is the Difficulty?

The difficulty of transparent proxy lies in routing. Routing essentially means distinguishing which traffic should be direct and which should be proxied. Therefore, I personally think calling it **Traffic Splitting** is more appropriate.

We can divide routing into the following stages, from easy to difficult:

1. Proxy all requests.

2. Direct connection for local LAN IPs/Multicast IPs; proxy other requests.

3. Based on 2, direct connection for connection requests initiated by Acore itself.

4. Based on 3, direct connection for requests pointing to Mainland China IPs, and selecting domestic/foreign DNS servers for parsing domestic/foreign domains respectively.

The three tutorials mentioned above are all at the fourth stage. Therefore, it might seem a bit difficult for beginners to read directly.

## Implementing iptables-tproxy Transparent Proxy Step by Step from Scratch

### Before you start, you need some basic knowledge

1. Roughly know what TCP/IP protocol, domain names, and DNS servers are.

2. Know what WAN port, LAN port, LAN_IP, WAN_IP, and DHCP server are. For a "Side Router" (single-arm router), there is only one network port, which we call the LAN port here.

3. Have a basic understanding of the Linux system (know how to run commands).

4. Be able to hand-write client JSON configuration files, or at least understand them.

### Preparation Work

::: warning
Before starting operations, remember to use `sysctl -w net.ipv4.ip_forward=1` to enable Linux IPv4 packet forwarding.
:::
**1. Prepare a gateway running a Linux system**

For example, a router flashed with OpenWrt.

**2. Prepare the Acore executable and configuration file on the gateway (router)**

See [Download and Install](/en/document/install) for installation.

The configuration file should listen on port 12345 and enable tproxy (see [below](#values-of-sockopt-tproxy) for the values of `sockopt.tproxy`):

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
      Your_Server_Configuration
    }
  ]
}
```

Moving from easy to difficult, we won't write `routing` for now, just one `inbound` and one `outbound`.

### First, let's try to achieve Stage 1

::: warning
If you cannot accept that your machine needs to be rebooted, it is best to start a virtual machine for practice first.
:::

Forward all traffic from the `PREROUTING Chain` to Acore.

Run Acore, and execute the following commands:

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE
```

After entering these commands, if you are connected to the gateway via SSH, you will find that the SSH connection is disconnected (don't panic, a power cycle will restore it), and the transparent proxy cannot access the Internet. If your gateway is a virtual machine, you will find that the gateway itself cannot access the Internet, and many requests with the source address as the destination address and the destination address as the WAN_IP appear in Acore's access log (`log.access`).

Theoretically, the gateway's local access to the public network should only pass through the `OUTPUT Chain` and `POSTROUTING Chain`. Why does manipulating the `PREROUTING Chain` cause the gateway to lose Internet access? This is because network communication is often bidirectional. Although the gateway does not need to pass through the `PREROUTING Chain` to access a public IP, the information returned by the accessed server to the gateway must pass through the `PREROUTING Chain`. Since this part is forwarded to Acore, the reverse requests appear in the log.

Let's modify the rules to return (skip Acore) if the source IP is not from the LAN. Reboot the gateway, run Acore, and execute the following commands:

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE
# "Gateway_LAN_IP_Range" can be obtained by running "ip address | grep -w "inet" | awk '{print $2}'". Pick the correct one.
iptables -t mangle -A ACORE ! -s Gateway_LAN_IP_Range -j RETURN
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE
```

Then you will find that although the SSH connection is disconnected, the transparent proxy is now available. As long as we change the system DNS to a public DNS, we can surf the Internet normally (because the gateway itself cannot be accessed now, setting the DNS to the gateway won't work).

At this point, Stage 1 is complete. The reason the gateway cannot be accessed is that the proxy rules cover _all_ traffic, including traffic accessing the gateway. Imagine trying to access your local gateway on a VPS; it certainly won't work. So, we need to make this part of the traffic direct. Please see Stage 2.

### Stage 2

Reboot the gateway, run Acore, and execute the following commands:

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE

# Direct connection for all requests where the destination address is in the gateway's subnet
# Obtained via "ip address | grep -w "inet" | awk '{print $2}'". Generally, there are multiple.
iptables -t mangle -A ACORE -d Gateway_Subnet_1 -j RETURN
iptables -t mangle -A ACORE -d Gateway_Subnet_2 -j RETURN
...

# Direct connection for Multicast IPs / Class E addresses / Broadcast IPs
iptables -t mangle -A ACORE -d 224.0.0.0/3 -j RETURN

iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE
```

After using this rule, the previous rule `iptables -t mangle -A ACORE ! -s Gateway_LAN_IP_Range -j RETURN` becomes redundant and can be removed.

At this point, Stage 2 is complete. The gateway is accessible, and SSH will not disconnect.

### Stage 3

The DNS we usually use generally comes from the router, but these iptables rules only proxy devices in the LAN and do not proxy the gateway itself. Thus, the returned DNS query results might be incorrect or polluted.

`iptables-tproxy` does not support operations on the `OUTPUT Chain`, but we can reroute packets from the `OUTPUT Chain` to the `PREROUTING Chain` by configuring `Policy Routing`.

```bash
# Add policy routing: Packets marked as 1 go to routing table 100
ip rule add fwmark 1 table 100
# Add route entry to table 100: All packets route to local
ip route add local 0.0.0.0/0 dev lo table 100
```

By configuring the above `Policy Routing`, we only need to mark packets with `1` in the `OUTPUT Chain`, and the corresponding packets will be routed to the local gateway, i.e., the `PREROUTING Chain`. So, we just need to mark requests from the gateway itself that need proxying with `1` on the `OUTPUT Chain`.

If we proxy all requests originating from the gateway, a problem arises: Acore runs on the gateway and sends requests to the proxy server. If this request is also proxied, a loop is formed.

Therefore, to proxy the gateway itself, we must avoid loops, which means excluding Acore's own traffic in the proxy rules.

**There are three common methods:**

1. Direct connection for traffic destined for the VPS address

Reboot the gateway, run Acore, and execute the following commands:

```bash
# Proxy LAN devices
# Inherit results from the previous stage
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100
iptables -t mangle -N ACORE
iptables -t mangle -A ACORE -d Gateway_Subnet_1 -j RETURN
iptables -t mangle -A ACORE -d Gateway_Subnet_2 -j RETURN
...
iptables -t mangle -A ACORE -d 224.0.0.0/3 -j RETURN
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A PREROUTING -j ACORE

# Proxy the gateway itself
iptables -t mangle -N ACORE_MASK
iptables -t mangle -A ACORE_MASK -d Gateway_Subnet_1 -j RETURN
iptables -t mangle -A ACORE_MASK -d Gateway_Subnet_2 -j RETURN
...
iptables -t mangle -A ACORE_MASK -d 224.0.0.0/3 -j RETURN
iptables -t mangle -A ACORE_MASK -d VPS_Public_IP/32 -j RETURN
iptables -t mangle -A ACORE_MASK -j MARK --set-mark 1
iptables -t mangle -A OUTPUT -p tcp -j ACORE_MASK
iptables -t mangle -A OUTPUT -p udp -j ACORE_MASK
```

However, this configuration has a downside: if you use CDNs or many VPSs, writing rules becomes difficult.

2. Bypass via fwmark

The three "Plain Language" tutorials all use this method to avoid loops. Please refer to them; I won't repeat it here. Note that when `sockopt.tproxy` is enabled on an Acore outbound, Acore automatically sets the `0x8000` bit in the mark; see [below](#reserved-bits-in-outbound-marks).

3. Bypass via GID (Recommended)

Refer to **[[Transparent Proxy] Bypassing Acore Traffic via GID](/en/document/level-2/iptables_gid)**.

This completes Stage 3 proxying, which is what we call Global Proxy. However, remember to set the gateway's DNS server to a foreign DNS server; otherwise, it may still return polluted results.

### Stage 4

In fact, not everyone needs to implement Stage 4. Global proxy is suitable for most situations.

Especially for "Side Routers" (Gateway Servers). When proxying is needed, set the device gateway to the Side Router's IP; when not needed, set the gateway back to the Main Router's IP.

As for the specific implementation of Stage 4, those three "Plain Language" tutorials cover it. After understanding the content above, reading those tutorials should be much easier.

### Proxying IPv6

The rules above only apply to IPv4. If you also want to proxy IPv6 requests, use the `ip6tables` command. The usage is basically the same as `iptables`. Refer to **[[Transparent Proxy] Bypassing Acore Traffic via GID - Set iptables Rules](/en/document/level-2/iptables_gid#_4-set-iptables-rules)**.

# Other Notes on iptables Transparent Proxy

1. If the gateway acting as the proxy is the **Main Router**, you must add `iptables -t mangle -A ACORE ! -s Gateway_LAN_IP_Range -j RETURN` to the `PREROUTING Chain` rules. This is the command used in Stage 1 but removed in Stage 2. If you don't write this, other people in the same subnet on the WAN port can set their gateway to your WAN_IP, thereby leeching off your transparent proxy, which may also pose certain dangers.

2. **[New V2Ray Plain Guide - Transparent Proxy (TPROXY) #Set Gateway](https://guide.v2fly.org/app/tproxy.html#设置网关)**, item 3 states: `Manually configure the PC's network, pointing the default gateway to the Raspberry Pi's address, i.e., 192.168.1.22. At this time, the PC should be able to access the Internet normally (since no proxy is set yet, "normal" means accessing domestic websites).` In reality, on systems like Ubuntu, CentOS, Debian, etc., even if IP Forwarding is enabled, the PC cannot access the Internet normally. This is expected. Only OpenWrt can achieve what is described in the article. As pointed out by **[@BioniCosmos](https://github.com/BioniCosmos)**, this is because general Linux systems do not have MASQUERADE rules.

3. **[too many open files issue](https://guide.v2fly.org/app/tproxy.html#解决-too-many-open-files-问题)**. For the solution, see **[[Transparent Proxy] Bypassing Acore Traffic via GID - Configure Max Open Files & Run Acore Client](/en/document/level-2/iptables_gid#_3-configure-max-open-files-run-acore-client)**. When Acore runs from the systemd unit in [Download and Install](/en/document/install), `LimitNOFILE=1000000` is already set.

4. Avoid sending packets of existing connections through TPROXY a second time: use `-m socket` to mark and pass packets that already belong to a transparent socket. See the DIVERT rules in the [TProxy Transparent Proxy (IPv4 and IPv6) Configuration Tutorial](/en/document/level-2/tproxy_ipv4_and_ipv6) for an example, and the [nftables Dual-Instance Setup](#nftables-dual-instance-setup) below for a more advanced nftables approach.

5. Main Router vs. Single-Arm Router vs. Side Router. To be added...

# Additional Notes on Acore Transparent Proxy

## Values of `sockopt.tproxy`

A transparent inbound selects its mode in `streamSettings.sockopt.tproxy` (see [SockoptObject](/en/config/transport#sockoptobject) for the field description):

| Value | Description |
| --- | --- |
| `"tproxy"` | TPROXY mode, used together with the `TPROXY` rules of iptables/nftables; supports TCP and UDP. The original destination is taken from the local address of the transparently accepted socket. |
| `"redirect"` | REDIRECT mode, used together with `-j REDIRECT`. The original destination is read via `SO_ORIGINAL_DST`; used for TCP. |
| `"ebpf"` | Acore only. The original destination is obtained the same way as with `"tproxy"`; this mode works with the eBPF fast path described below. The listening socket uses `SO_REUSEADDR` instead of `SO_REUSEPORT`; `port` can be omitted so that the kernel assigns a port, which is then registered with `ebpfTproxy` through the inbound tag. The `tcp-first-length` condition in routing and the firewall is only available on plain TCP inbounds (no outer encryption such as TLS) in this mode. |
| `"off"` or omitted | Disabled. However, when a dokodemo-door inbound sets `"followRedirect": true`, a `tproxy` of `"off"` or an unset `tproxy` is treated as `"redirect"`. |

Values are case-insensitive. An unrecognized value does not cause an error; it is treated as `"off"`, so check the spelling.

Every mode except `"off"` sets `IP_TRANSPARENT` on the socket, so Acore needs root or the `CAP_NET_ADMIN` capability.

## Reserved Bits in Outbound Marks

Acore uses the two `0xc000` bits of the socket mark to tell the roles of transparent proxy sockets apart: `0x4000` marks the front-end socket that receives client traffic, and `0x8000` marks an outbound socket. When an outbound's `streamSettings.sockopt.tproxy` is not `"off"` (or when `sendThrough`/`sendThrough6` uses `interface-prefix` or `interface-prefix-pd`, which enables it automatically):

- If these two bits are 0 in `sockopt.mark`, Acore adds `0x8000` automatically. For example, `"mark": 255` becomes an effective mark of `0x80ff`.
- If the bits are already `0x8000`, the mark is left unchanged; if they are `0x4000` or `0xc000`, the configuration is rejected (`transparent outbound requires outbound socket mark role 0x8000`).

The outbounds in the usual tutorials do not enable `tproxy`, so their marks are not affected. If an outbound enables `tproxy` and you still want to exclude Acore's traffic by mark, match the mark with a mask in the firewall rules, for example `-m mark --mark 0xff/0xff` (iptables) or `meta mark & 0xff == 0xff` (nftables).

## eBPF TProxy Fast Path (Optional)

On Linux, Acore can load a built-in TC eBPF program through the top-level [`ebpfTproxy`](/en/config/ebpftproxy.md) configuration, acting as a fast path in front of the TPROXY rules. It does **not** replace the firewall rules:

- On a hit, TC assigns the packet directly to Acore's transparent socket (`bpf_sk_assign`) and writes an skb mark that only Acore's program can produce. nftables only has to check this mark, without repeating the socket lookup and TPROXY.
- If any step fails (loading the program, looking up the listener, validating or assigning the socket), the packet stays unmarked and is handled by the existing nftables/iptables rules as usual. The existing transparent proxy rules must therefore be kept; they also cover gradual rollout, listener restarts and packets that the fast path does not support.
- The matching transparent inbound is still an ordinary dokodemo-door transparent listener, and `profiles[].inboundTag` points to that inbound. With a single Acore process, the inbound can use `"tproxy": "ebpf"` without `port`, and `inboundTag` registers the kernel-assigned port. When the TC program has to select a listener in another process (dual instance), that inbound must use a fixed port and the profile must set `proxyPort`.
- The inbound `network` can include `icmp` (an Acore extension; see [Tunnel](/en/config/inbounds/tunnel)). With the fast path enabled, TC only hands ICMP Echo to Acore after the ICMP listener of the corresponding profile has been registered successfully. If `icmp` is not configured, the listener has not started, or the process has exited, ICMP is not intercepted and is handled by the kernel and the firewall as usual.
- Enabling it on a non-Linux platform fails with `ebpfTproxy is only supported on Linux`; setting `enabled` to `true` without any profile is also an error.

Main fields:

| Field | Description |
| --- | --- |
| `enabled` | Enables `ebpfTproxy`. |
| `attachTc` | Acore attaches the TC program to the interfaces. With an empty `objectPath` the built-in program is used; otherwise the given external object file is loaded through `tc` (section name `profiles[].tcSection`). |
| `profiles` | One profile per transparent proxy instance: `name`; `profileMark` (1–255, must be unique; used as the low 8 bits of the skb mark and as the policy routing mark); `inboundTag` or `proxyPort` (at least one is required); `ingressInterface` (client-side interface); `wanInterface` (WAN-side interface; with the built-in program, an empty value falls back to `proxyEgressInterface`, then to the interface of the default route in the main routing table); `proxyEgressInterface` (optional allowlist of egress interfaces; empty means no restriction); `ipv6`; `table`/`priority` (policy routing table number and priority, both default to `profileMark`). |
| `setupPolicyRoute` | Acore adds an `fwmark <profileMark>/0xff` policy route and a `local default dev lo` route for each profile. Keep it `false` when a firewall script manages the routes. |
| `flowMapPath` / `flowMapEntries` | Path and capacity of the pinned flow map; 262144 entries by default, at most 4194304. |
| `observerOnly` | Only opens the shared flow map created by another process to read metadata, without attaching any program; `flowMapPath` must be set. Used by the second process in a dual-instance setup. |
| `socketMapPath` | When the built-in program is not used (`attachTc` is off, or an external program is given with `objectPath`), Acore writes its transparent sockets into the socket map pinned at this path (created automatically if it does not exist). When empty, Acore only logs a warning and the sockets are not registered with eBPF. |
| `setupTcpFwmarkAccept` | Sets `net.ipv4.tcp_fwmark_accept` to 1 at startup and restores it on exit. The design document recommends keeping it `false`. |
| `dryRun` | Only logs the `ip`/`tc` commands and map operations that would be performed, without actually changing the system. |

For the TTL-related `packetTTL` (including `tcpSynGateMaxTTL`, which depends on the built-in TC program), see the [configuration reference](/en/config/packetttl.md); `ebpfTproxy.tcpTraceRouteMaxTTL` is the legacy spelling, and new configurations should put it in `packetTTL`. For the `tcp-first-length` condition in routing/firewall (`"ebpf"` mode only) and the `ttl` condition for TCP connections (which needs the first-packet TTL from eBPF), see [Routing](/en/config/routing) and [Firewall](/en/config/firewall).

For the full design, the mark encoding, the TCP/UDP/ICMP processing flow and the dual-process setup, see the [eBPF TProxy design document](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md). Configuration templates: [`acore-ebpf-owner.jsonc`](https://github.com/ImAubrey/acore/blob/main/go-main/config/acore-ebpf-owner.jsonc) (the main process that owns the TC program) and [`acore-ebpf-observer.yaml`](https://github.com/ImAubrey/acore/blob/main/go-main/config/acore-ebpf-observer.yaml) (the read-only observer process).

## nftables Dual-Instance Setup

The [nftables operations document](https://github.com/ImAubrey/acore/blob/main/docs/ops/nftables/README.md) describes a set of nftables rules (v5) for running two transparent proxy instances on OpenWrt at the same time. Key points:

- Plain direct traffic and client ranges that take the nft fallback path stay in the default conntrack, so DNAT, the stateful firewall and flow offload keep working. Acore's outbound ranges are only `notrack`ed after passing both a socket mark check and a cgroup check (when the eBPF fast path is enabled, proxy packets already assigned by eBPF are also `notrack`ed early).
- The transparent inbound sets `sockopt.mark` to `16384` (`0x4000`, front-end role) and the transparent outbound to `32768` (`0x8000`, outbound role); init puts each process into its own cgroup v2.
- Established TCP connections and connected UDP flows are delivered directly to the corresponding socket without another TPROXY; WAN return packets need only one socket lookup.
- No nft set/map that grows with the number of connections is created, so the number of rules is fixed. It can be combined with the eBPF fast path above; when eBPF misses, traffic falls back to these rules.

The rule files, startup scripts and test scripts are in the repository's [`go-main/config/`](https://github.com/ImAubrey/acore/tree/main/go-main/config) directory (`acore-nft*.nft`, `acore-nft*.sh`). This setup targets a specific OpenWrt dual-instance topology (interface names, ports, marks and cgroup paths are all fixed values), so adjust each item according to the document before using it elsewhere. Note that the scripts and rules keep the instance names from the original deployment: the nft table names `xray` / `xray-home`, the cgroup paths `services/xray` / `services/xray-home` and so on are instance identifiers, not the software name. When deploying under another service name (such as `acore`), change both the cgroup variables at the top of the scripts and the `cgroupv2` paths in the `.nft` files, otherwise the socket check will not match. See the naming note at the beginning of the operations document for details.
