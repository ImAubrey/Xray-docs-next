# 命令参数

::: tip
Acore 使用 Go 风格的命令及参数：`acore <命令> [参数]`。参数可以写成 `-name value`、`-name=value` 或 `--name=value`；布尔参数直接写 `-test`，关闭时写成 `-json=false` 这样的形式。
:::

## 获取基本命令

运行 `acore help` 可以看到所有命令及简要说明：

```
Acore is a platform for building proxies.

Usage:

        acore <command> [arguments]

The commands are:

        run          Run Acore with config, the default command
        version      Show current version of Acore
        api          Call an API in an Acore process
        convert      Convert configs
        tls          TLS tools
        uuid         Generate UUIDv4 or UUIDv5 (VLESS)
        x25519       Generate key pair for X25519 key exchange (REALITY, VLESS Encryption)
        wg           Generate key pair for X25519 key exchange (WireGuard)
        mldsa65      Generate key pair for ML-DSA-65 post-quantum signature (REALITY)
        mlkem768     Generate key pair for ML-KEM-768 post-quantum key exchange (VLESS Encryption)
        vlessenc     Generate decryption/encryption json pair (VLESS Encryption)

Use "acore help <command>" for more information about a command.
```

`acore help <命令>`（如 `acore help run`、`acore help api adi`）显示某个命令的详细用法；带子命令的命令也可以写成 `acore api help`。

兼容写法：

- 不带任何参数运行 `acore`，等同于 `acore run`。
- 第一个参数以 `-` 开头时，按 `acore run` 的参数处理，例如 `acore -c config.json` 等同于 `acore run -c config.json`。
- `acore -version` 等同于 `acore version`，`acore -h` 等同于 `acore help`。

## acore run

指定一个或多个配置文件，并运行。这是默认命令。

使用方法：

```
acore run [-c config.json] [-confdir dir] [-format auto|json|yaml|toml|protobuf] [-test] [-dump] [-json-to-yaml] [-yaml-to-json] [-src file|dir] [-dst file|dir] [-yaml-flip n] [-yaml-no-alias] [-multi]
```

启动时 Acore 先打印版本信息，然后加载配置。配置无法加载或无法创建实例时，打印 `Failed to start: ...` 并以退出码 `23` 退出（systemd 单元中的 `RestartPreventExitStatus=23` 即对应这种情况）。运行中收到 `SIGINT` 或 `SIGTERM` 时正常退出。

### 参数说明

`-config=` / `-c=`

指定配置文件，可以重复指定多个，按指定顺序合并（合并规则见 [多文件配置](/config/features/multiple.md)）。配置来源可以是：

- 本地文件路径
- `stdin:`：从标准输入读取
- `http://` 或 `https://` 开头的 URL：通过 HTTP GET 获取（超时 30 秒，要求返回 200）
- `http+unix:///path/to/xxx.sock/路径`：通过 Unix 套接字发起 HTTP 请求获取，套接字文件名必须以 `.sock` 结尾

当 `-format=auto`（默认）时，Acore 按扩展名识别格式：

- `*.json` / `*.jsonc` → JSON（两者都允许 `//` 与 `/* */` 注释）
- `*.yaml` / `*.yml` → YAML
- `*.toml` → TOML
- `*.pb` → Protobuf（只能单独使用一个文件）
- `stdin:` → JSON

无法从扩展名判断格式时（例如不带扩展名的 URL），需要用 `-format` 指定。

`-confdir=`

指定一个包含多个配置片段的目录。Acore 读取该目录（不含子目录）中扩展名为 `.json`、`.jsonc`、`.yaml`、`.yml`、`.toml` 的文件，按文件名顺序合并，排在 `-c` 指定的文件之后。

- `acore.ui.json`、`acore.ui.yaml`、`acore.ui.yml` 是面板与 metrics 的状态文件，不会被当作配置加载。
- 指定了 `-format=json|yaml|toml` 时，只加载对应格式的文件。
- 指定的目录不存在时不会报错，而是被忽略。

::: warning
`confdir` 中同时存在 JSON（`*.json`/`*.jsonc`）与 YAML（`*.yaml`/`*.yml`）文件会直接报错。
:::

`-format=`

指定配置文件格式：`auto`（默认）、`json`、`yaml`、`toml`、`protobuf`。指定为非 `auto` 时，所有 `-c/-config` 文件都按该格式解析。

`-test`

仅测试配置：加载配置并创建核心实例，但不启动服务。成功时输出 `Configuration OK.` 并以 `0` 退出，失败时以 `23` 退出。

