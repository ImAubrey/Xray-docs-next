# 传输层列表

传输层由 `streamSettings.network` 选择，决定 Acore 两端之间如何承载代理协议的数据。两端必须使用相同的传输方式和相互匹配的参数。`streamSettings` 的完整结构见 [StreamSettingsObject](/config/transport.md#streamsettingsobject)。

`network` 的取值不区分大小写，省略时为 `raw`。

| `network` | 别名 | 配置项 | 说明 |
| --- | --- | --- | --- |
| [`raw`](/config/transports/raw.md) | `tcp` | `rawSettings`（别名 `tcpSettings`） | 直接使用 TCP 连接，可选 HTTP 头伪装 |
| [`xhttp`](/config/transports/xhttp.md) | `splithttp` | `xhttpSettings`（别名 `splithttpSettings`） | 基于 HTTP/1.1、HTTP/2、HTTP/3 请求的传输 |
| [`kcp`](/config/transports/mkcp.md) | `mkcp` | `kcpSettings` | 基于 UDP 的 mKCP |
| [`grpc`](/config/transports/grpc.md) | | `grpcSettings` | 基于 HTTP/2 的 gRPC |
| [`ws`](/config/transports/websocket.md) | `websocket` | `wsSettings` | WebSocket |
| [`httpupgrade`](/config/transports/httpupgrade.md) | | `httpupgradeSettings` | HTTP/1.1 Upgrade 握手后直接传输 |
| [`hysteria`](/config/transports/hysteria.md) | `hysteria2`、`hy2` | `hysteriaSettings` | Hysteria 2 的 QUIC 底层 |

## AXPath 多路径层

[AXPath](/config/transports/axpath.md) 是 Acore 独有的多路径层，不单独作为 `network` 使用：在 `streamSettings` 中设置 `"axpath": true`，并把 `network` 设为 `raw`、`ws` 或 `httpupgrade`，每条子流都使用所选传输建立。客户端还可以配置多个入口组，并在补齐子流时多拨冗余子流、排除低质量入口。`"axpath": true` 写法和入口组从 v2026.11.21-mux.1 起提供；旧写法 `"network": "axpath"`（别名 `ax-path`、`ax_path`）仍可读取。

## 安全层支持

- `security: "tls"` 可用于以上所有传输。`hysteria` 必须使用 TLS。
- `security: "reality"` 只能用于 `raw`、`xhttp`、`grpc`（以及旧写法 `"network": "axpath"`），其他组合会报错。

## 弃用提示与已移除的传输

- `grpc`、`ws`、`httpupgrade` 仍可使用，但加载配置时会输出弃用警告，建议迁移到 XHTTP（gRPC 对应 XHTTP stream-up H2，WebSocket 与 HTTPUpgrade 对应 XHTTP 的 H2/H3）。
- `h2`、`h3`、`http`（[HTTP/2](/config/transports/h2.md) 传输）和 [`quic`](/config/transports/quic.md) 已被移除，配置会报错，请改用 XHTTP（stream-one，H2/H3）。
