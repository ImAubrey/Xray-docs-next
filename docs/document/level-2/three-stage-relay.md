# 三段中继配置指南

**Inbound → Distributor → Outbound** 对应入口 `ingress-native`、分发 `distributor` 和落地 `landing`。落地把流交给本机 Acore 入站，由这个内核完成用户认证和出站拨号。

```text
VLESS 客户端 → ingress-native ── WSS / mTLS ── distributor
                                             │
                                             │ WSS / mTLS
                                             ▼
                     目标 ← Acore 出站 ← Acore VLESS 入站 ← landing
```

运维资料里的 `redistributer` 对应分发进程 `distributor`。Redis 是面板落地后端的可选存储，用于维护跨节点设备数。

| 段 | 程序 | 职责 |
| --- | --- | --- |
| Inbound | `ingress-native` | 监听客户端连接，记录观察到的来源地址，用已建立的 MUX 会话送到分发 |
| Distributor | `distributor -mux-config` | 核对入口身份和 binding，按固定绑定或策略选择落地 |
| Outbound | `landing -mux-config` 与 Acore | 落地按服务名连接本机入站，可写入 PROXY 协议头。Acore 认证用户，再按本机配置连接目标 |

## 准备同机示例

下面用**明文 VLESS 直通、固定落地、主动 MUX**在回环地址验证链路。把 `acore`、`acore-inbound` 和 `acore-forwarding` 放在同一父目录，使用 Go 1.26 从已经合入中继支持的版本构建。示例基于 2026 年 11 月 29 日的 MUX 运行时。已有对应发布包时可把四个程序直接放进 `relay-demo/bin`。

在这三个仓库的父目录执行。生成的程序放在 `relay-demo`，后面的命令也在这里运行。

```bash
mkdir -p relay-demo/bin
go -C acore-inbound/native build -trimpath -o ../../relay-demo/bin/ingress-native ./cmd/ingress-native
go -C acore-forwarding build -trimpath -o ../relay-demo/bin/ ./cmd/distributor ./cmd/landing
go -C acore/go-main build -trimpath -o ../../relay-demo/bin/acore ./main
cd relay-demo
bash ../acore-forwarding/examples/loopback/issue-certificates.sh
```

签发脚本生成独立的演示 CA 和三段各自的证书。生产部署在签发机保管 CA 私钥，每台主机只部署 CA 公共证书和本机工作负载证书及私钥。证书的 URI SAN 必须与角色和配置 ID 一致。本例依次用 `spiffe://starbridge/ingress/edge-a`、`spiffe://starbridge/distributor/dist-a` 和 `spiffe://starbridge/landing/42`。

### Inbound 配置

保存为 `ingress.json`。`binding` 对应分发的 `bindings` 键。`passthrough` 打开时，入口把客户端 TCP 字节放入一条 `raw` 逻辑流，用户配置在落地本机的 VLESS 入站。跨主机部署时，将 `distributor_address` 换成从入口可达的分发地址。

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

### Distributor 配置

保存为 `distributor.json`。`ingress` 要等于入口的 `id`，`landing` 要存在于 `landings`，`service` 要存在于该落地的 `services`。本例设 `mux: "deny"`，逐个检查客户端 VLESS 请求。两段内部的 MUX 会话仍会复用，客户端应关闭它自己的 Mux.Cool。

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

### Outbound 配置

保存为 `landing.json`。`active` 表示落地主动拨分发，`address` 填从落地可达的分发地址。被动模式则在落地配置 `mode: "passive"` 和本机监听地址，并在分发的对应 `landings` 项配置 `passive_address`。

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

在同一台落地主机保存 `landing-vless.json`。本机 Acore 入站启用 `acceptProxyProtocol`，才能接收落地发来的 PROXY v2 头。示例把这个入站限定在回环地址，并从出站路由阻止回连监听端口和回环地址。透明分发按 VLESS 请求目标选择落地，本机嗅探如需开启，应设 `routeOnly: true` 以保留目标。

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

### 检查并启动

