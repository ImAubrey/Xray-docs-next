# Dynamic Rules (dynamicRules)

`dynamicRules` is a top-level module next to `routing` and `firewall`. When a connection matches a **trigger**, it "inserts" a routing rule or a firewall rule. The inserted rule can refer to values of the triggering connection, such as "this connection's source IP" or "the /24 that this connection's destination IP is in", so it only applies to later connections with the same values. `keepTime` decides how long the rule stays: a fixed time, or as long as the connection that triggered it.

Typical uses:

- once a source shows BitTorrent traffic, send all of its TCP/UDP connections to a slow exit for the next 10 minutes;
- once a source connects to a game server, limit or pin its connections to the same /24, until 30 seconds after the game connection closes;
- while a source keeps a certain connection open, stop it from reaching other ports.

::: tip In one sentence
Each `dynamicRules` entry is compiled once, at load time, into an ordinary routing or firewall rule that sits at a fixed place (`position`) in the rule list. A trigger never adds or removes rules; it only records an **instance** bound to concrete values. When a later connection reaches that place in the list, the rule is **executed** if an instance has the same values as the connection, and **skipped** otherwise.
:::

## How it differs from the firewall `trigger.dynamicRule` {:#vs-firewall-trigger}

The firewall [connection trigger](/en/config/firewall.md#connectiontrigger) can also enable a routing rule for a while (`trigger.dynamicRule`). The two are independent; `trigger.dynamicRule` keeps its syntax and behaviour.

| | Firewall `trigger.dynamicRule` | `dynamicRules` |
| --- | --- | --- |
| When it fires | The rule's connection count (active, or new within a window) stays above a threshold | Any single connection that matches `trigger`; nothing is counted |
| What it inserts | One routing rule | One routing rule, or one firewall rule (`mark` / `allow` / `block` / `limit` / `speed`) |
| Rule content | Fully fixed | Can refer to values of the triggering connection; each distinct value is its own instance |
| Scope | Only `key: "ruleWide"`, one global rule | Per bound value: per source, per subnet, … |
| Duration | `blockSeconds` / `blockMinutes` | A fixed time (pushed back by each new trigger), or as long as the triggering connection (optionally plus a delay) |
| Position | Always ahead of all routing rules | Chosen with `position`: first, last, before or after a static rule |
| Existing connections when it takes effect | Closes existing packet connections that match the rule | Closes no existing connection |
| Reloads | Cleared when the firewall is reloaded | Kept across routing and firewall reloads; cleared only when the `dynamicRules` section itself changes |

## How it works {:#how-it-works}

1. **Load.** Each entry becomes a **rule family**. While the JSON is parsed, the fields of `rule` that hold a shortcut (`current…`) are taken out and recorded as "bindings". What is left is an ordinary routing or firewall rule. It is compiled once by the existing parser and compiler and placed into the router's or the firewall's rule list at `position`. The rule carries one extra matcher, which looks up the instance table.
2. **Trigger.** For every connection, after routing has chosen an outbound and before the firewall decides, the dispatcher hands the connection to `dynamicRules`. It checks each family's `trigger` in config order. On a match it reads the bound values from the connection (for example its source IP), transforms them (prefix, lower case, registrable domain) into an instance key, and creates the instance or refreshes the existing one.
3. **Apply.** Later, when the router or the firewall reaches this rule in its list, it first checks the fixed conditions of the rule. If they hold, it reads the value of the **corresponding field** from the current connection, builds the key the same way, and looks it up. Found: the rule runs (selects the outbound, blocks, limits, …). Not found: the rule counts as not matched and evaluation continues with the next rule.
4. **Expire.** When an instance expires, or the last connection holding it closes, the instance is deleted and the rule is skipped again. The family itself stays in the list.

### What the triggering connection itself experiences {:#triggering-flow}

The trigger check runs after route selection and before the firewall, so:

- `target: "firewall"`: the firewall decides on this connection right afterwards, so the inserted firewall rule **also applies to the triggering connection**. For example, the triggering connection itself is limited or blocked.
- `target: "routing"`: the triggering connection already has its route; the inserted routing rule applies **from the next connection on**.
- Neither target closes existing connections; established connections keep their outbound and firewall result.
- The trigger check runs before the firewall decision, so a connection that the firewall then blocks still triggers.

## DynamicRulesObject

`DynamicRulesObject` corresponds to the `dynamicRules` item in the configuration file.

```json
{
  "dynamicRules": {
    "rules": [
      {
        "ruleTag": "bt-source-quarantine",
        "enable": true,
        "trigger": { "protocol": ["bittorrent"], "inboundTag": ["tproxy-in"] },
        "target": "routing",
        "action": "insertRule",
        "rule": { "source": ["current-source-ip"], "network": "tcp,udp", "outboundTag": "slow-exit" },
        "keepTime": "10m",
        "maxInstances": 1024
      },
      {
        "ruleTag": "game-pin",
        "trigger": { "domain": ["domain:example-game.com"], "network": "tcp" },
        "target": "firewall",
        "rule": {
          "source": ["current-source-ip"],
          "ip": ["current-ip/24"],
          "action": "speed",
          "speed": { "key": "srcIp", "downloadBps": 1048576 }
        },
        "keepTime": "follow-flow+30s"
      }
    ]
  }
}
```

> `rules`: \[[RuleObject](#ruleobject)\]

The list of rule families. Triggers are checked in this order; families placed at the same position are also ordered this way.

`dynamicRules` can also be written as a bare array: `"dynamicRules": [ ... ]`.

- Without a `dynamicRules` key the core still installs an empty runtime, so families can be added later by hot reload (target `dynamicRules`) without a restart. With no families, each connection costs one extra function call and one atomic load (about 2 ns), plus one idle background goroutine.
- When several configuration files set `dynamicRules`, the one loaded last replaces the earlier ones as a whole (as for `firewall`).
- YAML / TOML configurations use the same field names.

## RuleObject {:#ruleobject}

```json
{
  "ruleTag": "bt-source-quarantine",
  "enable": true,
  "trigger": { "protocol": ["bittorrent"], "inboundTag": ["tproxy-in"] },
  "target": "routing",
  "action": "insertRule",
  "rule": { "source": ["current-source-ip"], "network": "tcp,udp", "outboundTag": "slow-exit" },
  "keepTime": "10m",
  "maxInstances": 1024,
  "position": "first"
}
```

> `ruleTag`: string

Required. The family's name, unique across all of `dynamicRules`. Logs, Metrics and the dashboard use it to refer to the family. It must not have leading or trailing spaces and must not start with `!` or `+` (for `+` mark semantics, put the tag in `rule.ruleTag`).

> `enable`: true | false

Optional. Only `"enable": false` drops the entry at load time; a dropped entry is not checked further (as in the firewall).

> `trigger`: object

Required. The trigger condition, written like the match fields of [`routing.rules`](/en/config/routing.md#ruleobject), flat, without a wrapper. Usable fields include `domain` / `domains`, `ip`, `port`, `network`, `ttl` / `hopLimit`, `tcp-first-length`, `source` / `sourceIP`, `sourcePort`, `user`, `vlessRoute`, `inboundTag`, `protocol` (including `alpn:…` and `unknown`), `alpn`, `attrs`, `localIP`, `localPort`, `process` and `requireRuleTag`.

- It must not be empty: an empty condition would match every connection, so loading fails.
- It must not set `outboundTag`, `balancerTag`, `destination`, `ruleTag`, `"reLookup": true` or a `vlessRoute` quick-target array. The trigger only selects connections.
- It must not use `flow:*` protocols (negated ones included). Those labels are produced by the firewall's flow detectors while data is forwarded and do not exist yet when the trigger is checked.
- It must not use shortcuts (`current…`); they only mean something inside `rule`.
- `requireRuleTag` sees the rule marks written during routing: the trigger runs after routing, on the same context that is about to go to the firewall. Marks written by firewall rules do not exist yet.
- `ttl` / `hopLimit` turn on inbound TTL capture, as for routing rules; see [Packet TTL](/en/config/packetttl.md).
- An `ip` condition is exactly the firewall's `ip` condition and reads the destination IPs of the same context. With routing `domainStrategy` set to `IPOnDemand` this step can resolve the domain (the result is cached in the context and reused by the firewall right after). To trigger on domains only, use a `domain` condition, which never resolves.

> `target`: "routing" | "firewall"

Which module receives the inserted rule; case-insensitive. It can be omitted, and is then inferred from `rule`:

- `rule` has `outboundTag`, `balancerTag` or `destination`: `routing`;
- `rule` has `action`, `limit`, `speed` or `trigger`: `firewall`;
- both kinds, neither, or a contradiction with an explicit `target`: loading fails.

> `action`: "insertRule"

Insert the rule. This is currently the only value and the default. `insert` is an alias; the value is case-insensitive and `-` / `_` may be left out. Any other value is an error, so that an older core never mistakes a future action for an insert.

> `rule`: object

The template of the inserted rule.

With `target: "routing"`, write it as a [routing rule](/en/config/routing.md#ruleobject):

- it must name a target with `outboundTag`, `balancerTag` or `destination`, and may point to a balancer. A `vlessRoute` quick-target array alone is not enough;
- match fields, `requireRuleTag` and `+` mark chains, balancers, the DNS second pass (`IPIfNonMatch`) and the `ruleTag` reported for connections all behave as for a static routing rule at the same position.

With `target: "firewall"`, write it as a [firewall rule](/en/config/firewall.md#ruleobject):

- `action` can be `mark`, `allow`, `block`, `limit` or `speed` (including the firewall's existing aliases), with the usual `limit` / `speed` objects. The `trigger` action is not supported. Without `action` the rule is a `mark`.
- A `limit` / `speed` `key` of `srcPrefix` needs explicit CIDR entries in `source`, and `dstPrefix` needs them in `ip`. When that field holds an IP shortcut, the shortcut has been taken out of the template, so the prefix key fails. Use `srcIp` / `dstIp` to group by source or destination.

For both kinds:

- `ruleTag` can be omitted and then defaults to the outer `ruleTag`. You can also set your own, including a `+` mark tag, with the same meaning as on a static rule.
- `enable` is not allowed here; use the outer `enable`.
- The template may contain no shortcut at all. The family then has a single global instance and works as a switch: any connection that matches `trigger` turns it on, and it turns off when it expires.
- The template may consist only of shortcuts plus a target (or action), for example `{"source": ["current-source-ip"], "action": "speed", "speed": {…}}`.

> `keepTime`: string

Required. How long an instance stays. See [keepTime](#keeptime) below.

> `maxInstances`: number

Optional, 1 to 65536, default 1024. The most instances this family keeps at once. At the cap, new activations are dropped while existing instances still refresh; Metrics shows the family with `degraded: true` and a growing `dropped` count.

> `position`: string | object

Optional, default `"first"`. Where the family sits in the target module's rule list. See [position](#position) below.

## Shortcuts (current…) {:#shortcuts}

A shortcut is a special string written where a value of a `rule` match field goes. It means "this value of the triggering connection".

### Writing rules

- A field that holds a shortcut must hold only that value. `source` and `sourceIP` count as one field, as do `domain` and `domains`.
- At most one shortcut per field; different fields may each have one.
- Case-insensitive, and `_` equals `-`: `CURRENT_SOURCE_IP` is the same as `current-source-ip`.
- In the fields that accept shortcuts, any value shaped like `current`, or `current-` followed by letters and dashes (optionally with a `/…` suffix), is parsed as a shortcut; a misspelled one is an error, never a literal value. To match such a literal domain, add a `full:`, `domain:` or `keyword:` prefix.
- `protocol`, `alpn`, `process` and `requireRuleTag` do not accept shortcuts.

### Shortcut table

| Shortcut | Value of the triggering connection | Allowed in |
| --- | --- | --- |
| `current-ip` (aliases `current-dst-ip`, `current-destination-ip`) | Destination IP | `ip`, `source` / `sourceIP`, `localIP` |
| `current-source-ip` (aliases `current-src-ip`, `current-source`) | Source IP | same |
| `current-local-ip` | Local (inbound) IP | same |
| `current-port` (aliases `current-dst-port`, `current-destination-port`) | Destination port | `port`, `sourcePort`, `localPort` |
| `current-source-port` (alias `current-src-port`) | Source port | same |
| `current-local-port` | Local port | same |
| `current-domain` | Destination domain, exact match (lower-cased, trailing dot removed) | `domain` / `domains` |
| `current-root-domain` | Registrable domain of the destination (eTLD+1, same as firewall `domainType: "root"`) | `domain` / `domains` |
| `current-user` | User (email) | `user` |
| `current-inbound-tag` (alias `current-inbound`) | Inbound tag | `inboundTag` |
| `current-network` | Network (`tcp`, `udp`, …) | `network` |

The field-relative form `current` means "the triggering connection's value of **this field**":

| Field | `current` equals |
| --- | --- |
| `ip` | `current-ip` |
| `source` / `sourceIP` | `current-source-ip` |
| `localIP` | `current-local-ip` |
| `port` | `current-port` |
| `sourcePort` | `current-source-port` |
| `localPort` | `current-local-port` |
| `domain` / `domains` | `current-domain` |
| `user` | `current-user` |
| `inboundTag` | `current-inbound-tag` |
| `network` | `current-network` |

A kind mismatch is a load error, for example `current-ip` in `port` or `current-user` in `domain`.

### Where values come from and what they are compared with

Every shortcut has two sides:

- **On activation**, the value the shortcut **names** is read from the triggering connection. `current-ip` reads the destination IP wherever it is written.
- **On matching**, the value of the **field the shortcut sits in** is read from the later connection (in `source` that is the source IP), transformed the same way, and compared with the instance.

So `"ip": ["current-ip"]` means "the destination IP equals the triggering connection's destination IP", while `"source": ["current-ip"]` is a cross-field binding: "the source IP equals the triggering connection's **destination** IP", for example a peer connecting back.

Details (the same facts that the firewall's `limit` / `speed` grouping keys use):

- **Destination IP**: the connection's recorded destination; if sniffing rewrote the destination to a domain, the original destination IP from before the rewrite. A connection that the client requested by domain name (for example a SOCKS/HTTP proxy request with a domain) has no destination IP, and does not activate shortcuts that need one, even if the domain is resolved later.
- **Destination domain**: the route target (a domain from sniffing with `routeOnly` or from `domainRecover`), then the connection's target, then the original target, whichever is a domain first.
- **Source IP**: the first source IP recorded by the inbound. IPv4-mapped IPv6 addresses (`::ffff:a.b.c.d`) are treated as IPv4.
- On matching, the `ip` field reads the destination IPs exactly as a static `ip` condition at the same position does, trying each (at most 8): with routing `domainStrategy` `IPOnDemand`, and in the `IPIfNonMatch` second pass, the router resolves the connection's domain and compares the result, as it would for a static `ip` rule there (at most once per connection, shared with the other rules); otherwise only IPs already known count. `source` and `localIP` also try at most 8.
- **Domain length**: a domain longer than 253 bytes (the DNS limit) counts as no value, so it neither activates nor matches. Sniffed Host and SNI values can be very long; this keeps one instance key from taking much memory.

When the triggering connection lacks a value that a shortcut needs (no domain, no destination IP, no user, …), the family activates nothing for that connection and writes only a debug log line. **Activation never starts a DNS lookup for a shortcut.**

### IP prefixes

IP shortcuts (including `current` in an IP field) can carry a prefix length, so that addresses in the same network share one instance:

| Written | IPv4 | IPv6 |
| --- | --- | --- |
| `current-ip` (no suffix) | /32, single address | /128, single address |
| `current-ip/24` | /24 | /64 (default) |
| `current-ip/24/56` | /24 | /56 |
| `current-source-ip/48` (single number above 32) | /32, single address | /48 |
| `current/16` (in `ip`, `source` or `localIP`) | /16 | /64 |

- A single `/N`: N ≤ 32 is the IPv4 prefix and IPv6 uses /64; 32 < N ≤ 128 can only be an IPv6 prefix and IPv4 stays a single address.
- `/N/M`: IPv4 uses /N (N ≤ 32), IPv6 uses /M (M ≤ 128).
- Prefixes are only valid on IP shortcuts; a prefix on a port, domain or other shortcut is an error.

### Shortcut examples {:#shortcut-examples}

These are `rule` template fragments:

```jsonc
// current-ip written directly in ip: later connections to the same destination IP
{ "ip": ["current-ip"], "outboundTag": "proxy" }

// the destination's /24 (/64 for IPv6), from any source
{ "ip": ["current-ip/24"], "outboundTag": "slow-exit" }

// two fields, one binding each: the same source to the same /24
{ "source": ["current-source-ip"], "ip": ["current-ip/24"],
  "action": "speed", "speed": { "key": "srcIp", "downloadBps": 1048576 } }

// cross-field: the source IP equals the triggering connection's destination IP
{ "source": ["current-ip"], "outboundTag": "direct" }

// every subdomain of the same registrable domain, for the same user only
{ "domain": ["current-root-domain"], "user": ["current"], "outboundTag": "proxy" }

// a shortcut mixed with fixed conditions: block only port 443 from the same source
{ "source": ["current-source-ip"], "port": "443", "action": "block" }
```

## keepTime {:#keeptime}

| Written | Meaning |
| --- | --- |
| `"10m"` | Timed: the instance stays this long after the last trigger. |
| `"follow-flow"` | Follow the connection: the instance stays while at least one connection that triggered it is open, and is deleted as soon as the last one closes. |
| `"follow-flow+30s"` | Follow the connection plus a delay: the instance stays another 30 seconds after the last triggering connection closes. |

Durations use the same format as the firewall's `sustain`: a positive integer plus a lower-case unit `ms`, `s`, `m`, `h` or `d`, for example `500ms`, `30s`, `10m`, `2h`, `1d`. Compound values such as `1m30s` and zero are not accepted. `follow-flow` can also be written `followFlow` or `flow`, case-insensitive. Only the follow-the-connection form takes `+duration`; `follow-flow+0s` is an error, write `follow-flow` instead.

### Timed, pushed back by each new trigger

When an instance is created, its deadline is "now + duration". When the same key triggers again, the deadline moves to "the new now + duration"; it only ever moves later. At the deadline the instance stops matching at once: matching checks the deadline itself, so an instance never applies longer even if background cleanup has not reached it yet. Background cleanup then removes it.

The dispatcher may check one connection more than once. When the same connection (as identified by connection tracking) triggers again right away, only the deadline moves; `activations` is not counted again.

### Following connections, with several holders

A follow-the-connection instance remembers which connections triggered it; these are its holders.

- When several connections trigger the same key, all of them hold the instance, and it stays until the last holder closes. `flows` in Metrics is the number of holders.
- A connection that triggers again is registered only once.
- Holders are identified through connection tracking (conntrack). A connection that conntrack does not track cannot hold an instance and does not activate follow-the-connection families (a debug log line is written).
- When a holder closes, conntrack's end event reaches the runtime; the work done depends only on how many instances that connection holds. A connection that has already ended at the moment it is registered is noticed and released at once.

### Delay and revival

With `follow-flow+delay`, the instance enters a delay period with a deadline when its last holder closes, and keeps applying during it. If a connection triggers the same key within the delay, the instance is **revived**: the deadline is cancelled, holders keep it alive again, and the old deadline has no effect when it passes.

## position {:#position}

| Written | Place |
| --- | --- |
| `"first"` (default) | Ahead of all static rules |
| `"last"` | After all static rules |
| `"before:<ruleTag>"` or `{ "before": "<ruleTag>" }` | Right before that static rule |
| `"after:<ruleTag>"` or `{ "after": "<ruleTag>" }` | Right after that static rule |

The anchor is the `ruleTag` of a **static rule** in the **target module**: in `routing.rules` for `target: "routing"`, in `firewall.rules` for `target: "firewall"`. A leading `+` on static rule tags is ignored when comparing, so to anchor on `+mark-cn` write `before:mark-cn`. `before` and `after` cannot both be set. `first`, `last`, `before` and `after` are case-insensitive.

### The position is fixed when the rule list is built

The router and the firewall splice families into their places when they build their rule lists (at start, on reload, and when families are installed or removed). The result is one merged order, and the router's candidate index by `inboundTag` + `network` is built from that order. Lookups only walk this prepared list; positions are never recomputed per connection. Triggers and expiry change only the instance table, never the rule list.

At its place a family behaves exactly like a static rule:

- static rules ahead of it that already matched win (a routing rule chose a target, or the firewall ran a final action such as `allow`, `block` or an exceeded `limit`);
- it sees the `ruleTag` and `+` marks written by earlier rules, and the marks it writes are visible to later rules;
- when the family runs a final firewall action, evaluation ends there.

Also:

- In routing, rules enabled by the firewall `trigger.dynamicRule` still come first; `first` families come after them and before all static rules.
- When several static rules share the anchor tag, `before` goes ahead of the first one and `after` goes behind the last one.
- Several families at the same position keep their order in `dynamicRules`.

### Example {:#position-example}

```json
{
  "routing": {
    "rules": [
      { "ruleTag": "lan", "inboundTag": ["lan-in"], "outboundTag": "direct" },
      { "ruleTag": "default", "network": "tcp,udp", "outboundTag": "direct" }
    ]
  },
  "dynamicRules": [
    {
      "ruleTag": "quarantine",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "rule": { "source": ["current-source-ip"], "outboundTag": "slow-exit" },
      "keepTime": "10m",
      "position": { "before": "default" }
    }
  ]
}
```

After loading, routing evaluates in this order:

```text
1. lan          static rule
2. quarantine   family: runs (to slow-exit) if the current source has an instance, otherwise skipped
3. default      static rule
```

The same connections before and after source S triggers:

| Connection | Before the trigger | After S triggers |
| --- | --- | --- |
| From S via `lan-in` | `lan` matches, goes `direct` | Unchanged: `lan` comes first and matches first |
| From S via another inbound | `quarantine` has no instance and is skipped; `default` matches, goes `direct` | `quarantine` finds S's instance, runs, goes to `slow-exit` |
| From another source | `quarantine` is skipped; goes `direct` | Unchanged: there is no instance for that source |

The rule list is identical in both cases; only whether the instance table holds S has changed. `ruleOrder` in `GET /rules` shows this order (see [Observing the runtime](#observability)).

### When the anchor is missing {:#missing-anchor}

- When the whole configuration is loaded, an anchor that is not among the target module's static rules is a load error.
- When only `dynamicRules` is hot-reloaded, anchors are checked against the **running** router or firewall. A missing anchor fails that reload, and the existing families and instances stay as they were.
- Before any hot reload the whole configuration is validated as in the first point. So if the file's `dynamicRules` still names an anchor that the same file no longer has, a reload of any target is refused; change both places together.
- If a routing or firewall reload uses a configuration without a `dynamicRules` section (for example a request body that only carries `routing`) and the new rules lack the anchor, the family is **detached**: it stays installed but never matches, keeps its instances, and an error is logged. Metrics shows `detached: true` with a reason such as `anchor routing rule default not found`. When a later reload brings the anchor back, it re-attaches by itself.
- A routing family whose balancer is removed by a routing reload is detached the same way, and re-attaches when the balancer returns.

## Limits and cost {:#limits}

| Item | Cap | When reached |
| --- | --- | --- |
| Instances per family | `maxInstances`, default 1024, at most 65536 | New activations are dropped, existing instances still refresh; the family is `degraded` and `dropped` grows |
| Follow-the-connection instances held by one connection | 64 | Extra holdings of that connection are refused and counted in the family's `dropped`, without marking the family `degraded` |
| All follow-the-connection holdings | 524288 (2^19, about 50 MiB), shared out evenly between the follow-the-connection families | A family that used up its share refuses new holdings and becomes `degraded` (the reason names its share); other families are not affected |
| IPs tried in one match | 8 per multi-valued field, 32 lookups in total | The rest are not tried |
| Bound domain | 253 bytes | Longer domains neither activate nor match |
| Instances listed in one Metrics response | 500 | The rest are counted in `dynamicRulesTruncated`; the family's `instances` stays the exact total |

`degraded` means the family is refusing new activations **right now** because of a cap; it returns to `false` once the count is below the cap again. `dropped` counts refused activations since the family was loaded.

Cost: the table below comes from `go-main/app/dynamicrules/runtime_bench_test.go` on one core (`-cpu 1`) of an AMD Ryzen 7 7840HS. No case allocates memory except the last one.

| Case | Time per operation |
| --- | --- |
| Per-connection check with no families | about 1.6 ns |
| One family, trigger does not match | about 8 ns |
| Trigger that refreshes an existing instance | about 110 ns |
| Router or firewall reaches a family without instances | about 1.7 ns |
| 10,000 instances, found | about 91 ns |
| 10,000 instances, not found | about 77 ns |
| 10,000 instances, connection with 4 destination IPs, none found | about 265 ns |
| Root-domain binding, 10,000 instances, not found | about 190 ns |
| Root-domain binding, 10,000 instances, found (one 48 B allocation) | about 255 ns |

Instances are looked up in a hash table, so lookup time does not depend on how many instances exist. A root-domain binding does not work out the connection domain's eTLD+1 first (the public suffix library allocates memory each time); it looks up the suffixes made of the domain's last 2 to 5 labels one by one and checks a found one against the public suffix list. Domains with more than 5 labels have their eTLD+1 worked out directly.

## Safety notes {:#safety}

- **Key values come from connections and may be attacker-controlled** (for example many forged source addresses). All memory that grows with those values is capped (see the table above); at a cap new activations are dropped instead of growing, and Metrics shows it. Set a suitable `maxInstances` on families bound to sources.
- **Activation does no DNS lookups.** Shortcut values only read what the triggering connection already knows. On matching, a family bound on the `ip` field behaves like a static `ip` rule at the same position and may resolve the connection's domain under `IPOnDemand` and in the `IPIfNonMatch` second pass; an `ip` condition in `trigger` is the firewall's `ip` condition and can resolve under `IPOnDemand` too (see [trigger](#ruleobject)).
- **Existing connections are not closed.** An instance only affects new route selections and new firewall decisions. A firewall hot reload re-checks active connections against the new rule order (see [Firewall](/en/config/firewall.md)); in that check families can only keep a connection open, never close it: a connection is closed only when the static rules themselves block it, and a family `allow` instance ahead of a static block still keeps the connections it matches.
- **A follow-the-connection block must not block its own triggering connection.** Firewall targets apply to the triggering connection itself: if a `follow-flow` `block` template also matches the triggering connection, that connection is blocked and closed at once, the instance disappears with it, and the rule does almost nothing. Keep the template off the triggering connection (example 3 below only blocks port 443), or use a timed `keepTime`.
- **Position decides whether a rule takes effect.** Static rules ahead of a family that already matched win. The firewall applies only the first matching `speed` rule in rule order, so a limiting family must come before any static `speed` rule that could match the same connection (the default `first` does that).
- **`hits` counts matches, not connections.** The firewall evaluates one connection more than once (admission, speed), routing may run a DNS second pass, and a firewall hot reload counts again when it re-checks active connections, so one connection is usually counted more than once. It shows how active the rule is, not a number of connections.
- **Firewall buckets.** The token buckets and counters that a family's `speed` / `limit` keeps per `key` are reclaimed by idle cleanup like those of static rules and have no separate cap; only traffic that hits an instance creates them.
- Each instance takes a few hundred bytes; at the default cap of 1024 instances that is under 1 MiB.

## Hot reload {:#hot-reload}

- The Metrics `POST /core/hotreload` target `dynamicRules` (also accepted as `dynamicrules`) replaces just this section. `all` includes it, after `routing` and `firewall`, because anchors are looked up in the new static rules. gRPC `HotReload` accepts the same target.
- Unchanged section: nothing happens and instances are kept. This is the common case in an `all` reload.
- Changed section: the new families are installed first, then the old ones are removed, and **all instances are dropped**, even if only one family changed. If a new family cannot be installed (missing anchor, rejected template), the whole reload fails and the existing families and instances stay as they were.
- Section removed: all families are removed.
- Routing and firewall hot reloads keep families and instances, and recompute positions against the new static rules; anchor changes are handled as in [When the anchor is missing](#missing-anchor).
- A core started without `dynamicRules` can get families by hot reload; in an `all` reload a family may anchor on a routing rule that the same reload adds.
- Rollback: when a later part of a multi-part reload such as `all` fails, the other parts (including `routing` and `firewall`) are rolled back first and `dynamicRules` goes back to its old configuration last, so the old families find their old anchors even when the same reload changed them. Dropped instances do not come back; `/core/restart/status` then reports `rollbackOk: false` with the number of instances lost.
- Reading and writing the configuration: `GET /config/dynamicRules` reads, `POST /config/dynamicRules` writes. Writes accept `{"dynamicRules": {"rules": [...]}}`, `{"dynamicRules": [...]}` or a plain `{"rules": [...]}`, check only the shape, and take effect by hot reload, which validates the content in full. Reads always return the object form `{"rules": [...]}`.

## Observing the runtime {:#observability}

### Metrics endpoints

[Metrics](/en/config/metrics.md#routing-and-rules) `GET /rules/runtime` (meant for polling) and `GET /rules` both include:

- `dynamicRuleFamilies`: one entry per family, in config order;
- `dynamicRules`: the live instances, after the firewall trigger entries;
- `dynamicRulesTruncated`: how many instances were left out because of the 500-entry cap.

`GET /rules` also has `ruleOrder`: the order in which routing actually evaluates (only present when a family is spliced in).

Fields of `dynamicRuleFamilies`:

| Field | Meaning |
| --- | --- |
| `ruleTag`, `target` | Family name; `routing` or `firewall` |
| `keepTime` | Canonical form, such as `10m`, `follow-flow`, `follow-flow+30s` |
| `position` | `first`, `last`, `before <ruleTag>`, `after <ruleTag>` |
| `detached`, `detachedReason` | Whether the family is detached (never matches) and why: missing anchor, missing balancer, target module without support, … |
| `instances`, `maxInstances` | Current instance count and cap |
| `degraded`, `degradedReason`, `dropped` | See [Limits and cost](#limits) |
| `outboundTag` / `balancerTag`, or `action` | Target of a routing template, or action of a firewall template |
| `trigger`, `rule` | The compiled trigger and template (proto JSON, with shortcut fields taken out) |

Fields of family instances in `dynamicRules` (firewall trigger entries keep their existing fields):

| Field | Meaning |
| --- | --- |
| `id` | `dynamicRules:<ruleTag>:<field>=<value>…`, unique |
| `source` | Always `"dynamicRules"`; tells these entries apart from firewall trigger entries |
| `ruleTag` | The family |
| `target` | `routing` or `firewall` |
| `targetTag`, `outboundTag`, `balancerTag` | Target of a routing template |
| `action` | Action of a firewall template |
| `bindings` | Field to bound value, such as `{"source": "192.0.2.7", "ip": "198.51.100.0/24"}` |
| `keepTime` | Canonical form |
| `activatedAt` | When the instance was created |
| `expiresAt`, `remainingMs` | Deadline and milliseconds left; a follow-the-connection instance that still has holders has no `expiresAt` and `remainingMs` 0 |
| `flows` | Number of holders; 0 for timed instances |
| `activations` | Number of triggers (creations and refreshes) |
| `hits` | Matches of the inserted rule; see [Safety notes](#safety) |

Below is part of a `GET /rules/runtime` response from a local run, with addresses replaced by documentation addresses and only the first `dynamicRuleFamilies` entry kept. The first instance belongs to a timed routing family, the second to a firewall family still held by one connection:

```json
{
  "dynamicRules": [
    {
      "ruleTag": "quarantine",
      "targetTag": "slow-exit",
      "outboundTag": "slow-exit",
      "activatedAt": "2026-12-12T03:24:42.55731966Z",
      "expiresAt": "2026-12-12T03:34:42.55731966Z",
      "remainingMs": 598493,
      "id": "dynamicRules:quarantine:source=192.0.2.7",
      "source": "dynamicRules",
      "target": "routing",
      "bindings": { "source": "192.0.2.7" },
      "keepTime": "10m",
      "flows": 0,
      "activations": 1,
      "hits": 1
    },
    {
      "ruleTag": "pin-dst",
      "activatedAt": "2026-12-12T03:24:42.557328687Z",
      "remainingMs": 0,
      "id": "dynamicRules:pin-dst:ip=198.51.100.0/24",
      "source": "dynamicRules",
      "target": "firewall",
      "action": "speed",
      "bindings": { "ip": "198.51.100.0/24" },
      "keepTime": "follow-flow+30s",
      "flows": 1,
      "activations": 1,
      "hits": 4
    }
  ],
  "dynamicRuleFamilies": [
    {
      "ruleTag": "quarantine",
      "target": "routing",
      "keepTime": "10m",
      "position": "before default",
      "detached": false,
      "instances": 1,
      "maxInstances": 1024,
      "degraded": false,
      "outboundTag": "slow-exit",
      "trigger": { "inbound_tag": ["trigger-in"] },
      "rule": { "tag": "slow-exit", "rule_tag": "quarantine" }
    }
  ],
  "dynamicRulesTruncated": 0
}
```

`ruleOrder` in `GET /rules` (for the [position example](#position-example) above):

```json
"ruleOrder": [
  { "rule": 0, "ruleTag": "lan" },
  { "ruleTag": "quarantine", "dynamicRule": "quarantine", "instances": 1 },
  { "rule": 1, "ruleTag": "default" }
]
```

- `rule` is the static rule's index in the `rules` array; `rules` itself is unchanged and lists only static rules.
- `dynamicRule` is the family spliced in at that place, and `instances` its current instance count.
- Detached families are not listed in `ruleOrder`.
- `ruleOrder` covers routing only; for firewall families read `dynamicRuleFamilies[].position`.
- `ruleOrder` and `rules` come from two separate reads of the router; a reload that lands exactly between them can make them disagree in that one response.

### Dashboard

The **Dynamic rules** card of the dashboard (acore-dash) sits on the Firewall page (and on the combined Rules and Firewall page when the window is wide enough) and polls `GET /rules/runtime` every two seconds:

- **Configured** has one row per family: an enable toggle, `routing` / `firewall`, instance count and cap, and its target or action, `keepTime` and `position`; a `degraded` or **detached** family shows a warning with the reason.
- **Runtime** lists live instances together with firewall trigger rules. A family instance shows its bound values, target, `keepTime`, `hits`, and creation and expiry times. A follow-the-connection instance reads **Held · N flows** while held and counts down as **Linger** after its holders have closed; timed instances show the time left. When more than 500 instances exist, the header shows how many were not listed.
- The card can also add, edit and delete families. Changes are written to `/config/dynamicRules` and take effect after a hot reload.
- In the routing rule list on the Rules page and the rule list on the Firewall page, each family appears as a **dynamic** row at the place it is spliced in, with its instance count; detached families, and all families while a search is active, are not shown there.

The dashboard's display follows its own releases. For the complete fields, read the raw `/rules/runtime` output, or expand **Runtime rule JSON**.

### Logs

- When a family is detached because of a missing anchor, the router or firewall logs an error, for example `dynamic routing rule [quarantine] of dynamicRules (before default) is detached and will not match: anchor routing rule default not found`; re-attaching logs an info line.
- A family disabled because the target module lacks support logs an error.
- A trigger that lacks a value a shortcut needs, or a follow-the-connection trigger from an untracked connection, is logged at debug level only.

## Implementation and code locations {:#implementation}

**Why not one rule per instance.** Inserting one routing rule per source would turn route selection into a linear scan over many sources, growing with the number of instances. Instead, each entry has **one** rule, and its instances live in that rule's own hash table; route selection passes at most one more rule and does one table lookup.

**Families and the instance table.**

- The fixed part of a family is compiled at load time into an ordinary rule condition. Each shortcut becomes a "slot" that records its field, which value to read from the triggering connection, and its transform (as is, IP prefix, lower case, registrable domain).
- An instance key is a fixed-size struct of the slot values, with unbound fields left zero; a family without shortcuts has a single empty key. Building a key does not allocate.
- The instance table has 32 shards, each with its own read-write lock. A match takes one shard's read lock for one lookup. Each family also has an atomic count; at zero the matcher returns at once without any other work.
- Writes (create, refresh, holder changes, expiry) are serialized by one lock and take a shard's write lock only briefly, when the table actually changes.

**Lifetimes.**

- All deadlines sit in one time-ordered heap served by one background goroutine. It sleeps until the earliest deadline, wakes up and deletes what has expired; it never scans all instances.
- Matching also checks the deadline, so a late wake-up never lets an instance apply longer.
- Follow-the-connection instances have a reverse index from connection to instances; conntrack's end event only touches the instances that connection holds.
- Without follow-the-connection families, no conntrack event observer is registered.

**Installation.** Families are installed through the router's `DynamicRuleManager` as persistent rules, or through the firewall's `DynamicRuleInstaller` as "standing rules"; the matcher is the family itself. When the router and the firewall rebuild their rule lists, they splice these rules into the static order at their positions without touching instances. The firewall gives family rules negative indexes and IDs that never collide with static rules, so speed buckets and limit counters still line up after a firewall reload.

Code locations (under `go-main/`):

| Location | Contents |
| --- | --- |
| `infra/conf/dynamic_rules.go` | JSON parsing: taking out shortcut fields, inferring the target, parsing `keepTime` / `position` |
| `app/dynamicrules/config.proto` | Compiled configuration (`Rule`, `Binding`, `KeepTime`, `Position`) |
| `app/dynamicrules/validate.go` | Shortcut tables, prefix rules, configuration checks |
| `app/dynamicrules/runtime.go` | Runtime: installing and removing families, `Observe`, reloads, snapshots |
| `app/dynamicrules/family.go` | Families and instance tables, `MatchContext` |
| `app/dynamicrules/values.go` | Instance keys, value reading and transforms (consistent with the firewall's value reading) |
| `app/dynamicrules/lifetime.go` | Timed, follow-the-connection, delay and revival, the deadline heap |
| `app/dispatcher/default_dispatch_firewall.go` | Calls `Observe` for each connection right before the firewall decision |
| `app/router/dynamic.go` | Splicing persistent rules into the router, detaching and re-attaching |
| `app/firewall/standing_rules.go` | Installing families in the firewall, their positions and identities |
| `app/reload/actions.go` | The `dynamicRules` hot reload target |
| `app/metrics/rules.go` | `/rules` and `/rules/runtime` output |
| `features/dynamicrules/dynamicrules.go` | Module interface and snapshot types |
| `app/dynamicrules/e2e_test.go` | End-to-end tests for the examples below |

## Examples {:#examples}

Every example below is verified by an end-to-end test in `go-main/app/dynamicrules/e2e_test.go`: the configuration is parsed from JSON, a real core is started, and connections go through the real dispatcher, router, firewall and connection tracking. To make the effects observable, the tests use a `trigger-in` inbound and ports such as 6881 as triggers, and replace the `direct` and `slow-exit` outbounds with recording outbounds.

### 1. Quarantine a source for a while (routing, timed)

Test: `TestE2ERoutingTimedFamily` (the test shortens `keepTime` to `300ms` to observe expiry).

```json
{
  "dynamicRules": [
    {
      "ruleTag": "quarantine",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "target": "routing",
      "rule": { "source": ["current-source-ip"], "network": "tcp,udp", "outboundTag": "slow-exit" },
      "keepTime": "10m"
    }
  ]
}
```

- The triggering connection from source S to port 6881 still goes `direct`: its route was chosen before the trigger.
- Later TCP and UDP connections from S go to `slow-exit`; other sources are unaffected.
- The instance's `bindings` is `{"source": "S"}`; after expiry routing goes back to normal and the instance is cleaned up.

### 2. Reroute a destination network (`current-ip/24`)

Test: `TestE2ERoutingCurrentIPPrefix`.

```json
{
  "dynamicRules": [
    {
      "ruleTag": "dst-net",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6882" },
      "rule": { "ip": ["current-ip/24"], "outboundTag": "slow-exit" },
      "keepTime": "10m"
    }
  ]
}
```

- `target` is omitted and inferred as `routing` from `outboundTag`.
- After a triggering connection to `198.51.100.7`, connections from any source to `198.51.100.0/24` go to `slow-exit`; `198.51.101.1` is unaffected.
- After a triggering connection to IPv6 `2001:db8:1::5`, the default /64 binds `2001:db8:1::/64`.
- The two instances' `bindings` are `ip=198.51.100.0/24` and `ip=2001:db8:1::/64`.

### 3. Block while a connection is open (firewall, follow the connection, several holders)

Test: `TestE2EFirewallFollowFlowTwoHolders`.

```json
{
  "dynamicRules": [
    {
      "ruleTag": "hold-block",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6883" },
      "target": "firewall",
      "rule": { "source": ["current-source-ip"], "port": "443", "action": "block" },
      "keepTime": "follow-flow"
    }
  ]
}
```

- Once source S opens a triggering connection, new connections from S to port 443 are blocked; other sources are unaffected.
- When S opens a second triggering connection there is still one instance, with `flows` 2.
- Closing the first leaves `flows` 1 and the block stays; closing the second removes the instance and lifts the block.
- The template only blocks port 443 and never its own triggering connection (see [Safety notes](#safety)).

### 4. Limit a source, including the triggering connection (firewall, timed)

Test: `TestE2EFirewallSpeedFamily`.

```json
{
  "dynamicRules": [
    {
      "ruleTag": "speed-pin",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6884" },
      "rule": {
        "source": ["current-source-ip"],
        "action": "speed",
        "speed": { "key": "srcIp", "downloadBps": 1048576 }
      },
      "keepTime": "10m"
    }
  ]
}
```

- `target` is inferred as `firewall` from `action`.
- The triggering connection itself gets the 1 MiB/s download limit, because the firewall decides right after the trigger.
- Later connections from the same source keep their outbound but carry this limit, with the limit's rule tag `speed-pin`; other sources get no limit.

### 5. Limit a game network while the game connection is open, plus 30 seconds

Test: `TestE2EBriefExampleConfigStarts`, the configuration at the top of this page.

```json
{
  "ruleTag": "game-pin",
  "trigger": { "domain": ["domain:example-game.com"], "network": "tcp" },
  "target": "firewall",
  "rule": {
    "source": ["current-source-ip"],
    "ip": ["current-ip/24"],
    "action": "speed",
    "speed": { "key": "srcIp", "downloadBps": 1048576 }
  },
  "keepTime": "follow-flow+30s"
}
```

- A connection that the client requests by the domain `play.example-game.com` matches the trigger but has no destination IP, so it activates nothing and nothing is resolved.
- Transparent proxy case: the connection's destination is the IP `198.51.100.10` and sniffing (`routeOnly`) finds the HTTP Host `play.example-game.com`. It triggers `game-pin`, binds `ip=198.51.100.0/24` and `source=192.0.2.7`, and the triggering connection itself is limited.
- Later, `192.0.2.7` to `198.51.100.99` is limited too; `192.0.2.7` to `198.51.101.1`, or another source to `198.51.100.99`, is not.
- When the game connection closes, `flows` drops to 0 and the instance gets a 30-second deadline, during which the limit still applies. A new trigger within the delay revives the instance (verified by `TestE2EFollowFlowLingerAndRevive`).

### 6. A chosen position that survives reloads

Test: `TestE2EReloadKeepsOrDropsInstances`.

```json
{
  "routing": {
    "rules": [
      { "ruleTag": "lan", "inboundTag": ["lan-in"], "outboundTag": "direct" },
      { "ruleTag": "default", "network": "tcp,udp", "outboundTag": "direct" }
    ]
  },
  "firewall": {
    "rules": [
      { "ruleTag": "fw-static", "inboundTag": ["nobody"], "action": "block" }
    ]
  },
  "dynamicRules": [
    {
      "ruleTag": "route-fam",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "rule": { "source": ["current-source-ip"], "outboundTag": "slow-exit" },
      "keepTime": "10m",
      "position": { "before": "default" }
    },
    {
      "ruleTag": "fw-fam",
      "trigger": { "inboundTag": ["trigger-in"], "port": "6881" },
      "rule": { "source": ["current-source-ip"], "port": "443", "action": "block" },
      "keepTime": "10m",
      "position": "after:fw-static"
    }
  ]
}
```

- One triggering connection activates both families: later connections from the same source go to `slow-exit`, and those to port 443 are blocked.
- After a `routing` reload, a `firewall` reload and an `all` reload with an unchanged `dynamicRules` section, both instances are still there (same `activatedAt`) and both families are attached.
- A routing reload with a configuration that has no `dynamicRules` section and no `default` rule detaches `route-fam` and keeps its instance; reloading the rule back re-attaches it and it applies again.
- A reload of only `dynamicRules` with an anchor that does not exist fails, and the existing families and instances stay as they were.
- Changing the `dynamicRules` section (for example `keepTime` to `20m`) and reloading drops all instances; the new families can trigger again.
- Removing the `dynamicRules` section and reloading removes both families.
