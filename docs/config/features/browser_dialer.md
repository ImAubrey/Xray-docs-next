# Browser Dialer

## 背景

通过 uTLS，Acore 可以模拟主流浏览器的 TLS 握手指纹（具体参见 TLS 中 `fingerprint` 选项）。但是仍然不能保证在任意时刻 uTLS 模拟浏览器行为完全一致。

对此 [浏览器转发（browser dialer）](https://github.com/v2ray/discussion/issues/754#issuecomment-647934994)应运而生（该方案来自上游社区）。用户在自己的浏览器中打开 Acore 提供的一个本地页面（如 `localhost:8080`），这个页面利用原生 JS 充当 Acore 的网络栈，与代理服务端建立 TLS、HTTP 连接。

这个方法简洁的实现了真实的浏览器的 TLS 指纹、行为特征。最大程度抗检测与抗封锁。

不过目前的浏览器转发有以下缺点：

- 用户需要手动开浏览器
- 浏览器发出的连接必须直连，使用 tun 的用户需要特别注意容易形成死循环
- 浏览器只能发出 HTTP 连接，所以目前仅支持 [WebSocket](../transports/websocket.md) 与 [XHTTP](../transports/xhttp.md) 传输方式
- 当浏览器从 `localhost:8080` 页面连接至代理服务端，需要考虑 [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- 因为中间经过 JS 处理数据，会有一些性能损耗
- TLS 由浏览器完成，`tlsSettings` 中的 `fingerprint`、`alpn`、证书校验等项不起作用；SNI 就是请求 URL 的主机名，不能单独自定义（主机名如何确定见下方各传输的说明）

## 配置方法

1. 准备一份 WebSocket 或 XHTTP 配置，注意 address 必须填域名，若需要指定 IP，请配置 DNS 或系统 hosts
2. 使用环境变量启动 Acore：`ACORE_BROWSER_DIALER=127.0.0.1:8080`（也可以写作 `acore.browser.dialer`）。Windows 上命令为 `set ACORE_BROWSER_DIALER=127.0.0.1:8080`，Linux 上命令为 `ACORE_BROWSER_DIALER=127.0.0.1:8080 acore run -c config.json`。旧的 `XRAY_BROWSER_DIALER` 不会被读取。
3. 确保浏览器直连（或者在路由中将服务端地址直接由 `freedom` 发出），打开页面 `localhost:8080`，还可以 `F12` 看 `Console` 和 `Network`
4. 浏览器会限制发出的连接数，所以建议开启 `Mux.Cool`

设置了该环境变量后，进程内所有走 WebSocket 或 XHTTP 的出站都会经由浏览器发出（例外见下方各传输的说明）。

## 内部通信机制

- Acore 在 `ACORE_BROWSER_DIALER` 指定的地址（如 `http://127.0.0.1:8080`）提供 HTTP 服务，浏览器访问该地址，加载网页中的 JS。
- JS 主动向 `http://127.0.0.1:8080/websocket` 建立 WebSocket 连接（带有本次启动随机生成的 token，防止其他网页冒用），成功后，Acore 将连接发给 channel。
- 需要建立连接时，Acore 从 channel 接收一个可用的连接，并发送目标 URL 和可选的 early data。
- JS 成功连接到目标后告知 Acore，并继续用这个 conn 全双工双向转发数据，连接关闭行为同步。
- 连接使用后就会被关闭，但 JS 会确保始终有新空闲连接可用。

## WebSocket

请求 URL 由出站的 `address` 与端口构造，`wsSettings.host`、自定义请求头等不会被使用。作为 [AXPath](../transports/axpath.md) 子流承载的 WebSocket 不经由浏览器。

根据浏览器的需求，对 early data 机制进行了如下调整：

- 服务端响应头会带有请求的 `Sec-WebSocket-Protocol`，这也初步混淆了 WSS 握手响应的长度特征。
- 用于浏览器的 early data 编码是 `base64.RawURLEncoding` 而不是 `StdEncoding`，服务端做了兼容。
- 此外，由于上游 [Xray-core#375](https://github.com/XTLS/Xray-core/pull/375) 推荐 `?ed=2048`，服务端一处 `MaxHeaderBytes` 扩至了 4096。

## XHTTP

请求 URL 的主机名依次取 `xhttpSettings.host`、`tlsSettings.serverName`、出站 `address` 中第一个非空的值。`xhttpSettings` 中的自定义请求头会交给浏览器的 `fetch()`，浏览器禁止脚本设置的请求头会被浏览器忽略。

经由浏览器时只能使用 `packet-up` 模式（`mode` 为 `auto` 时即为 `packet-up`），`stream-one`、`stream-up` 会报错。使用 REALITY 的出站不经由浏览器。

[XHTTP](../transports/xhttp.md) 本身支持 QUIC（设计背景见上游讨论 [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113)），如果想使用浏览器自己的 QUIC 网络栈，Chrome 可以在 `chrome://flags` 中设定。其它浏览器也有相关选项。

原理上说 `tlsSettings` 项会被忽略，使用哪个 HTTP 版本将完全由浏览器决定。
