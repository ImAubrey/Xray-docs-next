# 进阶文档

**这个章节包含进阶级的 Acore 使用经验分享。如果您已经熟悉 Acore 的基本用法，这里的内容可以帮助您更充分地利用它。**

[服务端三端分离设计](./three-stage-relay.md)

在 XBoard Admin 配置入口端、分发端和落地端，选择链路加密并核对下发结果。

[透明代理入门](/document/level-2/transparent_proxy/transparent_proxy) by <img src="https://avatars2.githubusercontent.com/u/57820613?s=32" width="32" height="32" alt="a"/> [@kirin](https://github.com/kirin10000)

透明代理的入门篇章，并介绍 Acore 可选的 eBPF TProxy 快速路径。

[透明代理（TProxy）配置教程 ](/document/level-2/tproxy) by <img src="https://avatars2.githubusercontent.com/u/41363844?s=32" width="32" height="32" alt="a"/> [@BioniCosmos](https://github.com/BioniCosmos)

基于 Acore 的透明代理（TProxy）配置完整教程。

[TProxy 透明代理（ipv4 and ipv6）配置教程](/document/level-2/tproxy_ipv4_and_ipv6) by <img src="https://avatars.githubusercontent.com/u/110686480?s=32" width="32" height="32" alt="a"/> [@SQLimit](https://github.com/SQLimit)

基于 Acore 的 TProxy 透明代理（ipv4 and ipv6）配置教程

[Nginx 或 Haproxy 搭建 TLS 隧道隐藏指纹](/document/level-2/nginx_or_haproxy_tls_tunnel) by <img src="https://avatars.githubusercontent.com/u/110686480?s=32" width="32" height="32" alt="a"/> [@SQLimit](https://github.com/SQLimit)

双端使用 Nginx 或 Haproxy 搭建 TLS 隧道隐藏指纹

[[透明代理]通过 gid 规避 Acore 流量](/document/level-2/iptables_gid) by <img src="https://avatars2.githubusercontent.com/u/57820613?s=32" width="32" height="32" alt="a"/> [@kirin](https://github.com/kirin10000)

在 iptables/nftables 实现的透明代理中，一种通过用户组 id 规避 Acore 自身流量的方式。

[通过 Acore 将特定的流量指向特定出口，实现全局路由“分流”](/document/level-2/redirect) by <img src="https://avatars.githubusercontent.com/u/28607089?s=32" width="32" height="32" alt="a"/> [@Zzz3m](https://github.com/Zzz3m)

基于 fwmark、sendThrough 或 sockopt.interface 方式实现“分流”。

[通过 Cloudflare Warp 增强代理安全性](/document/level-2/warp) by <img src="https://avatars.githubusercontent.com/u/1588741?s=32" width="32" height="32" alt="a"/> [@yuhan6665](https://github.com/yuhan6665)

WireGuard 出站的使用介绍：服务端分流与客户端链式代理。

[Acore 流量统计](/document/level-2/traffic_stats) by <img src="https://avatars.githubusercontent.com/u/1588741?s=32" width="32" height="32" alt="a"/> [@yuhan6665](https://github.com/yuhan6665)

用 `acore api` 查询流量统计，附处理脚本和 Metrics HTTP 接口的用法。
