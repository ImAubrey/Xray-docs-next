# TUN

The TUN inbound creates (or takes over) a layer-3 virtual network interface and uses Acore's built-in user-space network stack to turn the IP packets entering the interface back into TCP/UDP connections, which are then handed to routing. It suits programs or devices that do not support proxy settings, as well as system-wide proxying on routers.

The TUN inbound is available since v2026.11.21-mux.1.

::: warning
TUN works at the network layer. A misconfiguration easily creates a routing loop (Acore's own connections to upstream servers get routed back into TUN), cutting off the whole machine's network. Make sure you understand the target system's routing table and policy routing before enabling this inbound.
:::

The TUN inbound does not listen on any port, so `listen` and `port` can be omitted. A minimal configuration:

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

By default only the interface itself is brought up; addresses, system routes, outbound interface binding, and so on must be enabled explicitly with the fields below, or the system can manage the interface on its own.

## Supported Scope

- Protocols: IPv4, IPv6, TCP, UDP, and ICMP Echo (ping).
- ICMP: Echo Requests are answered locally by the TUN network stack, so an Echo Reply does not mean the remote host is actually reachable. A "Fragmentation Needed" (ICMPv4) or "Packet Too Big" (ICMPv6) message that the system sends back into TUN makes the matching TCP connection use smaller segments; other ICMP messages are ignored.
- The TCP handshake completes locally: even if the destination does not exist, the client first sees the connection established, and it is closed only later when the upstream connection fails.
- `sniffing` works normally.
- Platforms: Linux, macOS (utun), Android, and iOS. On other platforms, including Windows and FreeBSD, startup fails with `Tun is not supported on your platform`.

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

Interface name. When omitted and no fd is passed in through `acore.tun.fd`, an unused `utunN` (N between 10 and 1024) is chosen automatically.

- macOS: must be in the form `utunN` (N is a number), for example `utun10`.
- Linux: when taking over a TUN through an external fd (see [External TUN fd](#external-tun-fd)), `name`, if set, must match the actual name of that device; when it is omitted, the name is not checked.

> `mtu`: number

Interface MTU. Default `1500`.

> `gateway`: \[string\]

Interface addresses, in CIDR form.

- Linux: the addresses in the list are assigned to the interface. When omitted, no address is assigned.
- macOS: only the first IPv4 prefix in the list is used, as a point-to-point address: the address written in the prefix is the peer (gateway), and the next address is the local end (it must still be inside the prefix, otherwise startup fails). When omitted, `169.254.10.1/30` is used; if the list is set but contains no IPv4 prefix, startup fails. IPv6 entries are not used as interface addresses; IPv6 routes use interface routes.

> `userLevel`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level (for example, the idle timeout). Default 0.

> `autoSystemRoutingTable`: \[string\]

System routes (a list of CIDRs) that Acore adds automatically while it runs; traffic to these networks is sent into TUN. They are removed on exit. Supported on Linux (main routing table, metric 1) and macOS.

On macOS, `0.0.0.0/0` and `::/0` do not replace the system default route. Instead they are split into 8 more specific routes (`1.0.0.0/8`, `2.0.0.0/7` ... `128.0.0.0/1`, and likewise for IPv6), and the original default route is kept for selecting the outbound interface.

When this field is set and `autoOutboundsInterface` is not, `autoOutboundsInterface` automatically becomes `"auto"`, so that Acore's own outbound connections are not routed back into TUN.

> `autoOutboundsInterface`: string

Binds the outbound connections made by Acore to the specified interface, preventing them from entering TUN and forming a loop.

- `"auto"`: automatically picks the physical interface of the current default route (never the TUN itself) and follows system route changes. Android does not support `"auto"`; only an interface name can be used there.
- An interface name, for example `"eth0"`: binds to that interface permanently. If you name the TUN itself, no usable interface is found and outbound connections fail.
- Omitted: no binding (unless `autoSystemRoutingTable` is set; see above).

Connections to loopback addresses (`127.0.0.0/8`, `::1`, `localhost`) are not bound. When no usable interface is found, outbound connections fail. The exception is macOS without `autoSystemRoutingTable`: there, no interface is bound and connections go out as usual.

> `autoSystemDnsToGateway`: true | false

Linux only (not Android), default `false`. When `true`, Acore uses `resolvectl` to point the DNS of the system resolver (systemd-resolved) at the address following the TUN gateway address (the first IPv4 `gateway`, or the first IPv6 `gateway` if there is none; for example, `192.168.100.1/30` maps to `192.168.100.2`), so that system DNS queries enter TUN. All of the following must hold:

- `gateway` is set, otherwise the configuration is rejected;
- the system uses systemd, `resolvectl` is in `PATH`, and systemd-resolved is enabled, actively managing DNS, and at version 240 or later;
- routing rules hand queries to port 53 on TUN to a [DNS outbound](/en/config/outbounds/dns.md), for example:

```json
{
  "routing": {
    "rules": [
      { "inboundTag": ["tun-in"], "port": 53, "outboundTag": "dns-out" }
    ]
  }
}
```

- the upstreams of the built-in DNS must not be resolved through the system resolver (for example, no DNS server configured at all, `localhost`, or a DoH upstream written as a hostname that relies on the system resolver to resolve itself), otherwise a loop forms.

Before taking over, Acore runs a preflight check: a query sent from the interface address to the DNS address above must be routed to an outbound capable of handling DNS; otherwise Acore leaves the system DNS untouched and refuses to start. Keep this option off in environments that do not meet the requirements (Alpine without systemd-resolved, OpenWrt, containers, or systems whose DNS is managed by dnsmasq/unbound/a static `resolv.conf`, and so on). The settings are restored on a normal exit; if the process is killed with `SIGKILL` they are not, and you need to run `resolvectl revert <interface name>` manually.

> `desc`: string

> `dns`: \[string\]

> `autoSystemWfpBlockLeak`: \[ "dns" | "misconfigtun" \]

These three fields are meant for Windows (the Wintun adapter type, the adapter DNS servers, and WFP leak-blocking filters). Acore's TUN inbound does not support Windows: the fields can be written in the configuration and are parsed, but they have no effect on the supported platforms. `autoSystemWfpBlockLeak` only accepts `"dns"` and `"misconfigtun"`; any other value makes the configuration fail.

## External TUN fd

On Linux, Android, and macOS/iOS, an external program (for example, Android's VpnService, iOS's NetworkExtension, or a daemon on Linux that creates the TUN in advance) can open the TUN device and hand the file descriptor to Acore. Set the environment variable `acore.tun.fd` (equivalently `ACORE_TUN_FD`) to the fd number before starting Acore (see [Environment Variables](/en/config/features/env.md#tun-file-descriptor)). The old `xray.tun.fd` / `XRAY_TUN_FD` are not read.

- Android: the fd must be provided through this environment variable; Acore does not create the interface itself on Android. The fd is owned by VpnService, and Acore only closes the duplicate descriptor it made.
- iOS / macOS: when the variable is set, the passed-in utun fd is used directly; Acore does not create a utun itself and does not set addresses or system routes.
- Linux: optional. The fd must be at least 3 and must be a TUN device opened with `IFF_TUN` and `IFF_NO_PI`. When `name` is set, the device name must equal `name`; when `name` is omitted, no name is generated and the name is not checked. In takeover mode Acore does not bring the interface up, does not change the interface MTU (`mtu` is still used by the user-space network stack), does not assign the `gateway` addresses, does not add `autoSystemRoutingTable` routes, and does not watch for route changes (the interface picked by `autoOutboundsInterface: "auto"` is not updated when routes change). The party providing the fd is responsible for all of this.

## Platform Notes

### Linux

Creating a TUN requires `CAP_NET_ADMIN` (granted by the [standard systemd unit](/en/document/install.md#systemd-service)). Complex routing policies (a separate routing table, `ip rule`, firewall rules allowing the TUN interface, and so on) are best left to the system network configuration (systemd-networkd, netplan, NetworkManager, etc.), applied when the interface appears. With two routing tables, the kernel may drop packets returning from TUN as martian packets, so configure `rp_filter` and the routes in each table correctly.

### macOS

Uses utun, and `name` must be `utunN`. You can let Acore maintain routes automatically with `autoSystemRoutingTable`, or add them manually, for example:

```bash
sudo route add -net 1.1.1.0/24 -iface utun10
```
