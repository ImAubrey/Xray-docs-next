# Transport Layer List

The transport layer is selected by `streamSettings.network` and determines how proxy protocol data is carried between the two Acore ends. Both ends must use the same transport with matching parameters. See [StreamSettingsObject](/en/config/transport.md#streamsettingsobject) for the full structure of `streamSettings`.

`network` values are case-insensitive. When omitted, `raw` is used.

| `network` | Aliases | Settings item | Description |
| --- | --- | --- | --- |
| [`raw`](/en/config/transports/raw.md) | `tcp` | `rawSettings` (alias `tcpSettings`) | Plain TCP connection, with optional HTTP header obfuscation |
| [`xhttp`](/en/config/transports/xhttp.md) | `splithttp` | `xhttpSettings` (alias `splithttpSettings`) | Transport over HTTP/1.1, HTTP/2, and HTTP/3 requests |
| [`kcp`](/en/config/transports/mkcp.md) | `mkcp` | `kcpSettings` | mKCP over UDP |
| [`grpc`](/en/config/transports/grpc.md) | | `grpcSettings` | gRPC over HTTP/2 |
| [`ws`](/en/config/transports/websocket.md) | `websocket` | `wsSettings` | WebSocket |
| [`httpupgrade`](/en/config/transports/httpupgrade.md) | | `httpupgradeSettings` | Direct transfer after an HTTP/1.1 Upgrade handshake |
| [`hysteria`](/en/config/transports/hysteria.md) | `hysteria2`, `hy2` | `hysteriaSettings` | The QUIC layer of Hysteria 2 |

## AXPath Multipath Layer

[AXPath](/en/config/transports/axpath.md) is a multipath layer unique to Acore and is not used as a `network` on its own: set `"axpath": true` in `streamSettings` and set `network` to `raw`, `ws`, or `httpupgrade`; every subflow is established with the chosen transport. A client can also configure several ingress groups, and when refilling subflows it can dial spare subflows and exclude low-quality ingresses. The `"axpath": true` form and ingress groups are available since v2026.11.21-mux.1; the legacy form `"network": "axpath"` (aliases `ax-path`, `ax_path`) is still accepted.

## Security Layer Support

- `security: "tls"` can be used with all of the transports above. `hysteria` requires TLS.
- `security: "reality"` can only be used with `raw`, `xhttp`, and `grpc` (and the legacy `"network": "axpath"`); other combinations fail to load.

## Deprecation Notices and Removed Transports

- `grpc`, `ws`, and `httpupgrade` still work, but a deprecation warning is printed when the configuration is loaded, recommending migration to XHTTP (gRPC maps to XHTTP stream-up over H2; WebSocket and HTTPUpgrade map to XHTTP over H2/H3).
- `h2`, `h3`, `http` (the [HTTP/2](/en/config/transports/h2.md) transport), and [`quic`](/en/config/transports/quic.md) have been removed; configurations that use them fail to load. Use XHTTP (stream-one, H2/H3) instead.
