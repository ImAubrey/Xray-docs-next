# VMess

[VMess](/en/development/protocols/vmess.md) is an encrypted transport protocol, commonly acting as a bridge between the Acore client and server.

::: danger
VMess depends on system time. Please ensure that the system UTC time of the device running Acore is within 120 seconds of the actual time, regardless of the time zone. On Linux systems, you can install the `ntp` service to automatically synchronize system time.
:::

## InboundConfigurationObject

```json
{
  "clients": [
    {
      "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
      "level": 0,
      "userTag": "customer:alice"
    }
  ]
}
```

> `clients`: \[ [ClientObject](#clientobject) \]

An array representing a group of users accepted by the server.

Each item is a [ClientObject](#clientobject). Different users must not share the same `id` (compared after mapping to a UUID), otherwise startup fails.

> `default`: [DefaultObject](#defaultobject)

Kept only for compatibility with old configurations. It is parsed but has no effect: it was originally used for users created automatically by dynamic ports (`detour`), a feature Acore does not have.

### ClientObject

```json
{
  "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
  "level": 0,
  "userTag": "customer:alice"
}
```

> `id`: string

User ID for VMess. It can be any string of at most 30 bytes, or a valid UUID.

::: tip
A custom string and its mapped UUID are equivalent. This means you can identify the same user in the configuration file by writing the ID in either way:

- Write `"id": "我爱🍉老师1314"`,
- Or write `"id": "5783a3e7-e373-51cd-8642-c83782b807c5"` (This UUID is the UUID mapping of `我爱🍉老师1314`)
:::

The mapping standard is described in [VLESS UUID Mapping Standard: Mapping Custom Strings to UUIDv5](https://github.com/XTLS/Xray-core/issues/158) (upstream discussion).

You can use the command `acore uuid -i "custom string"` to generate the UUID mapped from a custom string.
You can also use the command `acore uuid` to generate a random UUID.

> `level`: number

User level. The connection will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `level` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, it defaults to 0.

> `userTag`: string

The identifier of this user; the `user` condition of routing rules matches against it (see [Routing](/en/config/routing.md#ruleobject)), and it is also used by statistics and the user management API. Optional; when omitted it is `<inbound tag>:client:<fingerprint>`. `email` is a compatibility alias; if both are set, they must be identical. For format restrictions, see [Inbound Protocols](/en/config/inbounds/).

::: danger
Within one inbound, users' `userTag` (or `email`) values must not be duplicated (case-insensitive), otherwise startup fails.
:::

> `security`, `experiments`

These two fields are mainly used by the [VMess outbound](/en/config/outbounds/vmess.md). They may appear on the inbound: `security` and the `AuthenticatedLength` experiment in `experiments` have no effect, because the server detects the encryption method and these options automatically from the client request; the `NoTerminationSignal` experiment in `experiments` does take effect on inbound users, and the server then stops sending the connection termination signal when it finishes sending data back.

### DefaultObject

```json
{
  "level": 0
}
```

> `level`: number

User level. See the description of `default` above; this object has no effect in Acore.
