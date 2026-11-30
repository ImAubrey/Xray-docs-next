# 设计目标

- Acore 内核提供了一个平台，支持必要的网络代理功能，在其之上可以进行二次开发，以提供更好的用户体验；
- 以跨平台为首要原则，以减少二次开发的成本；

## 架构

![Acore 内核架构：应用层、代理层与传输层](./framework-acore.svg)

内核分为三层：应用层、代理层和传输层。

每一层内包含数个模块，模块间互相独立，同类型的模块可无缝替换。

代码位于仓库的 `go-main/` 目录（Go 模块 `github.com/ImAubrey/acore`）。各功能的接口定义在 `go-main/features/` 下，具体实现在 `go-main/app/`、`go-main/proxy/` 和 `go-main/transport/` 下；JSON 配置由 `go-main/infra/conf/` 解析为各模块的 protobuf 配置。

### 应用层

应用层包含一些代理层中常用的功能，这些功能被抽象出来，以便在不同的代理模块中复用。

应用层的模块应为纯软件实现，与硬件或平台相关的技术无关。

重要模块列表：

- Dispatcher：用于把入站代理所接收到的数据，传送给出站代理（`app/dispatcher`），嗅探也在这里执行；
- Router：路由模块，详见 [路由配置](/config/routing.md)（`app/router`）；
- Firewall：在路由选出出站后执行准入、限速与连接数限制，详见 [防火墙](/config/firewall.md)（`app/firewall`）；
- DNS：内置的 DNS 服务器模块（`app/dns`）；
- Proxy Manager：代理管理器（`app/proxyman`）；
- Observatory：出站健康探测，供负载均衡使用（`app/observatory`）；
- Metrics：HTTP 与 gRPC 控制和观测接口（`app/metrics`）；
- Flow Export：IPFIX 流导出（`app/flowexport`）；
- Access History：本地访问历史（`app/accesshistory`）。

### 代理层

代理层分为两部分：入站代理（Inbound Proxy）和出站代理（Outbound Proxy）。

两部分相互独立，入站代理不依赖于某个特定的出站代理，反之亦然。

#### 入站代理

- 实现 [proxy.Inbound](https://github.com/ImAubrey/acore/blob/main/go-main/proxy/proxy.go) 接口；

#### 出站代理

- 实现 [proxy.Outbound](https://github.com/ImAubrey/acore/blob/main/go-main/proxy/proxy.go) 接口；

### 传输层

传输层提供一些网络数据传输相关的工具模块（`transport/internet`），包括 RAW、XHTTP、WebSocket、gRPC、HTTPUpgrade、mKCP、Hysteria 等传输，TLS 与 REALITY 安全层，以及 Acore 独有的多路径传输 [AXPath](/config/transports/axpath.md)（`transport/internet/axpath`）。
