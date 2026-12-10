# Transport (uTLS, REALITY)

Transport is the way the current Acore node connects with other nodes.

Transport specifies a stable method for data transmission. Generally, both ends of a network connection need to have symmetrical transport methods. For example, if one end uses WebSocket, the other end must also use WebSocket; otherwise, the connection cannot be established.

## StreamSettingsObject

`StreamSettingsObject` corresponds to the `streamSettings` item in inbound or outbound configurations. Each inbound or outbound can be configured with different transport settings independently, and `streamSettings` can be set to perform some transport configurations.

```json
{
  "network": "raw",
  "security": "none",
  "axpath": false,
  "tlsSettings": {},
  "realitySettings": {},
  "rawSettings": {},
  "axpathSettings": {},
  "xhttpSettings": {},
  "kcpSettings": {},
  "grpcSettings": {},
  "wsSettings": {},
  "httpupgradeSettings": {},
  "hysteriaSettings": {},
  "sockopt": {
    "mark": 0,
    "tcpFastOpen": false,
    "tproxy": "off",
    "domainStrategy": "AsIs",
    "dialerProxy": "",
    "acceptProxyProtocol": false,
    "tcpKeepAliveInterval": 0,
    "tcpKeepAliveIdle": 0,
    "tcpUserTimeout": 0,
    "tcpCongestion": "",
    "interface": "",
    "v6only": false,
    "tcpWindowClamp": 0,
    "tcpMaxSeg": 0,
    "tcpMptcp": false
  }
}
```

> `network`: "raw" | "xhttp" | "kcp" | "grpc" | "ws" | "httpupgrade" | "hysteria" | "axpath"

The type of transport used for the connection data stream. The default value is `"raw"`. Values are case-insensitive, and the following aliases are equivalent:

| Value | Aliases |
| --- | --- |
| `raw` | `tcp` |
| `xhttp` | `splithttp` |
| `kcp` | `mkcp` |
| `ws` | `websocket` |
| `hysteria` | `hysteria2`, `hy2` |
| `axpath` | `ax-path`, `ax_path` |

`"network": "axpath"` is the legacy way of enabling AXPath and is still accepted; new configurations should use `"axpath": true` below and choose the carrier transport of the subflows with `network`.

When `grpc`, `ws` or `httpupgrade` is used, a deprecation notice is printed in the startup log recommending XHTTP instead; these transports still work normally.

::: warning Removed transports
The `h2`, `h3`, `http` (HTTP/2 transport) and `quic` transports have been removed; writing them in `network` makes the configuration fail. Use [XHTTP](./transports/xhttp.md) (stream-one, H2/H3) instead. Transports added in newer upstream versions, such as `masque` and `xdrive`, do not exist in Acore and fail with `unknown transport protocol`.
:::

> `security`: "none" | "tls" | "reality"

Whether to enable transport layer encryption. Supported options are:

