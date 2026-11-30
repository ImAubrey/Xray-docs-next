# HTTP

::: danger 已移除
Acore 已移除 HTTP 传输（即 HTTP/2 传输，`network` 取值 `http`），配置会报错；请改用 [XHTTP](/config/transports/xhttp.md)（stream-one，H2/H3）。
:::

`"network"` 为 `"http"`、`"h2"` 或 `"h3"` 时，加载配置报错：`The feature HTTP transport (without header padding, etc.) has been removed and migrated to XHTTP stream-one H2 & H3.`。`httpSettings` 不再被读取。

XHTTP 的模式与 HTTP 版本选择见 [XHTTP](/config/transports/xhttp.md)。上游的迁移背景见 [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113)（上游讨论）。
