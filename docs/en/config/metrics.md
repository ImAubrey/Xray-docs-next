# Metrics

metrics is the HTTP control and observability interface of Acore. Besides expvar and pprof, it provides interfaces for the connection list, nodes and load balancers, routing and firewall rules, configuration file read/write, hot reload and restart, logs, the DNS cache, access history and more. The [UI dashboard (acore-dash)](/en/config/ui.md) calls these interfaces directly.

## Relevant Configuration

Add `metrics` (MetricsObject) to the top-level configuration:

```json
{
  "metrics": {
    "tag": "Metrics",
    "listen": "127.0.0.1:11111",
    "access_key": "change-me"
  }
}
```

> `tag`: string

The outbound tag corresponding to metrics. Acore registers an outbound with this name; point a dokodemo-door (`dokodemo-door`) inbound at this outbound with a routing rule, and metrics becomes reachable through that inbound.

> `listen`: string

Listens directly on an address and port to serve HTTP. When `listen` is set, the outbound of the same name is still registered, so both methods can be used at the same time.

When `tag` is empty and `listen` is set, `tag` is automatically set to `Metrics`. When neither is set, startup fails.

> `access_key`: string

The access key of metrics HTTP / gRPC. Leave it empty to disable authentication.

- HTTP: The `X-Access-Key` request header, or the `access_key` query parameter.
- gRPC (`MetricsService`): The `x-access-key` metadata (`access-key` / `access_key` are also accepted).
- The access history interfaces (`/access-history/*`, `/config/access-history`) only accept the `X-Access-Key` request header. When no key is set, they only accept requests that come from a loopback address, have a loopback `Host`, and carry no cross-site `Origin`.

::: danger
metrics can read and write configuration files and restart the core. When listening on a non-local address, always set `access_key`, and only expose it on trusted networks.
:::

## Usage

### pprof

`/debug/pprof/` is only available when `access_key` is set (otherwise it returns 404), and requests must carry the key, for example `http://127.0.0.1:11111/debug/pprof/?access_key=change-me`. You can also debug with `go tool pprof`.

When reporting excessive memory usage or memory leaks, please provide the output of `/debug/pprof/heap` and `/debug/pprof/goroutine`.

### expvars

Visit `http://127.0.0.1:11111/debug/vars`.

Variables included:

- `stats`: Traffic counters of all inbounds, outbounds and users (requires [stats](/en/config/stats.md) to be enabled and the corresponding statistics to be turned on in [policy](/en/config/policy.md))
- `observatory`: Observation results of [observatory](/en/config/observatory.md)

Example output (standard expvar content such as `cmdline` and `memstats` is omitted):

<details><summary>Click to view</summary><br>

```json
{
  "observatory": {
    "tcp_outbound": {
      "alive": true,
      "delay": 782,
      "outbound_tag": "tcp_outbound",
      "last_seen_time": 1648477189,
      "last_try_time": 1648477189
    },
    "udp_outbound": {
      "alive": true,
      "delay": 779,
      "outbound_tag": "udp_outbound",
      "last_seen_time": 1648477191,
      "last_try_time": 1648477191
    }
  },
  "stats": {
    "inbound": {
      "api": {
        "downlink": 0,
        "uplink": 0
      },
      "dns_server_inbound_5300": {
        "downlink": 14286,
        "uplink": 5857
      },
      "http_inbound": {
        "downlink": 74460,
        "uplink": 10231
      },
      "https_inbound": {
        "downlink": 0,
        "uplink": 0
      },
      "metrics": {
        "downlink": 6327,
        "uplink": 1347
      },
      "socks_inbound": {
        "downlink": 19925615,
        "uplink": 5512
      },
      "tproxy_tcp_inbound": {
        "downlink": 4739161,
        "uplink": 1568869
      },
      "tproxy_udp_inbound": {
        "downlink": 0,
        "uplink": 2608142
      }
    },
    "outbound": {
      "blackhole_outbound": {
        "downlink": 0,
        "uplink": 0
      },
      "direct": {
        "downlink": 97714548,
        "uplink": 3234617
      },
      "dns_server_outbound": {
        "downlink": 7116,
        "uplink": 2229
      },
      "manual_tproxy_outbound_tcp_1": {
        "downlink": 0,
        "uplink": 0
      },
      "manual_tproxy_outbound_udp_1": {
        "downlink": 0,
        "uplink": 0
      },
      "tcp_outbound": {
        "downlink": 23873238,
        "uplink": 1049595
      },
      "udp_outbound": {
        "downlink": 639282,
        "uplink": 74634
      }
    },
    "user": {}
  }
}
```

