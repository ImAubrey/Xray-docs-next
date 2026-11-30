# Server-side three-component design

Acore splits the server into **Inbound, Distributor, and Landing (Outbound)**. Inbound accepts client connections. Distributor chooses the landing. Landing hands the stream to a local Acore instance for VLESS authentication and outbound dialing. All three components can run on one host.

```text
Client
  │ VLESS TCP
  ▼
Inbound ingress-native :17443
  │ WSS + mTLS
  ▼
Distributor :47400
  │ WSS + mTLS, established by Landing in active mode
  ▼
Landing → PROXY v2 → local Acore VLESS :10443 → Acore outbound → destination
```

Some deployment notes call the Distributor `redistributer`. Redis is optional storage for cross-node device counts in the panel-managed landing backend.

## Match the configurations first

This example tests **loopback, plaintext VLESS passthrough, and fixed landing 42** on one host. It uses the November 29, 2026 MUX runtime and works without XBoard.

| Where to run it | Program and file | Connection in this example |
| --- | --- | --- |
| Inbound | `ingress-native` reads `ingress.json` | Listens on `127.0.0.1:17443` and sends the client bytes to Distributor |
| Distributor | `distributor` reads `distributor.json` | Listens on `127.0.0.1:47400` and routes `entry-9` to landing 42 |
| Landing | `landing` reads `landing.json` | Dials Distributor and relays incoming streams to the local `vless-in` service |
| Landing | `acore` reads `landing-vless.json` | Listens on `127.0.0.1:10443` and authenticates each VLESS user before dialing |

Check these four mappings when writing the configuration.

| Value | Fields that must agree |
| --- | --- |
| `dist-a` | The distributor's `id` and the inbound and landing `distributor_id` |
| `edge-a` and `entry-9` | Inbound `id` matches the binding's `ingress`. Inbound `binding` matches the distributor's `bindings` key |
| `42` | Landing `id`, the binding's `landing`, and the distributor's `landings` key |
| `vless-in` | The binding's `transparency.service` matches a key in the landing's `services`. Local Acore accepts the connection on the address and port configured for that service |

Across hosts, set Distributor's `listen` to a reachable private address, and update the inbound `distributor_address` and active landing `address` to match. Set the inbound `listen` to the address used by clients. Keep `landing` and its local Acore VLESS service on the same machine, with that service on loopback.

## Prepare binaries and certificates

Create `relay-demo` and place `ingress-native`, `distributor`, `landing`, and `acore` from the release package in `relay-demo/bin/`. Run the rest of the example from `relay-demo`.

::: details Build from a local source checkout
If you have the source, put `acore`, `acore-inbound`, and `acore-forwarding` under a common parent. Use Go 1.26 and run the following in the parent directory.

```bash
mkdir -p relay-demo/bin
go -C acore-inbound/native build -trimpath -o ../../relay-demo/bin/ingress-native ./cmd/ingress-native
go -C acore-forwarding build -trimpath -o ../relay-demo/bin/ ./cmd/distributor ./cmd/landing
go -C acore/go-main build -trimpath -o ../../relay-demo/bin/acore ./main
cd relay-demo
```
:::

The internal WSS connections use mTLS to verify each workload certificate and URI SAN. Use Bash and OpenSSL to generate certificates in a new demo directory without an existing `pki/`. For production, keep the CA key on the signing host and give each program only the CA certificate and its own certificate and key.

::: details Generate local demo certificates
```bash
(
  set -euo pipefail
  umask 077
  mkdir pki

  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes \
    -days 7 -subj '/CN=Acore Relay Demo CA' \
    -addext 'basicConstraints=critical,CA:TRUE' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -keyout pki/ca.key -out pki/ca.crt

  issue_identity() {
    local role="$1"
    local id="$2"
    local file="pki/$role-$id"

    openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes \
      -subj "/CN=$role-$id" -keyout "$file.key" -out "$file.csr"
    openssl x509 -req -in "$file.csr" -days 7 \
      -CA pki/ca.crt -CAkey pki/ca.key -CAcreateserial \
      -extfile <(printf '%s\n' \
        'basicConstraints=critical,CA:FALSE' \
        'keyUsage=critical,digitalSignature' \
        'extendedKeyUsage=serverAuth,clientAuth' \
        "subjectAltName=URI:spiffe://starbridge/$role/$id") \
      -out "$file.crt"
  }

  issue_identity ingress edge-a
  issue_identity distributor dist-a
  issue_identity landing 42
)
```
:::

