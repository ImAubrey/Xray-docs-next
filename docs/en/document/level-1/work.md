# Acore Working Modes

## Single Server Mode

Like other network proxy tools, you need a server configured with Acore. Then install and configure a client on your own device (Acore, or a client based on upstream Xray-core) to access the Internet smoothly.

```mermaid
graph LR;
A(PC) -.- B(Firewall);
B -.-> C(Foreign Websites);
A --> D(Acore/VPS);
D --> C;
A --> E(Domestic Websites);
```

A single Acore server can support multiple devices accessing it via different proxy protocols at the same time. Meanwhile, with reasonable configuration, Acore can identify and distinguish traffic that needs proxying from traffic that doesn't; direct traffic does not need to take a detour.

## Bridge Mode

If you don't want to configure routing on every single device, you can set up a relay (transit) server. This server receives all traffic sent from clients and then makes forwarding decisions within the server itself.

```mermaid
graph LR;
A(PC) -.-> B(Firewall);
B -.-> C(Foreign Websites);
A --> D(Domestic VPS);
D --> E(Foreign VPS);
E --> C;
D --> F(Domestic Websites);
```

## Working Principle

Before configuring Acore, it is helpful to look at how Acore works. The following is a schematic diagram of the internal structure of a single Acore process. Multiple Acore processes are independent of each other and do not affect one another.

```mermaid
graph LR;
A1(inbound) --> D(Dispatcher / Sniffer / Router / DNS);
A2(inbound) --> D;
A3(inbound) --> D;
A4(inbound) --> D;
D --> F(Firewall);
F --> B1(outbound);
F --> B2(outbound);
F --> B3(outbound);
F --> B4(outbound);
```

- You need to configure at least one **Inbound** and one **Outbound** connection for it to work properly.
  - **Inbound** connections are responsible for communicating with clients (such as browsers):
    - Inbound connections can usually be configured with user authentication, such as IDs and passwords.
    - After receiving data, the inbound connection hands it over to the **Dispatcher** for distribution.
  - **Outbound** connections are responsible for sending data to the server, such as Acore on another host.
- Before routing, the Dispatcher uses global sniffing (`sniffer`, enabled by default) to identify the traffic's protocol; the result can be matched by routing and firewall rules.
- When there are multiple outbound connections, you can configure **Routing** to specify that a certain category of traffic is sent via a specific outbound connection (or balancer). Traffic that matches no rule goes to the first outbound.
  - The Router will query DNS when necessary to obtain more information for decision-making.
- After routing has chosen a destination, the firewall (`firewall`, optional) applies its own rules to allow, block, rate-limit, or cap the number of connections.

For detailed configuration of each module, see [Routing](/en/config/routing.md), [Sniffing](/en/config/sniffing.md), [Firewall](/en/config/firewall.md), and [DNS](/en/config/dns.md).