</details>

For better visualization, you can use [Netdata](https://github.com/netdata/netdata) (python.d plugin):

1. Edit the relevant configuration file (`sudo /etc/netdata/edit-config python.d/go_expvar.conf`)
2. Use a configuration similar to the following:

<details><summary>Click to view</summary><br>

```yaml
acore:
  name: 'acore'
  update_every: 2
  url: 'http://127.0.0.1:11111/debug/vars'
  collect_memstats: false
  extra_charts:
     - id: 'inbounds'
       options:
         name: 'inbounds'
         title: 'Acore System Inbounds'
         units: bytes
         family: acore
         context: acore.inbounds
         chart_type: line
       lines:
         - expvar_key: stats.inbound.tproxy_tcp_inbound.downlink
           id: 'tcp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_udp_inbound.downlink
           id: 'udp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.http_inbound.downlink
           id: 'http.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.https_inbound.downlink
           id: 'https.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.socks_inbound.downlink
           id: 'socks.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_tcp_inbound.uplink
           id: 'tcp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_udp_inbound.uplink
           id: 'udp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.http_inbound.uplink
           id: 'http.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.https_inbound.uplink
           id: 'https.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.socks_inbound.uplink
           id: 'socks.uplink'
           algorithm: incremental
           expvar_type: int
     - id: 'outbounds'
       options:
         name: 'outbounds'
         title: 'Acore System Outbounds'
         units: bytes
         family: acore
         context: acore.outbounds
         chart_type: line
       lines:
         - expvar_key: stats.outbound.tcp_outbound.downlink
           id: 'tcp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.udp_outbound.downlink
           id: 'udp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.direct.downlink
           id: 'direct.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.tcp_outbound.uplink
           id: 'tcp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.udp_outbound.uplink
           id: 'udp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.direct.uplink
           id: 'direct.uplink'
           algorithm: incremental
           expvar_type: int
     - id: 'observatory'
       options:
         name: 'observatory'
         title: 'Acore Observatory Metrics'
         units: milliseconds
         family: acore
         context: acore.observatory
         chart_type: line
       lines:
         - expvar_key: observatory.tcp_outbound.delay
           id: tcp
           expvar_type: int
         - expvar_key: observatory.udp_outbound.delay
           id: udp
           expvar_type: int
```

</details>

OpenWrt users can also use the LuCI plugin `plugins/luci/luci-app-acore-metrics` from the repository, which displays the output of the metrics API on a LuCI page.

::: warning
The plugin forwards the browser's requests to the metrics API. It tries `luci.httpclient` first, but that needs the `luci-lib-httpclient` package, which the plugin does not depend on. Without it, every request is made by running `uclient-fetch` or `wget` on the router, and the access key (the `X-Access-Key` header, and `access_key=` in the URL when the browser put the key in the query string) and the body of POST requests are passed to that program as command-line arguments. Any local user on the router can read them with `ps w` or from `/proc/<pid>/cmdline`. The dashboard polls all the time, so watching the process list for a short while is enough to get the key, and the key allows reading and writing the configuration and restarting the core. A router where only root can run commands is not affected (root can read `/etc/config/acore-luci` anyway). If users or services you do not trust can run commands on the router, do not use the plugin on it, and give metrics a key that is not used anywhere else. To check: open the dashboard and run `ps w | grep -e uclient-fetch -e wget` repeatedly as an ordinary user on the router.
:::

## HTTP API (Local)

All of the following interfaces return JSON (except SSE streams), and responses carry `Access-Control-Allow-Origin: *`, so web pages from other origins can call them. Authentication is required once `access_key` is set.

### Connections and Traffic

- `GET /connections`: Connection snapshot (aggregated connection groups with total uplink/downlink bytes and rates; the totals include connections that have already closed).
- `GET /connections/stream?interval=1000`: Pushes connection snapshots over SSE. `interval` is in milliseconds; the default is 1000 and the minimum is 200.
- `POST /connections/close`: Closes connections.
  Request body: `{ "ids": [1,2,3] }`
  Response: `{ "requested": 3, "closed": [1,2], "failed": [3] }`
- `GET /connections/counters`: Reads the raw conntrack connection counters, for example:
  - `/connections/counters?type=srcIp&mode=active`
  - `/connections/counters?type=srcIp&mode=new&windowSeconds=30`
  - `/connections/counters?type=srcDstIp&mode=active&sourceIP=192.168.1.10&destinationIP=1.1.1.1`
  - `/connections/counters?type=srcPrefix&mode=active&sourcePrefix=192.168.1.0/24`

Query parameters of `/connections/counters`:

- `type`: `srcIp` / `dstIp` / `srcDstIp` / `srcPrefix` / `dstPrefix`
- `mode`: `active` (default) / `new`
- `windowSeconds`: Required when `mode=new`, 1–300; must not be set when `mode=active`
- `sourceIP` / `destinationIP`: Optional. Filters by IP. When `srcIp` is given `sourceIP`, `dstIp` is given `destinationIP`, or `srcDstIp` is given both, a single counter value is returned directly
- `sourcePrefix` / `destinationPrefix`: Required for the `srcPrefix` / `dstPrefix` types
- `limit`: Optional. Limits the number of counters returned

These counters are not separated by firewall rule. Firewall `limit` uses internal counters isolated per rule, so the two values may differ. See [Firewall](/en/config/firewall.md).

For inbounds that set [`is-dns-inbound`](/en/config/inbound.md) (since v2026.11.29), client UDP flows do not enter connection tracking and do not appear in `/connections` or these counters.

Common fields of the connection metadata (`metadata`):

- `network`, `type` (protocol; `unknown` when not recognized), `inboundName`
- `sourceIP`, `sourcePort`
- `localIP`, `localPort`
- `acoreSrcIP`, `acoreSrcPort` (the local address actually used by the Acore outbound connection)
- `destinationIP`, `destinationPort`, `host`
- `inboundTag`, `outboundTag`, `user`
- `alpn`, `ech`, `tlsOuterSNI`, `ja4`, `ja4Tag`, `tcpFirstLength`, `domainSource`, `firewallFlow`
- `categories`, `geositeDomain`, `geositeVersion`, `geoipVersion`, `geoipFile`

### Nodes / Load Balancing / Observation

- `GET /nodes`: The outbound list (`outbounds`), load balancer groups (`groups`) and observation status (`statuses`). When `balancerTags` is configured in the UI settings, only those load balancer groups are returned. For an outbound that uses [AXPath ingress groups](/en/config/transports/axpath.md#ingress-groups) and is not observed by observatory, its status in `statuses` comes from the ingress group handshake timing (since v2026.11.21-mux.1).
- `POST /balancer/override`: Manually overrides the selection of a load balancer.
  Request body: `{ "balancerTag": "auto", "target": "proxy-a" }`
  `balancerTag` is required. An empty `target` string clears the override and restores automatic selection. `target` can be an outbound tag or the tag of another load balancer (resolved further at runtime). The override is written to the UI state file and restored automatically on the next startup. See [Load Balancing](/en/config/balancer.md#runtime-override).
- `GET /observatory/probe`: Reads the probe mode (`tcp` / `http`).
- `POST /observatory/probe`: Sets the probe mode, request body `{ "mode": "tcp" }`. It only changes the runtime state and is not written back to the configuration file.
- `POST /observatory/probe/trigger`: Triggers a round of observation probes immediately.

### Routing and Rules

- `GET /rules`: The current routing rules (including the raw proto), load balancers, dynamic rules activated by firewall triggers (`dynamicRules`), trigger buckets that are blocking or limiting traffic (`activeTriggers`), and a per-rule summary of bandwidth measurement (`bandwidthMonitors`). Instances of [Dynamic Rules (dynamicRules)](/en/config/dynamicrules.md#observability) are listed in `dynamicRules` too (with `source: "dynamicRules"`), families are summarized in `dynamicRuleFamilies`, and instances left out beyond 500 are counted in `dynamicRulesTruncated`. When families are spliced into the routing rules, `ruleOrder` gives the merged order in which static rules and families are actually evaluated (`rules` itself is unchanged).
- `GET /rules/runtime`: Returns only `dynamicRules`, `dynamicRuleFamilies`, `dynamicRulesTruncated`, `activeTriggers`, `bandwidthMonitors` and `updatedAt`; suitable for frequent polling. See [Firewall](/en/config/firewall.md#bandwidth-triggers) for the two trigger fields.

### DNS

- `GET /dns/cache`: Usage and entry statistics of the built-in DNS cache.
- `POST /dns/cache/flush`: Flushes the DNS cache.
- `GET /dns/query/types`: The record types that can be queried.
- `POST /dns/query`: Queries a domain through the built-in DNS. Request body `{ "domain": "example.com", "type": "A", "outboundTag": "" }`. Returns the records, TTL, and the cache state before and after the query.

### Configuration Read/Write (JSON/JSONC)

The following interfaces read and write the configuration files used at startup (JSON, JSONC or YAML). `GET` accepts `?path=` to select the file, and the `POST` request body accepts a `"path"` field; when omitted, the file that contains the corresponding section is selected automatically.

- `GET /config/routing` / `POST /config/routing`: Read/write `routing`. The request body can be `{ "routing": { ... } }` or the routing object itself; `rules` and `balancers` must be arrays.
- `GET /config/firewall` / `POST /config/firewall`: Read/write `firewall`. The request body can be `{ "firewall": { ... } }` or the firewall object itself.
- `GET /config/dynamicRules` / `POST /config/dynamicRules`: Read/write [`dynamicRules`](/en/config/dynamicrules.md). Reads always return the object form `{ "dynamicRules": { "rules": [ ... ] }, "foundDynamicRules": true }` (with empty `rules` and `foundDynamicRules: false` when the configuration has no such section). The request body can be `{ "dynamicRules": { "rules": [ ... ] } }`, `{ "dynamicRules": [ ... ] }` or a plain `{ "rules": [ ... ] }`; a write only checks the shape, and the rules are validated at hot reload.
- `GET /config/outbounds` / `POST /config/outbounds`: Read / overwrite `outbounds` (the request body must be `{ "outbounds": [ ... ] }`).
- `GET /config/inbounds` / `POST /config/inbounds`: Read / overwrite `inbounds` (the request body must be `{ "inbounds": [ ... ] }`).
- `GET /config/main` / `POST /config/main`: Read/write `log`, `dns`, `metrics`, `stats` and `observatory` in the main configuration. The request body is `{ "main": { ... } }`.
- `GET /config/observatory` / `POST /config/observatory`: Read/write `observatory`. The request body is `{ "observatory": { ... } }`.
- `GET /config/subscription` / `POST /config/subscription`: Read/write `subscription`.
  Write: `{ "subscription": { ... }, "path": "/usr/local/etc/acore/config.json" }`
  Delete: `{ "subscription": null }`
- `GET /config/access-history` / `POST /config/access-history`: Read/write the standalone access history configuration file. See [Access History](/en/config/accesshistory.md).

::: tip
The `/config/*` write interfaces above only write to disk; they do not change the running instance immediately. After a change, call `/core/hotreload` or `/core/restart` to apply it.
:::

### Startup Information

- `GET /startup`: Returns the startup arguments (`argv`), configuration files (`configFiles`), `confDir`, `configFormat` and the working directory (`cwd`).

### UI Settings and State

- `GET /settings` / `POST /settings`: Read/write the UI settings file `acore.ui.json` (`acore.ui.yaml` / `acore.ui.yml` when the main configuration is YAML).
- `GET /ui/state` / `POST /ui/state`: Read/write `controller.uiState` in the same file (`POST` merges).

See [UI Dashboard](/en/config/ui.md#core-side-ui-file) for the file location and fields.

### Logs and Restart

- `GET /logs?tail=200&level=info`: Reads the tail of the log. `tail` defaults to 200 with a maximum of 2000. When `logFile` is set in the UI settings, that file is read; otherwise the in-memory log buffer is read.
- `GET /logs/stream?tail=200&level=info`: Pushes logs over SSE. The `type` of each message is `init`, `append` or `error`.
- `GET /logs/config`: Queries the level override of the in-memory log.
- `POST /logs/config`: Sets the in-memory log level, request body `{ "level": "debug" }` (one of `default`, `error`, `warning`, `info`, `debug`) or `{ "debug": true }`. It only affects the level recorded into the in-memory buffer and does not change the file and stdout output configured by [log](/en/config/log.md).

- `POST /core/hotreload`: By default re-reads the startup configuration files and applies the specified parts without restarting the core. Request body `{ "targets": ["routing"] }`. Available targets: `routing` (default), `outbounds`, `inbounds`, `firewall`, [`dynamicRules`](/en/config/dynamicrules.md#hot-reload), `subscription`, `dns`, `observatory`, `main` (`dns` + `observatory` + `log`), and `all` (all of the above). The configuration is fully validated first, and a validation failure returns an error directly. After validation succeeds, the interface immediately returns a task `id` and applies the change in the background; query the result with `/core/restart/status`. `outbounds` / `inbounds` rebuild the handlers from the new configuration and roll back to the original handlers if replacement fails. `routing` and the other targets usually only affect new connections (a firewall reload re-checks active connections against the new rules; see [Firewall](/en/config/firewall.md)).
  - The request body can carry the configuration itself: when `config` is a JSON object it is read as JSON; when it is a string it is read in `format` (`json`, `yaml` or `toml`, default `json`). With `config` the startup files are not read. A core that read its configuration from standard input at startup can only be hot reloaded this way; without `config` the request fails instead of falling back to some other file in the working directory. The gRPC `HotReload` call takes `config` (bytes) and `format`, and also accepts `protobuf`.
  - An HTTP request that carries `config` needs `access_key` to be set for metrics (otherwise 403) and the header `Content-Type: application/json` (otherwise 415), so that other web pages cannot use a browser to send a configuration. The request body is limited to 8 MiB. While a restart or hot reload is running, the request gets 409 straight away and its body is not read.
  - Each target takes effect on its own. When part of a target that covers several parts, such as `main` or `all`, fails, the parts already applied are put back to their previous configuration in reverse order (outbounds get back the original objects in their original places); targets that succeeded before it stay, and later targets do not run. `rolledBack`, `rollbackOk` and `rollbackError` in `/core/restart/status` report the rollback.
  - A rollback restores configuration; connections that were closed during the reload do not come back. Three things cannot be restored: the trigger dynamic rules that a firewall reload clears together with the connections it closes under the new rules; the instances dropped when the `dynamicRules` content changes; and a subscription runtime that `subscription` restarted (it may already have replaced subscription outbounds). When the rollback runs into any of them, `rollbackOk` is false and `rollbackError` says why.
  - `outbounds` builds the changed outbounds first, puts them in place in one step and closes the old ones afterwards, so looking up an outbound by tag never comes back empty during the change, and unchanged outbounds and their connections are left alone. It only manages outbounds that come from the configuration (the tags in the previously applied configuration and in the new one): outbounds that `api`, the metrics `tag`, reverse proxies, subscriptions or gRPC add at runtime are left alone unless the new configuration names their tag. When the default outbound is replaced or removed, the first newly built outbound becomes the default; when nothing new is built, the first outbound of the new configuration does. `inbounds` has to close the old listener before it can open the new one, so the inbound is briefly unavailable while it is replaced.
- `POST /core/restart`: Validates the startup configuration and then rebuilds the instance inside the process (the process itself does not exit).
- `GET /core/restart/status`: Queries the status of the most recent restart or hot reload task; `?id=` selects a specific task.

Only one restart or hot reload task can run at a time; a conflict returns 409.

::: warning
`flowExport`, `accessHistory`, `ebpfTproxy`, `api`, `metrics`, `policy`, `stats` and similar sections are not hot reload targets. After changing them, use `/core/restart` or restart the process.
:::

### Access History

Available since v2026.11.24.

- `GET /access-history/status`: Status of the access history component (`disabled`, `unsupported` or the running state), the queue drop counters, and whether `flowExport` is enabled on this node.
- `POST /access-history/query`: Queries the access history, for example `{"sourceIp":"192.0.2.8","limit":50}`. Since v2026.11.25 it also supports browsing by time or group (`view`), sorting, multi-select, and filtering by outbound and rule (`filters`).

See [Access History](/en/config/accesshistory.md) for details.

## Metrics gRPC (MetricsService)

Add `MetricsService` (or `MetricsGrpcService`) to [`api.services`](/en/config/api.md) to enable it. The gRPC service name is `acore.app.metrics.MetricsService`. Authentication uses the `x-access-key` metadata (the same value as `access_key`).

Supported RPCs:

- Connections: `GetConnections` / `StreamConnections` / `CloseConnections`
- DNS: `GetDNSCacheStats` / `FlushDNSCache` / `GetDNSQueryTypes` / `QueryDNS`
- Nodes and observation: `GetNodes` / `OverrideBalancer` / `GetObservatoryProbe` / `SetObservatoryProbe` / `TriggerObservatoryProbe`
- Rules and configuration: `GetRules` / `GetRoutingConfig` / `UpdateRoutingConfig` / `GetOutboundsConfig` / `UpdateOutboundsConfig` / `GetInboundsConfig` / `UpdateInboundsConfig` / `GetMainConfig` / `UpdateMainConfig` / `GetObservatoryConfig` / `UpdateObservatoryConfig` / `GetSubscriptionConfig` / `UpdateSubscriptionConfig`
- Settings and startup: `GetStartupInfo` / `GetSettings` / `UpdateSettings` / `GetUIState` / `UpdateUIState`
- Control: `RestartCore` / `GetRestartStatus` / `HotReload`
- Logs: `GetLogs` / `GetLogsConfig` / `SetLogsConfig` / `StreamLogs`

`ConnectionMetadata` carries the `local_ip` / `local_port` and `acore_src_ip` / `acore_src_port` fields, which help locate the actual outgoing connection.
