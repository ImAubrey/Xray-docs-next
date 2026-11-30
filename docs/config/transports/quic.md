# QUIC

::: danger 已移除
Acore 已移除 QUIC 传输，配置会报错；请改用 [XHTTP](/config/transports/xhttp.md)（stream-one，H3）。
:::

`"network": "quic"` 时，加载配置报错：`The feature QUIC transport (without web service, etc.) has been removed and migrated to XHTTP stream-one H3.`。`quicSettings` 不再被读取。

使用 HTTP/3 的 XHTTP：两端 `tlsSettings.alpn` 设为 `["h3"]`，见 [XHTTP](/config/transports/xhttp.md#http-版本)。需要 Hysteria 2 风格的 QUIC 传输时见 [Hysteria](/config/transports/hysteria.md)。上游的迁移背景见 [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113)（上游讨论）。
