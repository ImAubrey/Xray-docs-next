# 从 Xray-core 迁移

本页说明从上游 [XTLS/Xray-core](https://github.com/XTLS/Xray-core) 换成 Acore 时需要改动的地方。Acore 派生自 Xray-core v25.12.8（确切地说是其后的上游 main 提交 `a54e1f2`，2025-12-31，在 v25.12.8 之后又有 19 个上游提交），REALITY 握手使用的内部兼容版本号仍为 25.12.8（`acore version` 从 v2026.11.29 起显示发布日期，见[下文](#version-min-version-max)），大部分 Xray 配置可以直接使用；需要注意的是二进制与路径、环境变量、少数不支持的写法，以及 v2rayN / v2rayNG 生成的 Xray 26 风格配置。

::: tip 先检查配置
替换前先用 Acore 检查现有配置：

```bash
acore run -test -c /usr/local/etc/acore/config.json
```

`-test` 只解析和构建配置，不启动服务。
:::

## 二进制、命令与路径

| 项目 | 上游 Xray-core | Acore |
| --- | --- | --- |
| 可执行文件 | `xray` / `xray.exe` | `acore` / `acore.exe` |
| 发布包 | `Xray-<平台>.zip` | `Acore-<平台>.zip` 与 `.dgst` |
| 二进制路径 | `/usr/local/bin/xray` | `/usr/local/bin/acore` |
| 配置 | `/usr/local/etc/xray/` | `/usr/local/etc/acore/` |
| geodata | `/usr/local/share/xray/` | `/usr/local/share/acore/` |
| 日志 | `/var/log/xray/` | `/var/log/acore/` |
| systemd 服务 | `xray.service` | `acore.service` |

- **没有官方一键安装脚本**。从 [Releases](https://github.com/ImAubrey/acore/releases) 下载 `Acore-<平台>.zip` 与 `.dgst`，校验后手动安装，步骤和 systemd 单元见 [下载安装](/document/install.md)。仓库的 Docker 工作流（`.github/workflows/docker.yml`）构建的镜像名为 `ghcr.io/imaubrey/acore`。
- **子命令名称不变**，只是程序名换成 `acore`：`acore run`（默认命令）、`acore version`、`acore api`、`acore convert pb`、`acore tls`、`acore uuid`、`acore x25519`、`acore wg`、`acore mldsa65`、`acore mlkem768`、`acore vlessenc`。见 [命令参数](/document/command.md)。
- **geodata 查找路径**（非 Windows）依次为：`ACORE_LOCATION_ASSET`（默认是可执行文件所在目录）、`/usr/local/share/acore/`、`/usr/share/acore/`、`/opt/share/acore/`。`/usr/local/share/xray/` 等旧目录不会被查找，请把 `geoip.dat`、`geosite.dat` 复制到新目录。Windows 只查找 `ACORE_LOCATION_ASSET` 或可执行文件所在目录。
- **默认配置**：未指定 `-confdir` 时，先看 `ACORE_LOCATION_CONFDIR` 指向的目录是否存在，存在就按配置目录读取。仍然没有任何配置文件时，Acore 依次查找工作目录下的 `config.json`、`config.jsonc`、`config.toml`、`config.yaml`、`config.yml`，再找 `ACORE_LOCATION_CONFIG`（默认是可执行文件所在目录）下的 `config.json`，都没有则从标准输入读取。

## 环境变量改名

所有环境变量的前缀从 `xray` 改为 `acore`。点分写法和全大写下划线写法都可以（`acore.location.asset` 等同于 `ACORE_LOCATION_ASSET`）。**旧的 `xray.*` / `XRAY_*` 不会被读取**，没有改名的变量会静默失效。

| 上游写法 | Acore 写法 |
| --- | --- |
| `XRAY_LOCATION_ASSET` | `ACORE_LOCATION_ASSET` |
| `XRAY_LOCATION_CONFIG` | `ACORE_LOCATION_CONFIG` |
| `XRAY_LOCATION_CONFDIR` | `ACORE_LOCATION_CONFDIR` |
| `XRAY_LOCATION_CERT` | `ACORE_LOCATION_CERT` |
| `XRAY_BUF_READV` | `ACORE_BUF_READV` |
| `XRAY_BUF_SPLICE` | `ACORE_BUF_SPLICE` |
| `XRAY_VMESS_PADDING` | `ACORE_VMESS_PADDING` |
| `XRAY_CONE_DISABLED` | `ACORE_CONE_DISABLED` |
| `XRAY_RAY_BUFFER_SIZE` | `ACORE_RAY_BUFFER_SIZE` |
| `XRAY_BROWSER_DIALER` | `ACORE_BROWSER_DIALER` |
| `XRAY_XUDP_SHOW` / `XRAY_XUDP_BASEKEY` | `ACORE_XUDP_SHOW` / `ACORE_XUDP_BASEKEY` |

完整列表（含 AXPath、REALITY 目标拨号限制等 Acore 新增变量）见 [环境变量](/config/features/env.md)。

## 配置兼容性

字段名与上游一致，大多数配置无需修改。下面几类需要处理。

### 会报错的写法

| 写法 | 处理 |
| --- | --- |
| `"network": "h2"` / `"h3"` / `"http"` | 改用 XHTTP（stream-one，H2/H3），见 [XHTTP](/config/transports/xhttp.md) |
| `"network": "quic"` | 改用 XHTTP（stream-one，H3） |
| `"security": "xtls"`（旧 XTLS） | 改用 TLS 或 REALITY 上的 `"flow": "xtls-rprx-vision"` |
| 顶层 `transport`（全局传输配置） | 写到各入站/出站的 `streamSettings` 中 |
| Freedom 的 `noise`（单个对象） | 改为 `noises` 数组 |
| Trojan 的 `flow` | 删除 |
| TLS 的 `serverNameToVerify` | 改为 `verifyPeerCertInNames` |

`grpc`、`ws`、`httpupgrade` 传输仍可使用，启动时会打印弃用提示。

### 路由与负载均衡

- 规则的 `outboundTag` / `balancerTag` 仍然可用，内部会并入统一的 `destination`。同一条规则里两者（或与 `destination`）取值不同会报错。
- **出站和负载均衡共用标签命名空间**：上游允许出站与负载均衡同名，Acore 会在启动时报错，需要改名。
- 负载均衡之间可以互相引用，但不能成环，成环会启动失败。
- 没有任何目标的规则必须设置 `ruleTag`。

详见 [路由](/config/routing.md)。

### observatory

Acore 只有一个 [`observatory`](/config/observatory.md)，`leastPing`、`leastLoad` 负载均衡策略都使用它。上游的 `burstObservatory` 不存在：**它会被当作未知字段静默忽略**（`ACORE_XRAY26_COMPAT` 能自动合并它，但用 `acore run -c` 加载文件时不生效，见[下文](#xray-26-配置兼容)）。请手动合并：

| `burstObservatory` 中的字段 | 改写到 `observatory` |
| --- | --- |
| `subjectSelector` | 合并进 `subjectSelector` |
| `pingConfig.destination` | `probeURL`（或 `testUrl`） |
| `pingConfig.interval` | `probeInterval`（或 `interval`） |

`observatory` 的默认值：探测地址 `https://connectivitycheck.gstatic.com/generate_204`，间隔 `10s`，失败重试间隔（`failedInterval`）`2s`，`failed` 为 `1`。需要 TCP 探测时设置 `"tcping": true`。

### Acore 没有的上游功能

- **上游已有、Acore 去掉的**：`sockopt.happyEyeballs`（请改用 [出站](/config/outbound.md) 的 `tcpConcurrent` / `tcpConcurrentTimeout` 并发拨号）和独立的 `burstObservatory`（见上文）。
- **上游在 Acore 派生点（`a54e1f2`）之后加入的**：`finalmask`、`masque` 与 `xdrive` 传输等。Acore 没有 `finalmask` 字段：Hysteria 的混淆和 QUIC 参数写在 `hysteriaSettings` 中，mKCP 的伪装和加密写在 `kcpSettings` 的 `header` / `seed` 中，TCP 分片和 UDP 噪声由 Freedom 出站的 `fragment` / `noises` 提供。后者只对由该 Freedom 出站自己转发的连接生效：其他出站通过 `sockopt.dialerProxy` 指向这个 Freedom 出站时，Acore 直接拨号，`fragment` / `noises` 不起作用（见 [Freedom](/config/outbounds/freedom.md)）。

加载器会静默忽略未知字段，所以 `finalmask`、`happyEyeballs`、`burstObservatory` 这类写法**不报错但不生效**；`"network": "masque"` / `"xdrive"` 则会报未知传输的错误。由 v2rayN / v2rayNG 生成的配置请按本节手动修改：下面的兼容改写在 `acore run -c` / `-confdir` 加载文件时不生效。

### API 与 protobuf

- gRPC API 的服务名前缀从 `xray.` 改为 `acore.`，例如 `acore.app.proxyman.command.HandlerService`、`acore.app.stats.command.StatsService`。按上游 proto 生成的客户端需要用 Acore 仓库 `go-main/` 下的 `.proto` 重新生成。
- protobuf 格式的配置同理，需要用 `acore convert pb` 重新生成，不能直接使用上游 Xray-core 生成的 `.pb` 文件。

### `version.min` / `version.max`

配置中的 [`version`](/config/version.md) 用于限定可运行的内核版本，按各段数字依次比较。比较对象就是 `acore version` 显示的版本号：v2026.11.29 起的发布显示日期版本（如 `2026.11.29`）；之前的 Acore 发布，以及用不含该改动的较早源码自行编译的程序，显示内部兼容版本 `25.12.8`。在 v2026.11.29 及以后的发布上，按上游 Xray-core 版本号写的 `max`（如 `"25.12.8"`）会让 Acore 拒绝启动，升级前请删除或改为日期格式；按上游版本号写的 `min` 总能满足，可以删除。

## Xray 26 配置兼容

v2rayN、v2rayNG 生成的是面向 Xray-core 26.x 的配置。设置环境变量 `ACORE_XRAY26_COMPAT=1`（或 `true`）后，Acore 的 JSON 加载器在解码之前先做一次改写：能表达的换成 Acore 写法，被丢弃或合并的项打印告警，不能表达的直接报错。改写只处理 `outbounds` 中各出站的 `streamSettings`，以及顶层的 `burstObservatory` / `observatory`；入站不做改写。未设置时配置原样加载。YAML / TOML / protobuf 配置不做改写。

::: warning 命令行加载文件时不生效
按当前代码，改写只发生在把 JSON 以字节流交给 `core.LoadConfig("json", …)` 的入口：以 Go 库方式调用 `core.StartInstance("json", …)` 的嵌入程序、移动端绑定 `go-main/mobile`（v2026.11.21-mux.1 起），以及运行时模式订阅刷新后构建出站的那一步。`acore run -c <文件>`、`-c stdin:` 和 `-confdir` 走 `infra/conf/serial` 的文件合并流程，**不做改写**，`-test`、`-dump` 和 Metrics 触发的重载也一样。这可能是代码缺陷，已另行报告。完整的入口列表见 [环境变量](/config/features/env.md#xray-26-配置兼容)。用命令行运行这类配置时，请对照下表手动修改。
:::

| Xray 26 写法 | 改写结果 |
| --- | --- |
| `sockopt.happyEyeballs` | 删除，告警 |
| `"network": "masque"` / `"xdrive"` | 报错 |
| `finalmask.quicParams`（仅 `hysteria` 传输） | 写入 `hysteriaSettings`：`congestion`、`brutalUp` → `up`、`brutalDown` → `down`、`udpHop.ports` / `udpHop.interval` → `udphop.port` / `udphop.interval`，接收窗口、空闲超时等同名字段原样复制；其他键告警后忽略；用于其他传输时报错 |
| `finalmask.udp` 的 `salamander`（仅 `hysteria`） | `hysteriaSettings.obfs = "salamander"` 与 `obfsPassword` |
| `finalmask.udp` 的 `mkcp-legacy`（仅 `kcp`） | `kcpSettings.header`（`wechat` 改为 `wechat-video`，`value` 作为 `domain`）或 `kcpSettings.seed` |
| `finalmask.udp` 的 `noise` | Freedom 的 `noises` |
| `finalmask.tcp` 的 `fragment` | Freedom 的 `fragment`（`packets`、`length`、`maxSplit`，`delay` → `interval`） |
| 其他 `finalmask` 类型 | 报错 |
| 传输写成别名（`hysteria2`、`hy2`、`mkcp`）时的 `quicParams`、`salamander`、`mkcp-legacy` | 报错：适配器按 `network` 的原文比较，只认 `hysteria` 和 `kcp` |
| `burstObservatory` | 合并进 `observatory`（见上文），告警 |
| `observatory.enableConcurrency` | 删除 |

`fragment` 和 `noise` 在 Acore 中属于 Freedom 出站，因此适配器会追加一个 Freedom 出站（标签 `acore-fragment`，设置不同时依次为 `acore-fragment-2`……），并把原出站的 `sockopt.dialerProxy` 指向它。如果原出站已经设置了 `dialerProxy`，则跳过这一步并告警。

**按当前代码，这样改写后分片和噪声并不生效**：`dialerProxy` 指向 Freedom 出站时，Acore 只采用该出站的 `sockopt`、`sendThrough`、`targetStrategy`、`domainStrategy` 与 `redirect`，然后直接拨号，不执行 Freedom 的转发流程，`fragment` / `noises` 不会被应用（`transport/internet/dialer.go` 的 `prepareFreedomDialerProxy`）。改写后的配置照常加载和拨号，只是没有分片和噪声。

实现见仓库 `go-main/main/json/xray26.go` 与 `go-main/infra/conf/xray26/adapt.go`。
