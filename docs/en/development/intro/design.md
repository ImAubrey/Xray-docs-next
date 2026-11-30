# Design Goals

- The Acore core provides a platform that supports necessary network proxy functions, upon which secondary development can be conducted to provide a better user experience.
- Cross-platform support is the primary principle to reduce the cost of secondary development.

## Architecture

![Acore core architecture: application, proxy and transport layers](./framework-acore.svg)

The core is divided into three layers: Application Layer, Proxy Layer, and Transport Layer.

Each layer contains several modules. Modules are independent of each other, and modules of the same type can be seamlessly replaced.

The code is in the `go-main/` directory of the repository (Go module `github.com/ImAubrey/acore`). The interfaces of each feature are defined under `go-main/features/`, and the implementations live under `go-main/app/`, `go-main/proxy/` and `go-main/transport/`; `go-main/infra/conf/` parses the JSON configuration into each module's protobuf configuration.

### Application Layer

The Application Layer contains common functions used in the Proxy Layer. These functions are abstracted to be reused across different proxy modules.

Modules in the Application Layer should be pure software implementations, independent of hardware or platform-specific technologies.

Important module list:

- **Dispatcher**: Transmits data received by the inbound proxy to the outbound proxy (`app/dispatcher`); sniffing also runs here.
- **Router**: Routing module, see [Routing Configuration](/en/config/routing.md) for details (`app/router`).
- **Firewall**: Enforces admission, rate limits and connection limits after routing has selected an outbound, see [Firewall](/en/config/firewall.md) for details (`app/firewall`).
- **DNS**: Built-in DNS server module (`app/dns`).
- **Proxy Manager**: Manages proxies (`app/proxyman`).
- **Observatory**: Outbound health probing used by balancers (`app/observatory`).
- **Metrics**: HTTP and gRPC control and observability interfaces (`app/metrics`).
- **Flow Export**: IPFIX flow export (`app/flowexport`).
- **Access History**: Local access history (`app/accesshistory`).

### Proxy Layer

The Proxy Layer is divided into two parts: Inbound Proxy and Outbound Proxy.

The two parts are independent of each other. An inbound proxy does not depend on a specific outbound proxy, and vice versa.

#### Inbound Proxy

- Implements the [proxy.Inbound](https://github.com/ImAubrey/acore/blob/main/go-main/proxy/proxy.go) interface.

#### Outbound Proxy

- Implements the [proxy.Outbound](https://github.com/ImAubrey/acore/blob/main/go-main/proxy/proxy.go) interface.

### Transport Layer

The Transport Layer provides tool modules related to network data transmission (`transport/internet`), including the RAW, XHTTP, WebSocket, gRPC, HTTPUpgrade, mKCP and Hysteria transports, the TLS and REALITY security layers, and [AXPath](/en/config/transports/axpath.md), the multipath transport unique to Acore (`transport/internet/axpath`).
