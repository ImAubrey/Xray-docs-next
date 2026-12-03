# 环境变量

Acore 支持通过环境变量调整资源路径、配置加载行为，以及少量底层开关。

下表中带点号形式的变量同时支持两种命名方式（先查点号形式，没有再查大写下划线形式）：

- 点号形式：如 `acore.location.asset`
- 大写下划线形式：如 `ACORE_LOCATION_ASSET`

::: warning 旧的 XRAY_* 变量不再生效
Acore 只读取 `acore.*` / `ACORE_*` 名字。上游 Xray-core 的 `xray.*` / `XRAY_*`（如 `XRAY_LOCATION_ASSET`、`XRAY_BROWSER_DIALER`）不会被读取，从上游迁移时请改名。
:::

| 变量（点号形式） | 大写下划线形式 | 默认 |
| --- | --- | --- |
| `acore.location.asset` | `ACORE_LOCATION_ASSET` | 可执行文件所在目录 |
| `acore.location.config` | `ACORE_LOCATION_CONFIG` | 可执行文件所在目录 |
| `acore.location.confdir` | `ACORE_LOCATION_CONFDIR` | 空 |
| `acore.location.cert` | `ACORE_LOCATION_CERT` | 可执行文件所在目录 |
| `acore.location.tool` | `ACORE_LOCATION_TOOL` | 可执行文件所在目录 |
| `acore.buf.readv` | `ACORE_BUF_READV` | 启用 |
| `acore.buf.splice` | `ACORE_BUF_SPLICE` | 启用 |
| `acore.buf.splice.speed` | `ACORE_BUF_SPLICE_SPEED` | 启用 |
| `acore.vmess.padding` | `ACORE_VMESS_PADDING` | 未设置 |
| `acore.cone.disabled` | `ACORE_CONE_DISABLED` | 未设置（Cone 开启） |
| `acore.ray.buffer.size` | `ACORE_RAY_BUFFER_SIZE` | 按 CPU 架构 |
| `acore.browser.dialer` | `ACORE_BROWSER_DIALER` | 空（关闭） |
| `acore.xudp.show` | `ACORE_XUDP_SHOW` | 关闭 |
| `acore.xudp.basekey` | `ACORE_XUDP_BASEKEY` | 空 |
| `acore.tun.fd` | `ACORE_TUN_FD` | 空 |
| `acore.udp.gso.max_size` | `ACORE_UDP_GSO_MAX_SIZE` | `65535` |
| `acore.reality.dest_dial.max_concurrency` | `ACORE_REALITY_DEST_DIAL_MAX_CONCURRENCY` | `0`（不限制） |
| `acore.reality.dest_dial.max_qps` | `ACORE_REALITY_DEST_DIAL_MAX_QPS` | `0`（不限制） |
| `acore.axpath.receive_credit_mb` | `ACORE_AXPATH_RECEIVE_CREDIT_MB` | `1024` |
| `acore.axpath.max_server_sessions` | `ACORE_AXPATH_MAX_SERVER_SESSIONS` | `1024` |
| `acore.axpath.max_pending_handshakes` | `ACORE_AXPATH_MAX_PENDING_HANDSHAKES` | `256` |
| — | `ACORE_AXPATH_IDLE_SUBFLOWS` | `1` |
| — | `ACORE_MUX_WARM_HOLD_SEC` | `300` |
| — | `ACORE_XRAY26_COMPAT` | 未设置 |
| — | `LOG_MEMORY_LINES` | `2000` |
| — | `SETTINGS_FILE` | 空（自动确定位置） |
| — | `UI_STATE_FILE` | 空（UI 状态写入 `acore.ui.*`） |
| — | `LOG_FILE`、`BALANCER_TAGS`、`ACORE_GRPC`、`ACORE_METRICS`、`RESTART_COMMAND` | 空 |
| — | `OBSERVATORY_PROBE_MODE` | `tcp` |
| — | `HYSTERIA_BRUTAL_DEBUG`、`HYSTERIA_BBR_DEBUG` | 关闭 |