`-dump`

打印合并后的配置（JSON）并退出，不启动服务。输出前会执行与正式启动相同的后处理，例如在加载时拉取并展开不需要运行时管理的订阅（`subscription-inbound` 为空，且该订阅没有设置 `interval`/`cron`、没有启用 `observatory`）。展开后为空的 `subscription` 区块不会出现在输出中，需要运行时管理的订阅仍保留在输出里。详见 [订阅](/config/subscription.md)。`-dump` 按扩展名识别格式，只处理 `.json`/`.jsonc`/`.yaml`/`.yml`/`.toml` 文件，不处理 protobuf 和 `stdin:`。

```bash
acore run -dump -confdir /usr/local/etc/acore/
```

`-json-to-yaml` / `-yaml-to-json`

把配置转换为 YAML / JSON 写入文件后退出，不启动服务。两者不能同时使用，都必须同时指定 `-src` 与 `-dst`；转换只读取 `-src`，忽略 `-c` 与 `-confdir`。转换结果是合并、后处理之后的配置，`subscription` 的处理与 `-dump` 相同。输入格式支持 JSON、YAML、TOML，不支持 protobuf。

`-src=`

转换的输入，可以是文件、目录或 `stdin:`。为目录时按文件名顺序读取其中的配置文件并合并（规则同 `-confdir`）。

`-dst=`

转换的输出位置：

- 已存在的文件，或以 `.json`、`.yaml`、`.yml` 结尾的路径：直接写入该文件。
- 其他情况视为目录（不存在时自动创建）：`-src` 为目录时写入 `<dst>/config.yaml`（或 `config.json`）；`-src` 为文件时写入 `<dst>/<源文件名>.yaml`（或 `.json`），如 `server.json` → `server.yaml`。
- `-src` 为 `stdin:` 时，请把 `-dst` 写成文件路径。

`-multi`

当 `-src` 为目录时，把其中每个文件分别转换，输出到 `-dst` 目录下的同名文件（扩展名替换为目标格式），而不是合并成一个文件。此时 `-dst` 必须是目录。`-src` 为文件时不起作用。

`-yaml-flip=`

YAML 输出的折叠层级，默认 `0`，表示全部使用块样式（不出现 `{}`、`[]` 形式）；设为 `N`（N > 0）时，深度大于等于 `N` 的映射和序列使用流样式。仅对 YAML 输出有效。

`-yaml-no-alias`

输出 YAML 时把锚点与别名（`&`、`*`）展开为普通值，供不支持 YAML 别名的工具使用。

::: tip 规范字段名
转换为 YAML 时，如果显式指定了 `-format`，Acore 会把兼容字段改写为规范名称：路由规则的 `outboundTag`/`balancerTag` → `destination`、`domains` → `domain`、`source` → `sourceIP`，观测配置的 `testURL`/`probeURL` → `testUrl`、`probeInterval` → `interval`、`failed-interval` → `failedInterval`。
:::

转换示例：

```bash
# 指定输入/输出文件
acore run -json-to-yaml -src config.json -dst config.yaml

# 输出到目录（写入 out/config.yaml）
acore run -json-to-yaml -src config.json -dst ./out

# 源为目录（合并后写入 out/config.yaml）
acore run -json-to-yaml -src ./confs -dst ./out

# 源为目录，逐个文件转换到 out/ 下
acore run -json-to-yaml -multi -src ./confs -dst ./out

# 从 STDIN 读取（需显式指定 stdin:）
cat config.json | acore run -json-to-yaml -src stdin: -dst config.yaml

# YAML 转回 JSON
acore run -yaml-to-json -src config.yaml -dst config.json
```

::: tip 配置文件自动发现顺序
Acore 按以下顺序确定要加载的配置：

1. `-c/-config` 指定的文件，加上 `-confdir` 目录中的文件；没有指定 `-confdir`（或该目录不存在）时，改用环境变量 `acore.location.confdir`（`ACORE_LOCATION_CONFDIR`）指定的目录。只要得到至少一个文件，就只加载这些文件。
2. 否则，依次查找工作目录中的 `config.json`、`config.jsonc`、`config.toml`、`config.yaml`、`config.yml`，使用找到的第一个。
3. 否则，使用环境变量 `acore.location.config`（`ACORE_LOCATION_CONFIG`）指定目录下的 `config.json`；未设置该变量时为程序所在目录。
4. 都没有时，从 STDIN 读取（等价于 `-c stdin:`，按 JSON 解析）。

