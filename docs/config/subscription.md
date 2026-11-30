# 订阅（Subscription）

订阅用于从外部来源拉取出站节点或数据库文件，在加载配置时合并，或在运行时定时刷新。

目前订阅分三类：

- `full`：预留接口，暂未实现（会记录 warning 并忽略）
- `outbound`：拉取并合并 `outbounds`
- `database`：下载并写入资源目录中的数据库文件（默认是 `geoip.dat` / `geosite.dat` / `ja4.db`，也可以指定自定义文件名）

## SubscriptionObject

```jsonc
{
  "subscription": {
    "subscription-inbound": "sub-in",
    "outbound": [
      {
        "name": "mySub",
        "url": "https://example.com/sub",
        "format": "auto",
        "tagPrefix": "sub-",
        "insert": "tail",
        "interval": "30m",
        "observatory": {
          "enabled": true,
          "testUrl": "https://connectivitycheck.gstatic.com/generate_204"
        },
        "enabled": true
      }
    ],
    "database": [
      {
        "type": "geoip",
        "url": "https://example.com/geoip.dat",
        "interval": "24h",
        "enabled": true
      },
      {
        "type": "geosite",
        "url": "https://example.com/geosite.dat",
        "file": "adguard-geosite.dat",
        "cron": "0 3 * * *",
        "enabled": true
      },
      {
        "type": "ja4",
        "url": "https://example.com/ja4.db",
        "interval": "24h",
        "enabled": true
      }
    ]
  }
}
```

::: tip
`subscription.outbound` / `subscription.full` / `subscription.database` 均支持写成“单个对象”或“数组”两种形式。

合并多个配置文件时，`subscription` 不会整体覆盖：`subscription-inbound` 以后者为准，三个数组依次拼接。
:::

> `subscription-inbound`: string

（可选）订阅拉取/更新使用的“虚拟 inboundTag”。配置后：

- 订阅在运行时拉取，HTTP 请求通过 Acore 内部路由模块发起，路由规则可通过 `inboundTag` 匹配该流量并选择出站（例如让订阅走代理）；
- 所有已启用的 `outbound` 与 `database` 订阅都转为运行时模式（见下文）。

未配置时，HTTP 拉取使用系统网络直接请求，不进入 Acore 路由模块。

无论哪种方式，HTTP 请求的超时都是 30 秒，响应状态码不是 2xx 时视为失败。

## OutboundSubscriptionObject

`subscription.outbound` 用于将订阅内容解析为一组 `outbounds` 并合并到当前配置。

> `name`: string

订阅名称，用于生成默认 tag、标记托管出站和日志标识。为空时使用 `subscription`。

> `url`: string

订阅来源：

