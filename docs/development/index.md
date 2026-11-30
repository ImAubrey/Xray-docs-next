# 开发指南

## 编译文档

Acore 用 Go 编写，可以在一台机器上交叉编译到多种平台。

请点击[编译文档](/development/intro/compile.md)以查看具体编译相关内容。

## 设计思路

Acore 内核提供了一个平台，在其之上可以进行二次开发。

这个章节阐述了 Acore 的设计目标和架构。

请点击[设计思路](/development/intro/design.md)以了解 Acore 的设计目标和架构。仓库 `docs/design/` 下还有各项 Acore 功能的设计文档，索引见 [关于 Acore](/about/acore.md#设计文档)。

## 开发规范

这个章节阐述了获取代码、进行开发、提交 PR 的流程中需要遵循的准则，以及相关的编码规范。

请点击[开发规范](/development/intro/guide.md)查看 Acore 开发中应遵循的准则。

## 协议详解

Acore 用到了很多种协议，下面是其中几种的线协议说明。

### [VLESS 协议](/development/protocols/vless.md)

VLESS 是一个无状态的轻量传输协议，可以作为 Acore 客户端和服务器之间的桥梁。

### [VMess 协议](/development/protocols/vmess.md)

VMess 是一个加密传输协议，可以作为 Acore 客户端和服务器之间的桥梁。

### [Mux.Cool 协议](/development/protocols/muxcool.md)

Mux.Cool 协议是一个多路复用传输协议，用于在一条已建立的数据流中传输多个各自独立的数据流。

### [mKCP 协议](/development/protocols/mkcp.md)

mKCP 是流式传输协议，由 [KCP 协议](https://github.com/skywind3000/kcp)修改而来，可以按顺序传输任意的数据流。

### AXPath

AXPath 是 Acore 独有的多路径传输层，配置见 [AXPath](/config/transports/axpath.md)，线协议与架构见仓库的 [AXPATH_ARCHITECTURE.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md) 和 [AXPATH_V4_CREDIT.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md)。
