# 快速入门

> **这个章节告诉你如何获取 Acore，并开始使用 Acore。**

Acore 是一个网络代理核心，派生自上游 [XTLS/Xray-core](https://github.com/XTLS/Xray-core)（MPL-2.0，派生基线 v25.12.8），在此基础上加入了统一的路由目标、防火墙、全局嗅探、流量观测等功能。Acore 不是 XTLS 的官方项目，源码和发布见 [ImAubrey/acore](https://github.com/ImAubrey/acore)。

::: tip
本章的命令、路径和配置都以 Acore 的代码为准。与上游 Xray-core 的主要差异见仓库中的 [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md) 和 [CONFIG_JSON.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/CONFIG_JSON.md)。
:::

## 下载安装

Acore 提供多个平台的预编译包和 Docker 镜像，也可以从源码编译。

请点击 [下载安装](./install.md) 获取 Acore。

## 配置运行

下载并安装 Acore 后，写好配置文件就可以运行。

请点击 [配置运行](./config.md) 学习最简单的配置方式。

## 命令参数

Acore 提供运行与检查配置、配置格式转换、调用 API、生成密钥和证书等命令。

请点击 [命令参数](./command.md) 查看 Acore 的全部命令和参数。

## 改进文档

如果你有兴趣，请点击 [为 Acore 的文档贡献](./document.md) 帮助改进文档，或者点击页面下方的 `帮助我们改善此页面！`。

感谢每一位为文档作出贡献的人。

## 小小白白话文

给新手的入门教程，从购买服务器到搭好服务端和客户端。

请点击 [小小白白话文](./level-0/) 查看。

## 入门技巧

具备了基础之后，你就可以通过 [入门技巧](./level-1/) 了解回落、路由、DNS 等常用功能的原理。

## 进阶文档

给进阶用户的使用技巧。

点击 [进阶文档](./level-2/) 查看。

::: tip 感谢
本章的大部分教程最初由上游 Project X 社区撰写，Acore 在其基础上按自己的代码做了修订。
:::