点号形式一栏为“—”的变量由代码直接读取，只认表中这一种写法。

## 资源文件路径（geoip/geosite 等） {:#资源文件路径}

- 名称：`acore.location.asset` 或 `ACORE_LOCATION_ASSET`
- 默认值：Acore 可执行文件所在目录

用于指定资源文件目录（如 `geoip.dat`、`geosite.dat`，以及路由中 `ext:文件:标签` 引用的文件）。[订阅](../subscription.md) 下载的数据文件也写入这里。

在非 Windows 系统上，当资源文件不在上述目录时，还会按顺序尝试以下位置（找到即停止）：

- `/usr/local/share/acore/`
- `/usr/share/acore/`
- `/opt/share/acore/`

Windows 上只在上述目录中查找。

## 配置文件目录（config.json）

- 名称：`acore.location.config` 或 `ACORE_LOCATION_CONFIG`
- 默认值：Acore 可执行文件所在目录

该环境变量指定一个目录，Acore 会在其中查找 `config.json`。

::: tip
`acore run` 在未指定 `-c/-config`（且没有可用的 `confdir`）时，会先在工作目录依次查找 `config.json`、`config.jsonc`、`config.toml`、`config.yaml`、`config.yml`，再回退到此处的 `config.json`，最后才会从 STDIN 读取。详见 [命令参数](../../document/command.md)。
:::

## 多配置目录（confdir）

- 名称：`acore.location.confdir` 或 `ACORE_LOCATION_CONFDIR`
- 默认值：`""`

当使用 `acore run` 且未通过 `-confdir` 参数给出一个存在的目录时，如果该变量指向一个存在的目录，Acore 会读取该目录下所有可识别格式（`json/jsonc/yaml/yml/toml`）的文件，并按文件名排序依次合并（规则见 [多文件配置](./multiple.md)）。

::: warning
`confdir` 同时包含 JSON（`*.json/*.jsonc`）与 YAML（`*.yaml/*.yml`）文件会直接报错。
:::

## 证书文件目录（相对路径解析）

- 名称：`acore.location.cert` 或 `ACORE_LOCATION_CERT`
- 默认值：Acore 可执行文件所在目录

当 `tlsSettings` 等位置引用证书文件（如 `certificateFile` / `keyFile`）且填写的是**相对路径**时，将相对于此目录查找；绝对路径不受影响。

## 工具目录（xctl 等）

- 名称：`acore.location.tool` 或 `ACORE_LOCATION_TOOL`
- 默认值：Acore 可执行文件所在目录

用于定位外部工具（如 `xctl`）：先在该目录下查找，找不到时再尝试系统 `PATH`。这是从上游保留的变量，目前 `acore` 自身的命令不调用外部工具。

## 读写优化开关（readv / splice）

### `readv` 读取优化

- 名称：`acore.buf.readv` 或 `ACORE_BUF_READV`
- 默认值：启用（未设置、或值为 `auto` / `enable`）

用于控制是否对符合条件的连接启用 `readv(2)` 读优化。将其设置为其它任意值（如 `disable`）可禁用该优化。

### `splice` 零拷贝（Freedom）

- 名称：`acore.buf.splice` 或 `ACORE_BUF_SPLICE`
- 默认值：启用（未设置、或值为 `auto` / `enable`）

用于控制 Freedom 出站在满足条件时是否启用 splice/零拷贝链路转发。将其设置为其它任意值（如 `disable`）可禁用该优化。splice 只在 Linux 与 Android 上使用。

满足协议交接、缓冲区排空和底层连接条件后立即尝试 splice。Vision 的读、写方向分别发布就绪状态；写方向必须等当前写入成功返回后才允许接管。普通 TLS/REALITY 握手完成不等于允许绕过加密层。

带防火墙 flow 观察器的连接保留用户态观察链路，不绕过 `Read`/`Write` 检测；仅启用防火墙但该连接未创建观察器，不影响 splice。限速、活动计时、连接统计和取消操作继续生效。

### `splice` 限速

