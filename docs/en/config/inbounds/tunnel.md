# Tunnel (dokodemo-door)

Tunnel, formerly known as dokodemo-door (Arbitrary Door), can listen on multiple local ports and send all received data to a specific port on a specified server via an outbound, thereby achieving the effect of port mapping.

`protocol` can be `"tunnel"` or `"dokodemo-door"`; the two are equivalent.

## InboundConfigurationObject

```json
{
  "address": "8.8.8.8",
  "port": 53,
  "portMap": {
    "5555": "1.1.1.1:7777",
    "5556": ":8888", // overrides port only
    "5557": "example.com:" // overrides address only
  },
  "network": "tcp",
  "followRedirect": false,
  "userLevel": 0
}
```

> `address`: address

Forward traffic to this address. It can be an IP address, like `"1.2.3.4"`, or a domain name, like `"example.com"`. String type.

When omitted, traffic is forwarded to the local loopback address: `127.0.0.1` when the inbound listens on an IPv4 address, `::1` when it listens on an IPv6 address (`localhost` if the listen address is unavailable).

> `port`: number

Forward traffic to the specified port of the target address. Range \[0, 65535\], numeric type. If omitted or 0, it defaults to the listening port.

> `portMap`: map[string]string

A map mapping local ports to required remote addresses/ports (if the inbound listens on multiple ports). If the local port is not included in this map, it is handled according to the `address`/`port` settings.

Values have the form `host:port`, and either side may be omitted (`":8888"` overrides only the port, `"example.com:"` overrides only the address); an invalid value causes a startup error. `portMap` only takes effect when `followRedirect` is `false`, and does not apply to ICMP.

> `network`: "tcp" | "udp" | "icmp" | "tcp,udp" | ...

Accepted network protocol types, written either as a comma-separated string (such as `"tcp,udp"`) or as an array (such as `["tcp", "udp"]`). For example, when specified as `"tcp"`, only TCP traffic will be received. Default value is `"tcp"`.

`icmp` is an Acore extension: the inbound receives ICMP packets addressed to the local machine through a raw ICMP socket, bringing ICMP into transparent proxying and routing (routing rules can match it with `"network": "icmp"`, for example handing it to [Blackhole](/en/config/outbounds/blackhole.md) to answer Echo Requests). ICMP listening is only supported on Linux; on other platforms only a warning is logged. When `network` contains only `icmp`, the inbound `port` can be omitted.

> `followRedirect`: true | false

When set to `true`, Tunnel recognizes data forwarded by iptables/nftables and forwards it to the corresponding original destination.

When enabled and `tproxy` is not set in [sockopt](/en/config/transport.md#sockoptobject), Acore obtains the original destination in `"redirect"` mode by default; TProxy transparent proxying requires `sockopt.tproxy` to be set explicitly.

When used with the eBPF transparent proxy (`sockopt.tproxy: "ebpf"`; see the top-level [`ebpfTproxy`](/en/config/ebpftproxy.md) configuration and [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md)), the inbound can omit `port` and let the kernel assign the listening port.

> `userLevel`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `userLevel` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, it defaults to 0.

## Usage

The "Arbitrary Door" has two main uses: one is for transparent proxy (see below), and the other is for mapping a port.

Sometimes some services do not support forward proxies like Socks5, and using Tun or Tproxy is overkill. If these services only communicate with a single IP and port (e.g., iperf, Minecraft server, Wireguard endpoint), you can use dokodemo-door.

For example, the following Config (assuming the default outbound is a valid proxy):

```json
{
  "listen": "127.0.0.1",
  "port": 25565,
  "protocol": "tunnel",
  "settings": {
    "address": "mc.hypixel.net",
    "port": 25565,
    "network": "tcp",
    "followRedirect": false,
    "userLevel": 0
  },
  "tag": "mc"
}
```

In this case, Acore will listen on 127.0.0.1:25565 and forward it to mc.hypixel.net:25565 (a MC server) via the default outbound. Connecting the Minecraft client to 127.0.0.1:25565 is equivalent to connecting to the Hypixel server via a proxy.

## Transparent Proxy Configuration Example

For this section, please refer to [Transparent Proxy (TProxy) Configuration Tutorial](/en/document/level-2/tproxy.md).
