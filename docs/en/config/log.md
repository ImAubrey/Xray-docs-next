# Log Configuration

Log configuration controls how Acore outputs logs.

Acore has two types of logs: access logs and error logs. The output of each can be configured separately.

## LogObject

`LogObject` corresponds to the `log` entry in the configuration file.

```json
{
  "log": {
    "access": "/var/log/acore/access.log",
    "error": "/var/log/acore/error.log",
    "loglevel": "warning",
    "dnsLog": false,
    "maskAddress": ""
  }
}
```

::: tip
Omitting `log` entirely is equivalent to: access log disabled, error log written to stdout, level `warning`.
As soon as a `log` object is present, any `access` / `error` that is not set is written to stdout.
:::

> `access`: string

The file path of the access log, such as `"/var/log/acore/access.log"` (Linux) or `"C:\\Temp\\acore\\access.log"` (Windows). When unspecified or empty, the log is written to stdout.

- Special value `none`: disables the access log.

> `error`: string

The file path of the error log, such as `"/var/log/acore/error.log"` (Linux) or `"C:\\Temp\\acore\\error.log"` (Windows). When unspecified or empty, the log is written to stdout.

- Special value `none`: disables the error log.

> `loglevel`: "debug" | "info" | "warning" | "error" | "none"

The level of the error log. The default is `"warning"`. The value is case-insensitive, and unrecognized values are treated as `"warning"`.

- `"debug"`: Output used for debugging. Includes all `"info"` content.
- `"info"`: Runtime status information that does not affect normal use. Includes all `"warning"` content.
- `"warning"`: Output when problems occur that do not affect normal operation but may affect the user experience. Includes all `"error"` content.
- `"error"`: Acore has encountered a problem that prevents it from running normally and needs immediate attention.
- `"none"`: Nothing is recorded. Note that this disables both the error log **and the access log**.

> `dnsLog`: bool

Whether to log queries made by the built-in DNS, for example: `DOH//doh.server got answer: domain.com -> [ip1, ip2] 2.333ms`.

DNS query logs are written to the **access log**, so they are not output when the access log is disabled (`access: "none"` or `loglevel: "none"`).

> `maskAddress`: "quarter" | "half" | "full"

IP address mask. When enabled, IP addresses appearing in the logs are replaced, which protects privacy when sharing logs. The default is empty (disabled).

The masking formats of the three levels are:

| Level | IPv4 | IPv6 |
| --- | --- | --- |
| `quarter` | `1.*.*.*` | `1234::/16` |
| `half` | `1.2.*.*` | `1234:5678::/32` |
| `full` | `[Masked IPv4]` | `Masked IPv6` |

Only these three values are supported. The custom prefix-length syntax from the upstream documentation (such as `/16+/32`) is not supported by Acore; writing it is the same as not masking at all.

## Runtime Adjustments

- `POST /core/hotreload` of [Metrics](/en/config/metrics.md) (with `targets` containing `main` or `all`) reloads the `log` configuration without a restart.
- `RestartLogger` of the gRPC `LoggerService` (command `acore api restartlogger`) closes and reopens the log files, which works well with logrotate. See [API](/en/config/api.md).
- metrics also keeps the most recent log lines in memory (2000 lines by default, adjustable with the environment variable `LOG_MEMORY_LINES`) for `GET /logs`, `/logs/stream` and the dashboard. `POST /logs/config` only changes the level written into this in-memory buffer; it does not change the file and stdout output configured above.
