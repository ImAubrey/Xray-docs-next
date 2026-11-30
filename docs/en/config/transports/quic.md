# QUIC

::: danger Removed
Acore has removed the QUIC transport, and configurations that use it fail to load; use [XHTTP](/en/config/transports/xhttp.md) (stream-one, H3) instead.
:::

With `"network": "quic"`, loading the configuration fails with: `The feature QUIC transport (without web service, etc.) has been removed and migrated to XHTTP stream-one H3.`. `quicSettings` is no longer read.

To run XHTTP over HTTP/3, set `tlsSettings.alpn` to `["h3"]` on both ends; see [XHTTP](/en/config/transports/xhttp.md#http-versions). For a Hysteria 2 style QUIC transport, see [Hysteria](/en/config/transports/hysteria.md). For upstream background on the migration, see [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113) (upstream discussion).
