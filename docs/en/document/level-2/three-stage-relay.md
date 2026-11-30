# Three-stage relay configuration

**Inbound → Distributor → Outbound** is implemented by `ingress-native`, `distributor`, and `landing`. At the landing host, the local Acore inbound authenticates users and the selected Acore outbound dials the destination.

```text
VLESS client → ingress-native ── WSS / mTLS ── distributor
                                             │
                                             │ WSS / mTLS
                                             ▼
             Destination ← Acore outbound ← Acore VLESS inbound ← landing
```

The `redistributer` label used in some deployment notes refers to the `distributor` process. Redis is optional storage for cross-node device counts in the panel-managed landing backend.

| Stage | Program | Responsibility |
| --- | --- | --- |
| Inbound | `ingress-native` | Accepts client connections and sends their bytes and observed source address across persistent MUX sessions |
| Distributor | `distributor -mux-config` | Checks the ingress identity and binding and selects a fixed landing or a landing from policy |
| Outbound | `landing -mux-config` and Acore | Connects to the named local service and optionally writes a PROXY header. Acore then authenticates the user and dials the destination |

## Prepare the loopback example

This example uses **plaintext VLESS passthrough, a fixed landing, and active MUX** on one host. The commands use the November 29, 2026 MUX runtime. If you have the source, place the `acore`, `acore-inbound`, and `acore-forwarding` directories under a common parent and build them with Go 1.26. If you already have the binaries, place them in `relay-demo/bin`. Run the remaining commands from `relay-demo`.

```bash
mkdir -p relay-demo/bin
go -C acore-inbound/native build -trimpath -o ../../relay-demo/bin/ingress-native ./cmd/ingress-native
go -C acore-forwarding build -trimpath -o ../relay-demo/bin/ ./cmd/distributor ./cmd/landing
go -C acore/go-main build -trimpath -o ../../relay-demo/bin/acore ./main
cd relay-demo
bash ../acore-forwarding/examples/loopback/issue-certificates.sh
```

The script issues a demo CA and per-process certificates. For production, keep the CA private key on the signing host and give each relay only the CA certificate and its own workload certificate and key. The URI SANs must match the role and ID. In this example they are `spiffe://starbridge/ingress/edge-a`, `spiffe://starbridge/distributor/dist-a`, and `spiffe://starbridge/landing/42`.

### Inbound configuration

Save as `ingress.json`. The `binding` names an entry in the Distributor's `bindings`. With `passthrough` enabled, the inbound carries the client TCP bytes in a `raw` logical stream. User configuration belongs to the Acore VLESS inbound on the landing host. For deployment across hosts, set `distributor_address` to an endpoint reachable from the inbound.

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

### Distributor configuration

Save as `distributor.json`. Set `ingress` to the Inbound's `id`, and select a `landing` from `landings` and a `service` from the Landing's `services`. The example uses `mux: "deny"` to inspect each client request. The two internal links still reuse MUX sessions. Disable the client's own Mux.Cool for this configuration.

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

### Outbound configuration

Save as `landing.json`. In `active` mode, the landing dials the distributor at `address`. For passive mode, set `mode: "passive"` and a local listening address on the landing, and set `passive_address` on the matching entry in the distributor's `landings`.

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

Save `landing-vless.json` on the same host. The Acore VLESS inbound listens on loopback with `acceptProxyProtocol` to receive the landing's PROXY v2 header. The outbound rules block connections to the service port and loopback targets. If you enable sniffing, set `routeOnly: true` to preserve the request destination used by the distributor.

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

### Check and start

```bash
./bin/ingress-native -check -config ingress.json
./bin/distributor -check -mux-config distributor.json
./bin/landing -check -mux-config landing.json
./bin/acore run -test -c landing-vless.json
```

Run these four commands in separate terminals, from the same demo directory, in the order shown.

```bash
./bin/acore run -c landing-vless.json
./bin/distributor -mux-config distributor.json
./bin/landing -mux-config landing.json
./bin/ingress-native -config ingress.json
```

On the client, use `127.0.0.1:17443`, the sample UUID, TCP, `encryption=none`, and `security=none`. Leave the flow empty and disable client Mux. Test against a non-loopback HTTP service accessible from the landing. If Inbound cannot listen, check its address and port. If the landing has no active session, check the distributor endpoint, certificate IDs, and CA. If the internal sessions connect but VLESS fails, check the service name, the local VLESS listener, and both sides of the PROXY configuration.

## XBoard and policy routing

- In XBoard, register distributor `dist-a` in MUX mode and assign its landing node. Register ingress `edge-a`, select its distributor, and map the public address to the listening address. Select passthrough for subscription users. Configure the service name, loopback port, and PROXY version on the landing node. The local acore-backend receives users and accounts for their traffic through UniProxy.
- Use `relayctl -runtime mux` with `-role ingress`, `-role distributor`, or `-role landing` for each host. Set `-panel`, `-id`, `-token-file`, `-base`, and `-output`. On the ingress, use `-native-check` to point to `ingress-native`. The templates in `examples/panel/` retain local TLS material, and the snapshots supply bindings, landings, and services.
- To select landing groups by VLESS route value, domain, or IP, set `policy_file` on the distributor. Transparent traffic keeps the request destination for Acore to resolve and dial on the landing. Set `dns.mode: "landing"` on the group. To use `vless_routes` for access control, define admitted users and allowed route values on the distributor. See `examples/transparent/distributor-policy.json` in the forwarding source.

The loopback example uses plaintext VLESS. For public deployments you can use the distributor-terminated VLESS Encryption mode. To pass client TLS, REALITY, or AXPath through for handling on the landing, use the legacy per-connection L4 mode. That mode also supports separate UDP bindings. See the forwarding source's `README.md` and `examples/loopback/`.

## Code walkthrough

| Path | Code behavior | Source files |
| --- | --- | --- |
| Inbound to Distributor | `passthroughListener.forward` reads the observed client address and calls `Edge.Open` with the binding, source, and `raw` flag. The pool reuses a carrier session, and the stream carries bytes in both directions. | `acore-inbound/native/passthrough.go`, `acore-forwarding/streammux/pool.go` |
| Distributor decision | `forward` matches the mTLS ingress identity to the binding. `forwardTransparent` reads the VLESS request when required, selects a landing, and sends `Dial{Service, Source}`. It replays bytes consumed for the decision. A fixed binding with no policy, user restrictions, or client Mux restrictions can forward directly. | `acore-forwarding/muxrelay/distributor.go`, `acore-forwarding/muxrelay/transparent.go` |
| Outbound to destination | `landing.dial` reads `Dial`. `dialService` looks up and dials the local service and writes its configured PROXY header. The Acore VLESS inbound authenticates the user and passes the connection to the local dispatcher for outbound selection and dialing. | `acore-forwarding/muxrelay/landing.go`, `acore-forwarding/muxrelay/landing_service.go`, `go-main/proxy/vless/inbound/inbound.go` |
| Configuration sync | `relayctl` merges HTTP snapshots with local templates, validates the result, and atomically replaces runtime configuration files. Inbound and Distributor then load their respective configurations. | `acore-forwarding/cmd/relayctl/mux.go` |
