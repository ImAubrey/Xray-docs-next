# Shadowsocks

The [Shadowsocks](https://en.wikipedia.org/wiki/Shadowsocks) protocol, compatible with most other version implementations.

Current compatibility is as follows:

- Supports TCP and UDP packet forwarding, where UDP can be optionally disabled;
- Recommended encryption methods:
  - 2022-blake3-aes-128-gcm
  - 2022-blake3-aes-256-gcm
  - 2022-blake3-chacha20-poly1305
- Other encryption methods:
  - aes-256-gcm
  - aes-128-gcm
  - chacha20-poly1305 (or chacha20-ietf-poly1305)
  - xchacha20-poly1305 (or xchacha20-ietf-poly1305)
  - none (or plain)

Names of the legacy methods are case-insensitive, and spellings such as `aead_aes_128_gcm` are also accepted; the 2022 methods must be written exactly as the lowercase names above.

The Shadowsocks 2022 new protocol format improves performance and includes complete replay protection, resolving the following security issues of the old protocol:

- [Severe vulnerabilities in the design of Shadowsocks AEAD encryption, unable to guarantee communication reliability](https://github.com/shadowsocks/shadowsocks-org/issues/183)
- The false positive rate of the original TCP replay filter increases over time
- No UDP replay protection
- TCP behavior that can be used for active probing

::: danger
Under the "none" encryption method, traffic will be transmitted in plain text. To ensure security, do not use it on public networks.
:::

## InboundConfigurationObject

```json
{
  "settings": {
    "network": "tcp,udp",
    "method": "aes-256-gcm",
    "password": "114514",
    "ivCheck": false,
    "level": 0,
    "clients": [
      {
        "password": "1919810",
        "method": "aes-128-gcm",
        "userTag": "customer:alice"
      }
    ]
  }
}
```

> `network`: "tcp" | "udp" | "tcp,udp"

The network type that the server port **listens** on. The default value is `"tcp"`.

Note that this is only for listening; it mainly affects and controls the native UDP transmission of Shadowsocks. Setting it to `"tcp"` does not mean the inbound will reject UDP proxy requests. UDP proxy requests can still be wrapped into TCP packets by Shadowsocks outbound features like UoT or mux.cool and sent to the server, and are not controlled by this option.

> `method`: string

Encryption method. See above for options. Required when `clients` is not set.

> `password`: string

Required when `clients` is not set. With Shadowsocks 2022 multi-user, this is the server key (see [ClientObject](#clientobject)).

- Shadowsocks 2022

Uses a pre-shared key similar to WireGuard as the password (base64-encoded).

Use `openssl rand -base64 <length>` to generate a key compatible with shadowsocks-rust. The length depends on the encryption method used.

| Encryption Method             | Key Length |
| ----------------------------- | ---------: |
| 2022-blake3-aes-128-gcm       |         16 |
| 2022-blake3-aes-256-gcm       |         32 |
| 2022-blake3-chacha20-poly1305 |         32 |

In the Go implementation, 32-byte keys always work (keys longer than required are derived down to the required length).

- Other encryption methods

Any string. There is no limit on password length, but short passwords are more likely to be cracked. It is recommended to use passwords of 16 characters or longer.

> `ivCheck`: bool

Only meaningful for the legacy Shadowsocks protocol (non-2022), and applies to all users in `clients`. When enabled, Acore checks AEAD IV uniqueness (anti-replay) and rejects connections when a repeated IV is detected.

::: warning
This check uses a Bloom filter and may produce false positives. Prefer Shadowsocks 2022 when possible.
:::

> `level`: number

User level in single-user mode (when `clients` is not set). The connection will use the [local policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.
The value of `level` corresponds to the `level` value in [policy](/en/config/policy.md#levelpolicyobject). If not specified, the default is 0. Shadowsocks 2022 single-user mode ignores this option.

> `email`: string

Acore ignores `email` in the inbound `settings` and logs a warning at startup, because it cannot distinguish different users. If you need per-user routing or statistics, set `userTag` for each user in `clients`. In single-user mode the user identifier is `<inbound tag>:client:<fingerprint>`.

> `clients`: \[ [ClientObject](#clientobject) \]

The multi-user list; see below.

## ClientObject

```json
{
  "password": "1919810",
  "method": "aes-256-gcm",
  "level": 0,
  "userTag": "customer:alice"
}
```

When this option exists, it indicates that multi-user mode is enabled. Different users must use different credentials: startup fails if two users share the same "method + password" under the legacy protocol, or the same key under 2022.

**Legacy protocol (`settings.method` is not a 2022 method)**: every user must set its own `"method"` and `"password"`, and the `method` and `password` in InboundConfigurationObject are ignored. Multi-user mode only supports AEAD methods (aes-128-gcm, aes-256-gcm, chacha20-poly1305, xchacha20-poly1305); `none` is not supported.

**Shadowsocks 2022 (`settings.method` is a 2022 method)**:

- Multi-user mode only supports `2022-blake3-aes-128-gcm` and `2022-blake3-aes-256-gcm`; `2022-blake3-chacha20-poly1305` is not supported;
- For security reasons, users cannot set `"method"` (doing so causes an error); the `method` in InboundConfigurationObject is used for everyone;
- A user's `password` is that user's key, and `settings.password` is the server key. SS2022 does not ignore the upper-level `"password"` like the old SS did. The correct password format for the client is `ServerPassword:UserPassword`, for example: `"password": "114514:1919810"`.

> `password`: string

The user password (legacy protocol) or user key (2022). Required.

> `method`: string

The user's encryption method. Only used, and required, in legacy multi-user mode.

> `level`: number

User level, with the same meaning as above. Default is 0.

> `userTag`: string

The identifier of this user; the `user` condition of routing rules matches against it (see [Routing](/en/config/routing.md#ruleobject)). Optional; when omitted it is `<inbound tag>:client:<fingerprint>`. `email` is a compatibility alias; if both are set, they must be identical. For format restrictions, see [Inbound Protocols](/en/config/inbounds/).

> `address`: address

> `port`: number

Only used in Shadowsocks 2022 relay mode. When the first user sets `address`, the inbound runs as an SS2022 relay server: after identifying a connection by the user key, it forwards it to that user's `address:port` (the next-hop Shadowsocks 2022 server). In this mode every user must set `address`. The user's `level` is ignored in relay mode.