## Write four configuration files

### Inbound

Save as `ingress.json`. With `passthrough: true`, Inbound sends the client bytes through the internal session unchanged. The user UUID belongs in the local Acore configuration on Landing.

```json
{
  "id": "edge-a",
  "listen": "127.0.0.1:17443",
  "binding": "entry-9",
  "distributor_id": "dist-a",
  "distributor_address": "127.0.0.1:47400",
  "carrier": "wss",
  "tls": {
    "ca": "pki/ca.crt",
    "cert": "pki/ingress-edge-a.crt",
    "key": "pki/ingress-edge-a.key"
  },
  "passthrough": true
}
```

### Distributor

Save as `distributor.json`. Binding `entry-9` accepts streams from the certified ingress `edge-a` and sends them to service `vless-in` on landing `42`. The example rejects client Mux.Cool with `mux: "deny"` so each client connection is checked separately. The two internal links still reuse their own MUX sessions.

```json
{
  "id": "dist-a",
  "listen": "127.0.0.1:47400",
  "tls": {
    "ca": "pki/ca.crt",
    "cert": "pki/distributor-dist-a.crt",
    "key": "pki/distributor-dist-a.key"
  },
  "bindings": {
    "entry-9": {
      "ingress": "edge-a",
      "landing": "42",
      "transparency": {
        "protocol": "vless",
        "decryption": "none",
        "service": "vless-in",
        "mux": "deny"
      }
    }
  },
  "landings": {
    "42": {}
  }
}
```

### Landing relay

Save as `landing.json`. In active mode, Landing dials the distributor at `address` and then accepts streams over the same session.

```json
{
  "id": "42",
  "distributor_id": "dist-a",
  "mode": "active",
  "address": "127.0.0.1:47400",
  "tls": {
    "ca": "pki/ca.crt",
    "cert": "pki/landing-42.crt",
    "key": "pki/landing-42.key"
  },
  "services": {
    "vless-in": {
      "address": "127.0.0.1:10443",
      "proxy_protocol": 2
    }
  }
}
```

For passive mode, use `mode: "passive"` and a local listening address on Landing. On Distributor, set `landings["42"].passive_address` to the address it can dial.

### Local Acore service on Landing

Save as `landing-vless.json`. The listener must match `services.vless-in.address`. Pair the landing's `proxy_protocol: 2` with `acceptProxyProtocol: true` on the local Acore inbound, so Acore sees the client address observed by Inbound.

```json
{
  "inbounds": [
    {
      "tag": "vless-in",
      "listen": "127.0.0.1",
      "port": 10443,
      "protocol": "vless",
      "settings": {
        "clients": [{"id": "00000000-0000-4001-8000-000000000001"}],
        "decryption": "none"
      },
      "streamSettings": {
        "network": "tcp",
        "sockopt": {"acceptProxyProtocol": true}
      }
    }
  ],
  "outbounds": [
    {"tag": "direct", "protocol": "freedom"},
    {"tag": "block", "protocol": "blackhole"}
  ],
  "routing": {
    "rules": [
      {"port": "10443", "outboundTag": "block"},
      {"ip": ["127.0.0.0/8", "::1/128", "0.0.0.0/8", "::/128"], "outboundTag": "block"}
    ]
  }
}
```

The example's outbound rules block the local service port and loopback targets. If you enable inbound sniffing, use `routeOnly: true` to preserve the destination that Distributor checked.

## Validate and send a request

Check all four configurations before starting. The first three also check internal certificates. Acore prints `Configuration OK.` on success.

```bash
./bin/ingress-native -check -config ingress.json
./bin/distributor -check -mux-config distributor.json
./bin/landing -check -mux-config landing.json
./bin/acore run -test -c landing-vless.json
```

Run these commands in separate terminals from `relay-demo`, in the order shown.

```bash
./bin/acore run -c landing-vless.json
./bin/distributor -mux-config distributor.json
./bin/landing -mux-config landing.json
./bin/ingress-native -config ingress.json
```

On the client, use `127.0.0.1:17443`, the sample UUID, TCP, `encryption=none`, and `security=none`. Leave the flow empty and disable client Mux.