- `"none"`: Indicates no encryption (default value).
- `"tls"`: Indicates using [TLS](https://en.wikipedia.org/wiki/Transport_Layer_Security).
- `"reality"`: Indicates using REALITY. Only available with RAW, XHTTP and gRPC (and the legacy `"network": "axpath"`); using it with any other transport is an error.

The old `"security": "xtls"` has been removed and makes the configuration fail; use the `xtls-rprx-vision` flow over TLS or REALITY instead (see [XTLS](./features/xtls.md)).

> `axpath`: true | false

Acore-specific. When `true`, the [AXPath](./transports/axpath.md) multipath layer is enabled on top of the selected transport: each subflow is first established according to `network` and `security`, then performs the AXPath handshake. The carrier transport can only be `raw`, `ws` or `httpupgrade`; any other transport is an error. The default value is `false`. Both ends must be Acore. This field is available since v2026.11.21-mux.1.

> `tlsSettings`: [TLSObject](#tlsobject)

TLS configuration. TLS is provided by Golang. Usually, the TLS negotiation result is TLS 1.3. DTLS is not supported.

> `realitySettings`: [RealityObject](#realityobject)

REALITY configuration. REALITY was proposed by the upstream XTLS project; it is more secure than TLS and is configured in a similar way.

::: tip
From the outside, REALITY traffic looks consistent with normal web browsing. Enabling REALITY and configuring an appropriate XTLS Vision flow control mode can achieve several times or even more than ten times performance improvement.
:::

> `rawSettings`: [RawObject](./transports/raw.md)

RAW configuration for the current connection. Only valid when this connection uses RAW. `tcpSettings` is an alias of it.

> `axpathSettings`: [AXPathObject](./transports/axpath.md)

AXPath configuration for the current connection. Only valid when this connection enables AXPath (`"axpath": true`, or the legacy `"network": "axpath"`); writing `axpathSettings` alone does not enable AXPath.

> `xhttpSettings`: [XHTTP](./transports/xhttp.md)

XHTTP configuration for the current connection. Only valid when this connection uses XHTTP. `splithttpSettings` is an alias of it. For the design background, see the upstream discussion [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113).

> `kcpSettings`: [KcpObject](./transports/mkcp.md)

mKCP configuration for the current connection. Only valid when this connection uses mKCP.

> `grpcSettings`: [GRPCObject](./transports/grpc.md)

gRPC configuration for the current connection. Only valid when this connection uses gRPC.

> `wsSettings`: [WebSocketObject](./transports/websocket.md)

WebSocket configuration for the current connection. Only valid when this connection uses WebSocket.

> `httpupgradeSettings`: [HttpUpgradeObject](./transports/httpupgrade.md)

HTTPUpgrade configuration for the current connection. Only valid when this connection uses HTTPUpgrade.

> `hysteriaSettings`: [HysteriaObject](./transports/hysteria.md)

Hysteria configuration for the current connection. Only valid when this connection uses Hysteria.

> `address`: address

> `port`: number

Only used inside XHTTP's `downloadSettings`, where they specify the server address and port of the downlink connection; they have no effect anywhere else.

> `sockopt`: [SockoptObject](#sockoptobject)

Low-level socket options of the connection, plus related settings such as transparent proxying and chained forwarding (`dialerProxy`).

::: tip Upstream fields that Acore does not have
Acore does not have upstream Xray-core fields such as `streamSettings.finalmask` and `sockopt.happyEyeballs` (the Hysteria transport does not read `finalmask` either). The loader silently ignores them as unknown fields: no error, but no effect. Hysteria obfuscation and QUIC parameters go in [hysteriaSettings](./transports/hysteria.md); for concurrent dialing on outbounds, see `tcpConcurrent` in [OutboundObject](./outbound.md#outboundobject). For configurations generated by v2rayN / v2rayNG, see [Migrating from Xray-core](/en/about/migrate.md).
:::

### TLSObject

```json
{
  "serverName": "example.com",
  "verifyPeerCertInNames": [],
  "rejectUnknownSni": false,
  "allowInsecure": false,
  "alpn": ["h2", "http/1.1"],
  "minVersion": "1.2",
  "maxVersion": "1.3",
  "cipherSuites": "Enter the cipher suite names you need here, separated by :",
  "certificates": [],
  "disableSystemRoot": false,
  "enableSessionResumption": false,
  "fingerprint": "",
  "pinnedPeerCertSha256": "",
  "pinnedPeerCertificateChainSha256": [],
  "pinnedPeerCertificatePublicKeySha256": [],
  "curvePreferences": [""],
  "masterKeyLog": "",
  "echServerKeys": "",
  "echConfigList": "",
  "echForceQuery": "",
  "echSockopt": {}
}
```

> `serverName`: string

Server name. The server certificate's SAN must contain this value. It can be a domain name or an IP address. If it is a domain name, it will be sent in the SNI extension of the Client Hello. IP addresses will not send the SNI extension (SNI extension does not allow IP addresses). If filling in IPv6, use `[]` to wrap it.

When left empty, the value in `address` (if it is a domain name) is automatically used.

Special value `"FromMitM"` (case-insensitive): this causes it to use the SNI contained in the TLS decrypted by the dokodemo-door inbound.

::: tip
As mentioned above, since this value is used to verify whether the server certificate is valid, if you change it to something that does not match the server certificate's domain for special purposes, you need to specify how to verify with `verifyPeerCertInNames` or `pinnedPeerCertSha256`; otherwise, certificate verification will fail. If you want to spoof SNI securely, consider using REALITY.
:::

> `verifyPeerCertInNames`: \[ string \]

Client-only. List of names used to verify the certificate (the certificate only needs to verify against any one of them). It replaces `serverName` for certificate verification and is used for special purposes like domain fronting. It is safer than modifying `serverName` and enabling `allowInsecure` because it still performs certificate signature verification against trusted CAs.

Special value `"FromMitM"`: this causes it to additionally include the SNI contained in the TLS decrypted by the dokodemo-door inbound, together with its parent domains.

> `verifyPeerCertByName`: string

A comma-separated form of `verifyPeerCertInNames` (the form used by upstream Xray-core 26 configurations and by the `vcn` parameter of v2rayNG share links); its names are appended to `verifyPeerCertInNames`.

The old field `serverNameToVerify` has been removed and is rejected; use `verifyPeerCertInNames` instead.

> `rejectUnknownSni`: bool

When set to `true`, the server refuses the TLS handshake if the received SNI does not match the certificate domain. Default is `false`.

> `alpn`: \[ string \]

An array of strings specifying the ALPN values during TLS handshake. Default value is `["h2", "http/1.1"]`.

Special value: `["FromMitM"]` (when this is the only element) makes the outbound TLS use the ALPN of the TLS connection decrypted by the dokodemo-door inbound. `FromMitM` together with other elements is an error.

> `minVersion`: string

`minVersion` is the minimum acceptable TLS version: `"1.0"`, `"1.1"`, `"1.2"` or `"1.3"`.

> `maxVersion`: string

`maxVersion` is the maximum acceptable TLS version; same values as above.

> `cipherSuites`: string

`cipherSuites` configures the list of supported cipher suites, separated by `:`. Unrecognized names are ignored.

You can find Golang cipher suite names and descriptions [here](https://golang.org/src/crypto/tls/cipher_suites.go#L500) or [here](https://golang.org/src/crypto/tls/cipher_suites.go#L44).

::: danger
The above two configuration items are optional and usually do not affect security. Golang automatically selects based on the device when not configured. Do not configure this option if you are unfamiliar with it; you are responsible for issues caused by improper configuration.
:::

> `allowInsecure`: true | false

Whether to allow insecure connections (client-only). Default value is `false`.

When set to `true`, Acore will not check the validity of the TLS certificate provided by the remote host.

::: danger
For security reasons, this option should not be set to `true` in actual scenarios, otherwise, you may suffer from Man-in-the-Middle attacks. For self-signed certificates, use `pinnedPeerCertSha256` instead.
:::

> `disableSystemRoot`: true | false

Whether to disable the operating system's built-in CA certificates. Default value is `false`.

When set to `true`, Acore only trusts the certificates specified in `certificates` as CAs. When set to `false`, the OS's built-in CA certificates are used; on systems other than Windows, the certificates in `certificates` are also added to the trust list.

> `enableSessionResumption`: true | false

Whether to enable session resumption. Disabled by default. Session resumption negotiation will only be attempted when both the server and client enable it.

If negotiation is successful, certificates do not need to be transmitted during the handshake. Saves a tiny bit of handshake time (almost negligible).

Note: This is not TLS 0-RTT. gotls does not support this feature yet. It will not reduce the RTT of the TLS handshake.

> `fingerprint` : string

This parameter configures the fingerprint of the `TLS Client Hello`. The default (empty) is `chrome`; to revert to native Go TLS, set it to `unsafe`. Values are case-insensitive, and an unrecognized value makes the configuration fail. When enabled, Acore **simulates** `TLS` fingerprints via the uTLS library or generates them randomly. Three ways of configuration are supported:

1. Latest versions of common browsers, including:
   - `"chrome"`
   - `"firefox"`
   - `"safari"`
   - `"ios"`
   - `"android"`
   - `"edge"`
   - `"360"`
   - `"qq"`

2. Automatically generate a fingerprint when Acore starts:
   - `"random"`: Randomly select one from newer browser versions.
   - `"randomized"`: Completely randomly generate a unique fingerprint (100% supports TLS 1.3 using X25519).
   - `"randomizednoalpn"`: Same as `randomized`, but without ALPN.

3. Use uTLS native fingerprint variable names, e.g., `"HelloRandomizedNoALPN"`, `"HelloChrome_106_Shuffle"`. See the [uTLS library](https://github.com/refraction-networking/utls/blob/master/u_common.go#L434) for the full list.

::: tip
This feature only **simulates** the `TLS Client Hello` fingerprint. Behavior and other fingerprints are the same as Golang. If you wish to simulate browser `TLS` fingerprints and behavior more completely, you can use [Browser Dialer](./features/browser_dialer.md).
:::

::: tip
When using this feature, some TLS options affecting TLS fingerprints will be overwritten by the uTLS library and will no longer take effect, such as ALPN.
Parameters passed include:
`"serverName"`, `"allowInsecure"`, `"disableSystemRoot"`, `"pinnedPeerCertSha256"`, `"masterKeyLog"`.
:::

> `pinnedPeerCertSha256`: string

Client-only. The SHA-256 hash of the remote server's certificate, in hex and case-insensitive; colons are also allowed (`AB:CD:...`). Example: `e8e2d387fdbffeb38e9c9065cf30a97ee23c0e3d32ee6f78ffae40966befccc9`. This encoding is the same as the SHA-256 certificate fingerprint in the Chrome certificate viewer, the Certificate Fingerprints SHA-256 on crt.sh, and the output of `openssl x509 -noout -fingerprint -sha256 -in cert.pem`. Separate multiple hashes with commas `,`; verification passes if any one matches.

When set, the certificate chain must contain a pinned certificate. This check **replaces** normal CA verification and runs regardless of whether `allowInsecure` is enabled:

- When the match is the leaf certificate, verification passes directly (suitable for self-signed certificates, with no need to enable `allowInsecure`).
- When the match is a CA certificate (root or intermediate), the leaf certificate is verified with that CA, using the names in `verifyPeerCertInNames` (or `serverName` when it is not set; an error if both are empty).

> `pinnedPeerCertificateChainSha256`: \[ string \]

Client-only. A list of hashes (base64) of the entire certificate chain; verification passes if the hash of the chain sent by the peer matches any of them. It can be computed with `acore tls certChainHash --cert <fullchain.pem>`.

> `pinnedPeerCertificatePublicKeySha256`: \[ string \]

Client-only. A list of SHA-256 hashes (base64) of certificate public keys (SubjectPublicKeyInfo); verification passes if the public key of any certificate in the verified chain matches. Requires normal certificate chain verification and cannot be used together with `allowInsecure`.

> `certificates`: \[ [CertificateObject](#certificateobject) \]

List of certificates, where each item represents a certificate (fullchain is recommended).

::: tip
If you want to get an A/A+ rating on ssllibs or myssl, please refer to [this discussion](https://github.com/XTLS/Xray-core/discussions/56#discussioncomment-215600) (upstream).
:::

> `curvePreferences`: \[ string \]

An array of strings specifying the curves supported when performing ECDHE in the TLS handshake. Supported curves are as follows (case-insensitive); unrecognized names are ignored with a warning.

```
CurveP256
CurveP384
CurveP521
X25519
X25519MLKEM768
```

When empty, the Go standard library's default curve list is used. Adjusting the order does not make the client or server prefer a particular curve; the actual curve will be negotiated by the key exchange mechanism itself.

> `masterKeyLog` : string

(Pre)-Master-Secret log file path, which can be used by software like Wireshark to decrypt TLS connections sent by Acore. `"none"` is the same as not setting it.

> `echServerKeys` : string

Server-only parameter. Used to enable Encrypted Client Hello on the server.

Use `acore tls ech --serverName example.com` to generate a usable ECH Server Key and the corresponding Config (without `--serverName`, `cloudflare-ech.com` is used). `example.com` is the SNI exposed externally while the real SNI is encrypted; you can fill in whatever you want. The Server Key contains the ECHConfig. If you accidentally lose the Config used by the client, use `acore tls ech -i "your server key"` to retrieve it. You can publish it in the HTTPS record of DNS; refer to the format [here](https://dns.google/query?name=encryptedsni.com&rr_type=HTTPS) or RFC 9460.

Note that after configuring ECH, the server still accepts normal non-ECH connections.

> `echConfigList` : string

Client-only parameter. Configures ECHConfig. If not empty, it means the client enables Encrypted Client Hello. Supports two formats:

The first is a fixed ECHConfig string, e.g., `"AF7+DQBaAAAgACA51i3Ssu4wUMV4FNCc8iRX5J+YC4Bhigz9sacl2lCfSQAkAAEAAQABAAIAAQADAAIAAQACAAIAAgADAAMAAQADAAIAAwADAAtleGFtcGxlLmNvbQAA"`

The second is querying from a DNS server. For example, when using a CDN, you can dynamically obtain the configured ECHConfig via HTTPS records. If a valid ECH Config is obtained, Acore will respect the TTL issued by the server. The query target will be the configured SNI, or the configured server domain name (if SNI is empty and the target is a domain name).

The basic format is `"udp://1.1.1.1"`, indicating querying from UDP DNS 1.1.1.1. You can also use formats like `"https://1.1.1.1/dns-query"` (or `h2c://`), indicating querying via DOH (h2c) (replace with locally available servers for actual use). All three support modifying port numbers, e.g., `udp://1.1.1.1:53`. If omitted, defaults to 53/443 based on protocol.

Specifically, you can use a designated domain for querying ECHConfig, in the format `"example.com+https://1.1.1.1/dns-query"`. In this way, Acore will force the use of the ECHConfig in the DNS record of `example.com` for connection. This is useful if you want to get ECHConfig from DNS but don't want to expose yourself querying the HTTPS record of this domain or publishing HTTPS records under this domain.

> `echForceQuery` : string

Controls the strategy when using DNS to query ECH Config. Options: `none` (default), `half`, `full`; any other value makes the configuration fail.

`none`: Query once. If a valid ECH Config is not obtained, it will query again after five minutes. If the query fails, **ECH will not be used**.

`half`: Query once. If failed, attempts to query on every request. If the query fails, **ECH will not be used**. If the query succeeds and gets a response but does not contain ECH Config, **ECH will not be used** either, and it will not query again within five minutes.

`full`: Query once. Forcibly requires a valid ECH Config to connect successfully; otherwise, the connection fails. Recommended if you definitely want to use ECH. The first two simulate fallback behavior to ensure availability but may lead to plaintext SNI being sent.

Regardless of query success or failure, only the first connection will block waiting for the query response result; subsequent updates will not block connections.

> `echSockopt` : [SockoptObject](#sockoptobject)

Adjusts the underlying socket options of the connection used when querying ECH records using DNS.

### RealityObject

```json
{
  "show": false,
  "masterKeyLog": "",
  "target": "example.com:443",
  "xver": 0,
  "serverNames": ["example.com", "www.example.com"],
  "privateKey": "",
  "minClientVer": "",
  "maxClientVer": "",
  "maxTimeDiff": 0,
  "shortIds": ["", "0123456789abcdef"],
  "mldsa65Seed": "",
  "limitFallbackUpload": {
    "afterBytes": 0,
    "bytesPerSec": 0,
    "burstBytesPerSec": 0
  },
  "limitFallbackDownload": {
    "afterBytes": 0,
    "bytesPerSec": 0,
    "burstBytesPerSec": 0
  },
  "fingerprint": "chrome",
  "serverName": "",
  "password": "",
  "shortId": "",
  "mldsa65Verify": "",
  "spiderX": ""
}
```

::: tip
For more information, please refer to the upstream [REALITY project](https://github.com/XTLS/REALITY). Acore's REALITY is wire-compatible with upstream Xray-core.
:::

::: tip
REALITY only modifies TLS. Client implementation only requires slight modification of fully random session IDs and custom certificate verification, theoretically fully compatible with most TLS combinations.

However, this does not apply to QUIC, because the session ID field that REALITY needs to modify is entirely random in almost all TCP TLS implementations for compatibility purposes, but in QUIC TLS, this field has 0 length, leaving no room for modification.
:::

> `show` : true | false

When set to `true`, debug information is output.

> `masterKeyLog` : string

(Pre)-Master-Secret log file path, same as `masterKeyLog` in [TLSObject](#tlsobject).

::: tip
The following are **Inbound** (**Server-side**) configurations.
:::

> `target` : string | number

Required. Format same as VLESS `fallbacks` [dest](./features/fallback.md#fallbackobject).

`dest` is its old name; the two fields are aliases of each other.

If `target` supports the post-quantum key exchange algorithm X25519MLKEM768, the REALITY client will also automatically use this post-quantum algorithm for key negotiation. You can check support using `acore tls ping cloudflare.com` (replace the address with your target; a port can be included).

The core distinguishes whether the current configuration is client or server based on the existence of this field. Do not fill it in on the client side, otherwise, it will cause identification errors.

::: warning
To ensure effective camouflage, Acore will **directly forward** traffic that fails authentication (non-legitimate REALITY requests) to `target`.
If the IP address of the `target` website is special (e.g., websites using CloudFlare CDN), it is equivalent to your server acting as a port forwarder for CloudFlare, which may cause traffic theft after being scanned.

To prevent this, consider methods like fronting with Nginx to filter out SNIs that do not meet requirements.
Alternatively, consider configuring `limitFallbackUpload` and `limitFallbackDownload` to limit rates.

Acore additionally provides two process-wide environment variables that limit the concurrency and rate of fallback connections to the same target (default 0 means unlimited): `ACORE_REALITY_DEST_DIAL_MAX_CONCURRENCY` and `ACORE_REALITY_DEST_DIAL_MAX_QPS`. See [Environment Variables](./features/env.md).
:::

> `type` : string

Optional. The network type of the target. When empty it is inferred automatically: `unix` if it starts with `/` or `@`, otherwise `tcp`. Usually there is no need to set it.

> `xver` : number

Optional. Format same as VLESS `fallbacks` [xver](./features/fallback.md#fallbackobject); can only be 0, 1 or 2.

> `serverNames` : \[string\]

Required. List of `serverName` values available to clients. The `*` wildcard is not supported.

Generally consistent with `target`. Actual valid values are any SNI accepted by the server (depending on the configuration of `target` itself), usually referring to the [SAN](https://en.wikipedia.org/wiki/Subject_Alternative_Name) of the returned certificate.

Can contain empty value `""` representing acceptance of connections without SNI. Using this feature does not require `target` to have an IP certificate, just ensure it does not refuse connections upon receiving a Client Hello without SNI. When using this feature, the client `serverName` cannot be empty; it needs to be filled with any valid IP address as a placeholder.

You can use `acore tls ping` to observe the server's response behavior to requests without SNI.

> `privateKey` : string

Required. Generate it by running `acore x25519` (the `PrivateKey` in the output).

> `minClientVer` : string

Optional. The minimum allowed client core version, format `x.y.z`. REALITY clients report the core's compatibility version in the handshake: Acore clients report `25.12.8` (the base version Acore is derived from), while upstream Xray-core clients report their own version.

> `maxClientVer` : string

Optional. The maximum allowed client core version, format `x.y.z`.

> `maxTimeDiff` : number

Optional. Maximum allowed time difference in milliseconds.

> `shortIds` : \[string\]

Required. List of `shortId` values available to clients, used to distinguish different clients.

Format requirements see `shortId`.

If empty value is included, client `shortId` can be empty.

> `mldsa65Seed` : string

Server-only. Private key used to add an extra post-quantum signature to the certificate sent to REALITY clients, using ML-DSA-65 (if a quantum computer capable of breaking x25519 exists, a leaked password could allow MITM; this feature prevents such future attacks). Must not be the same as `privateKey`.

Use `acore mldsa65` to generate the key pair (put the `Seed` from the output here and the `Verify` into the client's `mldsa65Verify`). Configuring the private key on the server only adds the signature to a certificate extension, without affecting clients that do not enable this feature.

Note: After configuring this feature, the length of the certificate returned by `target` **must** be greater than 3500, because post-quantum signatures cause the temporary certificate returned by REALITY to become larger. To prevent creating a fingerprint, the certificate returned by `target` must also be large. You can check using `acore tls ping example.com`. Also, for perfect post-quantum security, `target` also needs to support post-quantum key exchange X25519MLKEM768; support can also be checked via the previous command.

> `limitFallbackUpload`/`limitFallbackDownload`

::: warning
Warning: For REALITY best practice, always steal certificates from the same ASN, so you probably won't use this feature; only when you are forced to steal certificates from free CDNs like Cloudflare, to avoid your server becoming an acceleration node for others, consider enabling this feature.

Fallback rate limiting is a fingerprint and is not recommended. If you are a panel/one-click script developer, be sure to randomize these parameters.
:::

::: tip
`limitFallbackUpload` and `limitFallbackDownload` are optional. They limit the speed of fallback connections that fail verification. `bytesPerSec` defaults to 0, meaning disabled.

Principle: For each unverified fallback connection, the rate limiting algorithm is enabled after transmitting `afterBytes` bytes.
Rate limiting uses a token bucket algorithm. The bucket capacity is `burstBytesPerSec`. Each byte transmitted consumes one token. Initial `burstBytesPerSec` is full.
The bucket is filled with `bytesPerSec` tokens every second until full.

Example: `afterBytes=10485760`, `burstBytesPerSec=5242880`, `bytesPerSec=1048576` means limiting speed to 1MB/s after transmitting 15MB. If transmission pauses, after 5 seconds it can burst to 5MB/s, then revert to 1MB/s.

Suggestion: Too large `afterBytes` and `burstBytesPerSec` will not be effective for rate limiting. Too small `bytesPerSec` and `burstBytesPerSec` are easy to detect.
Parameters should be set reasonably combined with the resource size of the stolen website. If burst is not allowed, `burstBytesPerSec` can be set to 0.
:::

> `afterBytes` : number

Optional. Limits the speed of fallback REALITY connections. Start limiting after transmitting specified bytes. Default is 0.

> `bytesPerSec` : number

Optional. Limits the speed of fallback REALITY connections. Base rate limit (bytes/second). Default 0 means rate limiting is disabled.

> `burstBytesPerSec` : number

Optional. Limits the speed of fallback REALITY connections. Burst rate limit (bytes/second). Effective when greater than `bytesPerSec`.

::: tip
The following are **Outbound** (**Client-side**) configurations.
:::

> `serverName` : string

One of the server `serverNames`.

Specifically, the client can set this to any IP address, and Acore will send a Client Hello without the SNI extension. To use this feature, ensure server `serverNames` contains empty value `""`.

> `fingerprint` : string

Same as [TLSObject](#tlsobject); `chrome` when empty. Note: Using `unsafe` (or `HelloGolang`) to disable uTLS is not supported here, because the REALITY protocol implementation uses this library to manipulate underlying TLS parameters.

> `shortId` : string

One of the server `shortIds`.

Length is 8 bytes, i.e., 16 hexadecimal characters (0~f). Can be less than 16; the core will automatically pad with 0s at the end, but the count must be **even** (since one byte has 2 hex digits).

E.g., `aa1234` will be auto-padded to `aa12340000000000`, but `aaa1234` will cause an error.

0 is also even, so if server `shortIds` contains empty value `""`, client can also be empty.

> `password` : string

Required. The public key corresponding to the server private key. Generate it with `acore x25519 -i "server private key"` (the `Password` in the output). Its old name is `publicKey`, and the two fields are aliases of each other; it was renamed to prevent misunderstanding (it is indeed an x25519 public key, but in the REALITY design it is held by the client and must not be made public).

> `mldsa65Verify` : string

Optional. The public key used for ML-DSA-65 signature verification (the `Verify` in the `acore mldsa65` output). When non-empty, this public key is used to check the certificate returned by the server. See the description of `"mldsa65Seed"` for details.

> `spiderX` : string

Initial path and parameters for the spider. It is recommended that each client be different. Defaults to `/` and must start with `/`.

#### CertificateObject

```json
{
  "ocspStapling": 0,
  "oneTimeLoading": false,
  "usage": "encipherment",
  "buildChain": false,
  "certificateFile": "/path/to/certificate.crt",
  "keyFile": "/path/to/key.key",
  "certificate": [
    "--BEGIN CERTIFICATE--",
    "MIICwDCCAaigAwIBAgIRAO16JMdESAuHidFYJAR/7kAwDQYJKoZIhvcNAQELBQAw",
    "ADAeFw0xODA0MTAxMzU1MTdaFw0xODA0MTAxNTU1MTdaMAAwggEiMA0GCSqGSIb3",
    "DQEBAQUAA4IBDwAwggEKAoIBAQCs2PX0fFSCjOemmdm9UbOvcLctF94Ox4BpSfJ+",
    "3lJHwZbvnOFuo56WhQJWrclKoImp/c9veL1J4Bbtam3sW3APkZVEK9UxRQ57HQuw",
    "OzhV0FD20/0YELou85TwnkTw5l9GVCXT02NG+pGlYsFrxesUHpojdl8tIcn113M5",
    "pypgDPVmPeeORRf7nseMC6GhvXYM4txJPyenohwegl8DZ6OE5FkSVR5wFQtAhbON",
    "OAkIVVmw002K2J6pitPuJGOka9PxcCVWhko/W+JCGapcC7O74palwBUuXE1iH+Jp",
    "noPjGp4qE2ognW3WH/sgQ+rvo20eXb9Um1steaYY8xlxgBsXAgMBAAGjNTAzMA4G",
    "A1UdDwEB/wQEAwIFoDATBgNVHSUEDDAKBggrBgEFBQcDATAMBgNVHRMBAf8EAjAA",
    "MA0GCSqGSIb3DQEBCwUAA4IBAQBUd9sGKYemzwPnxtw/vzkV8Q32NILEMlPVqeJU",
    "7UxVgIODBV6A1b3tOUoktuhmgSSaQxjhYbFAVTD+LUglMUCxNbj56luBRlLLQWo+",
    "9BUhC/ow393tLmqKcB59qNcwbZER6XT5POYwcaKM75QVqhCJVHJNb1zSEE7Co7iO",
    "6wIan3lFyjBfYlBEz5vyRWQNIwKfdh5cK1yAu13xGENwmtlSTHiwbjBLXfk+0A/8",
    "r/2s+sCYUkGZHhj8xY7bJ1zg0FRalP5LrqY+r6BckT1QPDIQKYy615j1LpOtwZe/",
    "d4q7MD/dkzRDsch7t2cIjM/PYeMuzh87admSyL6hdtK0Nm/Q",
    "--END CERTIFICATE--"
  ],
  "key": [
    "--BEGIN RSA PRIVATE KEY--",
    "MIIEowIBAAKCAQEArNj19HxUgoznppnZvVGzr3C3LRfeDseAaUnyft5SR8GW75zh",
    "bqOeloUCVq3JSqCJqf3Pb3i9SeAW7Wpt7FtwD5GVRCvVMUUOex0LsDs4VdBQ9tP9",
    "GBC6LvOU8J5E8OZfRlQl09NjRvqRpWLBa8XrFB6aI3ZfLSHJ9ddzOacqYAz1Zj3n",
    "jkUX+57HjAuhob12DOLcST8np6IcHoJfA2ejhORZElUecBULQIWzjTgJCFVZsNNN",
    "itieqYrT7iRjpGvT8XAlVoZKP1viQhmqXAuzu+KWpcAVLlxNYh/iaZ6D4xqeKhNq",
    "IJ1t1h/7IEPq76NtHl2/VJtbLXmmGPMZcYAbFwIDAQABAoIBAFCgG4phfGIxK9Uw",
    "qrp+o9xQLYGhQnmOYb27OpwnRCYojSlT+mvLcqwvevnHsr9WxyA+PkZ3AYS2PLue",
    "C4xW0pzQgdn8wENtPOX8lHkuBocw1rNsCwDwvIguIuliSjI8o3CAy+xVDFgNhWap",
    "/CMzfQYziB7GlnrM6hH838iiy0dlv4I/HKk+3/YlSYQEvnFokTf7HxbDDmznkJTM",
    "aPKZ5qbnV+4AcQfcLYJ8QE0ViJ8dVZ7RLwIf7+SG0b0bqloti4+oQXqGtiESUwEW",
    "/Wzi7oyCbFJoPsFWp1P5+wD7jAGpAd9lPIwPahdr1wl6VwIx9W0XYjoZn71AEaw4",
    "bK4xUXECgYEA3g2o9WqyrhYSax3pGEdvV2qN0VQhw7Xe+jyy98CELOO2DNbB9QNJ",
    "8cSSU/PjkxQlgbOJc8DEprdMldN5xI/srlsbQWCj72wXxXnVnh991bI2clwt7oYi",
    "pcGZwzCrJyFL+QaZmYzLxkxYl1tCiiuqLm+EkjxCWKTX/kKEFb6rtnMCgYEAx0WR",
    "L8Uue3lXxhXRdBS5QRTBNklkSxtU+2yyXRpvFa7Qam+GghJs5RKfJ9lTvjfM/PxG",
    "3vhuBliWQOKQbm1ZGLbgGBM505EOP7DikUmH/kzKxIeRo4l64mioKdDwK/4CZtS7",
    "az0Lq3eS6bq11qL4mEdE6Gn/Y+sqB83GHZYju80CgYABFm4KbbBcW+1RKv9WSBtK",
    "gVIagV/89moWLa/uuLmtApyEqZSfn5mAHqdc0+f8c2/Pl9KHh50u99zfKv8AsHfH",
    "TtjuVAvZg10GcZdTQ/I41ruficYL0gpfZ3haVWWxNl+J47di4iapXPxeGWtVA+u8",
    "eH1cvgDRMFWCgE7nUFzE8wKBgGndUomfZtdgGrp4ouLZk6W4ogD2MpsYNSixkXyW",
    "64cIbV7uSvZVVZbJMtaXxb6bpIKOgBQ6xTEH5SMpenPAEgJoPVts816rhHdfwK5Q",
    "8zetklegckYAZtFbqmM0xjOI6bu5rqwFLWr1xo33jF0wDYPQ8RHMJkruB1FIB8V2",
    "GxvNAoGBAM4g2z8NTPMqX+8IBGkGgqmcYuRQxd3cs7LOSEjF9hPy1it2ZFe/yUKq",
    "ePa2E8osffK5LBkFzhyQb0WrGC9ijM9E6rv10gyuNjlwXdFJcdqVamxwPUBtxRJR",
    "cYTY2HRkJXDdtT0Bkc3josE6UUDvwMpO0CfAETQPto1tjNEDhQhT",
    "--END RSA PRIVATE KEY--"
  ]
}
```

Server certificate, hot reloaded every 3600 seconds (i.e., one hour). Hot reloading only happens when both the certificate and the private key are provided as files (`certificateFile` and `keyFile`); content written directly in `certificate` / `key` is loaded only once.

> `ocspStapling`: number

OCSP stapling update interval in seconds, default is 0. Any non-zero value enables OCSP stapling and overrides the default 3600-second certificate hot reload time (executes OCSP stapling while reloading).

> `oneTimeLoading`: true | false

Load only once, default `false`. When set to `true`, certificate hot reloading and OCSP stapling are disabled.

> `usage`: "encipherment" | "verify" | "issue"

Certificate usage, default value is `"encipherment"` (unrecognized values are also treated as `"encipherment"`).

- `"encipherment"`: Certificate is used for TLS authentication and encryption.
- `"verify"`: Certificate is used to verify remote TLS certificates. When using this item, the current certificate must be a CA certificate.
- `"issue"`: Certificate is used to issue other certificates. When using this item, the current certificate must be a CA certificate.

::: tip TIP 1
On Windows platforms, self-signed CA certificates can be installed into the system to verify remote TLS certificates.
:::

::: tip TIP 2
When there is a new client request, assuming the specified `serverName` is `"example.com"`, Acore will first look for a valid certificate for `"example.com"` in the certificate list. If not found, it will use any certificate with `usage` `"issue"` to issue a certificate valid for `"example.com"` with a validity period of one hour. The new certificate is added to the certificate list for future use.
:::

::: tip TIP 3
When both `certificateFile` and `certificate` are specified, Acore prefers `certificateFile`. Same for `keyFile` and `key`.
:::

::: tip TIP 4
When `usage` is `"verify"`, `keyFile` and `key` can both be empty.
:::

::: tip TIP 5
Use `acore tls cert` to generate a self-signed certificate; add `--ca` to generate a CA certificate.
:::

::: tip TIP 6
If you already own a domain, you can use tools like [acme.sh](https://github.com/acmesh-official/acme.sh) to easily get free third-party certificates.
:::

> `buildChain`: true | false

Only effective when certificate usage is `issue`. If `true`, embed the CA certificate into the certificate chain when issuing certificates.

::: tip TIP 1
Root certificates should not be embedded in the certificate chain. This option is only suitable when the signing CA certificate is an intermediate certificate.
:::

> `certificateFile`: string

Certificate file path. If generated using OpenSSL, extension is .crt. A relative path is resolved against the certificate directory (environment variable `ACORE_LOCATION_CERT`, defaulting to the directory of the `acore` executable); see [Environment Variables](./features/env.md).

> `certificate`: \[ string \]

An array of strings representing certificate content, format as shown in the example. Choose one between `certificate` and `certificateFile`.

> `keyFile`: string

Key file path. If generated using OpenSSL, extension is .key. Password-protected key files are not supported currently. Relative paths are resolved the same way as `certificateFile`.

> `key`: \[ string \]

An array of strings representing key content, format as shown in the example. Choose one between `key` and `keyFile`.

### SockoptObject

```json
{
  "mark": 0,
  "tcpMaxSeg": 0,
  "tcpFastOpen": false,
  "tproxy": "off",
  "domainStrategy": "AsIs",
  "dialerProxy": "",
  "acceptProxyProtocol": false,
  "tcpKeepAliveInterval": 0,
  "tcpKeepAliveIdle": 0,
  "tcpUserTimeout": 0,
  "tcpCongestion": "",
  "interface": "",
  "v6only": false,
  "tcpWindowClamp": 0,
  "tcpMptcp": false,
  "penetrate": false,
  "sourcePortSync": false,
  "trustedXForwardedFor": [],
  "addressPortStrategy": "",
  "customSockopt": []
}
```

> `mark`: number

An integer. When non-zero, the connection is marked with this value using SO_MARK (applies to both outbound connections and inbound listening sockets).

- Applies to Linux (on FreeBSD, `SO_USER_COOKIE` is set instead).
- Requires CAP_NET_ADMIN permission.

When an outbound enables a transparent socket (`tproxy` other than `off`, or `sendThrough` using a random-prefix mode), Acore adds the `0x8000` outbound role bit to the mark so that the eBPF/nftables transparent return path can tell inbound and outbound sockets apart; if the existing mark already uses another role bit, the configuration fails.

> `tcpMaxSeg`: number

Sets the Maximum Segment Size (MSS) of TCP packets. Linux only.

> `tcpFastOpen`: true | false | number

Whether to enable [TCP Fast Open](https://en.wikipedia.org/wiki/TCP_Fast_Open).

When set to `true` or a `positive integer`, TFO is enabled; when `false` or `negative`, TFO is forced disabled; when absent or `0`, system default is used. Can be used for inbound/outbound.

- Only available in the following (or newer) OS versions:
  - Linux 3.16: Requires setting kernel parameter `net.ipv4.tcp_fastopen`. This parameter is a bitmap: `0x1` allows client to enable, `0x2` allows server to enable; default is `0x1`. If server needs to enable TFO, set this to `0x3`.
  - ~~Windows 10 (1607)~~ (Implementation incorrect)
  - Mac OS 10.11 / iOS 9 (Needs testing)
  - FreeBSD 10.3 (Server) / 12.0 (Client): Requires kernel parameters `net.inet.tcp.fastopen.server_enabled` and `net.inet.tcp.fastopen.client_enabled` set to `1`. (Needs testing)

- For Inbound, the `positive integer` set here represents the [limit of pending TFO connection requests](https://tools.ietf.org/html/rfc7413#section-5.1). **Note: Not all OSs support setting this here**:
  - Linux / FreeBSD: The `positive integer` here represents the limit. Max acceptable value is 2147483647. If `true`, it takes `256`. Note on Linux, `net.core.somaxconn` limits this value. If exceeding `somaxconn`, increase `somaxconn` as well.
  - Mac OS: `true` or `positive integer` only enables TFO. The limit needs to be set via kernel parameter `net.inet.tcp.fastopen_backlog`.
  - Windows: `true` or `positive integer` only enables TFO.

- For Outbound, setting to `true` or `positive integer` only enables TFO on any OS.

> `tproxy`: "redirect" | "tproxy" | "ebpf" | "off"

Whether to enable transparent proxy (Linux only).

- `"redirect"`: Use Redirect mode transparent proxy. Supports all IPv4/6 TCP connections.
- `"tproxy"`: Use TProxy mode transparent proxy. Supports all IPv4/6 TCP and UDP connections.
- `"ebpf"`: Acore-specific. Takes the original destination from the local address just like `"tproxy"`, for the eBPF TC fast path of the top-level [`ebpfTproxy`](/en/config/ebpftproxy.md); in this mode dokodemo-door may omit `port` (the kernel allocates it and it is registered to the eBPF program by `inboundTag`). See `docs/design/EBPF_TPROXY.md`.
- `"off"`: Disable transparent proxy (default; any other value is also treated as `"off"`).

Transparent proxy requires Root or `CAP_NET_ADMIN` permission.

::: danger
When `followRedirect` is `true` in [Dokodemo-door](./inbounds/tunnel.md), and `tproxy` in Sockopt settings is empty, the value of `tproxy` in Sockopt settings will be set to `"redirect"`.
:::

> `domainStrategy`: "AsIs"<br>
> "UseIP" | "UseIPv6v4" | "UseIPv6" | "UseIPv4v6" | "UseIPv4"<br>
> "ForceIP" | "ForceIPv6v4" | "ForceIPv6" | "ForceIPv4v6" | "ForceIPv4"

Default value `"AsIs"`. Values are case-insensitive; any other value makes the configuration fail.

When the target address is a domain name, configure the value to control the Outbound connection behavior:

- `"AsIs"`: Acore does no special handling of domains and finally dials with Go's built-in Dial. The priority is fixed to the RFC6724 default (gai.conf and similar settings are not followed), usually IPv6 first.
- Other values: Resolve with the Acore [built-in DNS server](dns.md). If no DNSObject exists, system DNS is used. If multiple IPs match, the core randomly selects one as the target IP.
- `"IPv4"`: Attempt to connect using only IPv4.
- `"IPv4v6"`: Attempt to connect using IPv4 or IPv6, but use IPv4 for dual-stack domains. (v4v6 swapped is analogous).
- When `"queryStrategy"` is set in built-in DNS, actual behavior intersects with this option. Only IP types included in both will be resolved. E.g., `"queryStrategy": "UseIPv4"` + `"domainStrategy": "UseIP"` is effectively `"domainStrategy": "UseIPv4"`.
- `"Use"` prefix: If resolution result doesn't meet requirements (e.g., domain only has IPv4 but used UseIPv6), fallback to AsIs.
- `"Force"` prefix: If resolution result doesn't meet requirements, connection fails.

::: tip TIP
When using `"UseIP"` or `"ForceIP"` modes, and `sendThrough` is specified in [Outbound Connection Configuration](outbound.md#outboundobject), the core automatically judges required IP type (IPv4 or IPv6) based on `sendThrough`. If a single IP type is manually specified (e.g., UseIPv4) but mismatches `sendThrough` local address, connection fails.
:::

::: danger
Enabling this feature with improper configuration may cause infinite loops.

TL;DR: Connecting to server requires waiting for DNS result; finishing DNS query requires connecting to server.

Detailed explanation:

1. Trigger: Proxy server (`proxy.com`). Built-in DNS server, non-Local mode.
2. **Before** Acore establishes a TCP connection to `proxy.com`, it queries `proxy.com` via the built-in DNS server.
3. Built-in DNS connects to `dns.com` to query IP of `proxy.com`.
4. **Improper** routing rules cause `proxy.com` to proxy the query sent in step 3.
5. Acore attempts to establish another TCP connection to `proxy.com`.
6. Before establishing, query `proxy.com` via built-in DNS.
7. Built-in DNS reuses connection from step 3 to send query.
8. Problem: Connection in step 3 waits for query result in step 7; query in step 7 waits for connection in step 3 to fully establish.
9. The two wait for each other and the connection can never be established.

Solutions:

- Change traffic splitting for built-in DNS server.
- Use Hosts.

Therefore, inexperienced users are **not recommended** to use this feature unauthorized.
:::

> `dialerProxy`: ""

The identifier of a destination: an outbound `tag`, or a [balancer](./balancer.md) `tag` (which first picks a concrete outbound and then forwards). When not empty, the underlying connection of this outbound is sent out by that destination. This option supports chained forwarding through underlying transports. The connection fails if no matching outbound is found.

- When set, this outbound's `sendThrough` / `sendThrough6` has no effect.
- When it points to a `freedom` outbound, Acore does not forward through that outbound but dials directly, adopting that freedom outbound's `sendThrough` / `targetStrategy`, `domainStrategy` and `redirect`, plus the sockopt items that this sockopt leaves unset but the freedom outbound sets (such as `mark` and `interface`). Settings that only take effect in the freedom outbound's own forwarding flow (`fragment`, `noises`, `proxyProtocol`, etc.) have **no effect** in this case.

> `acceptProxyProtocol`: true | false

Inbound only. Indicates whether to accept PROXY protocol.

[PROXY protocol](https://www.haproxy.org/download/2.2/doc/proxy-protocol.txt) is for passing real source IP and port. **Ignore if you don't understand it**.

Common reverse proxies (HAProxy, Nginx) can be configured to send it. VLESS fallbacks xver can also send it.

When `true`, requester must send PROXY protocol v1 or v2 after bottom-layer TCP establishment, otherwise connection closes.

> `tcpKeepAliveIdle`: number

TCP idle time threshold in seconds. Keep-Alive probes start after connection is idle for this duration.

For outbound, Acore uses Chrome's defaults (idle and interval both 45s). Setting either this or `tcpKeepAliveInterval` to a negative number disables the default keepalive; a positive number overrides the default. One positive and one negative value makes the connection fail.

For inbound, Keep-Alive is disabled by default. It is enabled if either this or `tcpKeepAliveInterval` is positive. If only one is set, the other follows OS settings.

> `tcpKeepAliveInterval`: number

Interval between Keep-Alive packets in seconds after TCP enters Keep-Alive state. See above for behavior.

> `tcpUserTimeout`: number

In milliseconds. Linux only. Details: https://github.com/grpc/proposal/blob/master/A18-tcp-user-timeout.md

> `tcpCongestion`: ""

TCP congestion control algorithm. Linux only.
Not configuring means using system default.

::: tip Common Algorithms

- bbr (Recommended)
- cubic
- reno

:::

::: tip
Run `sysctl net.ipv4.tcp_congestion_control` to get system default.
:::

> `interface`: ""

Bind outbound network interface name. Supports Linux / iOS / Mac OS / Windows. The `interface*` modes of `sendThrough` also read the interface from here.

> `v6only`: true | false

When `true`, listening on `::` only accepts IPv6 connections. Supported on Linux, macOS and Windows.

> `tcpWindowClamp`: number

Bind advertised window size to this value. Kernel picks max between this and SOCK_MIN_RCVBUF/2. Linux only.

> `tcpMptcp`: true | false

Whether to use [Multipath TCP](https://en.wikipedia.org/wiki/Multipath_TCP) (MPTCP). Default `false`. In an inbound's `sockopt` it decides whether that inbound's TCP listener is MPTCP; in an outbound's `sockopt` it decides whether the connections that outbound dials are MPTCP.

- `false` or unset: listeners and dials are plain TCP. An MPTCP-capable client that connects falls back to plain TCP.
- `true`: listeners and dials use MPTCP. When the peer does not support MPTCP, the kernel falls back to plain TCP.

Only this option turns MPTCP on. Since Go 1.24 the standard library makes TCP listeners MPTCP by default when the kernel supports it; Acore does not inherit that default. Inbound TCP listeners and the connections outbounds dial set MPTCP explicitly from this option, and a `GODEBUG=multipathtcp=...` environment variable does not change them. The management ports opened by `api.listen` and `metrics.listen` are always plain TCP; an API exposed through a dokodemo-door inbound follows that inbound's `tcpMptcp`. A few internal connections, such as VLESS and Trojan fallbacks and REALITY's connection to the target site, do not read this option and use the program default; released Acore binaries have MPTCP off by default (they are built with `multipathtcp=0`).

Why it is off by default: data an MPTCP connection sends first goes into MPTCP's own send queue in the kernel and is then handed to the subflows, and `tcp_notsent_lowat` does not bound that queue. When a slow client gives up on a download, the server may already have written several megabytes into the kernel that will never be sent, and because traffic is counted when it is written, it is over-counted. Measured on Linux 6.12 with `TCP_NOTSENT_LOWAT` set to 128 KiB and a client that never reads: an MPTCP connection took about 8 MB before the write blocked, plain TCP about 0.4 MB.

Plain TCP is bounded by `tcp_notsent_lowat` only when it is set; its unsent data then stays at about that value plus one segment. Acore does not set it per connection, so set the sysctl on servers, for example `sysctl -w net.ipv4.tcp_notsent_lowat=131072`, and persist it in `/etc/sysctl.d/`. The kernel default is 4294967295 (no limit), and unsent data is then bounded only by the send buffer (`net.ipv4.tcp_wmem`).

To check: on Linux, `ss -lnM` lists MPTCP listeners; an inbound without `tcpMptcp` should not appear there.

Linux only, requires kernel 5.6+. On other systems `true` behaves like plain TCP.

> `penetrate`: true | false

Only effective for XHTTP outbounds that configure `downloadSettings`, written in the outer (uplink) `streamSettings.sockopt`: when `true`, the downlink connection also uses this sockopt (replacing the `sockopt` of `downloadSettings`). The default value is `false`.

> `sourcePortSync`: true | false

For transparent inbound traffic sent directly through a `freedom` outbound. When enabled, the outbound socket prefers the transparent inbound source port; for local TCP port-allocation conflicts, it keeps the source IP and falls back to a random source port, while other bind errors fail the connection. The source IP is still selected by `sendThrough`: `srcip` preserves the source address, while a fixed address or system routing can provide port-preserving NAT. If a later SNAT rule rewrites ports, the firewall must separately enforce port preservation. Front and back legs with an identical five-tuple require separate conntrack zones. The default is `false`.

> `trustedXForwardedFor`: \[ string \]

Only for WebSocket, HTTPUpgrade, XHTTP and gRPC inbounds. A list of HTTP request header names (request metadata for gRPC): only when a request carries both `X-Forwarded-For` and any header in the list is the first IP in `X-Forwarded-For` used as the source address. Intended for setups behind a CDN or reverse proxy, e.g. `["CF-Connecting-IP"]`, or a custom header that only your reverse proxy adds.

When not configured, `X-Forwarded-For` is ignored and the source address of the real connection is always used (a warning is logged when the header is received); when configured but the request carries none of the listed headers, `X-Forwarded-For` is likewise ignored and logged as possibly forged.

> `tcpNoDelay`: true | false

Option removed as golang enables TCP no delay by default. To disable, use customSockopt.

> `addressPortStrategy`: "none" | "SrvPortOnly" | "SrvAddressOnly" | "SrvPortAndAddress" | "TxtPortOnly" | "TxtAddressOnly" | "TxtPortAndAddress"

Use SRV or TXT records to specify the target address/port for the outbound. Default `none` (off). Values are case-insensitive; any other value makes the configuration fail.

The query goes through the system DNS, not the Acore built-in DNS. The domain queried is the outbound domain. If the query fails, the request proceeds with the original address and port.

`Srv` prefix: Query SRV record (standard format). `Txt` prefix: Query TXT record (format like `127.0.0.1:80`).

`PortOnly`: Reset port only. `AddressOnly`: Reset address only. `PortAndAddress`: Reset both.

Effective before sockopt `domainStrategy` resolution. After reset, still resolves per `domainStrategy` (if any), but ineffective if Freedom `domainStrategy` is set to resolve to IP beforehand.

PS: If normal domain traffic comes to AsIs Freedom outbound, it attempts resolution and reset here. E.g., core queries SRV record for google.com and resets target accordingly.

> `customSockopt`: []

An array for advanced users to specify any sockopt. In theory all connection-related settings above can be set equivalently here, and naturally other options that exist but are not wrapped by the core can be set as well. Currently supports Linux, Windows and Darwin. The example below is equivalent to `"tcpCongestion": "bbr"` in the core.

Ensure you understand Socket programming.

```json
"customSockopt": [
  {
    "system": "linux",
    "network": "tcp",
    "type": "str",
    "level":"6",
    "opt": "13",
    "value": "bbr"
  }
]
```

> `system`: ""

Optional. Target system. Skipped if mismatch. Options: `linux`, `windows`, `darwin` (lowercase). Executes if empty.

> `network`: ""

Optional. Filters by network type prefix: e.g. `"tcp"` matches tcp4/tcp6 and `"udp"` matches udp4/udp6. When empty, it applies to all network types.

> `type`: ""

Required. Type, `int` or `str`.

> `level`: ""

Optional. Protocol level. Default 6 (TCP).

> `opt`: ""

Required. Option name in decimal (in the example, TCP_CONGESTION is defined as 0xd, which is 13 in decimal).

> `value`: ""

Value to set. Example sets bbr.

Use a decimal number when type is int.