```bash
./bin/ingress-native -check -config ingress.json
./bin/distributor -check -mux-config distributor.json
./bin/landing -check -mux-config landing.json
./bin/acore run -test -c landing-vless.json
```

分别在四个终端中，从同一演示目录按下面的顺序启动。

```bash
./bin/acore run -c landing-vless.json
./bin/distributor -mux-config distributor.json
./bin/landing -mux-config landing.json
./bin/ingress-native -config ingress.json
```

客户端使用 `127.0.0.1:17443`、配置中的 UUID、TCP、`encryption=none`、`security=none`，流控留空，关闭客户端 Mux。用客户端访问一个从落地可达的非回环 HTTP 服务，确认能读到预期响应。入口监听失败时先查 `listen` 和端口占用。落地无可用会话时查分发地址、证书 ID 及 CA。入口和分发连通但 VLESS 不通时，查 `service`、落地入站和 PROXY 协议配置是否对应。

## 接入 XBoard 或按策略分发

- 在「分发」中登记 `dist-a`，模式选 MUX，关联落地节点。在「入口」中登记 `edge-a` 并选同一分发，配置公网到本机的监听地址映射，正式订阅用户的入口选择「直通」。落地节点配置服务名、回环入站端口和 PROXY 头版本，由本机 acore-backend 通过 UniProxy 接收用户并计量。
- `relayctl -runtime mux` 分别以 `-role ingress`、`-role distributor`、`-role landing` 拉取各自快照。设置 `-panel`、`-id`、`-token-file`、`-base` 和 `-output`，入口另外用 `-native-check` 指向 `ingress-native`。模板保管本机 TLS 材料，快照填充绑定、落地和服务。模板在入口和分发源码的 `examples/panel/` 目录。
- 需要按 VLESS 路由值、域名或 IP 分组时，在分发添加 `policy_file`。透明 binding 按规则选择落地组，目标由落地 Acore 解析及拨号。透明组使用 `dns.mode: "landing"`。用 `vless_routes` 做权限判断时，需要在分发配置用户与允许的路由值。策略样例在分发源码的 `examples/transparent/distributor-policy.json`。

回环示例使用明文 VLESS。面向公网部署时，可采用由分发处理加密的 VLESS Encryption 透明模式。需要将客户端 TLS、REALITY 或 AXPath 原样交给落地处理时，使用旧的逐连接 L4 模式，该模式也可承载单独的 UDP 绑定。这两种形态可查看分发源码的 `README.md` 和 `examples/loopback/`。

## 代码如何串起来

| 路径 | 代码行为 | 源码 |
| --- | --- | --- |
| Inbound → Distributor | `passthroughListener.forward` 获取客户端地址，调用 `Edge.Open`。`Open` 带 binding、来源和 `raw` 标记。会话池负责复用到分发的连接，流打开后向两端转发字节。 | `acore-inbound/native/passthrough.go`、`acore-forwarding/streammux/pool.go` |
| Distributor 决策 | `forward` 核对 mTLS 认证的入口身份与 binding 归属。`forwardTransparent` 按配置处理 VLESS 头、选定落地，并发出 `Dial{Service, Source}`。判定过程中读取的业务字节会先回放给落地。固定落地且无策略、用户限制或客户端 Mux 限制时，可直接转发。 | `acore-forwarding/muxrelay/distributor.go`、`acore-forwarding/muxrelay/transparent.go` |
| Outbound → 目标 | `landing.dial` 读取 `Dial`，`dialService` 查本地服务名、拨回环端口并在配置启用时写 PROXY 头。随后 Acore VLESS 入站按用户认证，将连接交给本机 Dispatcher，最终由选中的出站拨号。 | `acore-forwarding/muxrelay/landing.go`、`acore-forwarding/muxrelay/landing_service.go`、`go-main/proxy/vless/inbound/inbound.go` |
| 配置同步 | `relayctl` 把 HTTP 快照与本机模板合并，校验后原子写入运行文件。入口及分发各自加载配置，数据面继续在三段之间转发。 | `acore-forwarding/cmd/relayctl/mux.go` |