::: details Test with the Acore client and curl
Save this configuration as `client.json` and start `./bin/acore run -c client.json` in another terminal.

```json
{
  "inbounds": [
    {
      "listen": "127.0.0.1",
      "port": 17809,
      "protocol": "socks"
    }
  ],
  "outbounds": [
    {
      "protocol": "vless",
      "settings": {
        "address": "127.0.0.1",
        "port": 17443,
        "encryption": "none",
        "id": "00000000-0000-4001-8000-000000000001"
      },
      "streamSettings": {
        "network": "tcp",
        "security": "none"
      },
      "mux": {
        "enabled": false
      }
    }
  ]
}
```

Replace the URL with a non-loopback HTTP test service reachable from Landing. Confirm that you receive that service's response.

```bash
curl -fsS --proxy socks5h://127.0.0.1:17809 http://192.0.2.10:18080/
```
:::

| What you see | What to check first |
| --- | --- |
| Inbound cannot listen | Check that the `listen` IP belongs to the host and that the port is available |
| Inbound or Landing has no internal session | Check Distributor's address, the CA, the certificate URI SANs, and the IDs |
| Internal sessions connect but the client fails | Check the binding and service name, the Acore listener on `10443`, and both sides of the PROXY configuration |
| A particular destination fails | Check that it is reachable from Landing and is allowed by the outbound loopback and port rules |

## Connect XBoard

Verify the fixed landing above before asking the panel to generate runtime configurations.

1. Register distributor `dist-a`, enable MUX, and assign landing node `42`.
2. Register ingress `edge-a` with distributor `dist-a` and map the public address to its local listener. Choose passthrough for panel subscription users.
3. Configure the landing node's service name, loopback port, and PROXY version. The local acore-backend receives users via UniProxy and handles authentication and accounting.
4. Run `relayctl` on each role to fetch its snapshot. Keep local certificates and host-specific options in the template. A validated snapshot generates the runtime file. Each role needs distinct files, including when they run on the same host.

Place the panel sync binary `relayctl` in `bin/`. The following command runs one ingress synchronization. Set your panel URL and paths and prepare the instance token file and the local template. Remove `-once` for continuous sync.

```bash
./bin/relayctl -panel https://panel.example.test -runtime mux -role ingress -id edge-a \
  -token-file ingress.token -base ingress.base.json -output ingress.json \
  -native-check ./bin/ingress-native -once
```

For Distributor use `-role distributor -id dist-a`. For Landing use `-role landing -id 42`. Each role uses its own token, template, and output files. The `-native-check` option applies to Inbound.

To choose a landing group by VLESS route, domain, or IP, set `policy_file` on Distributor. Transparent flows keep the requested destination, and Landing resolves and dials it. Use `dns.mode: "landing"` for these groups. To use `vless_routes` for access control, define the admitted users and permitted route values.

The loopback example uses plaintext VLESS. A public deployment can use the transparent mode that terminates VLESS Encryption on Distributor. Use the legacy per-connection L4 mode when the landing must receive and handle original client TLS, REALITY, or AXPath.

## Follow one connection through the code

### Inbound opens a logical stream

In `native/passthrough.go`, `passthroughListener.forward` reads the client address and calls `Edge.Open` with the binding, source, and `raw` flag. The forwarding module's `streammux/pool.go` picks an available internal session. The logical stream then carries the bytes in both directions.

### Distributor checks the binding and chooses the landing

In `muxrelay/distributor.go`, `forward` reads the metadata and matches the mTLS ingress identity to the binding. It then calls `forwardTransparent` in `muxrelay/transparent.go`. With `mux: "deny"`, the example reads the VLESS request header before opening a stream to landing 42. Its `Dial` message names the local service and passes the client source. Bytes read during the decision are forwarded to Landing in their original order.

### Landing hands off to Acore

In `muxrelay/landing.go`, `landing.dial` receives `Dial`. In `muxrelay/landing_service.go`, `dialService` looks up the loopback address in `services`, writes the PROXY v2 header, and transfers the VLESS bytes. The inbound in `go-main/proxy/vless/inbound/inbound.go` authenticates the user and hands the connection to the local Dispatcher. In the example, the default `freedom` outbound connects to the destination.

Panel synchronization lives in `cmd/relayctl/mux.go`. It merges and validates local templates and snapshots, then atomically replaces runtime files. Client traffic follows the three steps above.
