# FakeDNS

FakeDNS obtains target domain names by forging DNS responses. It can reduce latency during DNS queries and assist transparent proxies in acquiring target domain names.

::: warning
FakeDNS may pollute the local DNS cache, causing "no network access" after Acore is closed.
:::

## FakeDNSObject

`FakeDNSObject` corresponds to the `fakeDns` item in the configuration file.

```json
{
  "fakeDns": {
    "ipPool": "198.18.0.0/15",
    "poolSize": 65535
  }
}
```

`FakeDNSObject` can also be configured as an array containing multiple FakeIP Pools. When a DNS query request is received, FakeDNS will return a set of FakeIPs derived from multiple FakeIP Pools simultaneously (A queries only draw from IPv4 pools, AAAA queries only from IPv6 pools).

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

FakeDNS will allocate addresses using the IP block specified in this option. Required.

> `poolSize`: int

Specifies the maximum number of Domain-IP mappings stored by FakeDNS. When the number of mappings exceeds this value, mappings will be evicted according to LRU rules. When `fakeDns` is configured explicitly, this field is required and must not be 0; otherwise startup fails (error `invalid fakeDNS setting`). If you want the default pools, omit `fakeDns` entirely; see the tip below.

::: warning
`poolSize` must be smaller than the total number of addresses in the `ipPool` (for example, a `/15` IPv4 pool has 131072 addresses); otherwise startup fails (error `LRU size is bigger than subnet size`).
:::

::: tip
If `fakedns` is set in the `dns` item of the configuration file but `FakeDNSObject` (`fakeDns`) is not configured, Acore will initialize `FakeDNSObject` based on the `queryStrategy` of the DNS component.

When `queryStrategy` is `UseIP` (or `UseSystem`, or not set), the initialized FakeIP Pool is equivalent to:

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

When `queryStrategy` is `UseIPv4`, the initialized FakeIP Pool is equivalent to:

```json
{
  "ipPool": "198.18.0.0/15",
  "poolSize": 65535
}
```

When `queryStrategy` is `UseIPv6`, the initialized FakeIP Pool is equivalent to:

```json
{
  "ipPool": "fc00::/18",
  "poolSize": 65535
}
```

:::

### How to use?

FakeDNS is essentially a [DNS Server](/en/config/dns.md#dnsserverobject) that can be used in conjunction with any DNS rules.

It only works when DNS queries are routed to FakeDNS: FakeDNS only answers A / AAAA queries that are hijacked into the built-in DNS through the [DNS outbound](/en/config/outbounds/dns.md). Lookups initiated by Acore itself (the routing `IPIfNonMatch` / `IPOnDemand` strategies, the `freedom` `domainStrategy`, and so on) skip FakeDNS and use the other servers instead.

```json
{
  "dns": {
    "servers": [
      "fakedns", // fakedns comes first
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
        "inboundTag": ["dns-in"], // Hijack DNS traffic from DNS query entry points, or hijack DNS traffic from transparent proxy inbounds.
        "port": 53,
        "destination": "dns-out"
      }
    ]
  }
}
```

When an external DNS request enters the FakeDNS component, it returns an IP address within its `ipPool` as the fictitious resolution result for the domain and records the mapping between the domain and the fictitious IP. The mappings are kept in memory only and are cleared on restart.

In addition, when a client connects to a fake IP, the fake IP has to be turned back into the domain name:

- The global [`sniffer`](/en/config/sniffing.md) must have `fakedns` selected (it is selected by default). Routing then sees the recovered domain; if the payload is not recognized by any other detector, the protocol value is `fakedns` and can be matched with `protocol: ["fakedns"]`.
- Enable `sniffing` on the **client** inbound that receives the traffic to be proxied, and add `fakedns` to `destOverride`; only then is the connection destination rewritten to the domain. When the destination is a fake IP, it is rewritten even if `routeOnly` is enabled (a fake IP cannot be connected to directly).

```json
"sniffing": {
  "enabled": true,
  "destOverride": ["fakedns"] // Use "fakedns", or combine with other sniffers, e.g. ["fakedns", "http", "tls", "quic"]
}
```

Writing `"fakedns+others"` in `destOverride` is equivalent to `"fakedns"`. If the destination lies inside a fake IP pool but FakeDNS has no record for it (for example, the mapping has been evicted or Acore has restarted), the domain sniffed by the other detectors is used instead.

If a `fakedns` server is configured but no inbound enables `fakedns` in `destOverride`, a warning is printed in the startup log.

::: warning
If the FakeIP is not correctly reverted to the domain name, connection to the server will fail.
:::

### Using with other DNS types

#### Coexisting with DNS Routing

When using DNS routing (traffic splitting), to ensure `fakedns` has high priority, you need to add the same `domains` to it as you would for other DNS types.

```json
{
  "servers": [
    {
      "address": "fakedns",
      "domains": [
        // Consistent with the content used for routing below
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

#### FakeDNS Blacklist

If you do not want certain domains to use FakeDNS, you can add `domains` configuration to other types of DNS servers. This gives other DNS servers higher priority than FakeDNS when matching specific domains, thereby implementing a FakeDNS blacklist mechanism.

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

#### FakeDNS Whitelist

If you want only certain domains to use FakeDNS, you can add `domains` configuration to `fakedns`. This gives `fakedns` higher priority than other DNS servers when matching specific domains, thereby implementing a FakeDNS whitelist mechanism.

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
