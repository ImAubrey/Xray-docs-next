# Trojan

[Trojan](https://trojan-gfw.github.io/trojan/protocol) protocol.

::: danger
Trojan is designed to work over correctly configured encrypted TLS tunnels.
:::

## InboundConfigurationObject

```json
{
  "clients": [
    {
      "password": "password",
      "userTag": "customer:alice",
      "level": 0
    }
  ],
  "fallbacks": [
    {
      "dest": 80
    }
  ]
}
```

> `clients`: \[ [ClientObject](#clientobject) \]

An array representing a group of users accepted by the server.

Each item is a [ClientObject](#clientobject). Different users must not share the same `password`, otherwise startup fails.

> `fallbacks`: \[ [FallbackObject](/en/config/features/fallback.md) \]

An array containing a series of powerful fallback configurations (optional).
For specific configuration of fallbacks, please click [FallbackObject](/en/config/features/fallback.md#fallbacks-configuration).

::: tip
Acore's Trojan has complete support for fallbacks, and the configuration method is exactly the same as VLESS.
The conditions for triggering fallback are also similar to VLESS: the length of the first packet < 58, OR the 57th byte is not `\r` (because Trojan has no protocol version), OR authentication fails.
:::

### ClientObject

```json
{
  "password": "password",
  "userTag": "customer:alice",
  "level": 0
}
```

> `password`: string

Required, any string.

> `userTag`: string

The identifier of this user; the `user` condition of routing rules matches against it (see [Routing](/en/config/routing.md#ruleobject)), and it is also used by statistics and the user management API. Optional; when omitted it is `<inbound tag>:client:<fingerprint>`. `email` is a compatibility alias; if both are set, they must be identical. For format restrictions, see [Inbound Protocols](/en/config/inbounds/).

::: danger
Within one inbound, users' `userTag` (or `email`) values must not be duplicated (case-insensitive), otherwise startup fails.
:::

> `level`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `level` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, it defaults to 0.

> `flow`: string

Trojan's `flow` has been removed, and setting it causes an error. If you need XTLS, use [VLESS](/en/config/inbounds/vless.md).