上游的 `xray.location.*` / `XRAY_*` 环境变量名不会被读取。更多环境变量见 [环境变量](/config/features/env.md)。
:::

## acore version

输出 Acore 版本、Go 版本、系统与架构等信息。

使用方法：

```
acore version
```

输出示例：

```
Acore 2026.11.29 (Acore, Penetrates Everything.) <build> (<Go 版本> <os>/<arch>)
A unified platform for anti-censorship.
```

- 版本号：v2026.11.29 起是发布日期 `YYYY.MM.DD`，即发布 tag（`vYYYY.MM.DD`）中的日期。v2026.11.25 及更早的发布，以及用不含该改动的较早源码自行编译的程序，显示 Acore 派生时的上游 Xray-core 基线版本号 `25.12.8`。配置顶层 [`version`](/config/version.md) 对象的 `min`/`max` 与这里显示的版本号比较。
- `<build>` 是编译时嵌入的提交号：Releases 中的包由 `git describe --always --dirty` 生成，自行编译未设置时显示为 `Custom`。

## acore api

调用运行中的 Acore 实例的 gRPC API。需要先在配置中开启 [API](/config/api.md)，并在 `api.services` 中启用子命令用到的服务。

使用方法：

```
acore api <子命令> [参数]
```

所有子命令都支持以下参数：

- `-s`、`-server <地址:端口>`：API 服务地址，默认 `127.0.0.1:8080`。
- `-t`、`-timeout <秒>`：调用超时，默认 `3`。

::: warning
`acore api` 以明文 gRPC 连接 API 服务，不做认证。API 只应监听在本机回环地址或受信任的内网中。
:::

读取配置文件的子命令（`adi`、`ado`、`adu`、`adrules`、`rmi`、`rmo`）接受本地文件路径、`stdin:` 或 `http(s)://` URL，文件为 JSON 格式（与完整配置结构相同，只读取其中的 `inbounds`、`outbounds` 或 `routing`）。`adi`、`ado`、`adrules`、`rmi`、`rmo` 不带文件参数时从标准输入读取。

| 子命令 | 用途 | 参数 | 所需服务 |
| :--- | :--- | :--- | :--- |
| `restartlogger` | 重启日志模块 | — | `LoggerService` |
| `stats` | 获取一个统计计数器的值 | `-name <计数器名>`，`-reset` 读取后清零 | `StatsService` |
| `statsquery` | 按名称模式查询计数器 | `-pattern <模式>`，`-reset` 读取后清零 | `StatsService` |
| `statssys` | 获取运行时统计（运行时长、协程数、内存、GC 等） | — | `StatsService` |
| `statsonline` | 获取用户当前的在线会话数 | `-email <用户>` | `StatsService` |
| `statsonlineiplist` | 获取用户的在线 IP 及其最近访问时间 | `-email <用户>` | `StatsService` |
| `statsgetallonlineusers` | 列出所有在线用户 | — | `StatsService` |
| `bi` | 查看负载均衡器的覆盖目标和当前选中的出站 | `<balancer tag>`，`-json` 以 JSON 输出 | `RoutingService` |
| `bo` | 覆盖负载均衡器的选择结果，使其固定选择指定出站 | `-b`/`-balancer <balancer tag>` `<出站 tag>`；`-r`/`-remove` 取消覆盖 | `RoutingService` |
| `adrules` | 添加路由规则 | `<配置文件>...`；`-append` 追加到现有规则之后；默认替换现有的全部路由规则和负载均衡器 | `RoutingService` |
| `rmrules` | 按 `ruleTag` 删除路由规则 | `<ruleTag>...` | `RoutingService` |
| `sib` | 按来源 IP 阻断：添加一条以 `source` 匹配的路由规则 | `-outbound <出站 tag>`、`-inbound <入站 tag>`、`-ruletag <规则 tag>`（默认 `sourceIpBlock`）、`-reset` 先删除同 tag 的旧规则；`<IP>...`（必须在命令行给出，不从标准输入读取） | `RoutingService` |
| `adi` | 添加入站 | `<配置文件>...` | `HandlerService` |
| `ado` | 添加出站 | `<配置文件>...` | `HandlerService` |
| `rmi` | 删除入站 | `<配置文件\|入站 tag>...` | `HandlerService` |
| `rmo` | 删除出站 | `<配置文件\|出站 tag>...` | `HandlerService` |
| `lsi` | 列出入站 | `-isOnlyTags=true` 只返回 tag | `HandlerService` |
| `lso` | 列出出站 | — | `HandlerService` |
| `adu` | 向入站添加用户 | `<配置文件>...`：按文件中各入站的 `tag`，添加其中带 `email` 的用户 | `HandlerService` |
| `rmu` | 从入站删除用户 | `-tag <入站 tag>` `<email>...` | `HandlerService` |
| `inbounduser` | 查询入站的用户 | `-tag <入站 tag>`，`-email <用户>`（省略时返回全部用户） | `HandlerService` |
| `inboundusercount` | 查询入站的用户数 | `-tag <入站 tag>` | `HandlerService` |
| `connections` | 列出 Acore 跟踪的活动连接 | `-per-connection` 逐条返回，不按五元组合并 | `ConnectionService` |

