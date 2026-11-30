---
# https://vitepress.dev/reference/default-theme-home-page
layout: home

hero:
  name: Acore
  text: 网络代理内核
  tagline: 派生自 Xray-core，扩展了路由、防火墙、多路径传输与流量观测
  image:
    src: /logo.svg
    alt: Acore
  actions:
    - theme: brand
      text: 快速上手
      link: /document/
    - theme: alt
      text: 配置指南
      link: /config/
    - theme: alt
      text: 从 Xray-core 迁移
      link: /about/migrate.md

features:
  - title: 代理协议
    details: 入站支持 VLESS、VMess、Trojan、Shadowsocks、SOCKS / mixed、HTTP、Tunnel、TUN、WireGuard、Hysteria；出站另有 Freedom、Blackhole、Loopback、DNS。VLESS 支持 XTLS Vision 与 REALITY。
    link: /config/inbounds/
    linkText: 入站协议
  - title: 传输与 AXPath
    details: RAW、XHTTP、WebSocket、gRPC、HTTPUpgrade、mKCP、Hysteria。Acore 独有的 AXPath 把一条逻辑连接分到多条并行 TCP 子流上传输。
    link: /config/transports/axpath.md
    linkText: AXPath
  - title: 统一路由目标
    details: 规则用一个 destination 指向出站或负载均衡；支持 ruleTag 规则链、vlessRoute 快速目标和嵌套负载均衡，启动时检查重名与环。
    link: /config/routing.md
    linkText: 路由
  - title: 防火墙
    details: 独立于路由的 firewall 模块，在选出出站后执行准入、连接数限制、限速与流量特征拦截。
    link: /config/firewall.md
    linkText: 防火墙
  - title: 观测与控制
    details: Metrics 提供 HTTP 与 gRPC 接口，可查看连接、节点、规则和日志并修改配置；支持 IPFIX 流导出和本地访问历史。
    link: /config/metrics.md
    linkText: Metrics
  - title: 配置与兼容
    details: JSON / JSONC / YAML / TOML，多个 -c 与 -confdir 合并；订阅外部出站和数据文件；嵌入调用时可改写 v2rayN / v2rayNG 生成的 Xray 26 配置。
    link: /config/
    linkText: 配置文件
---

## Acore 是什么

Acore 是一个网络代理内核，派生自 [XTLS/Xray-core](https://github.com/XTLS/Xray-core)（MPL-2.0）v25.12.8，确切地说是其后的上游 main 提交 `a54e1f2`；REALITY 握手使用的内部兼容版本号仍为 25.12.8，`acore version` 从 v2026.11.29 起显示发布日期（见 [版本限制](/config/version.md)）。Acore 不是 XTLS 官方项目。VLESS、VMess、Trojan、Shadowsocks 等协议与上游 Xray-core 线协议兼容；在此基础上，Acore 增加了统一路由目标、防火墙、全局嗅探、AXPath 多路径传输、Metrics 接口和 IPFIX 流导出等功能。详见 [关于 Acore](/about/acore.md)。

## 从这里开始

- 安装：[下载安装](/document/install.md)，从 [GitHub Releases](https://github.com/ImAubrey/acore/releases) 下载 `Acore-<平台>.zip`
- 配置：[配置文件](/config/)、[环境变量](/config/features/env.md)
- 从上游迁移：[从 Xray-core 迁移](/about/migrate.md)
- 新手教程：[小小白白话文](/document/level-0/)
- 开发与编译：[开发指南](/development/)
- 发布：[发布记录](/about/news.md)
- 反馈：[GitHub Issues](https://github.com/ImAubrey/acore/issues)

## 许可

- 代码：[Mozilla Public License 2.0](https://github.com/ImAubrey/acore/blob/main/docs/LICENSE)。派生自 Xray-core 的文件保留原有的 MPL-2.0 条款。
- 文档：CC-BY-SA 4.0。本站基于 Project X 社区的 Xray 文档修改。
