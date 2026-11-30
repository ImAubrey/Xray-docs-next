# DNS

DNS is an outbound protocol that receives traditional UDP/TCP DNS queries routed into it and forwards or handles them according to rules. DoH, DoT, and DoQ do not apply to this outbound.

## OutboundConfigurationObject

This object goes in the `settings` of the DNS `OutboundObject`:

```json
{
  "protocol": "dns",
  "settings": {
    "rewriteNetwork": "udp",
    "rewriteAddress": "1.1.1.1",
    "rewritePort": 53,
    "userLevel": 0,
    "udpIdleTimeout": 5,
    "rules": [
      {
        "action": "drop",
        "qType": 65
      },
      {
        "action": "hijack",
        "qType": "1,28"
      },
      {
        "action": "direct"
      }
    ]
  },
  "tag": "dns_out"
}
```

This example drops HTTPS (65) queries without returning a DNS response, hands A/AAAA to the built-in DNS through `hijack`, and forwards every other record type normally through the final `direct` rule. Clients issuing HTTPS queries wait for their own timeout before falling back, while TXT, MX, NS, and other records are not blocked.

### rewriteNetwork / rewriteAddress / rewritePort

Rewrite the network, address, and port that DNS queries are sent to. Fields that are not configured keep the original destination. `rewriteNetwork` can be `"tcp"` or `"udp"`. The legacy fields `network`, `address`, and `port` are still accepted (when both forms are set, the legacy field wins), but new configurations should use `rewrite*`.

### userLevel

User level. Connections will use the [Local Policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level. Default 0.

### udpIdleTimeout

(Added after v2026.11.29.) The idle limit of UDP client sessions, in seconds. The default value is `5`; when omitted or set to `0`, the default is used.

Acore checks a session every half of this limit: a session that has seen neither a query nor an answer (answers from the built-in DNS count too) since the previous check is closed. A session is therefore closed between half of the limit and the full limit after the last query or answer on a client port; a session that asks once and is answered is closed when the limit is reached. A UDP DNS exchange is over once it is answered, and clients usually send each query from a new source port, so keeping these sessions for the idle time of an ordinary connection only leaves many finished sessions occupying memory. A later query from the same port opens a new session and does not affect resolution.

The limit should not be shorter than the time upstream resolution usually takes: answers that have not arrived when the session closes are dropped. It only applies to UDP-sourced sessions; TCP-sourced sessions still use the `connIdle` of the [local policy](/en/config/policy.md#levelpolicyobject) for `userLevel`.

Inbounds have their own [`udpIdleTimeout`](/en/config/inbound.md#udpidletimeout) for their client UDP sessions (when it is not set, answered sessions are kept for 120 seconds); whichever of the two limits is reached first ends the session.

### rules

Rules are matched in configuration order; when both `qType` and `domain` are present in a rule, they are ANDed. The first matching rule decides the action.

If no rule matches, the built-in fallback policy is:

- A (1) and AAAA (28): `hijack` to the built-in DNS;
- other types: `return` with RCODE `0` by default, that is, an empty response.

### RuleObject

```json
{
  "action": "drop",
  "qType": 65,
  "domain": ["domain:example.com"]
}
```

Supported `action` values (case-insensitive; any other value causes a startup error):

- `direct`: send the original query directly to the target DNS server; outbound-level `rewrite*` still applies. When the query hits the [response cache](#response-cache), it is answered from the cache;
- `hijack`: hand the query to the [built-in DNS](/en/config/dns.md). Currently only IN-class A/AAAA are supported; when `hijack` matches another type, an empty response with the `rCode` RCODE is returned and an error is logged;
- `drop`: discard without a response;
- `return`: immediately return a DNS response with the RCODE given by `rCode`.

`qType` can be an integer, a numeric string, or ranges, for example `65`, `"1,28"`, `"5-10,65"`. When omitted, all types match.

`rCode` ranges from `0..65535`; values outside the range cause a startup error. It is used by `return` (and for the empty response when `hijack` meets a type other than A/AAAA), and defaults to `0` when omitted.

`domain` uses the same syntax as routing rules and supports `domain:`, `full:`, `regexp:`, `geosite:`, and external geosite data. When omitted, all domains match.

The legacy `nonIPQuery` and `blockTypes` are converted automatically into equivalent rules (with a deprecation warning at startup), but they cannot be mixed with `rules`; migrate to the rule form. The conversion works as follows:

- types in `blockTypes`: `return` RCODE 5 (REFUSED) when `nonIPQuery` is `"reject"` (the default), otherwise `drop`;
- then A/AAAA are always `hijack`;
- all remaining types: `return` RCODE 5 for `"reject"`, `drop` for `"drop"`, and `direct` for `"skip"`.

### Response Cache

The DNS outbound has a built-in response cache (an Acore extension, not configurable):

- Upstream responses received after a `direct` forward, and A/AAAA responses generated by the built-in DNS for `hijack`, are cached by "`rewrite*` destination + domain + record type + class". The TTL is the minimum TTL among the records in the response; responses with a TTL of 0 are not cached.
- Later, when `direct` or `hijack` meets the same query, it is answered directly from the cache (with the query ID replaced and the TTL rewritten to the remaining seconds) without querying upstream; after an entry expires it is still answered with TTL 1.
- The cache is shared by all DNS outbounds in the process and isolated by `rewrite*` destination; it holds at most 4096 entries, evicting the entries that expire earliest when full.
