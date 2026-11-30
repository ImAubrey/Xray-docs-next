# Observatory

The observatory component periodically probes the connectivity and latency of outbounds in the background (HTTP requests or TCP connects). Its results are used by [load balancers](/en/config/balancer.md), [Metrics](/en/config/metrics.md), the dashboard and the gRPC `ObservatoryService`.

Acore has only one `observatory`. The `burstObservatory` of upstream Xray-core does not exist in Acore: writing it directly in the configuration has no effect, and all load balancing strategies, including `leastLoad`, read the results of this single `observatory`.

## ObservatoryObject

`ObservatoryObject` corresponds to the top-level `observatory` item in the configuration file.

```json
{
  "observatory": {
    "subjectSelector": ["proxy"],
    "testUrl": "https://connectivitycheck.gstatic.com/generate_204",
    "interval": "10s",
    "failed": 2,
    "failedInterval": "2s",
    "tcping": false
  }
}
```

> `subjectSelector`: \[ string \]

An array of strings, where each string is used for prefix matching against outbound tags. Given the outbound tags `[ "a", "ab", "c", "ba" ]`, `"subjectSelector": ["a"]` matches `[ "a", "ab" ]`.

A [subscription](/en/config/subscription.md#outboundsubscriptionobject) with observatory integration enabled appends the outbound tags it generates to the probe targets at runtime. When `subjectSelector` is empty and there are no subscription targets, nothing is probed.

> `testUrl`: string

The address used for probing. Default `https://connectivitycheck.gstatic.com/generate_204`. Aliases: `testURL`, `probeURL`.

- HTTP mode: A `GET` request is sent through the outbound. Any response counts as connected; the HTTP status code is ignored and redirects are not followed. You can also write `host:port`: port `443` is requested as `https://`, any other port as `http://`.
- TCP mode: `host:port` is extracted from the address for a TCP connect test (when no port is given, `https` uses 443 and `http` uses 80). You can also write `host:port` directly.

> `interval`: string

The period of each probe round. Default `"10s"`. The time format is number + unit, such as `"10s"` or `"2h45m"`; supported units are `ns`, `us`, `ms`, `s`, `m` and `h`. Alias: `probeInterval`.

> `failed`: number

The number of consecutive failures after which the outbound is marked unavailable (down). Default `1`.

> `failedInterval`: string

The interval between retries within the same round after a probe fails. Default `"2s"`. Alias: `failed-interval`.

When consecutive failures within a round reach `failed`, the outbound is marked down and is observed again at the next `interval`; a single success marks it up immediately.

> `tcping`: true | false

Whether to use a TCP connect test. `true` uses TCP mode; `false` (default) uses HTTP mode. At runtime, the mode can be switched temporarily with `POST /observatory/probe` of Metrics (not written back to the configuration).

## Probing and Results

- Each probe has a fixed timeout of 5 seconds, and at most 10 outbounds are probed concurrently per round.
- In HTTP mode, the latency is the time from sending the request to receiving the response after the outbound connection is established; in TCP mode, it is the time the outbound takes to complete the underlying connection. The unit is milliseconds.
- The latency of an outbound marked down is recorded as `99999999`. Outbounds that have not been probed yet are treated as available.
- Each outbound keeps samples of its 10 most recent probes, providing the average, standard deviation, maximum, minimum and failure count for the `leastLoad` strategy.
- `POST /observatory/probe/trigger` of Metrics triggers a probe round immediately; `/core/hotreload` (target `observatory` or `main`) hot-updates this configuration.

The results can be read through Metrics `GET /nodes`, the `observatory` variable in `/debug/vars`, and gRPC `ObservatoryService.GetOutboundStatus`.

::: tip
When an outbound subscription with observatory integration enabled is configured but there is no top-level `observatory`, Acore creates one with the default values automatically and logs a warning.
:::

## Migrating from Upstream Configurations

An upstream `burstObservatory` can be rewritten as `observatory` using the following mapping:

| Upstream `burstObservatory` | Acore `observatory` |
| --- | --- |
| `subjectSelector` | `subjectSelector` (merged with the existing selectors) |
| `pingConfig.destination` | `testUrl` (or the alias `probeURL`) |
| `pingConfig.interval` | `interval` (or the alias `probeInterval`) |
| `pingConfig.connectivity`, `timeout`, `sampling`, `httpMethod` | No equivalent; the timeout is fixed at 5 seconds, the sample count at 10, and HTTP mode always uses `GET` |
| Upstream `observatory.enableConcurrency` | No equivalent; Acore always probes concurrently |

With the environment variable `ACORE_XRAY26_COMPAT=1` set, the JSON loader performs this rewrite automatically before decoding: it merges `burstObservatory.subjectSelector` into `observatory.subjectSelector`, writes `pingConfig.destination` and `pingConfig.interval` into `probeURL` and `probeInterval` when those are not set, removes `enableConcurrency`, and logs a warning. In the current code, this only applies at embedded entry points that hand the JSON to the core as a byte stream; loading files with `acore run -c` / `-confdir` does not rewrite them (this may be a bug in the code and has been reported separately), so in that case change the configuration by hand according to the table above. For the list of entry points, see [Environment Variables](/en/config/features/env.md#xray-26-config-compatibility).
