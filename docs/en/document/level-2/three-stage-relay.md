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
| Distributor to Landing | WSS with TLS 1.3 mutual certificate authentication. Per landing, choose automatic negotiation, AES-128-GCM, ChaCha20-Poly1305, AEGIS-128L, or AEGIS-256. An active landing on the same host as its Distributor switches to an unencrypted Unix socket automatically | **Distribution → Landing Connections** |
| Landing to the local Acore service | Loopback TCP with optional PROXY v2 source addresses | Landing service inbound |
| Acore to destination | The node's configured outbound protocol and routing | Node outbound settings |

On the landing link, `auto` uses Go's TLS 1.3 negotiation. Go changes its preference between AES-GCM and ChaCha20-Poly1305 based on AES hardware acceleration. To reduce CPU use, start with automatic negotiation, check the negotiated suite in Admin, and compare CPU use on both peers at the same throughput. Pinning AES-128-GCM or ChaCha20-Poly1305 makes Distributor reject sessions that negotiated a different suite. [Go TLS 1.3 suite selection](https://go.dev/src/crypto/tls/handshake_server_tls13.go#L179)

**AEGIS-128L** and **AEGIS-256** are authenticated encryption algorithms (RFC 10032) that are faster than AES-GCM on CPUs with AES instructions. On an AMD Ryzen 7840HS, AEGIS-128L used 20–30% less CPU on both peers combined for the same traffic. Go's standard library has no AEGIS, so Distributor and Landing must both be AEGIS-enabled builds.

AEGIS is a **preference**, not a requirement. When both peers support it, the link uses AEGIS. When either peer is a standard build or its host lacks AES hardware acceleration, the link falls back to a standard TLS 1.3 suite and keeps working, and Admin shows "AEGIS not in effect, fell back to a standard suite". AEGIS only saves CPU and is no safer than the standard suites, so a peer without it should not take the link down.

Plaintext and lightweight encryption without mTLS are separate design options for a Distributor-to-Landing link between hosts. They still require runtime and Admin support. The current selector manages TLS 1.3 cipher suites. Components on the same host need no choice: they skip encryption automatically, as the next section explains.

## Components on the same host

Inbound, Distributor, and Landing can run on one Linux host, or two of them can share a host. Their traffic then never leaves the machine, so encrypting it only costs CPU. The components find each other automatically and switch to Unix sockets. Admin needs no setting for this.

**How a component recognizes its peer.** All three components share a registration directory, such as `/var/lib/starbridge-relay/local`, that only the service account can enter. Distributor and Landing each write a descriptor there at startup. The descriptor records the role and ID, the process ID and start time, the network namespace, and the listening port. Distributor also opens a Unix socket. The file name is derived from the CA certificate, role, and ID, so a component that knows Distributor's ID can go straight to its file. It then checks the following:

1. The file belongs to the same service account and only that account can read or write it.
2. The process that registered it is still running, with the recorded start time. A stale file left by a restarted process is never mistaken for a live one.
3. Both processes share a network namespace. Two containers with separate network stacks are not on the same host.
4. The port in the configured Distributor address equals the port Distributor listens on.
5. After connecting to the Unix socket, the kernel reports the peer's process ID and account (`SO_PEERCRED`). They must match the descriptor, so no other process can impersonate the peer.

The decision rests on identity, not IP. Cloud hosts often have only a private IP on the interface while Admin hands out the public IP behind NAT. Such hosts are still recognized. A successful check is remembered for 30 seconds, so Inbound does not repeat it for every connection. If any step fails, the component falls back to the authenticated network link and never uses unencrypted network TCP.

**What it saves.** Between hosts, each byte gets TLS and Mux.Cool framing at Inbound, is unpacked, processed, and packed again at Distributor, and is unpacked once more at Landing before it reaches the local Acore. On one host the path becomes:

```text
Client → a passthrough Inbound hands the client's socket to Distributor and leaves the data path → Distributor: reads the
       request header and applies the policy, plus decrypting the client's VLESS Encryption on keyed bindings → direct
       connection to the local acore-backend landing service, skipping the Landing forwarder → destination
```

Inbound passes the socket with Linux's mechanism for handing sockets between processes (`SCM_RIGHTS`). After that it no longer reads or writes the connection, but the connection still counts against the inbound's connection limit and its active connections, and it still ends when the inbound is removed or carries no data for 5 minutes. Without a distributor on the host, or with one that does not support this, Inbound keeps forwarding over one Unix socket per connection.