- 名称：`acore.buf.splice.speed` 或 `ACORE_BUF_SPLICE_SPEED`
- 默认值：启用（未设置、或值为 `auto` / `enable` / `enabled` / `true` / `1` / `yes` / `on`）

控制带[防火墙](../firewall.md)限速的连接能否继续走 splice。启用时，每个限速方向从最多 64 KiB 一批开始，持续高速转发时可以增至 128 或 256 KiB，每批仍受 `burstBytes` 限制。大 pipe 数量有上限，连接空闲时释放额外容量。设置为 `disable` / `disabled` / `false` / `0` / `no` / `off` 时，带限速器的方向改走用户态复制。其他取值按默认处理。

## VMess Padding 强制开关

- 名称：`acore.vmess.padding` 或 `ACORE_VMESS_PADDING`
- 默认值：不设置（按 VMess 安全类型的默认行为）

只要设置了该变量（不论取值），VMess 出站会强制启用全局 padding（主要影响 `security: "none"` 等默认不加 padding 的场景）。

## UDP Cone 行为开关

- 名称：`acore.cone.disabled` 或 `ACORE_CONE_DISABLED`
- 默认值：不禁用（Cone 开启）

当值**严格等于** `true` 时禁用 Cone 行为。影响 Socks、Shadowsocks、Trojan 等 UDP 入站的会话映射方式，VMess 出站与未使用 Vision 流控的 VLESS 出站对 UDP（53、443 端口除外）是否使用 XUDP（VLESS 使用 `xtls-rprx-vision` 时 UDP 始终走 XUDP），以及 XUDP 的 globalID 生成。

## 默认缓存大小（Policy）

- 名称：`acore.ray.buffer.size` 或 `ACORE_RAY_BUFFER_SIZE`

设置默认的 `policy.bufferSize`（单位 MB）；设为 `0` 表示不限制。未设置时按 CPU 架构取默认值：`arm`、`mips`、`mipsle` 为 0，`arm64`、`mips64`、`mips64le` 为 4 KB，其他架构为 512 KB。详见 [本地策略](../policy.md)。

## Browser Dialer

- 名称：`acore.browser.dialer` 或 `ACORE_BROWSER_DIALER`

当设置为监听地址（如 `127.0.0.1:8080`）时启用 Browser Dialer。详见 [Browser Dialer](./browser_dialer.md)。

## XUDP 调试

### 输出调试日志

- 名称：`acore.xudp.show` 或 `ACORE_XUDP_SHOW`
- 默认值：关闭

当值为 `true`（大小写不敏感）时，输出 XUDP 的调试信息（如 globalID）。

### 固定 BaseKey

- 名称：`acore.xudp.basekey` 或 `ACORE_XUDP_BASEKEY`
- 默认值：空（globalID 为来源地址的无密钥 BLAKE3 摘要）

用作 XUDP globalID 的 BLAKE3 密钥。必须为 **32 字节**的 Base64-URL（Raw，无 `=`）编码；值非法会导致 Acore 在启动后约 100 ms 时 panic 退出。

## TUN 文件描述符

- 名称：`acore.tun.fd` 或 `ACORE_TUN_FD`
- 默认值：空

把一个已经打开的 TUN 设备文件描述符交给 [`tun` 入站](../inbounds/tun.md)，而不是由 Acore 自己创建网卡：

- Linux：可选。描述符必须 ≥ 3，必须是使用 `IFF_NO_PI` 的 TUN 设备，否则报错。`tun` 入站写了 `name` 时，设备名称必须与它一致，否则报错；设置了该变量且 `name` 留空时，Acore 不生成名称，也不检查名称。
- Android：必须提供（来自 VpnService）；Android 上 Acore 不自行创建网卡。
- iOS / macOS：设置后使用 NetworkExtension 提供的描述符。

其他平台不读取该变量。

## UDP GSO 上限

- 名称：`acore.udp.gso.max_size` 或 `ACORE_UDP_GSO_MAX_SIZE`
- 默认值：`65535`

