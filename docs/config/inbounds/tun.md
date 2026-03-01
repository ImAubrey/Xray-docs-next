# TUN

::: danger
当前版本 Xray-core 未实现 `protocol: "tun"` 入站配置解析，因此无法通过配置文件启用 TUN 入站。本页面保留用于历史/兼容说明。
:::

如果你的目标是“系统级透明代理”或“将流量导入 Xray”，可考虑以下替代方案：

- 透明代理：使用 [Tunnel（dokodemo-door）](./tunnel.md) 配合透明代理设置（`followRedirect` + `sockopt.tproxy` 等），并参考 [TProxy 透明代理](../../document/level-2/tproxy.md)。
- 虚拟网卡能力：请参考 [WireGuard 入站](./wireguard.md)（或出站）实现隧道化接入。
