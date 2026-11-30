# HTTP

::: danger Removed
Acore has removed the HTTP transport (that is, the HTTP/2 transport, `network` value `http`), and configurations that use it fail to load; use [XHTTP](/en/config/transports/xhttp.md) (stream-one, H2/H3) instead.
:::

When `"network"` is `"http"`, `"h2"`, or `"h3"`, loading the configuration fails with: `The feature HTTP transport (without header padding, etc.) has been removed and migrated to XHTTP stream-one H2 & H3.`. `httpSettings` is no longer read.

See [XHTTP](/en/config/transports/xhttp.md) for XHTTP modes and HTTP version selection. For upstream background on the migration, see [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113) (upstream discussion).