- `rmi`、`rmo` 的参数如果能作为文件读取，就删除文件中列出的各个 tag；否则把参数本身当作 tag。
- `adu` 支持 VMess、VLESS、Trojan、Shadowsocks（含 Shadowsocks 2022 多用户）入站，没有 `email` 的用户会被跳过。
- `connections` 是 Acore 新增的子命令。

示例：

```bash
acore api stats -s 127.0.0.1:10085 -name "inbound>>>socks-in>>>traffic>>>downlink"
acore api statsquery -s 127.0.0.1:10085 -pattern "user>>>"
acore api adi -s 127.0.0.1:10085 new-inbound.json
acore api rmi -s 127.0.0.1:10085 "tag name"
acore api bo -s 127.0.0.1:10085 -b my-balancer proxy-hk
acore api connections -s 127.0.0.1:10085
```

## acore convert

把配置文件转换成 protobuf，或者把 typedMessage 转换成 JSON。

使用方法：

```
acore convert <command> [arguments]

The commands are:

        pb           Convert multiple json configs to protobuf
        json         Convert typedMessage to json
```

### acore convert pb

```
acore convert pb [-outpbfile file] [-debug] [-type] [json file] [json file] ...
```

把一个或多个配置（JSON、YAML、TOML，按扩展名识别）合并、构建后写成 protobuf 文件。

- `-o`、`-outpbfile <文件>`：输出的 protobuf 文件。文件名不能以 `.json`、`.yaml`、`.toml` 等配置扩展名结尾。
- `-d`、`-debug`：以 JSON 形式打印构建结果并退出（不写文件），仅用于调试，不要把这个输出当作配置使用。
- `-t`、`-type`：在调试输出中加入类型信息。

不带 `-outpbfile` 时必须指定 `-debug`。

```bash
# 把三个配置合并成 mix.pb
acore convert pb -outpbfile mix.pb c1.json c2.json c3.json

# 使用 -debug 查看 mix.pb 的内容
acore convert pb -debug mix.pb

# 使用 mix.pb 启动 Acore（protobuf 配置只能单独使用）
acore run -c mix.pb

# 详细说明
acore help convert pb
```

### acore convert json

```
acore convert json [-type] [stdin:] [typedMessage file]
```

把一个 typedMessage（`{"type": "...", "value": "<base64>"}`）转换为 JSON。`-t`、`-type` 在输出中加入类型信息。

```bash
tmsg='{
  "type": "acore.proxy.shadowsocks.Account",
  "value": "CgMxMTEQBg=="
}'

echo ${tmsg} | acore convert json stdin:
```

输出：

```json
{
  "cipherType": "AES_256_GCM",
  "password": "111"
}
```

## acore tls

与 TLS 相关的工具。

使用方法：

```
acore tls <command> [arguments]

The commands are:

        cert          Generate TLS certificates
        ping          Ping the domain with TLS handshake
        certChainHash Calculate TLS certificates hash.
        ech           Generate TLS-ECH certificates
```

### acore tls cert

```
acore tls cert [--ca] [--domain=example.com] [--expire=240h]
```

生成自签名 TLS 证书和私钥。

- `-domain <域名>`：证书包含的域名，可重复指定多个。
- `-name <名称>`：证书的 Common Name，默认 `Acore Inc`。
- `-org <名称>`：证书的组织名，默认 `Acore Inc`。
- `-ca`：生成 CA 证书。
- `-json`：以 JSON 形式（`certificate`、`key` 两个字符串数组，可直接填入配置）打印到标准输出，默认开启；用 `-json=false` 关闭。
- `-file <前缀>`：把证书和私钥分别保存为 `<前缀>.crt` 和 `<前缀>.key`。
- `-expire <时长>`：有效期，默认 `2160h`（90 天）。

```bash
acore tls cert -domain example.com -file /usr/local/etc/acore/self -json=false
```

### acore tls ping

