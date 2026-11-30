# Quick Start

> **This chapter shows you how to get Acore and start using it.**

Acore is a network proxy core derived from upstream [XTLS/Xray-core](https://github.com/XTLS/Xray-core) (MPL-2.0, derivation baseline v25.12.8). On top of that base it adds unified routing destinations, a firewall, global sniffing, traffic observation, and more. Acore is not an official XTLS project; source code and releases are at [ImAubrey/acore](https://github.com/ImAubrey/acore).

::: tip
The commands, paths, and configuration in this chapter follow the Acore code. For the main differences from upstream Xray-core, see [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md) and [CONFIG_JSON.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/CONFIG_JSON.md) in the repository.
:::

## Download and Install

Acore provides prebuilt packages for many platforms and a Docker image, and you can also build it from source.

Please click [Download and Install](./install.md) to get Acore.

## Configure and Run

Once Acore is downloaded and installed, write a configuration file and you can run it.

Please click [Configure and Run](./config.md) to learn the simplest way to configure it.

## Command Parameters

Acore provides commands for running and testing configurations, converting configuration formats, calling the API, and generating keys and certificates.

Please click [Command Parameters](./command.md) to see all of Acore's commands and parameters.

## Improve Documentation

If you are interested, please click [Contributing to the Acore Documentation](./document.md) to help improve the documentation, or click `Help us improve this page!` at the bottom of the page.

Thanks to everyone who has contributed to the documentation.

## Absolute Beginner's Plain Guide

A tutorial for newcomers, from buying a server to setting up the server and the client.

Please click [Absolute Beginner's Plain Guide](./level-0/) to view it.

## Beginner Tips

Once you have the basics down, [Beginner Tips](./level-1/) explains how commonly used features such as fallbacks, routing, and DNS work.

## Advanced Documentation

Usage tips for advanced users.

Click [Advanced Documentation](./level-2/) to view it.

::: tip Acknowledgements
Most of the tutorials in this chapter were originally written by the upstream Project X community; Acore has revised them to match its own code.
:::