For plaintext passthrough, once Distributor has made its routing decision, it sends the header bytes it read to acore-backend and lets the kernel move the rest directly between the two sockets (splice), without passing through Distributor's memory. A byte is then read and written once, by acore-backend, just as if Distributor and Landing ran in one process. Keyed flows must be decrypted in Distributor and are copied as before.

This removes two rounds of TLS encryption and decryption, two rounds of Mux.Cool framing, the hops through the Inbound and Landing processes, and the copy in Distributor for plaintext passthrough. User authentication, rate limits, accounting, the client source IP (PROXY header), and risk checks are the same as between hosts. The client's own VLESS Encryption protects the client-to-server link, so Distributor still decrypts it.

**Security boundary.** Only processes of the same service account use this path. That account can already read the private keys of all three components, so skipping encryption between its own processes does not weaken anything. Run untrusted programs under another account.

A Unix socket does not use TLS, so the encryption choice for a landing, AEGIS included, does not apply to it, and Admin shows "Same host, no TLS". A passive landing is dialed by Distributor, so even on the same host its carrier sessions still use TLS and the encryption policy applies. Its passthrough traffic also skips the Landing forwarder.

**Deployment.** Run the three components under one account and set `STARBRIDGE_LOCAL_DIR=/var/lib/starbridge-relay/local` in each systemd service. The setting is required because systemd's `PrivateTmp` gives every service its own temporary directory, and the components would not see each other. To troubleshoot, set `STARBRIDGE_LOCAL_DISABLE=1` to force the network link.

## Verify that the settings took effect

`relayctl` fetches the Admin snapshot and merges it with the provisioned template and identity. It updates the runtime file after validation. Inbound and Distributor apply their supported reloads. When installed, the landing restart unit applies changes to the runtime file by restarting Landing.

1. **Inbound.** Check the listener and last sync receipt in the entrance status. The listener should match the address mapping used by the subscription.
2. **Distributor and Landing.** In **Landing Connections**, check the ready sessions, negotiated suite, and rejection count. Confirm the dial address of Landing in active mode or Distributor in passive mode. On a shared host, an active landing shows "Same host, no TLS", and the Distributor log contains `local Unix relay enabled`, `local ingress direct path`, and `local landing process bypassed`.
3. **Subscription.** Make a request with an actual subscription. Check user authentication, online IP, and traffic accounting on the landing.

| Symptom | What to check in Admin |
| --- | --- |
| Entrance missing from a subscription | The fixed entrance uses passthrough, the node belongs to the same Distributor, and the entrance group is assigned |
| No ready landing sessions | The active or passive address, certificate role and ID, and the landing sync receipt |
| Cipher rejection count rises | The negotiated suite satisfies the landing policy. Automatic negotiation shows the peers' default result |
| "AEGIS not in effect" is shown | Distributor and Landing are both AEGIS-enabled builds and both hosts' CPUs have AES instructions. The link itself is unaffected |
| An active landing on the Distributor host does not show "Same host" | The three services run under one account, share one `STARBRIDGE_LOCAL_DIR`, share a network namespace, and the port in the configured Distributor address equals Distributor's listening port |
| Sessions are ready but requests fail | The selected landing has the matching local service, user access, and loopback listener |

## How the panel and traffic flow through the code

1. **Admin publishes a snapshot.** `RelayController::muxSnapshot` generates the role's settings. The distributor snapshot includes the per-landing encryption policy. `cmd/relayctl/native.go` and `cmd/relayctl/mux.go` merge and validate those settings on the host.
2. **Inbound opens a stream.** `passthroughListener.forward` in `native/passthrough.go` sends the binding, observed client address, and `raw` flag through `Edge.Open`, then forwards bytes on the existing session.
3. **Distributor chooses Landing.** `forward` in `muxrelay/distributor.go` checks the ingress identity and binding, then selects a landing by its fixed binding or policy. `admitLanding` verifies the TLS suite negotiated on the landing carrier. Same-host sessions are admitted by `localrelay` through kernel identity checks, without a suite check.
4. **Landing hands the stream to Acore.** `dialService` in `muxrelay/landing_service.go` dials the local service by name and writes the configured PROXY header. Local `acore-backend` authenticates the user and Acore's Dispatcher selects the outbound.