```
acore tls ping [-ip <ip>] <domain>
```

向目标做两次 TLS 握手（一次不带 SNI 且不校验证书，一次带 SNI 并校验证书），输出协商的 TLS 版本、是否使用后量子密钥交换（X25519MLKEM768）、证书链总长度和证书数量、叶证书的签名算法、公钥算法和包含的域名。

- `<domain>` 可以带端口，如 `example.com:8443`，默认端口 `443`。
- `-ip <IP>`：直接连接该 IP，不解析域名。

### acore tls certChainHash

```
acore tls certChainHash --cert <cert.pem>
```

计算 PEM 证书链的哈希（逐个证书 SHA-256 后链式合并，以 Base64 输出），用于 TLS 的 `pinnedPeerCertificateChainSha256`。`-cert` 默认为 `fullchain.pem`。

### acore tls ech

```
acore tls ech [--serverName (string)] [--pem] [-i "ECHServerKeys (base64.StdEncoding)"]
```

生成 TLS ECH（Encrypted Client Hello）配置。输出两项：`ECH config list`（客户端 `echConfigList` 使用）与 `ECH server keys`（服务端 `echServerKeys` 使用），均为 Base64。

- `-serverName <名称>`：ECH 配置中的公开名称，默认 `cloudflare-ech.com`。
- `-pem`：改为输出 PEM 格式（`ECH CONFIGS` 与 `ECH KEYS` 两个块）。
- `-i <ECHServerKeys>`：从已有的服务端密钥重新导出 ECH config list。

## acore uuid

生成 UUID。

使用方法：

```
acore uuid [-i "example"]
```

- 不带参数：生成随机的 UUIDv4。
- `-i <字符串>`：把 1 到 30 字节的字符串映射为固定的 UUIDv5（相同输入总是得到相同输出）。VLESS、VMess 的 `id` 填写这样的短字符串时，Acore 用同一算法把它转换为 UUID。

## acore x25519

生成 X25519 密钥对，用于 REALITY 和 VLESS Encryption。

使用方法：

```
acore x25519 [-i "private key (base64.RawURLEncoding)"] [--std-encoding]
```

- 不带参数：随机生成私钥。
- `-i <私钥>`：从已有私钥计算公钥。
- `--std-encoding`：输入和输出改用标准 Base64（默认为 URL 安全、无填充的 Base64）。REALITY 配置要求默认编码。

输出三行：

- `PrivateKey`：私钥，填入 REALITY 服务端的 `privateKey`。
- `Password`：公钥，填入 REALITY 客户端的 `password`（旧字段名 `publicKey` 仍可用）。
- `Hash32`：公钥的 BLAKE3-256 哈希。

## acore wg

生成 WireGuard 使用的 Curve25519 密钥对，输入和输出为标准 Base64。

使用方法：

```
acore wg [-i "private key (base64.StdEncoding)"]
```

输出中的 `PrivateKey` 填入 WireGuard 的 `secretKey`，`Password`（公钥）填入对端 `peers` 的 `publicKey`。

## acore mldsa65

生成用于 REALITY 的 ML-DSA-65 后量子签名密钥对。

使用方法：

```
acore mldsa65 [-i "seed (base64.RawURLEncoding)"]
```

- `-i <种子>`：从已有的 32 字节种子（URL 安全、无填充的 Base64）计算，不带时随机生成。
- 输出的 `Seed` 填入 REALITY 服务端的 `mldsa65Seed`，`Verify` 填入客户端的 `mldsa65Verify`。

## acore mlkem768

生成用于 VLESS Encryption 的 ML-KEM-768 后量子密钥交换密钥对。

使用方法：

```
acore mlkem768 [-i "seed (base64.RawURLEncoding)"]
```

- `-i <种子>`：从已有的 64 字节种子（URL 安全、无填充的 Base64）计算，不带时随机生成。
- 输出 `Seed`（服务端私钥）、`Client`（客户端使用的公钥）和 `Hash32`（`Client` 的 BLAKE3-256 哈希）。

## acore vlessenc

生成可以直接用于 VLESS Encryption 的 `decryption`（服务端）和 `encryption`（客户端）取值，形如 `mlkem768x25519plus.native.600s.<密钥>` 与 `mlkem768x25519plus.native.0rtt.<密钥>`。输出包含 X25519 认证与 ML-KEM-768 认证两组，选其中一组使用即可，但服务端和客户端必须采用同一种认证方式。临时密钥交换本身是后量子安全的，不受认证方式影响。

使用方法：

```
acore vlessenc
```
