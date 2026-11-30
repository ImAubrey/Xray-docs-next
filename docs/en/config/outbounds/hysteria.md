# Hysteria

Client implementation of the Hysteria 2 protocol. `protocol` can be `"hysteria"`, `"hysteria2"`, or `"hy2"`; all three are equivalent.

This page is very simple because the Hysteria protocol is actually composed of a simple proxy control protocol and a tuned QUIC underlying transport. In Acore, the proxy protocol and the underlying transport are separated. For more details (such as the authentication password, brutal, port hopping, and obfuscation), please refer to [hysteriaSettings](/en/config/transports/hysteria.md) in the underlying transport section. For the server side, see the [Hysteria inbound](/en/config/inbounds/hysteria.md).

To use it, set `streamSettings.network` to `"hysteria"` and enable TLS. UDP proxying also depends on this transport; with any other transport, UDP requests fail with an error.

## OutboundConfigurationObject

```json
{
  "version": 2,
  "address": "192.168.108.1",
  "port": 3128
}
```

> `version`: number

Hysteria version. It must be 2, otherwise startup fails.

> `address`: string

Hysteria proxy server address, required.

> `port`: int

Hysteria proxy server port, required.

A complete example:

```json
{
  "tag": "hy2-out",
  "protocol": "hysteria",
  "settings": {
    "version": 2,
    "address": "example.com",
    "port": 443
  },
  "streamSettings": {
    "network": "hysteria",
    "security": "tls",
    "tlsSettings": {
      "serverName": "example.com"
    },
    "hysteriaSettings": {
      "version": 2,
      "auth": "5783a3e7-e373-51cd-8642-c83782b807c5"
    }
  }
}
```
