# Statistics

Used to configure Acore traffic statistics.

## StatsObject

`StatsObject` corresponds to the `stats` item in the configuration file.

```json
{
  "stats": {}
}
```

Statistics take no parameters. As long as the `StatsObject` item exists, internal statistics are enabled.

After enabling statistics, you also need to enable the corresponding items in [Policy](/en/config/policy.md) before the corresponding data is collected.

::: tip
When `stats` is not configured, no counters are recorded, but connection tracking always runs: the connection list and connection counters of [Metrics](/en/config/metrics.md) and the connection limits of the [Firewall](/en/config/firewall.md) do not depend on `stats`.
:::

## Retrieving Statistics

Statistics can be read in the following ways:

- gRPC `StatsService` (enabled in [`api.services`](/en/config/api.md)), with these commands:
  - `acore api stats -name <name> [-reset]`: Reads a single counter;
  - `acore api statsquery -pattern <substring> [-reset]`: Queries counters by name substring;
  - `acore api statsonline -email <email>`: The number of IPs a user currently has online;
  - `acore api statsonlineiplist -email <email>`: A user's online IPs and their last activity time;
  - `acore api statsgetallonlineusers`: All users currently online;
  - `acore api statssys`: Runtime system statistics (goroutine count, memory, GC, etc.).
- `/debug/vars` of Metrics (the `stats` variable in expvar).

The currently available statistics are as follows:

- User Data
  - `user>>>[email]>>>traffic>>>uplink`

    Uplink traffic of a specific user, in bytes. Requires `statsUserUplink`.

  - `user>>>[email]>>>traffic>>>downlink`

    Downlink traffic of a specific user, in bytes. Requires `statsUserDownlink`.

  - `user>>>[email]>>>online`

    The set of online IPs of a specific user (not a counter; read it with `statsonline` / `statsonlineiplist`). Requires `statsUserOnline`. A source IP with connection activity within the last 20 seconds counts as online; `127.0.0.1` is not counted.

::: tip
If the corresponding user does not specify an Email, statistics will not be enabled.
:::

- Global Data
  - `inbound>>>[tag]>>>traffic>>>uplink`

    Uplink traffic of a specific inbound, in bytes. Requires `statsInboundUplink`.

  - `inbound>>>[tag]>>>traffic>>>downlink`

    Downlink traffic of a specific inbound, in bytes. Requires `statsInboundDownlink`.

  - `outbound>>>[tag]>>>traffic>>>uplink`

    Uplink traffic of a specific outbound, in bytes. Requires `statsOutboundUplink`.

  - `outbound>>>[tag]>>>traffic>>>downlink`

    Downlink traffic of a specific outbound, in bytes. Requires `statsOutboundDownlink`.

Inbound statistics also apply to the `tun` inbound. Inbounds or outbounds without a `tag` produce no statistics.
