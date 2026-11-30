# WireGuard

User-space WireGuard protocol implementation. Acore's WireGuard runs entirely in user space: it uses the gVisor network stack, creates no system network interface, and uses neither a kernel TUN nor the WireGuard kernel module.

::: danger
**The WireGuard protocol is not designed specifically for bypassing firewalls. If used as the outer layer to cross the firewall, its distinct characteristics may lead to the server being blocked.**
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

Private key. Required.

All keys on this page (`secretKey`, `publicKey`, `preSharedKey`) can be written in base64 (standard or URL-safe encoding; the trailing `=` may be omitted) or hex. Use `acore wg` to generate a key pair: in its output, `PrivateKey` is the private key and `Password` is the corresponding public key; `acore wg -i "<private key>"` computes the public key from an existing private key.

> `mtu`: int

The MTU size of the underlying WireGuard TUN. Default `1420`.

> `address`: string array

Interface addresses of the WireGuard virtual interface (in the user-space network stack). Two formats are supported:

- IP: e.g. `"10.0.0.1"` / `"fd59:...::1"`
- CIDR: only `/32` (IPv4) or `/128` (IPv6) are allowed, e.g. `"10.0.0.1/32"` / `"fd59:...::1/128"`

If omitted, defaults to `["10.0.0.1", "fd59:7153:2388:b5fd:0000:0000:0000:0001"]`. Whether the addresses include IPv4/IPv6 also decides whether A/AAAA records are queried when the built-in DNS resolves a peer `endpoint` domain name.

<details>
<summary>Method to Calculate MTU</summary>

The structure of a WireGuard packet is as follows:

```
- 20-byte IPv4 header or 40 byte IPv6 header
- 8-byte UDP header
- 4-byte type
- 4-byte key index
- 8-byte nonce
- N-byte encrypted data
- 16-byte authentication tag
```

`N-byte encrypted data` is the MTU value we need. Depending on whether the endpoint is IPv4 or IPv6, the specific value can be 1440 (IPv4) or 1420 (IPv6). If you are in a special network environment, you may need to subtract more (e.g., home broadband PPPoE requires an extra -8).

</details>

> `peers`: \[ [Peers](#peers) \]

List of peers, where each item is a peer configuration. Different peers must not share the same `publicKey`, otherwise startup fails.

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

Public key, used for verification.

> `allowedIPs`: string array

Allowed source IPs (WireGuard AllowedIPs). If omitted, defaults to `["0.0.0.0/0", "::0/0"]`.

::: warning
When using WireGuard inbound (server-side), it is strongly recommended to explicitly set the allowed address ranges for each peer (usually `/32` or `/128`) to avoid mis-routing; identifying users per peer (`userTag`) also relies on this.
:::

> `preSharedKey`: string

Pre-shared key (optional).

> `endpoint`: string

Peer endpoint (optional). Usually in `host:port` format, e.g. `example.com:51820` or `162.159.192.1:2408`.

> `keepAlive`: int

Keepalive interval in seconds. Default is 0 (disabled).

> `userTag`: string

The user identifier of this peer; the `user` condition of routing rules matches against it (see [Routing](/en/config/routing.md#ruleobject)). Optional; when omitted it is `<inbound tag>:peer:<public key fingerprint>`. WireGuard peers have no `email` alias. For format restrictions, see [Inbound Protocols](/en/config/inbounds/).

Acore uses the source IP of a connection to pick the peer whose `allowedIPs` entry gives the longest prefix match, and treats that peer as the connection's user. `/0` default routes do not take part in matching; if only a default-route peer matches, or prefixes of the same length match different peers, the connection stays anonymous instead of being assigned to an arbitrary peer.

## Notes

Both the WireGuard inbound and outbound only use the user-space gVisor network stack; the `noKernelTun` field is parsed but has no effect.

These fields currently only take effect on the WireGuard outbound (the WireGuard inbound ignores them):

- `workers`
- `reserved` (must be empty or 3 bytes; also validated on the inbound)
- `domainStrategy` (its value is also validated on the inbound)
