# Trojan

[Trojan](https://trojan-gfw.github.io/trojan/protocol) protocol.

::: danger
Trojan is designed to work over a correctly configured encrypted TLS tunnel.
:::

## OutboundConfigurationObject

```json
{
  "address": "127.0.0.1",
  "port": 1234,
  "password": "password",
  "email": "love@example.com",
  "level": 0
}
```

> `address`: address

Server address. Supports IPv4, IPv6, and domain names. Required.

> `port`: number

Server port. Usually the same as the port the server is listening on. Required, and cannot be 0.

> `password`: string

Password. Required, any string.

> `email`: string

Email address. Optional, used to identify the user.

> `level`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `level` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, it defaults to 0.

> `flow`: string

Trojan's `flow` has been removed, and setting it causes an error. If you need XTLS, use [VLESS](/en/config/outbounds/vless.md).
