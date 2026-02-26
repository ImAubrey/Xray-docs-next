# TUN

::: danger
The current Xray-core does not implement `protocol: "tun"` inbound config parsing, so TUN inbound cannot be enabled via the config file. This page is kept for historical/compatibility notes.
:::

If your goal is to feed system traffic into Xray, consider these alternatives:

- Transparent proxy: use [Tunnel (dokodemo-door)](./tunnel.md) with transparent proxy setup (`followRedirect` + `sockopt.tproxy`, etc.). See [TProxy](../../document/level-2/tproxy.md).
- Virtual interface style tunneling: consider [WireGuard inbound](./wireguard.md) (or outbound).
