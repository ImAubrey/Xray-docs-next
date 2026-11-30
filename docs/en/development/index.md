# Development Guide

## Compilation Documentation

Acore is written in Go and can be cross-compiled for many platforms from a single machine.

Please click [Compilation Documentation](/en/development/intro/compile.md) to view specific compilation-related content.

## Design Philosophy

The Acore core provides a platform upon which secondary development can be conducted.

This chapter explains Acore's design goals and architecture.

Please click [Design Philosophy](/en/development/intro/design.md) to understand Acore's design goals and architecture. The repository also has design documents for individual Acore features under `docs/design/`; see the index in [About Acore](/en/about/acore.md#design-documents).

## Development Guidelines

This chapter explains the guidelines to follow when obtaining the code, developing, and submitting PRs, as well as the related coding conventions.

Please click [Development Guidelines](/en/development/intro/guide.md) to view the criteria to be followed in Acore development.

## Protocol Details

Acore uses many protocols. The wire formats of several of them are described below.

### [VLESS Protocol](/en/development/protocols/vless.md)

VLESS is a stateless lightweight transport protocol that can serve as a bridge between Acore clients and servers.

### [VMess Protocol](/en/development/protocols/vmess.md)

VMess is an encrypted transport protocol that can serve as a bridge between Acore clients and servers.

### [Mux.Cool Protocol](/en/development/protocols/muxcool.md)

The Mux.Cool protocol is a multiplexing transport protocol used to transmit multiple independent data streams within a single established data stream.

### [mKCP Protocol](/en/development/protocols/mkcp.md)

mKCP is a stream transport protocol, modified from the [KCP Protocol](https://github.com/skywind3000/kcp), capable of transmitting arbitrary data streams in order.

### AXPath

AXPath is a multipath transport layer unique to Acore. For configuration, see [AXPath](/en/config/transports/axpath.md); for the wire protocol and architecture, see [AXPATH_ARCHITECTURE.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md) and [AXPATH_V4_CREDIT.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md) in the repository.
