# UI 面板

Acore 的面板 **acore-dash** 是一个纯静态的网页前端，用于查看连接、节点与负载均衡、路由与防火墙规则、日志、访问历史，并提供配置编辑、热重载与重启等操作。它没有独立的后端，浏览器直接调用内核的 [Metrics](/config/metrics.md) HTTP API。

## 组成与数据流

- 前端源码：仓库 `ui/dash/acore-dash`（React + Vite），发布包为 `acore-dash.zip`。
- 后端：内核的 `metrics` 模块，需要在配置中启用 [`metrics`](/config/metrics.md)（建议同时设置 `access_key`）。

仓库中的 `ui/web` 是较早的单文件前端，发布包不包含它；本页只描述 acore-dash。

数据流：

1. 用任意静态文件服务器托管 acore-dash 的构建产物并在浏览器中打开（产物使用相对路径，可以放在子路径下）；
2. 在页面中填写 metrics 地址（例如 `http://127.0.0.1:11111`）和访问密钥；
3. 浏览器带着 `X-Access-Key` 请求头直接访问 metrics 接口。metrics 响应带 `Access-Control-Allow-Origin: *`，因此面板可以部署在与内核不同的源上。

页面填写的地址、密钥、刷新间隔、未保存的规则草稿等保存在浏览器本地存储中，只对当前浏览器有效。

::: warning
访问历史接口的跨源规则更严格：未设置 `access_key` 时，只接受来自回环地址且同源的请求。远程使用面板的历史页时，请设置 `access_key`。
:::

## 启动与构建

```bash
cd ui/dash/acore-dash
npm ci
npm run build     # 产物在 dist/
```

本地开发：

```bash
npm run dev       # 监听 0.0.0.0:5173
```

构建产物默认把 API 地址视为与页面同源（适合用反向代理把面板和 metrics 放在同一个站点下），也可以在页面中改填任意 metrics 地址；构建时可用环境变量 `VITE_API_BASE` 指定默认的 API 地址。开发模式下，前端默认请求同源的 `/api`，Vite 把 `/api/*` 去掉前缀后代理到 `VITE_API_PROXY_TARGET`（默认 `http://localhost:5100`）。

## 规则预览

在规则页顶部选择 **规则与防火墙**，展开 **路由规则 → 工具** 并点击 **IP / 域名查询**，打开独立悬浮窗。输入域名、IPv4 或 IPv6 后点击 **Query**，查看当前路由规则引用的各个 GeoSite / GeoIP 数据库、命中的分类及关联规则。支持 `geosite:`、`geoip:` 和 `ext:` / `ext-domain:` / `ext-ip:` 引用；同一目标可以同时命中多个库。工具中还可重新加载配置和查看配置路径；搜索与新增规则位于主栏。

悬浮窗可以拖动、最小化和关闭，不阻挡规则页操作。域名只查询 GeoSite，IP 只查询 GeoIP，不执行 DNS 解析。分类归属与引用条件分别显示，属性过滤（如 `@ads`）和反向引用（`!`）按各自条件计算；这不是最终路由判定，其他条件和规则顺序仍会影响实际路由。

查询使用已加载规则中的数据库引用及当前数据库文件，不包含浏览器中未保存的草稿。单个文件读取失败时，其余库仍返回结果。连接的内核需要支持 `GET /rules/preview`；旧版内核会显示升级提示。

## 自定义协议识别

在规则页顶部选择 **Protocol 协议定义**，查看内置协议并新增、编辑、校验和保存自定义识别特征；保存后整组定义立即切换，规则仍在路由或防火墙中单独配置。步骤、示例和旧内核兼容说明见[自定义协议识别](/config/protocol-definitions.md)。

## 核心侧 UI 文件

metrics 会维护一个 UI 设置文件，同时保存 UI 设置与 UI 状态：

- `acore.ui.json`：UI/metrics 设置，以及 UI 状态（`controller.uiState`），分别通过 `/settings` 与 `/ui/state` 读写。
- 当主配置文件（包含 `log` 的那份）为 YAML 时，改为写入 `acore.ui.yaml`（扩展名为 `.yml` 时为 `acore.ui.yml`）。

文件位置按以下顺序确定：

1. 环境变量 `SETTINGS_FILE`（相对路径按启动工作目录解析）；
2. 使用 `-confdir` 启动时，放在该目录中；
3. 否则放在主配置文件所在目录；
4. 再否则放在启动工作目录。

文件格式只看文件名：以 `.yaml` 或 `.yml` 结尾时按 YAML 读写，其他文件名（包括 `.toml`）一律按 JSON 读写。所以用 `SETTINGS_FILE` 指定 `.toml` 文件时，里面要写 JSON，不支持 TOML 语法。

设置文件存在但解析不了时（例如 JSON 被截断、YAML 有语法错误，或者在 `.toml` 文件里写了 TOML），内核加载它时记一条警告日志，并且不会改动这个文件：之后通过 `/settings`、`/ui/state` 及对应 gRPC 接口的保存都会失败，错误信息里写明文件路径和解析错误，而不是用默认值把文件原有内容覆盖掉。把文件修好后，下一次读取设置（打开或刷新面板，或请求 `GET /settings`）会重新加载它，保存随之恢复正常；运行期间文件被改坏时，也是从下一次读取设置起拒绝保存。文件不存在不算错误，第一次保存时会创建它。

加载 `-confdir` 时会跳过 `acore.ui.json` / `acore.ui.yaml` / `acore.ui.yml`，它们不会被当作配置片段合并。

若需要使用独立的 UI 状态文件（兼容旧版），可通过环境变量 `UI_STATE_FILE` 指定，此时 UI 状态不再写入 `acore.ui.*`。

::: warning
使用独立 UI 状态文件（`UI_STATE_FILE`）时，请不要把它放进 `-confdir` 目录。
:::

### UI 设置字段

`/settings` 读写的字段如下，括号内为未写入文件时的默认值来源（环境变量）：

- `logFile`（`LOG_FILE`）：`/logs` 读取的日志文件；为空时读取内存日志缓冲区。
- `balancerTags`（`BALANCER_TAGS`，逗号分隔）：`/nodes` 只返回这些负载均衡组。
- `probeMode`（`OBSERVATORY_PROBE_MODE`）：`tcp` 或 `http`；没有可控制的 observatory 时，`/observatory/probe` 读写这个值。
- `acoreGrpc`（`ACORE_GRPC`）、`acoreMetrics`（`ACORE_METRICS`）、`restartCommand`（`RESTART_COMMAND`）：仅保存，供外部工具使用，内核不读取。

### UI 状态

UI 状态是面板自己的数据（如节点页的选择）。其中负载均衡器的手动选择会在内核启动时恢复为覆盖目标：通过 `POST /balancer/override` 设置的覆盖会写入这里，重启后仍然生效，见 [负载均衡](/config/balancer.md#运行时覆盖)。

## 面板使用的接口

面板使用的全部是 metrics 的 HTTP 接口，包括连接（`/connections*`）、节点与负载均衡（`/nodes`、`/balancer/override`、`/observatory/probe*`）、规则（`/rules`、`/rules/runtime`、`/rules/preview`）、配置读写（`/config/*`）、DNS（`/dns/*`）、设置与状态（`/settings`、`/ui/state`）、日志（`/logs*`）、控制（`/core/hotreload`、`/core/restart`）和访问历史（`/access-history/*`）。

接口详情请参考 [Metrics](/config/metrics.md)。
