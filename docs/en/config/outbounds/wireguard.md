# Wireguard

Standard Wireguard protocol implementation. Acore's WireGuard runs entirely in user space: it uses the gVisor network stack, creates no system network interface, and uses neither a kernel TUN nor the WireGuard kernel module.

::: danger
**The Wireguard protocol is not designed specifically for bypassing firewalls. If used at the outermost layer to cross the Great Firewall, distinctive characteristics may lead to the server being blocked.**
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
The WireGuard outbound itself sends UDP packets, so the transport (`network`) in `streamSettings` and security layers such as TLS/REALITY have no effect on it; `sockopt` (such as `dialerProxy`, `mark`, `interface`) still applies to these UDP connections.
:::

> `secretKey`: string

User private key. Required.

All keys on this page (`secretKey`, `publicKey`, `preSharedKey`) can be written in base64 (standard or URL-safe encoding; the trailing `=` may be omitted) or hex. Use `acore wg` to generate a key pair: in its output, `PrivateKey` is the private key and `Password` is the corresponding public key; `acore wg -i "<private key>"` computes the public key from an existing private key.

> `address`: string array

One or more IP addresses used by the local end inside the WireGuard tunnel; IPv6 is supported. Acore uses these addresses in its user-space network stack and does not create a network interface on the system.

Two formats are supported:

- IP: e.g. `"10.0.0.1"` / `"fd59:...::1"`
- CIDR: only `/32` (IPv4) or `/128` (IPv6) are allowed, e.g. `"10.0.0.1/32"` / `"fd59:...::1/128"`

> `noKernelTun`: true | false

Kept for compatibility with old configurations; it is parsed but has no effect. Acore always uses the user-space gVisor network stack, never detects or uses a system virtual network interface, and does not occupy any system routing table.

> `mtu`: int

MTU size of the underlying Wireguard tun. Default `1420`.

<details>
<summary>MTU Calculation Method</summary>

The structure of a Wireguard packet is as follows:

```
- 20-byte IPv4 header or 40 byte IPv6 header
- 8-byte UDP header
- 4-byte type
- 4-byte key index
- 8-byte nonce
- N-byte encrypted data
- 16-byte authentication tag
```

`N-byte encrypted data` is the MTU value we need. Depending on whether the endpoint is IPv4 or IPv6, the specific value can be 1440 (IPv4) or 1420 (IPv6). If in a special environment, subtract further (e.g., home broadband PPPoE requires an extra -8).

</details>

> `reserved` \[ number \]

Wireguard reserved bytes, fill as needed. Must be empty or exactly 3 bytes, otherwise startup fails.

> `workers`: int

Number of goroutines Wireguard uses to receive data. When omitted or less than or equal to 0, it is 1.

> `peers`: \[ [Peers](#peers) \]

List of Wireguard servers, where each item is a server configuration. Different peers must not share the same `publicKey`, otherwise startup fails.

> `domainStrategy`: "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4" | "ForceIP"

Controls the domain resolution strategy when the Wireguard server address is a domain name or the target address of the proxied traffic is a domain name. Values are case-insensitive; any other value causes a startup error.

Unlike most proxy protocols, Wireguard does not allow passing domain names as targets. Therefore, if the incoming target is a domain, it needs to be resolved to an IP address before transmission. This is handled by Acore's built-in DNS. The meaning of this field is the same as `domainStrategy` in `Freedom` outbound. The default value is `ForceIP`.

The `domainStrategy` of `Freedom` outbound includes options like `UseIP`, which are not provided here because Wireguard must obtain a usable IP and cannot perform the behavior of falling back to a domain name after `UseIP` resolution fails.<br>
Note: When applied to proxied traffic, this option is also constrained by the `address` option. For example, if you set `ForceIPv6v4` but no IPv6 address is set in `address`, even if the target domain has AAAA records, they will not be resolved/used.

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

Server address, required.

URL:Port format, e.g., `engage.cloudflareclient.com:2408`<br>
IP:Port format, e.g., `162.159.192.1:2408` or `[2606:4700:d0::a29f:c001]:2408`

> `publicKey`: string

Server public key, used for verification, required.

> `preSharedKey`: string

Additional symmetric encryption key (optional).

> `keepAlive`: int

Heartbeat interval in seconds. Default is 0, meaning no heartbeat.

> `allowedIPs`: string array

Wireguard only allows traffic from specific source IPs.