仅 Linux。批量发送发往同一目标的 UDP 包时，使用 UDP GSO 合并写入的单次最大字节数，取值范围 0–65535（超出范围会被截断）。设为 `0` 关闭 GSO，改用普通的批量发送。系统不支持 GSO 时会自动回退。

## REALITY 回落拨号限制

- 名称：`acore.reality.dest_dial.max_concurrency` 或 `ACORE_REALITY_DEST_DIAL_MAX_CONCURRENCY`
- 名称：`acore.reality.dest_dial.max_qps` 或 `ACORE_REALITY_DEST_DIAL_MAX_QPS`
- 默认值：均为 `0`（不限制）

REALITY 服务端会把未通过验证的连接转发给 `target`。这两个变量按 target 地址分别限制同时打开的回落连接数（整数）和每秒新建的回落连接数（可以是小数），超出时新连接排队等待。用于在服务器遭到大量探测时避免压垮被借用的站点。详见 [RealityObject](../transport.md#realityobject)。

## AXPath 资源上限

在进程启动时读取一次，作用于整个进程内的 [AXPath](../transports/axpath.md)：

- `acore.axpath.receive_credit_mb` / `ACORE_AXPATH_RECEIVE_CREDIT_MB`：接收缓冲预算，单位 MiB，默认 `1024`，最大 `1048576`。每个会话在存续期间从中预留自己的接收窗口；默认 4 条子流时一个会话预留 16 MiB，1 GiB 预算可容纳 64 个会话。
- `acore.axpath.max_server_sessions` / `ACORE_AXPATH_MAX_SERVER_SESSIONS`：作为服务端接受的会话数上限，默认 `1024`，最大 `1048576`。
- `acore.axpath.max_pending_handshakes` / `ACORE_AXPATH_MAX_PENDING_HANDSHAKES`：每个 AXPath 监听同时处理的子流握手数，默认 `256`，最大 `65536`。

大于最大值时按最大值处理；不是整数、为 0 或负数时使用默认值，并打印告警。达到上限被拒绝的连接会在日志中提示应调大哪个变量。

## AXPath 空闲子流数

- 名称：`ACORE_AXPATH_IDLE_SUBFLOWS`（只有这一种写法）
- 默认值：`1`

仅客户端。Mux 报告会话上没有活动流时，[AXPath](../transports/axpath.md) 会话只保留这么多条子流（`booster` 路径最先关闭），有新流时立即并行补齐。取值 0–255，`0` 表示不收缩；不小于会话子流数时效果相同。不是整数或超出范围时使用默认值。在进程启动时读取一次。v2026.11.21-mux.1 起提供。

## Mux 保温时间

- 名称：`ACORE_MUX_WARM_HOLD_SEC`（只有这一种写法）
- 默认值：`300`（秒）

启用 [Mux](../outbound.md#muxobject) 的出站在最后一个流结束后，保留一条空闲的底层连接这么多秒，下一批请求可以直接复用它，不必重新建立 TCP、TLS/REALITY 和代理握手；保留期间约每 48 秒发送一次 Mux 保活帧，并告知底层传输当前没有活动流（AXPath 据此收缩子流，见上一节）。其他空闲连接仍按原来的方式关闭。`0` 关闭保温（空闲连接在两个检查周期，约 16–32 秒后关闭）；上限 24 小时，超过按 24 小时处理；不是整数或为负数时使用默认值。在进程启动时读取一次。v2026.11.21-mux.1 起提供。

## Metrics 与 UI 面板

这些变量只在配置了 [`metrics`](../metrics.md) 时有意义：

- `LOG_MEMORY_LINES`：内存日志缓冲区保留的行数，供 `GET /logs`、`/logs/stream` 和面板读取，默认 `2000`；不是正整数时使用默认值。见 [日志](../log.md#运行时调整)。
- `SETTINGS_FILE`：UI 设置文件（`acore.ui.*`）的路径，相对路径按启动时的工作目录解析；未设置时的查找顺序见 [UI 面板](../ui.md#核心侧-ui-文件)。
- `UI_STATE_FILE`：把 UI 状态写到单独的文件，而不是 `acore.ui.*`。不要把它放进 `-confdir` 目录。
- `LOG_FILE`、`BALANCER_TAGS`（逗号分隔）、`OBSERVATORY_PROBE_MODE`（`tcp` 或 `http`，其他取值按 `tcp`）、`ACORE_GRPC`、`ACORE_METRICS`、`RESTART_COMMAND`：UI 设置文件中对应字段（`logFile`、`balancerTags`、`probeMode`、`acoreGrpc`、`acoreMetrics`、`restartCommand`）未写入时的默认值，含义见 [UI 设置字段](../ui.md#ui-设置字段)。

## Hysteria 拥塞控制调试

- 名称：`HYSTERIA_BRUTAL_DEBUG`、`HYSTERIA_BBR_DEBUG`
- 默认值：关闭

设为 `true`、`1` 等 Go 能解析为真的值时，[Hysteria](../transports/hysteria.md) 的 Brutal 或 BBR 拥塞控制把调试信息直接打印到标准输出（不经过日志模块）。只用于排查问题。

## 在配置中引用环境变量

端口字段（如入站的 `port`）和地址字段（如入站的 `listen`、出站服务器的 `address`）可以写成 `"env:变量名"`，加载配置时读取该环境变量的值，变量名的点号形式和大写下划线形式都可以。细节见 [入站代理](../inbound.md)。

## 上游 Xray-core 26 配置兼容 {:#xray-26-配置兼容}

- 名称：`ACORE_XRAY26_COMPAT`（只有这一种写法）
- 默认值：未设置（不改写）

设为 `1` 或 `true`（不区分大小写）时，Acore 的 JSON 加载器在解码前先把面向上游 Xray-core 26.x 的配置（v2rayN、v2rayNG 生成的写法）改写成 Acore 能表达的形式：能表达的直接改写，被丢弃或合并的项（如 `sockopt.happyEyeballs`、`burstObservatory`）打印告警，不能表达的（如 `masque`、`xdrive` 传输）直接报错。改写内容见 [从 Xray-core 迁移](/about/migrate.md#xray-26-配置兼容)。

::: warning 作用范围：命令行加载文件时不生效
适配器只在 `go-main/main/json/json.go` 注册的 JSON 加载器里调用。按当前代码，实际经过改写的只有把 JSON 以字节流（`io.Reader`）交给 `core.LoadConfig("json", …)` 的入口：

- 以 Go 库方式嵌入 Acore 并调用 `core.StartInstance("json", 配置字节)` 的程序（需导入 `main/distro/all` 或 `main/json`）；
- 移动端绑定 `go-main/mobile`（v2026.11.21-mux.1 起）的 `Start` 与 `Check`；
- 运行时模式的[订阅](../subscription.md)每次刷新后构建出站的那一步（`core/subscription_runtime.go`）。

以下入口**不改写**：

- `acore run` 用 `-c`（包括 `-c stdin:`）或 `-confdir` 读取配置，以及 `-test`、`-dump`。它们走 `core.LoadConfig` 的文件分支（`core.ConfigBuilderForFiles`，即 `infra/conf/serial.BuildConfig`），不经过该加载器；
- [Metrics](../metrics.md) 触发的重载与重启、`acore api adi` / `ado` 等读取 JSON 的子命令、加载时模式的订阅；
- YAML、TOML、protobuf 配置。

命令行加载文件时不生效，这可能是代码缺陷，已另行报告。以 `acore run -c` 读取配置文件来启动内核的客户端因此得不到改写，请按 [从 Xray-core 迁移](/about/migrate.md#xray-26-配置兼容) 手动修改配置。

另外，即使改写生效，`finalmask` 中的 TCP 分片（`fragment`）与 UDP 噪声（`noise`）也只是被改写成“Freedom 出站 + `sockopt.dialerProxy`”。`dialerProxy` 指向 Freedom 出站时 Acore 直接拨号，不执行该出站的转发流程（见 [SockoptObject](../transport.md#sockoptobject) 的 `dialerProxy`），所以这些 `fragment` / `noises` 不会生效。
:::
