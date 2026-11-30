# XTLS Deep Dive

> **XTLS is a technology proposed by the upstream XTLS project; Acore keeps its XTLS Vision flow control.**

XTLS Vision is meant for "TLS inside TLS" scenarios (for example, visiting HTTPS websites through the proxy): once it recognizes inner TLS 1.3 traffic, it forwards the inner data directly at the right moment instead of encrypting already encrypted content again, and pads packet lengths during the handshake to reduce the characteristics of TLS in TLS. For the design background, see the related discussions in upstream [XTLS/Xray-core](https://github.com/XTLS/Xray-core). Acore's XTLS Vision is wire-compatible with upstream Xray-core.

## Using it in Acore

XTLS Vision is a VLESS `flow`:

- `clients[].flow` of the [VLESS inbound](../inbounds/vless.md): `""` or `"xtls-rprx-vision"`. The inbound `settings.flow` can also set a default for clients that do not specify `flow`; a single client can write `"none"` to opt out of that default.
- `flow` of the [VLESS outbound](../outbounds/vless.md): `""`, `"xtls-rprx-vision"` or `"xtls-rprx-vision-udp443"`.

Requirements:

- The outer layer must be TLS (the inbound requires TLS 1.3 to be negotiated), REALITY, or VLESS Encryption. Otherwise the connection fails with `XTLS only supports TLS and REALITY directly for now.`.
- Exception (added after v2026.11.29): when a VLESS inbound sets [`plainVision: true`](/en/config/inbounds/vless.md), it can accept Vision on a RAW connection without TLS, REALITY or VLESS Encryption. Only use this on trusted internal links: plaintext Vision is plaintext VLESS.
- Vision cannot be combined with Mux; therefore a VLESS outbound whose transport is [AXPath](../transports/axpath.md) (which always enables Mux) cannot set a Vision flow, otherwise the configuration fails.
- With `"xtls-rprx-vision"`, the outbound refuses to proxy UDP/443 (QUIC) traffic, and browsers usually fall back to TCP; use `"xtls-rprx-vision-udp443"` when UDP/443 needs to be proxied.

On Linux and Android, eligible connections can further use splice zero-copy forwarding; see `acore.buf.splice` in [Environment Variables](./env.md).

## Removed legacy XTLS

The legacy XTLS (`"security": "xtls"`) has been removed and makes the configuration fail; use `xtls-rprx-vision` over TLS or REALITY instead. The old `xtlsSettings` is no longer read either.
