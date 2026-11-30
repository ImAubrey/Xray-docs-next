# Browser Dialer

## Background

Through uTLS, Acore can simulate the TLS handshake fingerprints of mainstream browsers (see the `fingerprint` option in TLS for details). However, it still cannot guarantee that the simulated browser behavior is perfectly consistent with a real browser at all times.

In response to this, the [Browser Dialer](https://github.com/v2ray/discussion/issues/754#issuecomment-647934994) was created (the approach comes from the upstream community). Users open a local page served by Acore (such as `localhost:8080`) in their own browser. This page uses native JS to act as Acore's network stack, establishing TLS and HTTP connections with the proxy server.

This method concisely implements real browser TLS fingerprints and behavioral characteristics, providing maximum anti-detection and anti-blocking capabilities.

However, the current Browser Dialer has the following drawbacks:

- Users need to manually open the browser.
- Connections initiated by the browser must be direct. Users using `tun` need to pay special attention to avoid creating infinite routing loops.
- The browser can only initiate HTTP connections, so currently only the [WebSocket](../transports/websocket.md) and [XHTTP](../transports/xhttp.md) transports are supported.
- When the browser connects from the `localhost:8080` page to the proxy server, [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS) needs to be considered.
- Since data is processed via JS, there will be some performance overhead.
- TLS is performed by the browser, so `fingerprint`, `alpn`, certificate verification and similar items in `tlsSettings` have no effect; the SNI is the host name of the request URL and cannot be customized separately (see each transport below for how the host name is determined).

## Configuration Method

1. Prepare a WebSocket or XHTTP configuration. Note that the `address` must be a domain name. If you need to specify an IP, please configure DNS or the system `hosts` file.
2. Start Acore with the environment variable `ACORE_BROWSER_DIALER=127.0.0.1:8080` (it can also be written as `acore.browser.dialer`).
   - On Windows: `set ACORE_BROWSER_DIALER=127.0.0.1:8080`
   - On Linux: `ACORE_BROWSER_DIALER=127.0.0.1:8080 acore run -c config.json`

   The old `XRAY_BROWSER_DIALER` is not read.
3. Ensure the browser connects directly (or configure the routing so that the server address is sent directly via `freedom`). Open the page `localhost:8080`. You can also use `F12` to check `Console` and `Network`.
4. Browsers limit the number of outbound connections, so it is recommended to enable `Mux.Cool`.

Once this environment variable is set, every outbound in the process that uses WebSocket or XHTTP is sent through the browser (see each transport below for exceptions).

## Internal Communication Mechanism

- Acore serves HTTP on the address given by `ACORE_BROWSER_DIALER` (such as `http://127.0.0.1:8080`). The browser visits this address and loads the JS in the webpage.
- The JS actively establishes a WebSocket connection to `http://127.0.0.1:8080/websocket` (carrying a token generated randomly at each startup, so that other web pages cannot impersonate it). Upon success, Acore sends the connection to a channel.
- When a connection needs to be established, Acore retrieves an available connection from the channel and sends the target URL and optional early data.
- After the JS successfully connects to the target, it notifies Acore and continues to use this connection to forward data in full-duplex mode. Connection closure is synchronized.
- The connection is closed after use, but the JS ensures that new idle connections are always available.

## WebSocket

The request URL is built from the outbound `address` and port; `wsSettings.host`, custom headers and the like are not used. WebSocket used as the carrier of [AXPath](../transports/axpath.md) subflows does not go through the browser.

Based on browser requirements, the following adjustments were made to the early data mechanism:

- The server response header will carry the requested `Sec-WebSocket-Protocol`, which preliminarily obfuscates the length characteristics of the WSS handshake response.
- The early data encoding used for browsers is `base64.RawURLEncoding` instead of `StdEncoding`. The server has made compatibility adjustments.
- Additionally, because upstream [Xray-core#375](https://github.com/XTLS/Xray-core/pull/375) recommends `?ed=2048`, a `MaxHeaderBytes` limit on the server side was raised to 4096.

## XHTTP

The host name of the request URL is the first non-empty value among `xhttpSettings.host`, `tlsSettings.serverName` and the outbound `address`. Custom headers in `xhttpSettings` are passed to the browser's `fetch()`; headers that browsers forbid scripts from setting are ignored by the browser.

Through the browser only the `packet-up` mode can be used (`mode: "auto"` means `packet-up`); `stream-one` and `stream-up` are errors. Outbounds using REALITY do not go through the browser.

[XHTTP](../transports/xhttp.md) itself supports QUIC (for the design background, see the upstream discussion [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113)). If you want to use the browser's own QUIC network stack, Chrome users can configure it in `chrome://flags`. Other browsers also have relevant options.

In principle, `tlsSettings` items will be ignored, and the HTTP version used will be determined entirely by the browser.
