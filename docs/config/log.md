# 日志配置

日志配置，控制 Acore 输出日志的方式。

Acore 有两种日志：访问日志和错误日志，可以分别配置输出方式。

## LogObject

LogObject 对应配置文件的 `log` 项。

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
完全省略 `log` 时，等价于关闭访问日志、错误日志输出到 stdout、级别 `warning`。
只要写了 `log` 对象，未填写的 `access` / `error` 都会输出到 stdout。
:::

> `access`: string

访问日志的文件路径，例如 `"/var/log/acore/access.log"`（Linux）或 `"C:\\Temp\\acore\\access.log"`（Windows）。不指定或为空时输出到 stdout。

- 特殊值 `none`：关闭访问日志。

> `error`: string

错误日志的文件路径，例如 `"/var/log/acore/error.log"`（Linux）或 `"C:\\Temp\\acore\\error.log"`（Windows）。不指定或为空时输出到 stdout。

- 特殊值 `none`：关闭错误日志。

> `loglevel`: "debug" | "info" | "warning" | "error" | "none"

错误日志的级别，默认 `"warning"`。不区分大小写，无法识别的值按 `"warning"` 处理。

- `"debug"`：调试程序时用到的输出信息。同时包含所有 `"info"` 内容。
- `"info"`：运行时的状态信息等，不影响正常使用。同时包含所有 `"warning"` 内容。
- `"warning"`：发生了一些并不影响正常运行的问题时输出的信息，但有可能影响用户的体验。同时包含所有 `"error"` 内容。
- `"error"`：Acore 遇到了无法正常运行的问题，需要立即解决。
- `"none"`：不记录任何内容。注意它同时关闭错误日志**和访问日志**。

> `dnsLog`: bool

是否记录内置 DNS 的查询日志，例如：`DOH//doh.server got answer: domain.com -> [ip1, ip2] 2.333ms`。

DNS 查询日志写入**访问日志**，因此访问日志被关闭（`access: "none"` 或 `loglevel: "none"`）时不会输出。

> `maskAddress`: "quarter" | "half" | "full"

IP 地址遮罩。启用后，日志中出现的 IP 地址会被替换，便于分享日志时保护隐私。默认为空，即不启用。

三种等级的遮罩形式如下：

| 等级 | IPv4 | IPv6 |
| --- | --- | --- |
| `quarter` | `1.*.*.*` | `1234::/16` |
| `half` | `1.2.*.*` | `1234:5678::/32` |
| `full` | `[Masked IPv4]` | `Masked IPv6` |

只支持这三个取值。上游文档中的自定义位数写法（如 `/16+/32`）Acore 不支持，写了等同于不遮罩。

## 运行时调整

- 通过 [Metrics](/config/metrics.md) 的 `POST /core/hotreload`（`targets` 含 `main` 或 `all`）可以在不重启的情况下重新加载 `log` 配置。
- gRPC `LoggerService` 的 `RestartLogger`（命令 `acore api restartlogger`）会关闭并重新打开日志文件，可配合 logrotate 使用，见 [API 接口](/config/api.md)。
- metrics 另外在内存中保留最近的日志行（默认 2000 行，环境变量 `LOG_MEMORY_LINES` 可修改），供 `GET /logs`、`/logs/stream` 和面板读取。`POST /logs/config` 只调整写入这个内存缓冲区的级别，不改变上面配置的文件和 stdout 输出。
