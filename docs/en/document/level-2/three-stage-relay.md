# Server-side three-component design

The server has three components. Inbound accepts client connections, Distributor selects a landing, and Landing authenticates the user and connects to the destination. Use **XBoard Admin** for day-to-day configuration. `relayctl` generates the runtime configuration for each role.

```text
Client → Inbound ingress-native → Distributor → Landing
                                                   │
                                                   ▼
                                    local acore-backend → destination
```

The `redistributer` name in some deployment notes refers to the `distributor` process. Redis is optional storage for cross-node device counts in the landing backend.

## Configure the components in Admin

Provision the role binaries, `relayctl`, local templates, and workload certificates on each host. Supply the instance token from Admin. For Landing, use the landing UUID shown under **Distribution → Landing Connections**. The panel supplies bindings, landing encryption policies, and service settings after provisioning. Update the host’s provisioned distributor identity when moving Inbound to a different Distributor.

| Admin object | Programs on the host | Settings from Admin |
| --- | --- | --- |
| Inbound instance and fixed entrance | `relayctl`, `ingress-native` | Listener bindings and relay mode |
| MUX distributor instance | `relayctl`, `distributor` | Ingress bindings, landings, and each landing's encryption policy |
| Landing node | `relayctl`, `landing`, `acore-backend` | Landing connection mode, local service inbound, and users |

### Set up Distributor

Create or select a distributor instance and set its runtime to **MUX**. Assign the landing nodes it serves. Inbound and Landing must belong to the same Distributor. Active landings must be able to reach the Distributor endpoint.

### Set up Landing

Use the node editor or **Distribution → Landing Connections** to set the local service name, loopback port, and PROXY version. A panel-managed MUX passthrough node uses VLESS over TCP with node TLS and AXPath disabled. Leave flow empty for ordinary passthrough. Local `acore-backend` receives the users through UniProxy and handles authentication and accounting.

In **Landing Connections**, pick the connection mode and encryption policy. In **active** mode Landing dials Distributor. In **passive** mode Distributor dials Landing at the configured reachable address and listening port. Distributor opens the client streams on the resulting connection in either mode.

### Bind Inbound and subscriptions

Register the ingress instance, select its Distributor, and map its public IP to a local listening IP. Create an entrance fixed to the landing node and select **passthrough**. Assign the entrance group to a plan or users. Subscriptions use the public entrance address and port, while users authenticate at Landing.

Use **Distribution → Cloud Distribution Policy** to select landing groups by domain, IP, or VLESS route value. For passthrough traffic, assign groups to resolve DNS at Landing. Each candidate landing needs the same service name and user access.

## Choose encryption per link

The design treats the client protocol, inbound carrier, landing carrier, and destination outbound as independent settings. These are the combinations supported by the current MUX release.

| Link | Current options | Where to configure it |
| --- | --- | --- |
| Client to Inbound | VLESS TCP passthrough for panel users. When VLESS Encryption is provisioned, Distributor terminates it | Node and entrance settings for ordinary passthrough. Keyed mode uses the Admin API and server key provisioning on Distributor |
| Inbound to Distributor | WSS or full-duplex HTTP/2 POST, both with mTLS | The current release reads `carrier` from the ingress deployment template. The panel supplies listener bindings |
| Distributor to Landing | WSS with TLS 1.3 mutual certificate authentication. Per landing, choose automatic negotiation, AES-128-GCM, or ChaCha20-Poly1305 | **Distribution → Landing Connections** |
| Landing to the local Acore service | Loopback TCP with optional PROXY v2 source addresses | Landing service inbound |
| Acore to destination | The node's configured outbound protocol and routing | Node outbound settings |

On the landing link, `auto` uses Go's TLS 1.3 negotiation. Go changes its preference between AES-GCM and ChaCha20-Poly1305 based on AES hardware acceleration. To reduce CPU use, start with automatic negotiation, check the negotiated suite in Admin, and compare CPU use on both peers at the same throughput. A pinned suite makes Distributor reject sessions that negotiated a different suite. [Go TLS 1.3 suite selection](https://go.dev/src/crypto/tls/handshake_server_tls13.go#L179)

Plaintext and lightweight encryption without mTLS are separate design options for the Distributor-to-Landing link. They still require runtime and Admin support. The current selector manages TLS 1.3 cipher suites.

## Verify that the settings took effect

`relayctl` fetches the Admin snapshot and merges it with the provisioned template and identity. It updates the runtime file after validation. Inbound and Distributor apply their supported reloads. When installed, the landing restart unit applies changes to the runtime file by restarting Landing.

1. **Inbound.** Check the listener and last sync receipt in the entrance status. The listener should match the address mapping used by the subscription.
2. **Distributor and Landing.** In **Landing Connections**, check the ready sessions, negotiated suite, and rejection count. Confirm the dial address of Landing in active mode or Distributor in passive mode.
3. **Subscription.** Make a request with an actual subscription. Check user authentication, online IP, and traffic accounting on the landing.

| Symptom | What to check in Admin |
| --- | --- |
| Entrance missing from a subscription | The fixed entrance uses passthrough, the node belongs to the same Distributor, and the entrance group is assigned |
| No ready landing sessions | The active or passive address, certificate role and ID, and the landing sync receipt |
| Cipher rejection count rises | The negotiated suite satisfies the landing policy. Automatic negotiation shows the peers' default result |
| Sessions are ready but requests fail | The selected landing has the matching local service, user access, and loopback listener |

## How the panel and traffic flow through the code

1. **Admin publishes a snapshot.** `RelayController::muxSnapshot` generates the role's settings. The distributor snapshot includes the per-landing encryption policy. `cmd/relayctl/native.go` and `cmd/relayctl/mux.go` merge and validate those settings on the host.
2. **Inbound opens a stream.** `passthroughListener.forward` in `native/passthrough.go` sends the binding, observed client address, and `raw` flag through `Edge.Open`, then forwards bytes on the existing session.
3. **Distributor chooses Landing.** `forward` in `muxrelay/distributor.go` checks the ingress identity and binding, then selects a landing by its fixed binding or policy. `admitLanding` verifies the TLS suite negotiated on the landing carrier.
4. **Landing hands the stream to Acore.** `dialService` in `muxrelay/landing_service.go` dials the local service by name and writes the configured PROXY header. Local `acore-backend` authenticates the user and Acore's Dispatcher selects the outbound.
