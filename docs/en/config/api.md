# API Interface

The API configuration provides a set of [gRPC](https://grpc.io/)-based interfaces for remote calls. The `acore api` subcommands are the command-line client for these interfaces.

You enable the interface with the `api` configuration module. There are two ways to expose it:

- **Direct listening**: Set `listen`, and Acore serves gRPC directly on that address. No inbound or routing configuration is needed. In this mode API connections do not pass through any inbound, so inbound traffic statistics do not include API traffic.
- **Through an inbound**: Leave `listen` unset. Acore registers an outbound with the same name as `tag`; you need to configure an inbound yourself and point it at this outbound with a [routing rule](/en/config/routing.md). See [Relevant Configuration](#relevant-configuration) below.

::: warning
Most users will not need this API; beginners can skip this section.
:::

## ApiObject

`ApiObject` corresponds to the `api` field in the configuration file.

```json
{
  "api": {
    "tag": "api",
    "listen": "127.0.0.1:8080",
    "services": [
      "HandlerService",
      "LoggerService",
      "StatsService",
      "RoutingService"
    ]
  }
}
```

> `tag`: string

The identifier of the outbound. **Required** (an empty value causes an error even when `listen` is set).

> `listen`: string

The address and port the API service listens on, such as `"127.0.0.1:8080"`. Optional.

When set, Acore listens directly and does not register an outbound of the same name. When omitted, add an inbound and a routing rule as described in [Relevant Configuration](#relevant-configuration).

::: danger
The gRPC API itself has no authentication (except `MetricsService`, see below). Only listen on a local address or a trusted network.
:::

> `services`: \[string\]

The list of enabled services. Names are case-insensitive; see [Supported API List](#supported-api-list) for the available values. Unrecognized names are ignored.

## Relevant Configuration

You can add an `api` inbound to the `inbounds` configuration:

```json
"inbounds": [
  {
    "listen": "127.0.0.1",
    "port": 10085,
    "protocol": "dokodemo-door",
    "settings": {
      "address": "127.0.0.1"
    },
    "tag": "api"
  }
]
```

Add a routing rule for the `api` inbound to the `routing` configuration:

```json
"routing": {
  "rules": [
    {
      "inboundTag": [
        "api"
      ],
      "destination": "api"
    }
  ]
}
```

Add `api` to the basic configuration:

```json
"api": {
  "tag": "api",
  "services": [
    "StatsService"
  ]
}
```

## Supported API List

The names accepted in `services` and the corresponding full gRPC service names are:

| Name | gRPC service | Purpose |
| --- | --- | --- |
| `HandlerService` | `acore.app.proxyman.command.HandlerService` | Inbound, outbound and user management |
| `RoutingService` | `acore.app.router.command.RoutingService` | Routing rules and load balancers |
| `LoggerService` | `acore.app.log.command.LoggerService` | Restarting the logger |
| `StatsService` | `acore.app.stats.command.StatsService` | Traffic and online statistics |
| `ConnectionService` (alias `ConnectionsService`) | `acore.app.conntrack.command.ConnectionService` | Live connection list |
| `ObservatoryService` | `acore.core.app.observatory.command.ObservatoryService` | Observation results |
| `StartupService` | `acore.app.startup.command.StartupService` | Startup parameters |
| `MetricsService` (alias `MetricsGrpcService`) | `acore.app.metrics.MetricsService` | gRPC version of metrics |
| `ReflectionService` | gRPC Server Reflection | Listing services |

::: tip Compatibility with upstream clients
`HandlerService`, `RoutingService`, `LoggerService` and `StatsService` are also registered under the legacy `v2ray.core.app.*` names. Acore does not register the `xray.app.*` service names of upstream Xray-core, so gRPC clients generated from the upstream `.proto` files must be regenerated from Acore's `.proto` files (`go-main/app/*/command/*.proto`).
:::

### HandlerService

APIs for modifying inbounds and outbounds. The RPCs are `AddInbound`, `RemoveInbound`, `AlterInbound`, `ListInbounds`, `GetInboundUsers`, `GetInboundUsersCount`, `AddOutbound`, `RemoveOutbound`, `AlterOutbound` and `ListOutbounds`. Available functions:

- Add, remove and list inbounds;
- Add, remove and list outbounds;
- Add or remove users in an inbound, and query its users and user count (supports VMess, VLESS, Trojan, Shadowsocks (including 2022 multi-user) and Hysteria).

### RoutingService

APIs related to routing rules and load balancers:

- `AddRule`: Add or replace routing rules (`acore api adrules`; with `-append` the rules are appended);
- `RemoveRule`: Remove a routing rule by `ruleTag` (`acore api rmrules`);
- `GetBalancerInfo`: Query load balancer information (`acore api bi`);
- `OverrideBalancerTarget`: Force a load balancer to select a given target, or clear the override (`acore api bo`). See [Load Balancing](/en/config/balancer.md#runtime-override);
- `TestRoute`: Test which outbound a given routing context would hit.

`SubscribeRoutingStats` is not enabled in Acore; calling it returns `Routing statistics not enabled.`.

`acore api sib` is also implemented on top of this service: it generates a rule that matches source IPs and sends connections from those sources to a given outbound (for example blackhole).

### LoggerService

`RestartLogger`: Closes and reopens the built-in logger, which can be used with logrotate to rotate log files (`acore api restartlogger`).

### StatsService

Built-in statistics service. See [Statistics](/en/config/stats.md) for details.

### ConnectionService (ConnectionsService)

Connection tracking API. `GetConnections` returns the currently active connections, aggregated by 5-tuple by default; when `per_connection` is true, each connection is returned individually (`acore api connections [--per-connection]`).

### ObservatoryService

`GetOutboundStatus`: Returns the probe results of [observatory](/en/config/observatory.md) (alive, latency, etc.).

### StartupService

`GetStartupInfo`: Returns the startup arguments (`argv`), the list of configuration files, `confdir`, the configuration format and the working directory.

### MetricsService (Local Extension)

The gRPC service of metrics. It provides interfaces for connections, the DNS cache, nodes and load balancers, rules, configuration read/write, settings and UI state, restart and hot reload, logs and more. See [Metrics](/en/config/metrics.md) for details.

`MetricsService` in `api.services` authenticates with the top-level `metrics.access_key` (metadata `x-access-key`). When there is no top-level `metrics`, or `access_key` is empty, no authentication is performed.

### ReflectionService

Allows gRPC clients to retrieve the list of APIs on the server, for example:

```bash
grpcurl -plaintext 127.0.0.1:8080 list
```

## acore api Commands

All subcommands accept `-s` / `-server` (default `127.0.0.1:8080`) and `-t` / `-timeout` (seconds, default `3`); `bi` additionally accepts `-json` to print raw JSON. Run `acore help api <subcommand>` for detailed usage.

| Subcommand | Required service | Purpose |
| --- | --- | --- |
| `lsi` / `lso` | HandlerService | List inbounds / outbounds |
| `adi` / `ado` | HandlerService | Add inbounds / outbounds from JSON configuration files |
| `rmi` / `rmo` | HandlerService | Remove inbounds / outbounds by configuration file or tag |
| `adu` / `rmu` | HandlerService | Add users to an inbound / remove users by email |
| `inbounduser` / `inboundusercount` | HandlerService | Query inbound users / user count |
| `adrules` / `rmrules` | RoutingService | Add / remove routing rules |
| `sib` | RoutingService | Block connections by source IP |
| `bi` / `bo` | RoutingService | Query / override load balancers |
| `restartlogger` | LoggerService | Restart the logger |
| `stats` / `statsquery` | StatsService | Read a single counter / query counters by pattern |
| `statssys` | StatsService | Read runtime system statistics |
| `statsonline` / `statsonlineiplist` | StatsService | Online IP count / online IP list of a user |
| `statsgetallonlineusers` | StatsService | List all online users |
| `connections` | ConnectionService | List active connections |

The file arguments of `adi`, `ado`, `adu`, `adrules` (and of `rmi` and `rmo`) can be local files, `http(s)://` URLs or `stdin:`.

## API Call Examples

Call examples collected by the upstream community (written for upstream Xray-core; replace the service names as described above): [Xray-API-documents](https://github.com/XTLS/Xray-API-documents) (upstream).
