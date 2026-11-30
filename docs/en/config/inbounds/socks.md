# Socks

Standard Socks protocol implementation, compatible with [Socks 4](http://ftp.icm.edu.pl/packages/socks/socks4/SOCKS4.protocol), [Socks 4a](https://ftp.icm.edu.pl/packages/socks/socks4/SOCKS4A.protocol), Socks 5, and **HTTP**.

`protocol` can be `"socks"` or `"mixed"`; the two are equivalent. On the same port, connections whose first byte is 4 or 5 are handled as SOCKS, and all other connections are handled as HTTP proxy requests (behaving like the [HTTP inbound](/en/config/inbounds/http.md) and using the same `accounts` and `userLevel`).

::: danger
**The Socks protocol does not encrypt transmission and is not suitable for transmission over the public internet.**
:::

A more meaningful usage of `Socks` inbound is to listen within a LAN or on the local machine to provide local services for other programs.

## InboundConfigurationObject

```json
{
  "auth": "noauth",
  "accounts": [
    {
      "user": "my-username",
      "pass": "my-password",
      "userTag": "customer:alice"
    }
  ],
  "udp": false,
  "ip": "127.0.0.1",
  "userLevel": 0
}
```

> `auth`: "noauth" | "password"

Authentication method for the Socks protocol. Supports `"noauth"` (anonymous) and `"password"` (user/password). Any other value is treated as `"noauth"`.

When using password, HTTP requests sent to this inbound will also require the same account and password; SOCKS4/4a does not support authentication and is rejected.

Default value is `"noauth"`.

> `accounts`: \[ [AccountObject](#accountobject) \]

An array where each element is a user account. Duplicate usernames cause a startup error.

This option is only valid when `auth` is set to `password`.

Default value is empty.

> `udp`: true | false

Whether to enable UDP protocol support (SOCKS5 UDP ASSOCIATE). The BIND command is not supported.

When authentication is enabled, UDP packets are only accepted from client IPs that have already completed TCP authentication.

Default value is `false`.

> `ip`: address

When UDP is enabled, Acore needs to know the IP address of the local machine.

"The IP address of the local machine" means the IP that the client can use to find the server when initiating a UDP connection; it is written into the UDP ASSOCIATE reply. By default, it is the local IP address when the server accepts the TCP connection. It should work normally in most cases, but when passing through systems behind NAT, it may cause malfunctions, requiring this parameter to be modified to the correct public IP.

Warning: If your machine has multiple IP addresses, you will be affected by the issue regarding UDP listening on 0.0.0.0 mentioned in [Inbound Listening](/en/config/inbound.md#inboundobject).

> `userLevel`: number

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `userLevel` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, the default is 0.

### AccountObject

```json
{
  "user": "my-username",
  "pass": "my-password",
  "userTag": "customer:alice"
}
```

> `user`: string

Username, string type. Required.

> `pass`: string

Password, string type. Required.

> `userTag`: string

The user identifier of this account; the `user` condition of routing rules matches against it (see [Routing](/en/config/routing.md#ruleobject)). Optional; when omitted it is `<inbound tag>:account:<username>`. `email` is a compatibility alias; if both are set, they must be identical. For format restrictions, see [Inbound Protocols](/en/config/inbounds/).

Anonymous (`noauth`) connections have no user identifier.
