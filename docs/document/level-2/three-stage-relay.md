# 服务端三端分离设计

Acore 把服务端拆成**入口端（Inbound）、分发端（Distributor）、落地端（Outbound）**。入口端接收客户端连接，分发端决定送往哪个落地，落地端完成 VLESS 用户认证和出站拨号。一台主机可以同时运行三端。

```text
客户端
  │ VLESS TCP
  ▼
入口端 ingress-native :17443
  │ WSS + mTLS
  ▼
分发端 distributor :47400
  │ WSS + mTLS，主动模式的连接由落地端建立
  ▼
落地端 landing → PROXY v2 → 本机 Acore VLESS :10443 → Acore 出站 → 目标
```

运维资料中的 `redistributer` 指分发端程序 `distributor`。Redis 是接面板时可选的跨节点设备数存储。

## 先对齐三端配置

下面用**单机回环、明文 VLESS 直通、固定落地 42**验证链路。客户端无需先接入 XBoard。示例按 2026 年 11 月 29 日的 MUX 运行时编写。

| 在哪一端运行 | 程序与配置文件 | 本例中的连接 |
| --- | --- | --- |
| 入口端 | `ingress-native` 读取 `ingress.json` | 监听 `127.0.0.1:17443`，把客户端字节送到分发 |
| 分发端 | `distributor` 读取 `distributor.json` | 监听 `127.0.0.1:47400`，按 `entry-9` 转发给落地 42 |
| 落地端 | `landing` 读取 `landing.json` | 主动连分发，把收到的流交给本机 `vless-in` 服务 |
| 落地端 | `acore` 读取 `landing-vless.json` | 监听 `127.0.0.1:10443`，认证用户后拨出站 |

写配置时重点核对这四组值。

| 值 | 要对齐的字段 |
| --- | --- |
| `dist-a` | 分发的 `id`，入口和落地的 `distributor_id` |
| `edge-a` 与 `entry-9` | 入口的 `id` 对应分发 binding 的 `ingress`。入口的 `binding` 对应分发的 `bindings` 键 |
| `42` | 落地的 `id`，分发 binding 的 `landing`，以及分发的 `landings` 键 |
| `vless-in` | 分发的 `transparency.service` 对应落地的 `services` 键。本机 Acore 用其配置的服务地址和端口接收连接 |

跨主机部署时，将分发的 `listen` 改成内网可达的地址，入口的 `distributor_address` 和主动落地的 `address` 填同一个分发地址。入口的 `listen` 填客户端可访问的本机地址。只有 `landing` 和它调用的 Acore VLESS 服务必须同机，后者仍监听回环地址。

## 准备程序和证书

新建 `relay-demo` 目录，将发布包里的 `ingress-native`、`distributor`、`landing` 和 `acore` 放到它的 `bin/` 目录。后面的命令都从 `relay-demo` 执行。

::: details 已取得本地源码时如何构建
把 `acore`、`acore-inbound` 和 `acore-forwarding` 放在同一父目录，在该目录用 Go 1.26 执行。

```bash
mkdir -p relay-demo/bin
go -C acore-inbound/native build -trimpath -o ../../relay-demo/bin/ingress-native ./cmd/ingress-native
go -C acore-forwarding build -trimpath -o ../relay-demo/bin/ ./cmd/distributor ./cmd/landing
go -C acore/go-main build -trimpath -o ../../relay-demo/bin/acore ./main
cd relay-demo
```
:::

每端持有自己的工作负载证书，内部 WSS 连接通过 mTLS 验证证书及 URI SAN。下面用 Bash 和 OpenSSL 在尚未创建 `pki/` 的演示目录里生成证书。生产签发时，CA 私钥留在签发机，每个进程只部署 CA 证书和自身证书、私钥。

::: details 生成同机演示证书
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

## 填写四份配置

### 入口端

保存为 `ingress.json`。`passthrough: true` 让入口保持客户端字节原样，通过内部会话转发。客户端 UUID 填在落地端的本机 Acore 配置里。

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

### 分发端

保存为 `distributor.json`。绑定 `entry-9` 接收证书身份为 `edge-a` 的入口流量，送到落地 `42` 的 `vless-in` 服务。`mux: "deny"` 让分发拒绝**客户端** Mux.Cool 请求，请在客户端关闭 Mux。这样每个连接会单独检查。两段内部连接仍复用自己的 MUX 会话。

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

### 落地端的转发程序

保存为 `landing.json`。主动模式下，落地拨向分发的 `address`，建立会话后在同一个会话上接收分发送来的流。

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

需要改成被动模式时，在落地设置 `mode: "passive"`，把 `address` 改成落地自己的监听地址。分发的 `landings["42"].passive_address` 填分发能拨到的落地地址。

### 落地端的 Acore 服务

保存为 `landing-vless.json`。本机 Acore 监听的地址和端口要与 `services.vless-in.address` 一致。落地的 `proxy_protocol: 2` 配合本机的 `acceptProxyProtocol: true`，把入口看到的客户端来源交给本机 Acore。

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

