# Access History (accessHistory)

`accessHistory` is Acore's local access history component. It writes the source IP, domain and connection count of finished connections to a local SQLite database for the query interfaces of [Metrics](/en/config/metrics.md) and the **History** page of the dashboard ([acore-dash](/en/config/ui.md)). It works on a single machine and needs no extra daemon or collector.

The component is built into the standard release; whether it actually records anything is decided by a separate configuration file.

Access history is available since v2026.11.24. Browsing by time or group, multi-select, filtering by outbound and rule, and recording the destination address, outbound and matched rules are available since v2026.11.25.

## Standalone Configuration File

`accessHistory` **must be placed on its own in a configuration file that contains this single top-level key**, for example `access-history.json` (`access-history.yaml` for YAML deployments):

```json
{
  "accessHistory": {
    "enabled": true,
    "path": "/var/lib/acore/access-history.db",
    "retentionDays": 30
  }
}
```

Then load it together with the main configuration using `-confdir` or multiple `-c` flags:

```bash
acore run -confdir /usr/local/etc/acore
acore run -c /usr/local/etc/acore/config.json -c /usr/local/etc/acore/access-history.json
```

Loading the configuration fails in the following cases:

- The file contains top-level keys other than `accessHistory`, or has extra content at the end;
- More than one `accessHistory` appears across the merged configurations;
- An unknown field, a duplicate field, or a field with the value `null` appears;
- `enabled` is `true` but `path` is not an absolute path.

## AccessHistoryObject

> `enabled`: true | false

Whether access history is enabled. When omitted or `false`, the database, write queue and observer are not created. After it is turned off, existing data stays on disk.

> `path`: string

The local absolute path of the database file (a path with a drive letter on Windows). Required when `enabled` is `true`. The user running Acore needs write permission on the directory.

> `retentionDays`: number

How many recent UTC days of data to keep (including the current day). Default `30`. `0` means keep everything since the feature was enabled.

::: tip
Turning the feature on or off and changes to `path` and `retentionDays` take effect only after the core is restarted; they are not covered by hot reload. `acore run -test` only validates the configuration and does not open the database.
:::

## What Is Recorded

- Each finished connection with a valid source IP counts as one access, timestamped with the connection start time. A long-lived connection appears in the history only after it is closed and committed.
- The source IP is the address seen by the inbound (with the port removed; IPv4-mapped IPv6 is normalized to IPv4).
- The domain is taken from the explicit destination or from domain observations the core already has (sniffing, DNS, FakeDNS recovery, etc.); no extra DNS queries are made to record history. An ECH outer name alone is not treated as the accessed domain; connections without a confirmable domain are counted under "unknown domain" for that source.
- Since v2026.11.25, each connection also records the tag of the outbound used, the destination IP and port (preferring the address the outbound actually connected to; the requested domain is kept unchanged), and the tags of the matched routing rule (`ruleTag`) and firewall rules.
- For inbounds that set [`is-dns-inbound`](/en/config/inbound.md) (since v2026.11.29), client UDP flows do not enter connection tracking and are not recorded in the access history.
- Writes happen in a bounded background queue. When the queue is full, entries are dropped and counted (see `queueDropped` in `/access-history/status`).

## Query Interfaces

The query interfaces belong to metrics, so [`metrics`](/en/config/metrics.md) must be configured:

- `GET /access-history/status`: Component status (`state` is `disabled`, `unsupported` or the running state), queue depth and drop count, the start and end time of the data, whether `flowExport` is enabled on this node, and more. Since v2026.11.25 it also returns `browse`, `grouping`, `multiSelect` and `detailedFilters`, indicating that this node supports the browsing, grouping, multi-select and detailed filters described below.
- `POST /access-history/query`: Queries the history with a JSON request body, for example `{"sourceIp":"192.0.2.8","limit":50}`. Fields:
  - `sourceIp`, `domain`: query by one source IP or one domain; at least one of the two is required, or specify `view`. v2026.11.24 only supports these two fields plus `fromMs` / `toMs`, `limit` and `cursor`; the remaining fields below are available since v2026.11.25.
  - `view`: `events` (the access log in time order; connections from the same source to the same domain in the same millisecond are merged into one row with a count), `pairs` (grouped by source and domain), `domains` (grouped by domain), `sources` (grouped by source).
  - `sort`: `time` (default); views other than `events` also accept `connections` / `first`. `order`: `asc` / `desc`, default `desc`. `sort` and `order` can only be used together with `view`.
  - `search`: keywords separated by spaces, at most 8, case-insensitive; requires `view`. Each word is matched as a substring against the domain, source IP, outbound tag and rule tags, and all words must match the same record.
  - `sourceIps` / `domains`: multi-select source IPs and domains; requires `view`.
  - `filters`: filters on the details of individual connections, applied before grouping; requires `view`. The keys are `outbounds` / `notOutbounds` (outbound tags, exact match), `routeRules` / `notRouteRules` (tags of matched routing rules), `firewallRules` / `notFirewallRules` (tags of matched firewall rules), `notDomains` and `notSourceIps` (exclude domains and source IPs), and `notWords` (exclude records that match these keywords, one word per item, at most 8 together with the words of `search`); keys starting with `not` exclude. The value of each key is a non-empty array of strings (each at most 1024 characters); within one key, any value matching is enough, and different keys apply at the same time. Unknown keys are rejected. All the values of `sourceIps`, `domains` and `filters` together may have at most 64 items.
  - `fromMs` / `toMs`: time range (millisecond timestamps); they must be set together.
  - `limit`: 1–200, default 50; `cursor`: paging, taking the `nextCursor` of the previous response.

  Unknown fields are rejected. The response contains `rows`, `nextCursor`, `partialRange` and `coverageFromMs`. Each row has `sourceIp`, `domain` (`null` when the domain is unknown), `connections`, `firstMs` and `lastMs`; the `domains` view leaves out `sourceIp` and the `sources` view leaves out `domain`, and these two views also have `peerCount` (the number of sources or domains merged). Since v2026.11.25, each row also carries the `outboundTags`, `routeRuleTags`, `firewallRuleTags` and `destinations` (`ip`, `port`) of the most recent connection in that row.
- `GET /config/access-history` / `POST /config/access-history`: Read / save the standalone configuration file. The `POST` request body is `{ "revision": "<revision returned by GET>", "accessHistory": { ... } }`; a mismatched `revision` returns 409. A restart is required for the saved change to take effect.

Authentication: when `metrics.access_key` is set, it must be sent in the `X-Access-Key` request header (query parameters are not accepted). When it is not set, only requests that come from a loopback address, have a loopback `Host`, and carry no cross-site `Origin` are accepted.

## Custom Builds

Building from `go-main/` with the build tag `acore_no_access_history` removes the access history implementation and its SQLite driver:

```bash
go build -tags acore_no_access_history -o acore ./main
```

In such a build, `/access-history/status` reports `unsupported`, and `"enabled": true` in the configuration causes the error "this build does not include accessHistory".

## Relationship with flowExport

`accessHistory` (local SQLite) and [`flowExport`](/en/config/flowexport.md) (IPFIX export to a central collector) are independent. They can be enabled separately or together, and each has its own queue and counters.

For the design notes, see [ACCESS_HISTORY_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md).
