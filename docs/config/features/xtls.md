# XTLS 深度剖析

> **XTLS 是上游 XTLS 项目提出的技术，Acore 保留了其中的 XTLS Vision 流控**

XTLS Vision 用于“在 TLS 里再套一层 TLS”的场景（例如经代理访问 HTTPS 网站）：识别出内层 TLS 1.3 流量后，在合适的时机直接转发内层数据，不再对已经加密的内容重复加密，并对握手阶段的包长做填充，减少 TLS in TLS 的特征。设计背景见上游 [XTLS/Xray-core](https://github.com/XTLS/Xray-core) 的相关讨论。Acore 的 XTLS Vision 与上游 Xray-core 线协议兼容。

## 在 Acore 中使用

XTLS Vision 是 VLESS 的 `flow`：

- [VLESS 入站](../inbounds/vless.md)的 `clients[].flow`：`""` 或 `"xtls-rprx-vision"`。也可以在入站 `settings.flow` 中为没有写 `flow` 的 clients 设置默认值，单个 client 写 `"none"` 表示不使用该默认值。
- [VLESS 出站](../outbounds/vless.md)的 `flow`：`""`、`"xtls-rprx-vision"` 或 `"xtls-rprx-vision-udp443"`。

使用条件：

- 外层必须是 TLS（入站要求协商出 TLS 1.3）、REALITY，或 VLESS Encryption。否则连接报错 `XTLS only supports TLS and REALITY directly for now.`。
- 例外（v2026.11.29 之后加入）：VLESS 入站设置 [`plainVision: true`](/config/inbounds/vless.md) 时，可以在没有 TLS、REALITY、VLESS Encryption 的 RAW 连接上接受 Vision。仅用于受信任的内部链路，明文 Vision 就是明文 VLESS。
- Vision 不能与 Mux 共用；因此传输使用 [AXPath](../transports/axpath.md) 的 VLESS 出站（强制启用 Mux）不能设置 Vision flow，否则配置报错。
- 使用 `"xtls-rprx-vision"` 时，出站拒绝代理 UDP/443（QUIC）流量，浏览器通常会回落到 TCP；需要代理 UDP/443 时使用 `"xtls-rprx-vision-udp443"`。

在 Linux 与 Android 上，满足条件的连接可以进一步使用 splice 零拷贝转发，见 [环境变量](./env.md) 中的 `acore.buf.splice`。

## 已移除的旧 XTLS

旧的 XTLS（`"security": "xtls"`）已移除，配置会报错，请改用 TLS 或 REALITY 上的 `xtls-rprx-vision`。旧的 `xtlsSettings` 也不再被读取。
