# VLESS (XTLS Vision Seed)

VLESS is a stateless, lightweight transport protocol. It is divided into inbound and outbound parts and can serve as a bridge between Acore clients and servers.

Unlike [VMess](/en/config/inbounds/vmess.md), VLESS does not depend on system time. The authentication method is also UUID.

## InboundConfigurationObject

```json
{
  "flow": "xtls-rprx-vision",
  "testseed": [900, 500, 900, 256],
  "clients": [
    {
      "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
      "level": 0,
      "userTag": "customer:alice",
      "reverse": {}
    }
  ],
  "decryption": "none",
  "fallbacks": [
    {
      "dest": 80
    }
  ]
}
```

> `clients`: \[ [ClientObject](#clientobject) \]

An array representing a group of users approved by the server.

Each item is a user [ClientObject](#clientobject). Different users must not share the same `id` (compared after mapping to a UUID), otherwise startup fails.

> `flow`: string

Sets a default `flow` for this inbound (can be overridden by per-user `flow`).

- No `flow` / empty string: Vision disabled
- `xtls-rprx-vision`: Vision enabled (includes inner handshake random padding)
- `none`: same as empty string (useful to explicitly clear)

Any other value causes a startup error.

> `testseed`: \[number\]

Vision padding parameters (at least 4 `uint32`). If a user's `testseed` length is less than 4, it falls back to this inbound `testseed`. If still less than 4, the default `[900, 500, 900, 256]` is used.

> `decryption`: "none" | string

[VLESS Encryption](https://github.com/XTLS/Xray-core/pull/5067) (upstream discussion) settings. Cannot be left empty; to disable, explicitly set it to `"none"`, otherwise startup fails.

It is recommended for most users to use `acore vlessenc` to generate this field automatically and avoid mistakes: it prints two paired `decryption`/`encryption` sets (one with X25519 authentication and one with ML-KEM-768 authentication). Pick one set and do not mix them. The detailed configuration below is recommended for advanced users only.

Its format is a string of detailed configuration fields connected by `.`. For example: `mlkem768x25519plus.native.600s.100-111-1111.75-0-111.50-0-3333.ptjHQxBQxTJ9MWr2cd5qWIflBSACHOevTauCQwa_71U`. This document refers to the individual parts separated by dots as blocks.

- The 1st block is the handshake method. Currently, there is only `mlkem768x25519plus`. Requires the server and client to match.
- The 2nd block is the encryption method. Options are `native`/`xorpub`/`random`, corresponding to: raw format packets / raw format + obfuscated public key part / full random numbers (similar to VMess/Shadowsocks). Requires the server and client to match.
- The 3rd block is the validity time of session resumption (0-RTT) tickets. Format is `600s` or `100-500s`. The former will pick a random time between that duration and half of that duration (e.g., `600s` = `300-600s`); the latter manually specifies a random range. `0s` means no tickets are issued; the server then rejects 0-RTT connections, and clients can only use 1-RTT.

Following this is padding. After the connection is established, the server sends some garbage data to obfuscate length characteristics. This does not need to be the same as the client (the same part in the outbound is the padding sent from the client to the server). It is a variable-length part, formatted as `padding.delay.padding`+`(.delay.padding)`\*n (multiple paddings can be inserted, requiring a delay block between two padding blocks). For example, you can write an ultra-long `padding.delay.padding.delay.padding.delay.padding.delay.padding.delay.padding`.

- The `padding` format is `probability-min-max`, e.g., `100-111-1111` means 100% probability of sending a padding with a length of 111~1111.
- The `delay` format is also `probability-min-max`, e.g., `75-0-111` means 75% probability of waiting for 0~111 milliseconds.

The first padding block has special requirements: its probability must be 100, and neither its minimum nor its maximum length may be less than 35. The sum of the maximum lengths of all padding blocks must not exceed 65553. If no padding exists, Acore automatically uses `100-111-1111.75-0-111.50-0-3333` as the padding setting. Padding blocks must come before the authentication parameter.

The last block is identified as the parameter used to authenticate the client. It can be generated using `acore x25519` (using the PrivateKey part) or `acore mlkem768` (using the Seed part). It must correspond to the client. `mlkem768` is a post-quantum algorithm that prevents the private key from being cracked by quantum computers (in the future) to impersonate the server if client parameters are leaked. This parameter is only used for verification; the handshake process is post-quantum secure regardless, and existing encrypted data cannot be cracked by future quantum computers.

When `decryption` is not `"none"`, `fallbacks` cannot be configured at the same time, otherwise startup fails. This field contains a private key; when its value cannot be parsed, the startup error (`unsupported "decryption"`) echoes the value as is, so take care when sharing logs.

> `plainVision`: true | false

(Added after v2026.11.29.) When `true`, `xtls-rprx-vision` is also accepted on RAW connections that have no TLS, REALITY, or VLESS Encryption. A RAW connection here is TCP or a Unix socket, optionally with the PROXY protocol, but not with the [HTTP header](/en/config/transports/raw.md#httpheaderobject) camouflage; a Unix socket on a Linux abstract address (starting with `@`) only counts when the PROXY protocol is enabled. Default `false`: Vision is only available on top of TLS, REALITY, or VLESS Encryption. Enabling it relaxes RAW connections only; on non-RAW transports such as WebSocket and gRPC, Vision without VLESS Encryption is still rejected with `XTLS only supports TLS and REALITY directly for now.`. The transport and `flow` are not checked when the configuration is loaded.

It does not turn Vision on by itself: the user's `flow` (or the inbound `settings.flow`) still has to be `xtls-rprx-vision`, and the other Vision rules are unchanged. It has no effect when `decryption` is not `"none"`, because Vision is already accepted on top of VLESS Encryption; connections with TLS or REALITY are handled as before (TLS still has to negotiate TLS 1.3).

Only use it for inbounds fed by a trusted internal link, for example a landing service that receives plaintext VLESS from a relay where the transparent shim library has terminated VLESS Encryption (in that case `decryption` is `"none"`). Plaintext Vision is simply plaintext VLESS; Vision itself provides no confidentiality. For the design and limitations, see [TRANSPARENT_SHIM.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md).

> `fallbacks`: \[ [FallbackObject](/en/config/features/fallback.md) \]

An array containing a series of powerful fallback distribution configurations (optional).
For specific fallback configurations, please click [FallbackObject](/en/config/features/fallback.md#fallbacks-configuration).

### ClientObject

```json
{
  "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
  "level": 0,
  "userTag": "customer:alice",
  "flow": "xtls-rprx-vision",
  "testseed": [900, 500, 900, 256],
  "reverse": {}
}
```

> `id`: string

The user ID for VLESS. It can be any string of at most 30 bytes or a valid UUID.
A custom string and its mapped UUID are equivalent, which means you can write the id in the configuration file to identify the same user like this:

- Write `"id": "我爱🍉老师1314"`,
- Or write `"id": "5783a3e7-e373-51cd-8642-c83782b807c5"` (This UUID is the UUID mapping of `我爱🍉老师1314`).

The mapping standard is described in [VLESS UUID Mapping Standard: Mapping Custom Strings to a UUIDv5](https://github.com/XTLS/Xray-core/issues/158) (upstream discussion).

You can use the command `acore uuid -i "custom string"` to generate the UUID mapped from the custom string.

> You can also use the command `acore uuid` to generate a random UUID.

The 7th and 8th bytes of the UUID may be rewritten by the client. The server ignores these two bytes during authentication and uses them as the data for the routing condition [`vlessRoute`](/en/config/routing.md#ruleobject).

> `level`: number

User level. The connection will use the [local policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level.

The value of `level` corresponds to the `level` value in [policy](/en/config/policy.md#policyobject). If not specified, the default is 0.

> `userTag`: string

The identifier of this user; the `user` condition of routing rules matches against it (see [Routing](/en/config/routing.md#ruleobject)), and it also appears in logs, statistics, and the user management API. Optional; when omitted it is `<inbound tag>:client:<fingerprint>`. `email` is a compatibility alias; if both are set, they must be identical. For format restrictions, see [Inbound Protocols](/en/config/inbounds/).

::: danger
Within one inbound, users' `userTag` (or `email`) values must not be duplicated (case-insensitive), otherwise startup fails.
:::

> `flow`: string

Flow control mode, used to select the XTLS algorithm.

If not set, it inherits inbound `settings.flow`.

Currently, the following flow control modes are available in the inbound protocol:

- No `flow` or empty string: inherit inbound `settings.flow`.
- `none`: do not use Vision, even if inbound `settings.flow` enables it.
- `xtls-rprx-vision`: Use the new XTLS mode, including inner handshake random padding.

When a user's `flow` is `xtls-rprx-vision`, TCP requests from clients that do not use Vision are rejected; Vision does not carry native UDP requests (send UDP over Mux/XUDP).

XTLS is only available under the following combinations:

- TCP+TLS/Reality: In this case, encrypted data is directly copied at the underlying layer (if transmitting TLS 1.3).
- VLESS Encryption: No underlying transport restrictions. If the underlying layer does not support direct copying (see above), it only penetrates Encryption.
- RAW plaintext connections with `plainVision` enabled (see above).

> `testseed`: \[number\]

Vision padding parameters (at least 4 `uint32`). If this user's `testseed` length is less than 4, it falls back to inbound `settings.testseed`. If still less than 4, the default `[900, 500, 900, 256]` is used.

> `reverse`: struct

VLESS simplified reverse proxy configuration. It functions the same as Acore's built-in general reverse proxy but with simpler configuration.

The presence of this item indicates that connections from this user can be used to establish a reverse proxy tunnel.

Current syntax:

```json
"reverse": {
  "tag": "r-outbound"
}
```

`tag` is the outbound proxy tag for this reverse proxy and must not be empty. Routing traffic to this outbound using routing rules will forward it through the reverse proxy to the connected client's routing system (see [VLESS Outbound](/en/config/outbounds/vless.md) for client configuration details).

When multiple different connections (potentially from different devices) are connected, one of them is chosen at random to dispatch reverse proxy data for each request.

The user object must not contain `encryption` (that is an outbound field); setting it causes an error.