- `http://` / `https://`
- 本地文件路径（绝对路径或相对路径），也可以写成 `file://<路径>`
- Base64 编码的地址，见 [URL 为 Base64 的情况](#url-为-base64-的情况)
- 不允许 `stdin:`

相对路径按以下顺序查找第一个存在的文件（都不存在时使用第一个目录）：

- `acore run -confdir <dir>` 的 `dir`
- 配置文件所在目录（多个配置文件时要求都在同一目录）
- 启动时的工作目录

> `format`: string

订阅内容格式：

- `auto`（默认）：根据 `url` 的扩展名推断（`.yaml/.yml` 先按 YAML 解析）；YAML 失败或其他情况按 JSON 解析；仍失败时按标准 share 订阅解析
- `json` / `jsonc`：JSON / JSONC
- `yaml` / `yml`：YAML（先转换为 JSON 再解析）
- `share` / `sharelink` / `sharelinks` / `base64` / `b64` / `acore`：标准 share 订阅（见下文）

无法识别的取值会报错。旧写法 `xray` 已不再接受，请改用 `share`（或 `acore`）。

::: warning
订阅目前不支持 TOML。即使文件扩展名为 `.toml`，`format=auto` 也无法正确解析。
:::

> `tagPrefix`: string

为订阅生成的 outbound `tag` 添加统一前缀（建议用来避免与本地 outbounds 冲突）。

> `insert`: "head" | "tail"

加载时合并的位置：

- `tail`（默认，亦接受 `append`）：追加到现有 `outbounds` 末尾
- `head`（亦接受 `prepend`）：插入到现有 `outbounds` 前面

其他取值会报错。运行时模式下出站直接注册到运行中的实例，`insert` 不影响选路。

> `enabled`: true | false

是否启用该订阅。默认 `true`。

> `observatory`: true | false | object

（可选）为该订阅启用 observatory 集成。

- 启用后：该订阅每次刷新成功后，会把本次生成的节点 tag 注入 observatory 的观测目标（等价于动态加入 `subjectSelector`），并立即触发一轮探测
- `true` 等价于 `{ "enabled": true }`；也接受字符串 `"true"` / `"false"` 等
- 对象形式：
  - `enabled`: true | false（对象中省略时为 `true`）
  - `testUrl`: string（可选，该订阅节点专用的探测地址）
  - `testURL` / `probeURL`: `testUrl` 的兼容别名
- 未配置订阅级 `testUrl` 时：使用顶层 `observatory.testUrl`（若也未配置，使用 observatory 内置默认值）

::: tip
配置中没有顶层 `observatory` 时，Acore 会按默认值自动创建一个并记录 warning，订阅节点因此会被实际探测。详见 [连接观测](/config/observatory.md)。
:::

> `interval`: string

（可选）运行时定时刷新间隔，Go 时长格式（例如 `"10m"` / `"1h"`）。与 `cron` / `crontab` 互斥，同时设置会报错。

> `cron`: string

（可选）运行时定时刷新（crontab 表达式，标准 5 段：`分 时 日 月 周`，例如 `"0 3 * * *"`）。也支持 `@daily` / `@weekly` / `@every 1h` 等描述符。

别名：`crontab`。

### 加载时模式与运行时模式

满足以下任一条件时，该订阅为**运行时模式**，否则为**加载时模式**：

- 配置了 `subscription.subscription-inbound`
- 设置了 `interval` 或 `cron` / `crontab`
- 启用了 `observatory`（仅 `outbound` 订阅）

加载时模式：在加载配置时拉取并合并，拉取或解析失败会导致启动失败。合并后的配置里不再保留这些订阅项。

运行时模式：

- 内核启动后立即做一次刷新，之后按 `interval` / `cron` 定时刷新。
- 首次刷新失败且没有定时计划时，每 1 分钟重试一次，直到成功；有定时计划时等待下一次计划。
- 刷新成功后，按 tag 增删、替换本订阅托管的出站：本次结果中不再出现的旧出站会被移除；与非本订阅托管的出站 tag 冲突时跳过该节点并记录 warning。
- 刷新得到的出站会写回启动配置文件（JSON / JSONC / YAML 中第一个含 `outbounds` 的文件）中，带上 `managed` 标记，下次启动时直接可用。
- 刷新失败只记录 warning，不影响运行中的实例。

## DatabaseSubscriptionObject

`subscription.database` 用于下载并写入资源目录中的数据库文件：

- `geoip.dat`（`geoip:` 规则使用）
- `geosite.dat`（`geosite:` 规则使用）
- `ja4.db`（`routing.rules.attrs.ja4` 规则使用）

> `type`: "geoip" | "geosite" | "ja4"

数据库类型，**必填**：

- `geoip`：默认写入 `geoip.dat`
- `geosite`：默认写入 `geosite.dat`
- `ja4`：默认写入 `ja4.db`

> `file`: string

（可选）指定下载后的文件名。为空时按 `type` 使用默认文件名；指定后可让第三方数据库与默认数据库并存。

例如，`geosite` 数据库可以写入 `adguard-geosite.dat`，之后在路由规则中通过 `ext:adguard-geosite.dat:ADGUARD-BLOCK` 引用。

`file` 只能是资源目录下的单层文件名，不能包含 `/`、`\`、`:`，不能是绝对路径、`.` 或 `..`，以避免数据库订阅写出资源目录。

> `sourceType`: "auto" | "db"

（可选，仅 `type=ja4` 生效）订阅源内容类型。也可使用别名字段 `format`，优先级为 `sourceType` > `format`。

- `auto`（默认）、`db`：要求内容是已编译的二进制 JA4 数据库，校验通过后原样写入；
- `json`：已不再支持，会报错。Acore 不再在订阅时把 JSON / 文本编译为 `ja4.db`，请提供预先编译好的二进制文件。

> `url`: string

订阅来源。支持 `http://` / `https://` / 本地文件路径 / Base64 编码地址；相对路径解析规则同 `subscription.outbound.url`。不允许 `stdin:`。

> `enabled`: true | false

是否启用该订阅。默认 `true`。

> `interval`: string

（可选）运行时定时刷新间隔（例如 `"24h"`）。与 `cron` / `crontab` 互斥。

> `cron`: string

（可选）运行时定时刷新。别名：`crontab`。

落盘位置：

- 下载成功后以 `file` 指定的名称写入资源目录；未指定 `file` 时使用按 `type` 推导的默认文件名。资源目录由环境变量 `ACORE_LOCATION_ASSET`（`acore.location.asset`）决定，详见 [环境变量](/config/features/env.md)。
- 写入采用原子替换：先写临时文件 `<文件名>.tmp`，再 `rename` 覆盖，避免半写入文件。

### JA4 数据库订阅流程

<a id="ja4-subscription-compile-flow"></a>

当 `subscription.database[].type` 为 `ja4` 时：

1. **执行时机**：没有运行时条件（`subscription-inbound` / `interval` / `cron`）时，在加载配置时拉取并写入（`infra/conf/subscription.go`）；否则由运行时订阅模块首次刷新并定时刷新（`core/subscription_runtime.go`）。
2. **拉取内容**：支持 `http://` / `https://` / 本地文件路径，不允许 `stdin:`。
3. **校验**：调用 `ja4db.PrepareForSubscription(body, sourceType)`（`common/ja4db/db.go`），只接受已编译的二进制 JA4 数据库，并检查其中的 `all` 标签索引可读。内容不是二进制格式时，加载时模式下启动失败，运行时模式下本次刷新失败。
4. **写入**：原子替换资源目录中的 `ja4.db`（或 `file` 指定的文件名）。
5. **路由使用**：`routing.rules.attrs.ja4` 可以直接写 JA4 指纹（精确匹配），也可以写标签（在 `ja4.db` 中查该标签的指纹集合，建立哈希索引匹配），见 [路由](/config/routing.md)（`app/router/condition.go`、`app/router/ja4_db_matcher.go`）。

::: warning
覆盖数据库文件后，已经构建好的路由规则不会自动重建；需要重启内核，或通过 Metrics `/core/hotreload` 重载路由后才会使用新的数据。
:::

## 订阅内容格式

### JSON / JSONC

支持两种结构：

1. 直接是 outbounds 列表：

```jsonc
[
  { "protocol": "freedom", "tag": "direct" },
  { "protocol": "blackhole", "tag": "block" }
]
```

2. 包装为对象（只读取其中的 `outbounds`）：

```jsonc
{
  "outbounds": [{ "protocol": "freedom", "tag": "direct" }]
}
```

::: details JSON 返回示例（包含 streamSettings）
```jsonc
[
  {
    "tag": "sub-vless-ws-tls",
    "protocol": "vless",
    "settings": {
      "address": "vless.example.com",
      "port": 443,
      "id": "d4b9ad8a-1c7f-4b9c-b1f7-7b12e3e2c0a1",
      "encryption": "none"
    },
    "streamSettings": {
      "network": "ws",
      "security": "tls",
      "tlsSettings": { "serverName": "vless.example.com" },
      "wsSettings": { "host": "cdn.example.com", "path": "/acorews" }
    }
  },
  {
    "tag": "sub-trojan-grpc-tls",
    "protocol": "trojan",
    "settings": {
      "address": "trojan.example.com",
      "port": 443,
      "password": "password123"
    },
    "streamSettings": {
      "network": "grpc",
      "security": "tls",
      "tlsSettings": { "serverName": "trojan.example.com" },
      "grpcSettings": { "serviceName": "grpc_service" }
    }
  }
]
```
:::

### YAML

YAML 会先转换为 JSON，再按 JSON 规则解析；因此字段名需要与 JSON 保持一致（例如 `streamSettings`、`tlsSettings` 等）。和 JSON 一样，可以是列表，也可以包装在 `outbounds:` 下。建议使用 `outbounds:` 包装，与全局 YAML 配置结构一致，且 Base64 编码的 YAML 只在以 `outbounds:` 包装时才能被识别。

```yaml
outbounds:
  - protocol: freedom
    tag: direct
  - protocol: blackhole
    tag: block
```

::: details YAML 返回示例（包含 streamSettings）
```yaml
outbounds:
  - tag: sub-vless-ws-tls
    protocol: vless
    settings:
      address: vless.example.com
      port: 443
      id: "d4b9ad8a-1c7f-4b9c-b1f7-7b12e3e2c0a1"
      encryption: none
    streamSettings:
      network: ws
      security: tls
      tlsSettings:
        serverName: vless.example.com
      wsSettings:
        host: cdn.example.com
        path: /acorews
  - tag: sub-trojan-grpc-tls
    protocol: trojan
    settings:
      address: trojan.example.com
      port: 443
      password: "password123"
    streamSettings:
      network: grpc
      security: tls
      tlsSettings:
        serverName: trojan.example.com
      grpcSettings:
        serviceName: grpc_service
```
:::

## 标准 share 订阅（Base64）

常见订阅服务会返回 Base64 编码的文本，解码后为多行 share links，例如（示例值不可用，仅演示格式）：

```text
vless://d4b9ad8a-1c7f-4b9c-b1f7-7b12e3e2c0a1@vless.example.com:443?encryption=none&security=tls&sni=vless.example.com&type=ws&host=cdn.example.com&path=%2Facorews#VLESS%20WS%20TLS
vmess://eyJwcyI6IlZNZXNzIFdTIFRMUyIsImFkZCI6InZtZXNzLmV4YW1wbGUuY29tIiwicG9ydCI6IjQ0MyIsImlkIjoiYTM0ODJlODgtNjg2YS00YTU4LTgxMjYtOTljOWRmNjRiN2JmIiwic2N5IjoiYXV0byIsIm5ldCI6IndzIiwiaG9zdCI6ImNkbi5leGFtcGxlLmNvbSIsInBhdGgiOiIvdm1lc3N3cyIsInRscyI6InRscyIsInNuaSI6InZtZXNzLmV4YW1wbGUuY29tIiwiYWxwbiI6ImgyLGh0dHAvMS4xIiwiZnAiOiJjaHJvbWUifQ==
trojan://password123@trojan.example.com:443?security=tls&sni=trojan.example.com&type=grpc&serviceName=grpc_service#Trojan%20gRPC%20TLS
ss://YWVzLTEyOC1nY206cGFzc3cwcmQ@ss.example.com:8388#SS%20AES-128-GCM
```

::: details Base64 返回体示例（HTTP 响应 body）
```text
dmxlc3M6Ly9kNGI5YWQ4YS0xYzdmLTRiOWMtYjFmNy03YjEyZTNlMmMwYTFAdmxlc3MuZXhhbXBsZS5jb206NDQzP2VuY3J5cHRpb249bm9uZSZzZWN1cml0eT10bHMmc25pPXZsZXNzLmV4YW1wbGUuY29tJnR5cGU9d3MmaG9zdD1jZG4uZXhhbXBsZS5jb20mcGF0aD0lMkZhY29yZXdzI1ZMRVNTJTIwV1MlMjBUTFMKdm1lc3M6Ly9leUp3Y3lJNklsWk5aWE56SUZkVElGUk1VeUlzSW1Ga1pDSTZJblp0WlhOekxtVjRZVzF3YkdVdVkyOXRJaXdpY0c5eWRDSTZJalEwTXlJc0ltbGtJam9pWVRNME9ESmxPRGd0TmpnMllTMDBZVFU0TFRneE1qWXRPVGxqT1dSbU5qUmlOMkptSWl3aWMyTjVJam9pWVhWMGJ5SXNJbTVsZENJNkluZHpJaXdpYUc5emRDSTZJbU5rYmk1bGVHRnRjR3hsTG1OdmJTSXNJbkJoZEdnaU9pSXZkbTFsYzNOM2N5SXNJblJzY3lJNkluUnNjeUlzSW5OdWFTSTZJblp0WlhOekxtVjRZVzF3YkdVdVkyOXRJaXdpWVd4d2JpSTZJbWd5TEdoMGRIQXZNUzR4SWl3aVpuQWlPaUpqYUhKdmJXVWlmUT09CnRyb2phbjovL3Bhc3N3b3JkMTIzQHRyb2phbi5leGFtcGxlLmNvbTo0NDM/c2VjdXJpdHk9dGxzJnNuaT10cm9qYW4uZXhhbXBsZS5jb20mdHlwZT1ncnBjJnNlcnZpY2VOYW1lPWdycGNfc2VydmljZSNUcm9qYW4lMjBnUlBDJTIwVExTCnNzOi8vWVdWekxURXlPQzFuWTIwNmNHRnpjM2N3Y21RQHNzLmV4YW1wbGUuY29tOjgzODgjU1MlMjBBRVMtMTI4LUdDTQ==
```
:::

Acore 会自动尝试：

- 将订阅内容作为 Base64 解码（同时兼容 Base64(JSON/YAML) 和 Base64(share links)，标准与 URL 安全编码、有无填充均可）
- 解析其中可识别的 share link 并转换为 `outbounds` 合并

当前支持解析的 share scheme：

- `vless://`
- `vmess://`（常见的 base64(json) 形式）
- `trojan://`
- `ss://`（暂不处理 `plugin` 参数）
- `hysteria2://` / `hy2://`（转换为 `hysteria` 出站，强制使用 TLS）

链接中的 `security`（`tls` / `reality`）、`sni`、`alpn`、`fp` 以及 REALITY 的 `pbk`、`sid`、`spx` 会转换为对应设置；传输参数只解析 `ws`、`httpupgrade`、`grpc` 三种的 `host` / `path` / `serviceName`，其他 `type` 只设置 `network`。

::: warning
无法解析的行会记录 warning 并跳过；如果整个订阅里没有任何可识别的 share link 则报错（加载时模式下启动失败）。
:::

## URL 为 Base64 的情况

如果你的 `url` 本身被 Base64 编码，可以用以下写法：

- `base64:<BASE64>`
- `b64:<BASE64>`
- `base64://<BASE64>`
- `b64://<BASE64>`

示例：`b64:aHR0cHM6Ly9leGFtcGxlLmNvbS9zdWI` 等价于 `https://example.com/sub`。

程序会先解码得到真实 URL/路径，再进行拉取。

## 合并与 tag 规则

- 订阅解析得到的 outbound，如果 `tag` 为空，会自动生成 `"<name>-<index>"`（`name` 为空时使用 `subscription`）。
- 若设置了 `tagPrefix`，会在最终 tag 前追加该前缀。
- 订阅生成的每个 outbound 都会带上托管标记 `"managed": { "subscription": "<name>" }`。读取时也接受旧写法 `"managed": "<name>"` 和 `"subscription": "<name>"`。
- 合并时先移除同一订阅（同名）已托管的 outbounds，再插入本次结果，从而使订阅中的“删除/新增/更新”都能生效。
- 本次结果中的 tag 与未托管（本地）或其他订阅托管的 outbound 相同时，保留原有 outbound，跳过订阅中的这一项。

### 托管出站的本地改写（`managed.rewrite`）

如果想长期修改某个订阅节点的部分字段（例如加上 `mux` 或改 `sockopt`），可以在配置文件里该托管出站上写 `managed.rewrite`：

```jsonc
{
  "tag": "sub-hk-01",
  "protocol": "vless",
  "managed": {
    "subscription": "mySub",
    "rewrite": {
      "mux": { "enabled": true, "concurrency": 8 }
    }
  }
}
```

每次刷新同一订阅时，若结果中有相同 tag 的节点，会把 `rewrite` 深度合并到新节点上（对象逐层合并，其他值直接替换，`null` 被忽略，不能改写 `tag`），改写本身也会随写回的出站一起保留。

::: tip
建议始终使用 `tagPrefix`，以避免订阅内容与本地配置发生 tag 冲突。
:::

## -dump 行为

`acore run -dump` 会执行订阅拉取与合并：

- 加载时模式的订阅已展开为 outbounds，输出中不再保留对应的订阅项；没有剩余订阅项且未设置 `subscription-inbound` 时，整个 `subscription {}` 区块被省略。
- 运行时模式的订阅项会保留在 `subscription {}` 中，输出不会包含运行时动态更新后的 outbounds。

## 通过 Metrics API 编辑 Subscription

可通过 metrics 的配置接口直接读写 `subscription` 区块：

- `GET /config/subscription`：读取当前 `subscription` 与来源文件路径（可带 `?path=` 指定文件）
- `POST /config/subscription`：写入/删除 `subscription`

示例（写入）：

```json
{
  "path": "/usr/local/etc/acore/config.json",
  "subscription": {
    "subscription-inbound": "sub-in",
    "outbound": [
      {
        "name": "my-sub",
        "url": "https://example.com/sub",
        "enabled": true
      }
    ]
  }
}
```

示例（删除整个 `subscription` 区块）：

```json
{
  "subscription": null
}
```

::: tip
该接口只负责修改配置文件；修改后需再执行 `/core/hotreload`（目标 `subscription`）或 `/core/restart` 让运行中的内核读取新配置。
:::
