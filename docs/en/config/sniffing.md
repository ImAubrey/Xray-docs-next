# Traffic Detection (Sniffing / Sniffer)

This page covers three things only:

- When sniffing happens
- How sniffing branches and executes
- How sniffing results affect routing and the destination address

Protocol detection is configured centrally by the top-level `sniffer`. It applies to connections from **all inbounds**, independently of
the inbound's `sniffing.enabled`. The inbound `sniffing` object only controls destination rewriting such as `destOverride` and `routeOnly`;
it no longer starts protocol detection.

When global sniffing is enabled and a protocol that reads the payload is selected, every new connection waits for its first packet before routing (see
[Timeout and Retry Policy](#_4-timeout-and-retry-policy)). Server-speaks-first protocols (such as MySQL and SMTP) therefore wait out the full budget;
deployments that do not need protocol detection can set `"enabled": false` or narrow `protocols`.

## SnifferObject

`SnifferObject` corresponds to the top-level `sniffer` item in the configuration file.

```jsonc
{
  "sniffer": {
    "enabled": true,
    "protocols": ["tls", "http", "quic", "bittorrent"],
    "excludeProtocols": ["quic"],
    "attributes": ["ja4"],
    "excludeAttributes": []
  }
}
```

> `enabled`: true | false

Whether global protocol detection is enabled. It is enabled when `sniffer` or `enabled` is omitted. `false` turns off all detectors (including FakeDNS metadata detection);
routing and firewall rules only consume detection results and cannot re-enable a detector.

> `protocols`: \[string\]

The protocol detectors to enable. When omitted, all registered protocols are enabled; when the field is present, only the protocols in the array are enabled; `[]` enables none.

> `excludeProtocols`: \[string\]

Applied last and takes precedence over `protocols`, removing entries from the selected set.

> `attributes` / `excludeAttributes`: \[string\]

Additional attribute computation, using the same omission, empty-array and exclusion rules as `protocols` / `excludeProtocols`. Currently the only selectable attribute is `ja4`
(the JA4 fingerprint of the TLS / QUIC ClientHello), which is enabled by default.

Names are case-insensitive. Unknown names and duplicate names within the same array make the configuration fail to load. When several configuration files all contain `sniffer`, the one loaded later replaces the earlier one entirely.

The configurable protocol names are: `bittorrent`, `dns`, `dot`, `dtls`, `ech`, `fakedns`,
`gquic`, `http`, `ikev2`, `libp2p`, `mmtls`, `mqtt`, `mtproto`, `ntp`,
`postgres`, `quic`, `rdp`, `redis`, `socks`, `ssh`, `stun`, `tls`,
`wireguard`, `zerotier`. The output values `http1/http2` and `socks4/socks5` are controlled by
the corresponding `http` and `socks` protocol groups.

Of these, `ech` is not a detector and is kept only for old configurations: ECH sniffing is disabled. It loads whether written in `protocols` or `excludeProtocols`, but is always removed at compile time,
enables no parsing, and no longer produces `attrs.ech` / `tls_outer_sni`; see [`ech`](#ech).

### Empty Protocol (`unknown`) and Connection Display

[`protocol: ["unknown"]`](/en/config/routing.md#protocol-unknown) in rules is a reserved condition meaning "the protocol is empty at evaluation time",
not a configurable sniffer. It does not start sniffing, does not add reads or waiting, and does not write
`unknown` into the protocol field; it can also be satisfied when sniffing is off, the protocol is not enabled, sniffing times out or the payload is insufficient.
Do not put `unknown` / `!unknown` in `sniffer.protocols` or `sniffer.excludeProtocols`.

The HTTP/SSE and gRPC connection-management interfaces and the UI use the same protocol semantics: when the current protocol is empty, the display field
`metadata.type` is `unknown`; when it is non-empty, the original protocol value is kept, including `flow:*` detection results.
This mapping is for display only. It does not write `unknown` into the underlying protocol field, add reads or affect later flow detection.
The inbound protocol name is in the separate `metadata.inboundName` (the `Inbound Type` column in the UI);
inbound names such as `dokodemo-door` or `socks` are no longer used in place of an unidentified protocol.

Connection details and protocol statistics share a label format, for example `TCP · unknown`.
A group in which everything is unknown shows `unknown`; a mix of known and unknown shows `mixed`; each connection still keeps its own classification.
If a connection is identified later, the new protocol is shown. The label reflects the current state, not the state at the time of the routing decision.

## 1. Execution Path

Sniffing happens before routing. The main path is:

- Entry: `app/dispatcher/default_dispatch.go`
- Global configuration compilation: `app/dispatcher/sniffer_config.go` (`sniffer` is compiled at startup into one shared detection plan)
- Result publishing and destination rewriting: `app/dispatcher/default_dispatch_sniff.go`
- Read caching: `app/dispatcher/default_cached_reader.go`, `app/dispatcher/sniffer_reader.go`
- Sniffer assembly: `app/dispatcher/sniffer.go`
- Sniffing loop: `app/dispatcher/default_sniffing.go`

Per-connection branches: when no detector is selected globally, sniffing is skipped and only `domainRecover` runs; otherwise it goes through the normal sniffing shown below, then `domainRecover`, then routing.
When only `fakedns` is selected, only FakeDNS metadata is checked and no payload is read (`metadataOnly` in the diagram).

<a id="sniffing-decision-flow"></a>

### Decision Flowchart (From Any Incoming Traffic)

```mermaid
flowchart LR
  A["sniffer(ctx,cReader,metadataOnly,network)"] --> B["NewSniffer(ctx)"]
  B --> M0{"M-01 FakeDNS metadata hit?"}
  M0 -- yes --> RM0["result: fakedns (metadata)"]
  M0 -- no --> C{"metadataOnly"}
  RM0 --> C
  C -- yes --> M1["return metadata result / error"]
  C -- no --> D["read payload and call Sniffer.Sniff (parallel probes)"]
  D --> N{"network"}

  FERRT["return ErrNoClue / unknown content / NeedMoreData"]
  FERRU["return ErrNoClue / unknown content / NeedMoreData"]

  subgraph TCPB["TCP Branch (MMTLS/Redis/MTProto/libp2p fast gates + parallel probes; id only)"]
    direction TB
    TG["TCP packet + MMTLS/tlsGate precheck"]
    TG --> TM0{"T-00 MMTLS f1 04 record prefix and structure valid?"}
    TM0 -- yes --> RTM0["result: mmtls"]
    TG --> T0{"T-00a non-TLS and RESP '*' prefix?"}
    T0 -- yes --> RT0["result: redis (validated first command)"]
    TG --> T1{"T-01 tls(tlsOnly) and tlsGate hit?"}
    TG --> T2{"T-02 http1/http2 hit?"}
    TG --> T6{"T-06 dns(tcp,opt) active and hit?"}
    TG --> T3{"T-03 socks4 hit?"}
    TG --> T4{"T-04 socks5 hit?"}
    TG --> T5{"T-05 ssh hit?"}
    TG --> T8{"T-08 mtproto(opt) active and hit?"}
    TG --> T9{"T-09 rdp hit?"}
    TG --> T10{"T-10 mqtt hit?"}
    TG --> T11{"T-11 postgres family hit?"}
    TG --> T13{"T-13 bittorrent hit?"}
    TG --> T14{"T-14 stun/turn(tcp) hit?"}

    T1 -- yes --> RT1["result: tls"]
    T2 -- yes --> RT2["result: http1/http2"]
    T3 -- yes --> RT3["result: socks4"]
    T4 -- yes --> RT4["result: socks5"]
    T5 -- yes --> RT5["result: ssh"]
    T6 -- yes --> RT6["result: dns(tcp)"]
    T8 -- yes --> RT8["result: mtproto"]
    T9 -- yes --> RT9["result: rdp"]
    T10 -- yes --> RT10["result: mqtt"]
    T11 -- yes --> RT11["result: postgres*"]
    T13 -- yes --> RT13["result: bittorrent(tcp)"]
    T14 -- yes --> RT14["result: stun/turn(tcp)"]
    TG --> TFAIL["no TCP sniffer hit / NeedMoreData -> FERRT"]
  end

  subgraph UDPB["UDP Branch (gQUIC fast gate + parallel probes; id only)"]
    direction TB
    U0{"U-00 gquic enabled and first datagram CHLO/checksum valid?"}
    U0 -- yes --> RU0["result: gquic"]
    U0 -- no --> UG
    UG["UDP packet"]
    U1{"U-01 dns(udp,opt) active and hit?"}
    U7{"U-07 quic hit?"}
    U2{"U-02 zerotier hit?"}
    U3{"U-03 wireguard hit?"}
    U4{"U-04 ntp hit?"}
    U5{"U-05 ikev2 hit?"}
    U6{"U-06 dtls hit?"}
    U8{"U-08 stun/turn(udp) hit?"}
    U9{"U-09 utp hit?"}
    U10{"U-10 Mainline DHT hit?"}

    UG --> U1
    UG --> U7
    UG --> U2
    UG --> U3
    UG --> U4
    UG --> U5
    UG --> U6
    UG --> U8
    UG --> U9
    UG --> U10

    U1 -- yes --> RU1["result: dns(udp)"]
    U2 -- yes --> RU2["result: zerotier"]
    U3 -- yes --> RU3["result: wireguard"]
    U4 -- yes --> RU4["result: ntp"]
    U5 -- yes --> RU5["result: ikev2"]
    U6 -- yes --> RU6["result: dtls"]
    U7 -- yes --> RU7["result: quic"]
    U8 -- yes --> RU8["result: stun/turn(udp)"]
    U9 -- yes --> RU9["result: bittorrent"]
    U10 -- yes --> RU10["result: bittorrent"]
    UG --> UFAIL["no UDP sniffer hit / NeedMoreData -> FERRU"]
  end

  N -- TCP --> TG
  N -- UDP --> U0
  TFAIL --> FERRT
  UFAIL --> FERRU

  RT1 --> PSTART["Post-processing (parallel conditional branches)"]
  RTM0 --> PSTART
  RT0 --> PSTART
  RT2 --> PSTART
  RT6 --> PSTART
  RU1 --> PSTART
  RU0 --> PSTART
  RU7 --> PSTART

  PSTART --> PALPN{"ALPN branch: ALPN provider and non-empty value?"}
  PALPN -- yes --> PAW["write attrs.alpn"]
  PALPN -- no --> PAWN["ALPN branch done"]

  PSTART --> PHTTP{"HTTP attrs branch: http1 and attrs writable?"}
  PHTTP -- yes --> PHTTPW["write :method/:path/headers"]
  PHTTP -- no --> PHTTPN["HTTP attrs branch done"]

  PSTART --> PTLS{"TLS attrs branch: protocol is tls?"}
  PTLS -- yes --> PTLSW["write attrs.tls_sni + attrs.tls_version"]
  PTLS -- no --> PTLSN["TLS attrs branch done"]

  PSTART --> PJA4{"JA4 branch: protocol in tls/quic and JA4 non-empty?"}
  PJA4 -- yes --> PJA4W["write attrs.ja4"]
  PJA4 -- no --> PJA4N["JA4 branch done"]
  PJA4W --> PJTAG{"JA4 label branch: global ja4 attribute enabled and LookupJA4Tag hit?"}
  PJTAG -- yes --> PJTAGW["write attrs.ja4_tag (label)"]
  PJTAG -- no --> PJTAGN["JA4 label branch done"]

  PSTART --> PDOM{"Domain branch: domain non-empty and sniffing.enabled and shouldOverride?"}
  PDOM -- yes --> PDOMW["write Target/RouteTarget (routeOnly-aware) and end"]
  PDOM -- no --> PDOMN["Domain branch done (no override)"]

```

Notes: `opt` means the detector can be selected by the top-level protocol arrays. The post-processing branches are parallel conditional checks, not a serial dependency chain. ALPN is extracted from results that provide the attribute. ECH sniffing is disabled: TLS parsing treats the `0xfe0d` extension as an ordinary extension (it still counts toward JA4), and there is no ECH branch any more. `T-xx/U-xx` are only mapping labels.

## 2. Enablement Conditions (Structured)

| Scenario | Controlled by | Notes |
| --- | --- | --- |
| Global protocol sniffing | `sniffer.enabled` | Enabled by default; once disabled, rules cannot re-enable it |
| Individual protocol detectors | `protocols` / `excludeProtocols` | Compiled at instance startup; routing/firewall rules are not scanned per connection |
| DNS/MTProto and other selectable items | The corresponding global protocol name | Same enablement rules as every other item |
| `ech` | Name compatibility only | Sniffing is disabled; listing it in the arrays enables no parsing |
| JA4 computation | `attributes` / `excludeAttributes` | Enabled by default; `ja4` can be excluded explicitly; independent of whether rules reference `attrs.ja4` |
| Destination rewriting | Inbound `sniffing` | Only controls whether the sniffed domain is used to rewrite the destination, not the detectors; the inbound `metadataOnly` no longer affects detection |

## 3. Branches and Sniffer List

| Branch | Registered protocols |
| --- | --- |
| TCP regular | `http` `socks4` `socks5` `ssh` `dns` `rdp` `mqtt` `postgres` `bittorrent` `stun` |
| TCP fast gates | `mmtls` (fixed record prefix, length and type structure checks) `redis` (non-TLS only, RESP `*` prefix, first command validated) `mtproto` (fixed transport marker) `libp2p` (multistream-select preamble) |
| TCP TLS-only | `tls` `dot` (hit when ALPN is `dot`/`dns` or the port is 853) |
| UDP | `dns` `zerotier` `wireguard` `ntp` `ikev2` `dtls` `quic` (including `libp2p` over QUIC) `stun` `bittorrent` (uTP / Mainline DHT) |
| UDP fast gate | `gquic` (complete CHLO in a single datagram, tag table and FNV checks) |
| Metadata | `fakedns` (when available) |

`dns` (TCP/UDP) and `mtproto` (TCP) are also selected directly by the global arrays; they are no longer added dynamically by routing rules.

### 3.1 Boundary Between Protocol Sniffers and Firewall Flow

Every protocol sniffer listed on this page runs before routing and decides only from the pre-read
payload/metadata of the current connection. Any feature that can only be identified by combining upstream and downstream traffic, connection timing, or multiple
connections from the same source belongs to Firewall Flow and is not registered as a protocol sniffer.

For example, a plaintext BitTorrent handshake can be determined by the `bittorrent` sniffer before routing; the MSE/PE encrypted
handshake has no stable magic number and needs traffic-behavior evidence, so the firewall publishes
`flow:bittorrent-mse`. This label is matched through the `protocol` field of a firewall rule, but
`flow:` is a separate namespace and does not rewrite the connection's sniffed protocol to `bittorrent`.

Firewall Flow observes the actual transfer after routing has selected an outbound, so it can mark, rate-limit or close
the current connection, but it cannot retroactively change this connection's routing result. A small amount of data passing through during detection is
expected; a single isolated, one-way encrypted first segment is only a candidate and does not produce the label by itself.

`flow:bittorrent-mse` only observes TCP with destination port `>=1024`. The built-in candidate range is
`96..607 B` per direction; only the first `96 B` are kept to check the DH value and randomness, the Shannon entropy threshold is
`5.75 bits/byte`, and TLS, HTTP, MMTLS and trivial/out-of-range DH values are excluded first. A single connection must
start with the upstream direction; when both directions qualify, it is confirmed at the next direction switch or at close. Across connections, only
upload-only candidates that have already closed are accumulated; download-only ones do not count. The same `inbound + user`
(`inbound + sourceIP` when there is no user) must reach at least `3` distinct destination IPs within `10s`
to be confirmed. For the first confirmation, all `3` pieces of one-way evidence only count once the connections close.

The source-confirmed state is kept for `2min`. After promotion, a later connection hits immediately once it has received the first `96 B` of upstream data and passes the
DH/entropy checks, without waiting for padding, a direction switch or close, so that the firewall can block
subsequent one-way failing connections as early as possible. These thresholds are a built-in detection policy, not routing rules, and they do not provide
outbound routing. Reloading the firewall configuration clears the aggregation/promotion state, and
observers created by the old configuration do not trigger rules of the new configuration.

Use it only in `firewall.rules`, for example:

```json
{
  "firewall": {
    "rules": [
      {
        "network": "tcp",
        "protocol": ["flow:bittorrent-mse"],
        "action": "block",
        "ruleTag": "bittorrent-mse-block"
      }
    ]
  }
}
```

## 4. Timeout and Retry Policy

| Item | Current behavior |
| --- | --- |
| Base budget | 200ms from the start of sniffing |
| TCP: first bytes look like a TLS handshake (`16 03`) | Total budget extended to 2s |
| UDP: datagram looks like a QUIC Initial and the ClientHello is incomplete | Total budget extended to 500ms |
| UDP: any other unmatched datagram | Ends immediately, without waiting for later datagrams |
| First read is empty | One more read is allowed |
| TCP `ErrNoClue` / `ErrProtoNeedMoreData` | Keep reading within the budget; re-evaluate only when new bytes arrive |
| `NeedMoreDataLen` | Read at least N bytes before evaluating again |
| Sample limit | 32767 bytes; exceeding it ends as unidentified |
| An earlier context deadline | The deadline wins |

If the budget runs out or the connection ends without identification, the protocol is left empty (rules can match it with [`unknown`](/en/config/routing.md#protocol-unknown)), and the data already read is passed to the outbound unchanged.

## 5. Output and Routing Impact

### `SniffResult`

- `Protocol()`: used by `routing.rules.protocol`
- `Domain()`: used by `destOverride` / `routeOnly`

<a id="sniffing-attrs-section"></a>

### attrs (Readable by Routing)

| attr | Source | Use |
| --- | --- | --- |
| `alpn` | HTTP/TLS/DoT/QUIC results that provide ALPN | `alpn:*` matching in `routing.rules.protocol` |
| `tls_sni` | TLS sniffing | Whether a plaintext SNI was observed (`1`/`0`); the plaintext SNI is only an observation and is not guaranteed to be the real destination |
| `tls_version` | TLS sniffing | TLS version matching |
| `ech`, `tls_outer_sni` | Disabled | No longer written since ECH sniffing was disabled; see [`ech`](#ech) |
| `ja4` | TLS/QUIC sniffing + global `attributes` selection | JA4 fingerprint matching |
| `ja4_tag` | `ja4.db` tag lookup | The tag of the fingerprint, for display and `attrs` matching |
| `:method` `:path` + headers | HTTP sniffing (HTTP/1.x only), or non-CONNECT requests on the HTTP inbound | `routing.rules.attrs` matching; header names are lowercase |

For the definition of the `attrs` field, see [`routing.rules.attrs`](/en/config/routing.md#routing-attrs-field).

### Key Protocol Output Fields (TLS / HTTP / QUIC)

| Protocol | `SniffResult` output | attrs output | Notes |
| --- | --- | --- | --- |
| `tls` | `protocol=tls`<br>`domain=SNI (may be empty)`<br>`ALPN (may be empty)`<br>`TLSVersion (may be empty)`<br>`JA4 (may be empty)` | `alpn`, `tls_sni`, `tls_version`, `ja4`, `ja4_tag (label, conditional)` | `ja4` is selected by the global attributes; `ja4_tag` requires a `LookupJA4Tag` hit |
| `http1` | `protocol=http1`<br>`domain=Host`<br>`ALPN=http/1.1` | `alpn`, `:method`, `:path`, HTTP headers | `:method/:path/headers` are only written when `content.Attributes` is initially empty |
| `http2` | `protocol=http2`<br>`domain=empty`<br>`ALPN=h2` | `alpn` | Only the HTTP/2 preface is recognized |
| `quic` | `protocol=quic`<br>`domain=SNI (may be empty)`<br>`ALPN (may be empty)`<br>`JA4 (may be empty)` | `alpn`, `ja4`, `ja4_tag (label, conditional)` | Supports QUIC v1/v2; keeps `quic` when the Initial is validated but the ClientHello is incomplete |
| `gquic` | `protocol=gquic`<br>`domain=SNI (may be empty)` | No TLS/ALPN/JA4 attributes | Legacy Google QUIC Q034–Q043; complete client CHLO; not merged with `quic` automatically |
| `mmtls` | `protocol=mmtls`<br>`domain=empty` | - | Recognizes TCP Longlink `15/16/17/19 f1 04` records; does not decrypt content and does not recognize Shortlink inside HTTP bodies |
| `redis` | `protocol=redis`<br>`domain=empty` | - | First plaintext RESP command; does not recognize TLS Redis or bare inline commands |
| `libp2p` | `protocol=libp2p`<br>`domain=empty` (the QUIC entry keeps the SNI) | The QUIC entry keeps `alpn` and `ja4` | TCP multistream, QUIC ALPN=`libp2p`, or a STUN USERNAME containing `libp2p+webrtc` |

When `ja4_tag(label)` is written (code path: `maybeSetJA4TagFromDB` in `app/dispatcher/default_sniffing.go`): a `ja4` attribute already exists, the global `attributes` selects `ja4`, and a tag can be found in `ja4.db` (tags referenced by rules are looked up first, then tags in the database are chosen automatically). When a rule's `attrs.ja4` matches by tag, the matched tag is also written.

<a id="sniffing-alpn-section"></a>

### ALPN Matching

- Syntax: `protocol: ["alpn:h2"]`
- Negation is available: `!alpn:h2`
- Field definition: [`routing.rules.protocol`](/en/config/routing.md#protocol-string); the rule's `alpn` field can also be used as shorthand (`"alpn": ["h2"]`)
- iroh example: `protocol: ["alpn:iroh-qad/0"]`. This rule matches the ALPN already extracted from a QUIC/TLS ClientHello; QUIC short-header traffic whose Initial was not captured cannot reliably provide ALPN.

### `destOverride` / `routeOnly`

For the full fields of the inbound `sniffing` object, see [Inbound Proxy / SniffingObject](/en/config/inbound.md#sniffingobject). This section only explains how it relates to global detection:

1. Destination reset is only allowed when the inbound has `sniffing.enabled=true`; protocol detection itself is not affected by this switch.  
2. The sniffed domain rewrites the destination only when the sniffed protocol name and an item in `destOverride` are prefixes of each other (for example `http` and `http1`); domains in `domainsExcluded` are not rewritten (each item is a case-insensitive exact match, or a regular expression when it starts with `regexp:`).  
3. With `routeOnly=true`, only `RouteTarget` is written; the actual connection target `Target` is unchanged.  
4. DNS sniffing only affects `RouteTarget` and never changes the actual dial target directly.  
5. FakeDNS exception: when the domain comes from FakeDNS, or the original destination is a FakeDNS fake IP, `Target` is rewritten even with `routeOnly=true` (a fake IP cannot be connected to directly). When `destOverride` contains `fakedns` and the original destination is in the fake IP pool, the domain sniffed by other detectors is used even if FakeDNS has no record (except BitTorrent).  
6. The inbound `metadataOnly` can still be written but no longer affects detection; to check only FakeDNS metadata, configure `"protocols": ["fakedns"]` globally.  

After sniffing rewrites the destination, `routing.domainRecover` still recovers routing domains for originally IP-only destinations in its configured order; see [Routing / domainRecover](/en/config/routing.md#routingobject).

## 6. Supported Protocols (Structured List)

Listed by code index label, one-to-one with the nodes in the flowchart above. The labels are only for locating entries and do not indicate execution order (probing is actually concurrent).

| <span style="white-space: nowrap; display: inline-block; min-width: 7em;">Index</span> | Protocol | Network | Produces domain | Produces ALPN | Key output fields | Extra enablement conditions |
| --- | --- | --- | --- | --- | --- | --- |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>M-01</code></span> | `fakedns` | metadata | ✅ | ❌ | `domain` | FakeDNS engine available |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01</code></span> | `tls` | TCP (tlsOnly) | ✅ (when SNI is present) | ✅ | `domain` `alpn` `tls_sni` `tls_version` `ja4` `ja4_tag` | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-00</code></span> | `mmtls` | TCP | ❌ | ❌ | - | Fixed `15/16/17/19 f1 04` record prefix, length and type structure; selected by the global `mmtls` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-00a</code></span> | `redis` | TCP | ❌ | ❌ | - | First non-TLS RESP command; selected by the global `redis` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01a</code></span> | `dot` | TCP (tlsOnly) | ❌ | ✅ | `alpn` `tls_version` `ja4` `ja4_tag` | ALPN=`dot/dns` or port 853 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-02</code></span> | `http1` / `http2` | TCP | `http1` ✅ / `http2` ❌ | ✅ | `alpn`; `http1` also has `domain` `:method` `:path` `headers` | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-03</code></span> | `socks4` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-04</code></span> | `socks5` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-05</code></span> | `ssh` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-06</code></span> | `dns` (TCP) | TCP | ✅ | ❌ | `domain` | Selected by the global `dns` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-07</code></span> | ECH extension evidence | - | - | - | - | **Disabled**; produces no fields; see [`ech`](#ech) |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-08</code></span> | `mtproto` | TCP | ❌ | ❌ | - | Selected by the global `mtproto` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-09</code></span> | `rdp` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-10</code></span> | `mqtt` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-11</code></span> | `postgres*` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-13</code></span> | `bittorrent` | TCP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-14</code></span> | `stun` / `turn` / `libp2p` (TCP) | TCP | ❌ | ❌ | - | `libp2p` when the STUN `USERNAME` contains `libp2p+webrtc` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-01</code></span> | `dns` (UDP) | UDP | ✅ | ❌ | `domain` | Selected by the global `dns` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-00</code></span> | `gquic` | UDP fast gate | ✅ (safe SNI) | ❌ | `domain` | Selected by the global `gquic`; complete first datagram |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-02</code></span> | `zerotier` | UDP | ❌ | ❌ | - | Selected by the global `zerotier` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-03</code></span> | `wireguard` | UDP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-04</code></span> | `ntp` | UDP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-05</code></span> | `ikev2` | UDP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-06</code></span> | `dtls` | UDP | ❌ | ❌ | - | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-07</code></span> | `quic` | UDP | ✅ (when SNI is present) | ✅ | `domain` `alpn` `ja4` `ja4_tag` | None |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-08</code></span> | `stun` / `turn` / `libp2p` (UDP) | UDP | ❌ | ❌ | - | `libp2p` when the STUN `USERNAME` contains `libp2p+webrtc` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-09</code></span> | `bittorrent` (uTP) | UDP | ❌ | ❌ | - | uTP fixed header and timestamp checks |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-10</code></span> | `bittorrent` (Mainline DHT) | UDP | ❌ | ❌ | - | Strict parsing of complete BEP 5 bencode; supports queries, responses and standard errors |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>R-EX</code></span> | Payload protocol + FakeDNS domain | Result synthesis | ✅ (from FakeDNS) | Depends on the payload protocol | The protocol value is the payload protocol; the domain source is `fakedns` | Returned when FakeDNS metadata and payload detection both hit; never produces `fakedns+others` |

## 7. Configuration Templates (Per Protocol)

### 7.1 Prerequisite (Inbound)

The protocol rules below only need the global `sniffer` to enable the corresponding protocol (all are enabled by default). Configure the inbound `sniffing` only when you need to rewrite the destination with the sniffed domain or route by domain, for example:

```json
{
  "inbounds": [
    {
      "port": 10808,
      "protocol": "socks",
      "settings": {},
      "sniffing": {
        "enabled": true,
        "destOverride": ["http", "tls", "quic", "dns"],
        "routeOnly": true
      }
    }
  ]
}
```

### 7.2 Protocol Templates (One Rule per Protocol)

Each snippet below is a single rule template inside `routing.rules`.

#### `http1`

- Purpose: match HTTP/1 traffic
- Rule:

```json
{
  "protocol": ["http1"],
  "destination": "http1-out"
}
```

#### `http2`

- Purpose: match HTTP/2 traffic
- Rule:

```json
{
  "protocol": ["http2"],
  "destination": "http2-out"
}
```

#### `tls`

- Purpose: match TLS traffic (can be combined with `attrs.tls_sni/tls_version/ja4`)
- Rule:

```json
{
  "protocol": ["tls"],
  "destination": "tls-out"
}
```

#### `dot`

- Purpose: match DNS over TLS (DoT)
- Note: `dot` is only for protocol-based routing; it produces no `domain` and is not used for `destOverride`
- Rule:

```json
{
  "protocol": ["dot"],
  "destination": "dot-out"
}
```

#### `ech`

- Status: **ECH sniffing is disabled**. Neither the presence of the `0xfe0d` extension nor a valid outer structure proves that real ECH is in use (GREASE satisfies both), so it is no longer used to classify traffic, rewrite SNI or generate labels.
- `ech` in the global `sniffer.protocols` / `excludeProtocols` still loads but is always removed at compile time; writing only `ech` does not activate other detectors or read data.
- The sniffer no longer writes `attrs.ech` or `tls_outer_sni`. `ech:present` (legacy form `ech`) in rules is kept for compatibility with old configurations, but the positive condition never matches from sniffing results; `!ech:present` / `!ech` is essentially always true and must not be read as "proven to have no ECH".
- TLS parsing treats the extension as an ordinary extension: extension boundaries are still validated, it still counts toward the JA4 fingerprint, and the forwarded bytes are not rewritten; the plaintext SNI, ALPN and TLS version are output as usual and follow the normal TLS / QUIC domain-override rules.
- This does not affect ECH configuration of the TLS transport itself (`streamSettings.tlsSettings`). Disabling sniffing is not the same as disabling ECH on the network.

#### `quic`

- Purpose: match IETF QUIC traffic; legacy `gquic` is not included automatically
- Rule:

```json
{
  "protocol": ["quic"],
  "destination": "quic-out"
}
```

#### `gquic`

- Entry: `common/protocol/gquic/sniff.go` → `SniffGQUIC`; the category name is `gquic`, independent of `quic`.
- Enabled by default when the global `sniffer.protocols` is omitted; an existing explicit array needs `gquic` added. `excludeProtocols:["gquic"]` turns it off on its own; `enabled:false` turns off all sniffing. Routing rules cannot re-enable it.
- Supports legacy Google QUIC Q034–Q043: it requires the version bit and a complete CID, and validates the packet-number field, a STREAM-1 frame at offset=0, a complete CHLO, strictly increasing tags without duplicates, non-decreasing in-bounds value offsets, the VER tag, and the 96-bit FNV checksum over the whole datagram. From Q037 the checksum includes the `Client` suffix; from Q039 transport fields become big-endian, while the crypto tag table stays little-endian.
- A safe SNI is lowercased with the trailing dot removed and handed to the existing `routing.domainRecover` order, without changing the priority of DNS associations. Binary data, control characters, invalid hostnames and IP literals are not written as the domain; when the structure and checksum pass, it can still output just `gquic`. No TLS version, ALPN or JA4 is generated.
- Only the **first UDP datagram** is read; even if one batched read returns several packets, they are not concatenated for validation. The complete CHLO must sit in a single STREAM frame; PADDING/PING before or after it is allowed. Fragmentation across frames or datagrams, other frames such as ACK, Q033 and older, and the Q044+ mixed format are out of scope.
- The 4096 B datagram and 128 CHLO tags are resource budgets of the implementation, not limits of the protocol specification. When the fast gate misses or validation fails, the existing UDP branch continues; no per-protocol goroutine, payload copy, timer or Flow state is added, and no supplementary read is requested for incomplete gQUIC datagrams.
- Works with ordinary TProxy, eBPF and other entries that preserve UDP datagrams, and **does not depend on eBPF**. Connections already in the encrypted phase, or migrated connections where no CHLO is visible, are not matched by `0c/18` headers, ports or lengths; correlating bidirectional/multi-packet behavior is not part of this protocol sniffer, and no `flow:gquic` was added.
- FNV is a public checksum algorithm, not cryptographic authentication. `gquic` also cannot prove a specific application, HTTP/3 or a particular vendor.

Example routing rule matching legacy gQUIC (replace `gquic-out` with your actual outbound tag):

```json
{
  "protocol": ["gquic"],
  "destination": "gquic-out"
}
```

To match both kinds of QUIC, write `"protocol": ["quic", "gquic"]` explicitly.
The scope of existing `protocol:["quic"]` and `excludeProtocols:["quic"]` rules does not grow.

Format references: [Chromium ClientHello guide](https://docs.google.com/document/d/1GV2j-PGl7YGFqmWbYvzu7-UNVIpFdbprtmN9tt6USG8/preview), [QUIC Crypto tag format](https://docs.google.com/document/d/1g5nIXAIkN_Y-7XJW5K45IblHd_L2f5LTaDUDwvZ5L6g/preview), [Chromium historical NullEncrypter](https://github.com/chromium/chromium/blob/58.0.3029.110/net/quic/core/crypto/null_encrypter.cc).

#### `dns`

- Purpose: match DNS sniffing results (requires the `dns` detector to be enabled globally)
- Validation entry: `common/protocol/dns/sniff.go`. Only ordinary client QUERY messages are recognized: `QR=0`, `OPCODE=0`, `QDCOUNT=1`, with RD/AD/CD allowed. Responses, queries without a Question, UPDATE/NOTIFY, multi-question mDNS and so on are outside this detector's scope. Not matching does not mean the message is blocked by the firewall.
- The header is checked first, then the complete QNAME, QTYPE/QCLASS, record counts, resource record boundaries and EDNS option lengths are validated; the DNS message must be consumed exactly, and decoding only the first Question is not enough for success. Authority is accepted only as the single SOA of an IXFR.
- UDP is validated per complete datagram, never completed with the next datagram; TCP validates the first message by its 2-byte length prefix, supporting fragmentation and coalescing. `ErrProtoNeedMoreData` is returned only for an incomplete TCP message whose current header can still be valid, and no new timer is created.
- Supports EDNS(0)/OPT, DO, Cookie, ECS, Padding and unknown options with valid lengths; rejects duplicate OPT, out-of-bounds/looping compression pointers, wrong RDLENGTH and trailing garbage. Expanded compressed names are limited to 255 bytes; 128 pointer jumps is a resource budget of the detector, not a DNS standard limit.
- The query name is validated as ASCII and lowercased in a single pass, keeping routing names such as `_service._tcp` and Punycode. A valid root query or DNS with binary labels can still be marked `dns`, but `Domain` is empty; control characters, escaped labels or garbage are never written as the routing domain.
- Ordinary queries, OPT and common additional records allocate no objects before the result is published; other known complex RDATA reuses the existing DNS parser. Only the structure is identified: DNSSEC signatures and TSIG MACs are not verified, and DNS Cookies are not authenticated.
- Does not depend on destination port 53 and is not limited to eBPF mode; the global switch, the resolver order, and the rule that DNS only affects `RouteTarget` are unchanged.
- Rule:

```json
{
  "protocol": ["dns"],
  "destination": "dns-out"
}
```

#### `fakedns`

- Purpose: match connections whose fake destination IP can be found in FakeDNS and for which no payload detector matched.
- When the fake IP hits and the payload is also identified, the protocol value is the payload protocol (such as `tls`) and the domain comes from the FakeDNS record; in that case `protocol: ["fakedns"]` does not match.
- Requires the global `sniffer` to select `fakedns` (selected by default) and [FakeDNS](/en/config/fakedns.md) to be configured. `fakedns+others` is only a compatibility spelling for the inbound `destOverride` (equivalent to `fakedns`) and never appears as a protocol value.
- Rule:

```json
{
  "protocol": ["fakedns"],
  "destination": "fakedns-out"
}
```

#### `socks4` / `socks5`

- Purpose: match SOCKS handshake traffic
- Rule:

```json
{
  "protocol": ["socks4", "socks5"],
  "destination": "socks-out"
}
```

#### `ssh`

- Purpose: match SSH traffic
- Rule:

```json
{
  "protocol": ["ssh"],
  "destination": "ssh-out"
}
```

#### `mtproto`

- Purpose: match MTProto
- Rule:

```json
{
  "protocol": ["mtproto"],
  "destination": "mtproto-out"
}
```

#### `rdp`

- Purpose: match RDP
- Rule:

```json
{
  "protocol": ["rdp"],
  "destination": "rdp-out"
}
```

#### `mqtt`

- Purpose: match MQTT
- Rule:

```json
{
  "protocol": ["mqtt"],
  "destination": "mqtt-out"
}
```

#### `postgres` / `postgres+ssl` / `postgres+gssenc` / `postgres+cancel`

- Purpose: match the Postgres family
- Rule (match all):

```json
{
  "protocol": ["postgres"],
  "destination": "pg-out"
}
```

- Rule (SSL only):

```json
{
  "protocol": ["postgres+ssl"],
  "destination": "pg-ssl-out"
}
```

#### `redis`

- Purpose: match plaintext Redis RESP client requests
- Detection limits: the first request must be a RESP Array, and the first Bulk String command must be a common Redis command; port 6379 is not used for the decision.
- Rule:

```json
{
  "network": "tcp",
  "protocol": ["redis"],
  "destination": "redis-out"
}
```

#### `mmtls`

- Purpose: match WeChat MMTLS TCP Longlink records
- Detection limits: only record-layer features and structure are checked, business content is not decrypted; Shortlink wrapped in HTTP bodies is not recognized in this branch.
- Rule:

```json
{
  "network": "tcp",
  "protocol": ["mmtls"],
  "destination": "mmtls-out"
}
```

#### `libp2p`

- Purpose: match TCP multistream, QUIC ALPN `libp2p`, or libp2p WebRTC STUN.
- Rule:

```json
{
  "protocol": ["libp2p"],
  "destination": "libp2p-out"
}
```

#### `bittorrent`

- Purpose: match the BitTorrent plaintext TCP handshake, uTP and UDP Mainline DHT (BEP 5).
- DHT queries are strictly validated for the transaction ID, message type, 20-byte node ID, and the
  `target` / `info_hash` / `token` / `port` fields each method requires; the mere presence of the string `get_peers` does not match.
- Rule:

```json
{
  "protocol": ["bittorrent"],
  "destination": "bt-out"
}
```

#### `stun` / `turn`

- Purpose: match STUN/TURN
- Rule:

```json
{
  "protocol": ["stun", "turn"],
  "destination": "stun-turn-out"
}
```

#### `zerotier`

- Purpose: match ZeroTier
- Rule:

```json
{
  "protocol": ["zerotier"],
  "destination": "zerotier-out"
}
```

#### `wireguard`

- Purpose: match WireGuard
- Rule:

```json
{
  "protocol": ["wireguard"],
  "destination": "wireguard-out"
}
```

#### `ntp`

- Purpose: match NTP
- Rule:

```json
{
  "protocol": ["ntp"],
  "destination": "ntp-out"
}
```

#### `ikev2`

- Purpose: match IKEv2
- Rule:

```json
{
  "protocol": ["ikev2"],
  "destination": "ikev2-out"
}
```

#### `dtls`

- Purpose: match DTLS
- Rule:

```json
{
  "protocol": ["dtls"],
  "destination": "dtls-out"
}
```

### 7.3 attrs Templates (Common TLS-Related)

#### JA4 Tag Matching

Matching rules for `routing.rules.attrs.ja4`:

1. The value is a standard JA4 fingerprint: exact fingerprint match.  
2. The value is not a fingerprint: matched as a `ja4.db` tag (matches if any fingerprint under that tag matches).  
3. Tag matching is case-insensitive (tags are normalized to lowercase internally).

Write the tag itself. The old forms `ja4:xxx` / `ext-ja4:xxx` are no longer parsed; the whole string is looked up as a tag name.

```json
{
  "attrs": {
    "ja4": "threat:malware"
  },
  "destination": "block"
}
```

Or match a more specific tag:

```json
{
  "attrs": {
    "ja4": "ua:family:chromium-597"
  },
  "destination": "proxy"
}
```

#### TLS Version + SNI Presence

```json
{
  "attrs": {
    "tls_version": "^1\\.3$",
    "tls_sni": "^1$"
  },
  "destination": "direct"
}
```

## 8. Troubleshooting (Most Common)

1. DNS has no effect: make sure the global `protocols` includes `dns` and it is not removed by `excludeProtocols`.
2. JA4 has no effect: make sure the global `attributes` does not exclude `ja4` and the TLS/QUIC detectors are enabled; tag matching also requires `ja4.db` in the asset directory.
   Also make sure the old forms `ja4:xxx` / `ext-ja4:xxx` are not used (the whole old-form string is looked up as a tag name; write the tag directly, such as `threat:malware`).  
3. Low hit rate: first check whether traffic is going through the wrong network branch (TCP/UDP), then check whether the first packet is too short and sniffing times out.  