示例的出站规则会阻止连接回本机服务端口和回环地址。启用入站嗅探时设 `routeOnly: true`，保留分发核对过的请求目标。

## 校验并跑通请求

在启动前检查四份配置。前三条还会检查内部证书，Acore 通过时输出 `Configuration OK.`。

```bash
./bin/ingress-native -check -config ingress.json
./bin/distributor -check -mux-config distributor.json
./bin/landing -check -mux-config landing.json
./bin/acore run -test -c landing-vless.json
```

在四个终端中从演示目录**依次启动**，先启动落地本机 Acore，再启动分发、主动落地和入口。

```bash
./bin/acore run -c landing-vless.json
./bin/distributor -mux-config distributor.json
./bin/landing -mux-config landing.json
./bin/ingress-native -config ingress.json
```

客户端连接 `127.0.0.1:17443`，使用示例 UUID、TCP、`encryption=none`、`security=none`，流控留空并关闭客户端 Mux。

::: details 用 Acore 客户端和 curl 验证
将下面配置保存为 `client.json`，在另一个终端运行 `./bin/acore run -c client.json`。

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

把 URL 换成从落地可达的非回环 HTTP 测试服务，确认收到该服务的响应。

```bash
curl -fsS --proxy socks5h://127.0.0.1:17809 http://192.0.2.10:18080/
```
:::

| 看到的现象 | 先检查 |
| --- | --- |
| 入口端口无法监听 | `listen` 所填 IP 是否属于本机，端口是否已被占用 |
| 入口或落地无法建立内部会话 | 分发地址、私有 CA、证书 URI SAN，以及三端的 ID 是否一致 |
| 内部会话已连通，客户端仍失败 | binding 和服务名是否对应、Acore 是否监听 `10443`，两侧是否同时配置 PROXY 协议 |
| 只有某个测试目标失败 | 该目标是否能从落地访问，是否被本机回环或端口规则拦截 |

## 接入 XBoard

先跑通上面的固定落地，再让面板生成运行配置。

1. 在「分发」登记 `dist-a`，启用 MUX 并关联落地节点 `42`。
2. 在「入口」登记 `edge-a`，绑定分发 `dist-a`，设置公网地址到本机监听地址的映射。服务面板订阅用户时选择「直通」。
3. 在落地节点设置服务名、回环端口和 PROXY 头版本。acore-backend 通过 UniProxy 接收用户并在本机认证和计量。
4. 三个角色分别用 `relayctl` 拉取对应角色的快照。模板填写本机证书和必要的本机参数，运行文件由通过校验的快照生成。单机测试时三个角色也可用不同文件放在同一目录。

将面板同步程序 `relayctl` 也放进 `bin/`。下面是入口端的一次同步。将面板地址和路径改成自己的值，提前写好对应实例的令牌文件和模板。长期运行时去掉 `-once`。

```bash
./bin/relayctl -panel https://panel.example.test -runtime mux -role ingress -id edge-a \
  -token-file ingress.token -base ingress.base.json -output ingress.json \
  -native-check ./bin/ingress-native -once
```

分发端换成 `-role distributor -id dist-a`，落地端换成 `-role landing -id 42`，各自使用自己的令牌、模板和输出文件。只有入口端传 `-native-check`。

需要根据 VLESS 路由值、域名或 IP 选择落地组时，给分发配置 `policy_file`。透明流保留请求目标，由落地负责解析和拨号，分发策略里的组使用 `dns.mode: "landing"`。把 `vless_routes` 用作准入条件时，一并设置获准用户和允许的路由值。

回环示例专用于明文联调。公网部署可使用在分发端终结 VLESS Encryption 的透明模式。客户端 TLS、REALITY 或 AXPath 需要原样交给落地处理时，使用旧的逐连接 L4 方式。

## 一次连接如何经过代码

### 入口端打开逻辑流

`native/passthrough.go` 中的 `passthroughListener.forward` 读取客户端地址，把 binding、来源地址和 `raw` 标记交给 `Edge.Open`。分发库的 `streammux/pool.go` 选择可用的内部会话，后续字节在这条逻辑流上双向转发。

### 分发端核对绑定并选择落地

`muxrelay/distributor.go` 中的 `forward` 读取元数据，核对经 mTLS 认证的入口身份和 binding，然后调用 `muxrelay/transparent.go` 中的 `forwardTransparent`。本例的 `mux: "deny"` 使分发读取 VLESS 请求头，检查通过后打开到落地 42 的流。它发出的 `Dial` 只指明服务名和客户端来源，已经读取的请求字节会按原顺序转发。

### 落地端交给本机 Acore 出站

`muxrelay/landing.go` 中的 `landing.dial` 接收 `Dial`。`muxrelay/landing_service.go` 中的 `dialService` 根据 `services` 找到回环地址，写入 PROXY v2 头后继续传输 VLESS 字节。本机 `go-main/proxy/vless/inbound/inbound.go` 认证用户，经 Dispatcher 选择出站。本例默认由 `freedom` 出站访问目标。

面板同步在 `cmd/relayctl/mux.go`。它合并本机模板与快照，校验成功后原子替换运行配置文件，业务请求仍按上面三个步骤转发。
