# 下载安装

Acore 的获取方式有三种：从 [GitHub Releases](https://github.com/ImAubrey/acore/releases) 下载预编译包、使用 Docker 镜像 `ghcr.io/imaubrey/acore`、从源码编译。

::: warning
Acore 没有官方的一键安装脚本，也没有发布到 apt、Homebrew、AUR、Scoop 等包管理器。网上面向 Xray 的安装脚本、软件包和 Docker 镜像安装的是上游 Xray-core，不是 Acore。
:::

## 平台支持

Releases 中提供以下系统和架构的预编译包：

- Windows：x86（32 位）、amd64、arm64
- macOS：amd64（Intel）、arm64（Apple 芯片）
- Linux：x86、amd64、arm（v5 / v6 / v7）、arm64、loong64、mips / mipsle（同时附带 softfloat 版本）、mips64 / mips64le、ppc64 / ppc64le、riscv64、s390x
- FreeBSD：x86、amd64、arm v7、arm64
- OpenBSD：x86、amd64、arm v7、arm64
- Android：arm64、amd64

Acore 用 Go 编译（版本见 `go-main/go.mod`，当前为 go 1.26），对操作系统最低版本的要求与所用 Go 版本一致，参见 Go 的 [Minimum Requirements](https://go.dev/wiki/MinimumRequirements)。

::: tip Windows 7
当前版本的 Go 已不支持 Windows 7，常规 Windows 包在 Windows 7 上无法运行。仓库里有一个用打过补丁的 Go 工具链构建 `Acore-win7-64.zip`、`Acore-win7-32.zip` 的流程（`.github/workflows/release-win7.yml`），但目前发布的 Release 中没有附带这两个包。
:::

## 下载 Acore

每个版本以日期命名，tag 形如 `vYYYY.MM.DD`，发布名为 “Acore vYYYY.MM.DD”。预编译包都是 ZIP 压缩包，文件名为 `Acore-<平台>.zip`，旁边有同名的 `.dgst` 摘要文件：

| 系统 | 架构 | 文件名 |
| :--- | :--- | :--- |
| Linux | amd64 | `Acore-linux-64.zip` |
| Linux | x86 | `Acore-linux-32.zip` |
| Linux | arm64 | `Acore-linux-arm64-v8a.zip` |
| Linux | arm v7 / v6 / v5 | `Acore-linux-arm32-v7a.zip` / `Acore-linux-arm32-v6.zip` / `Acore-linux-arm32-v5.zip` |
| Linux | mips / mipsle | `Acore-linux-mips32.zip` / `Acore-linux-mips32le.zip` |
| Linux | mips64 / mips64le | `Acore-linux-mips64.zip` / `Acore-linux-mips64le.zip` |
| Linux | ppc64 / ppc64le | `Acore-linux-ppc64.zip` / `Acore-linux-ppc64le.zip` |
| Linux | riscv64 / loong64 / s390x | `Acore-linux-riscv64.zip` / `Acore-linux-loong64.zip` / `Acore-linux-s390x.zip` |
| Windows | amd64 / x86 / arm64 | `Acore-windows-64.zip` / `Acore-windows-32.zip` / `Acore-windows-arm64-v8a.zip` |
| macOS | amd64 / arm64 | `Acore-macos-64.zip` / `Acore-macos-arm64-v8a.zip` |
| FreeBSD | amd64 / x86 / arm64 / arm v7 | `Acore-freebsd-64.zip` / `Acore-freebsd-32.zip` / `Acore-freebsd-arm64-v8a.zip` / `Acore-freebsd-arm32-v7a.zip` |
| OpenBSD | amd64 / x86 / arm64 / arm v7 | `Acore-openbsd-64.zip` / `Acore-openbsd-32.zip` / `Acore-openbsd-arm64-v8a.zip` / `Acore-openbsd-arm32-v7a.zip` |
| Android | arm64 / amd64 | `Acore-android-arm64-v8a.zip` / `Acore-android-amd64.zip` |

具体提供哪些文件以每个版本 Release 页面实际列出的为准。

压缩包内的文件：

- `acore`（Windows 为 `acore.exe`）：主程序
- `geoip.dat`、`geosite.dat`：路由和 DNS 使用的 IP、域名分类数据，来自 [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)
- `README.md`、`LICENSE`：说明与许可证（MPL-2.0）
- `CONFIG.md`：配置加载与合并的说明（当前发布的包中附带）
- Windows 包另有 `acore_no_window.vbs` 和 `acore_no_window.ps1`，用于在不弹出控制台窗口的情况下以 `-config config.json` 启动
- `linux-mips32` 和 `linux-mips32le` 包另有 `acore_softfloat`，供没有硬件浮点单元的设备使用

Release 中还有 `acore-flowd-<系统>-<架构>.zip`（NetFlow/IPFIX 采集器，如 `acore-flowd-linux-amd64.zip`）和 `acore-dash.zip`（面板前端），它们是可选组件，运行 Acore 本身不需要。

## 验证安装包

每个 `Acore-<平台>.zip` 都有一个 `Acore-<平台>.zip.dgst`，里面依次是压缩包的 MD5、SHA1、SHA-256、SHA-512 摘要，每行形如 `SHA2-256= <摘要>`。下载后请核对 SHA-256：

```bash
f=Acore-linux-64.zip
sha256sum "$f"                       # macOS 用 shasum -a 256 "$f"
grep -E '^SHA(2-)?256=' "$f.dgst"   # 两处的摘要应完全一致
```

也可以让 `sha256sum` 直接比对：

```bash
f=Acore-linux-64.zip
echo "$(grep -E '^SHA(2-)?256=' "$f.dgst" | awk '{print $2}')  $f" | sha256sum -c -
# 输出 Acore-linux-64.zip: OK 表示校验通过
```

当前的 Release 还附带一个 `SHA256SUMS` 文件，列出了该版本其他所有文件（各个 `.zip` 和 `.dgst`）的 SHA-256。把它和压缩包下载到同一目录后，可以一次校验已下载的文件：

```bash
sha256sum -c --ignore-missing SHA256SUMS
```

Windows 可在 PowerShell 中运行 `Get-FileHash .\Acore-windows-64.zip -Algorithm SHA256`，把输出与 `.dgst` 中的 SHA-256 行比对（PowerShell 输出大写字母，比对时忽略大小写）。

如需进一步确认，可以从对应提交按 [源码编译](#源码编译) 自行构建。

## Linux 安装方式

以下以 `linux-64` 为例，其他架构替换文件名即可。安装后的文件布局：

| 路径 | 内容 |
| :--- | :--- |
| `/usr/local/bin/acore` | 主程序 |
| `/usr/local/etc/acore/config.json` | 配置文件（也可以把多个配置片段放在 `/usr/local/etc/acore/` 下用 `-confdir` 加载） |
| `/usr/local/share/acore/geoip.dat`、`geosite.dat` | 路由数据文件 |
| `/var/log/acore/access.log`、`error.log` | 日志（需要在配置的 `log` 中指定这两个路径） |

### 手动安装

1. 下载压缩包和摘要文件，并按 [验证安装包](#验证安装包) 校验：

   ```bash
   curl -LO https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip
   curl -LO https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip.dgst
   ```

   `latest` 指向最新的正式版本。需要指定版本时，把 `latest/download` 换成 `download/vYYYY.MM.DD`。

2. 解压并安装：

   ```bash
   unzip Acore-linux-64.zip -d acore-pkg
   cd acore-pkg
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -d /usr/local/share/acore /usr/local/etc/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo install -d -o nobody -g nogroup /var/log/acore
   ```

   ::: tip
   部分发行版（如 RHEL、Fedora 系）没有 `nogroup` 组，把最后一行的 `nogroup` 换成 `nobody`。
   :::

   非 Windows 系统上，Acore 按以下顺序查找 `geoip.dat`、`geosite.dat`：环境变量 `ACORE_LOCATION_ASSET` 指定的目录（未设置时为程序所在目录）→ `/usr/local/share/acore/` → `/usr/share/acore/` → `/opt/share/acore/`。所以放在 `/usr/local/share/acore/` 无需额外设置。

3. 把配置写入 `/usr/local/etc/acore/config.json`（可参考 [配置运行](./config.md)），然后检查配置：

   ```bash
   acore run -test -c /usr/local/etc/acore/config.json
   ```

   输出 `Configuration OK.` 表示配置可以加载。

### systemd 服务

创建 `/etc/systemd/system/acore.service`：

```ini
[Unit]
Description=Acore Service
Documentation=https://github.com/ImAubrey/acore
After=network.target nss-lookup.target

[Service]
User=nobody
CapabilityBoundingSet=CAP_NET_ADMIN CAP_NET_BIND_SERVICE
AmbientCapabilities=CAP_NET_ADMIN CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ExecStart=/usr/local/bin/acore run -c /usr/local/etc/acore/config.json
Restart=on-failure
RestartPreventExitStatus=23
LimitNPROC=10000
LimitNOFILE=1000000

[Install]
WantedBy=multi-user.target
```

然后启用并启动：

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now acore
systemctl status acore       # 查看运行状态
journalctl -u acore -e       # 查看启动输出
```

说明：

- 服务以 `nobody` 用户运行，`CAP_NET_BIND_SERVICE` 允许它监听 1024 以下的端口，`CAP_NET_ADMIN` 供 TProxy、`tun` 等需要该权限的功能使用。证书、配置等文件需要对 `nobody` 可读。
- 配置无法加载时 `acore run` 以退出码 23 退出，`RestartPreventExitStatus=23` 让 systemd 不再反复重启，修好配置后再 `systemctl restart acore`。
- 使用多个配置片段时，把 `ExecStart` 改为 `/usr/local/bin/acore run -confdir /usr/local/etc/acore/`。

### 升级

替换二进制后重启服务：

```bash
sudo install -m 755 acore /usr/local/bin/acore
sudo systemctl restart acore
acore version
```

### 更新 geodata

从 [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat/releases) 的 Releases 下载新的 `geoip.dat`、`geosite.dat`，替换 `/usr/local/share/acore/` 下的同名文件，然后 `sudo systemctl restart acore`。

### 卸载

```bash
sudo systemctl disable --now acore
sudo rm /etc/systemd/system/acore.service /usr/local/bin/acore
sudo rm -r /usr/local/share/acore /usr/local/etc/acore /var/log/acore
sudo systemctl daemon-reload
```

## Windows 安装方式

1. 下载对应架构的 ZIP（如 `Acore-windows-64.zip`）并校验，解压后得到 `acore.exe`、`geoip.dat`、`geosite.dat`。
2. 在同一目录下放入 `config.json`。
3. 在该目录中运行 `acore.exe`，或 [通过命令行带参数运行](./command.md)，例如 `acore.exe run -c config.json`。

Windows 上 Acore 只在程序所在目录（或环境变量 `ACORE_LOCATION_ASSET` 指定的目录）查找 `geoip.dat`、`geosite.dat`，请让它们与 `acore.exe` 放在一起。需要在后台运行时，可以使用压缩包里的 `acore_no_window.vbs` 或 `acore_no_window.ps1`（它们在当前目录以 `-config config.json` 启动 Acore）。

## macOS 安装方式

1. 下载 `Acore-macos-arm64-v8a.zip`（Apple 芯片）或 `Acore-macos-64.zip`（Intel）并校验，解压后得到可执行文件 `acore`。
2. 把 `config.json` 放在同一目录，运行 `./acore run -c config.json`，参数见 [命令参数](./command.md)。

`geoip.dat`、`geosite.dat` 与 `acore` 放在同一目录即可，也可以放到 `/usr/local/share/acore/`。

::: tip
用浏览器下载的文件可能带有隔离属性，macOS 会因此阻止运行。可以执行 `xattr -d com.apple.quarantine ./acore` 去掉该属性。
:::

## Docker 安装方式

Acore 的镜像为 `ghcr.io/imaubrey/acore`，由仓库的 `.github/workflows/docker.yml` 在 GitHub Actions 中随发布构建并推送。能拉取到哪些标签，以 ghcr.io 上实际存在的为准；拉取不到时，可以按下文 [自行构建镜像](#自行构建镜像)。镜像的构建规则：

- 标签：版本号去掉开头的 `v`（如 `vYYYY.MM.DD` 对应 `YYYY.MM.DD`）；正式版本同时更新 `latest`。
- 架构：`linux/amd64`、`linux/arm64/v8`、`linux/arm/v7`、`linux/arm/v6`、`linux/386`、`linux/ppc64le`、`linux/s390x`、`linux/riscv64`、`linux/loong64`。
- 基础镜像为 `gcr.io/distroless/static:nonroot`：没有 shell，以非 root 用户（UID/GID 65532）运行。
- 入口为 `/usr/local/bin/acore`，默认参数为 `-confdir /usr/local/etc/acore/`，即加载配置目录下的全部配置片段。

运行示例：

```bash
docker run -d --name acore --restart=on-failure \
  -v /srv/acore/config:/usr/local/etc/acore \
  -v /srv/acore/log:/var/log/acore \
  -p 443:443 \
  ghcr.io/imaubrey/acore:latest
```

挂载的配置目录需要对 UID 65532 可读，日志目录需要可写。容器内的时区默认为 `Etc/UTC`，可以用 `-e TZ=Asia/Shanghai` 等方式修改。

### Docker image 的文件结构

- `/usr/local/bin/acore`：Acore 主程序（拥有者 root:root，权限 755）
- `/usr/local/etc/acore/`：配置目录（卷挂载点；目录权限 755，文件权限 644），镜像内置以下配置片段，按文件名顺序合并：
  - `00_log.json`：错误日志写到 `/var/log/acore/error.log`，`loglevel` 为 `warning`，不记录访问日志
  - `01_api.json`、`02_dns.json`、`03_routing.json`、`04_policy.json`、`05_inbounds.json`、`06_outbounds.json`、`07_transport.json`、`08_stats.json`、`09_reverse.json`：内容均为空对象 `{}` 的占位文件
- `/usr/local/share/acore/`：资源文件目录，存放构建时下载的 Loyalsoldier 版 `geoip.dat`、`geosite.dat`（权限同上）
- `/var/log/acore/`：日志目录（卷挂载点；目录拥有者 root:root、权限 755），内含 `access.log`、`error.log`（拥有者 65532:65532、权限 600）

::: warning
`07_transport.json` 只是空占位。Acore 已移除顶层 `transport`（全局传输配置），写入非空内容会导致启动失败；传输参数请写在各个入站、出站的 `streamSettings` 中。
:::

### 自行构建镜像

在仓库根目录用 `.github/docker/Dockerfile` 构建（需要 BuildKit，构建时会从 Loyalsoldier/v2ray-rules-dat 下载 geodata）：

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore
docker build -f .github/docker/Dockerfile -t acore:local .
```

`linux/386`、`linux/arm/v6`、`linux/riscv64`、`linux/loong64` 这几个架构没有对应的 distroless 基础镜像，`docker.yml` 改用 `.github/docker/Dockerfile.usa` 构建它们。这两个 Dockerfile 编译时都没有嵌入提交号，镜像里的 `acore version` 显示 `Custom`。

## 源码编译

需要 Go（版本见 `go-main/go.mod`）。geodata 不在源码中，需要另行从 Loyalsoldier/v2ray-rules-dat 下载。

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore/go-main
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

- 嵌入提交号（显示在 `acore version` 中）：在 `-ldflags` 中加入 `-X github.com/ImAubrey/acore/core.build=$(git describe --always --dirty)`。不设置时显示为 `Custom`。
- 交叉编译：设置 `GOOS`、`GOARCH`（以及 `GOARM`、`GOMIPS` 等），如 `GOOS=linux GOARCH=arm64`。Windows 目标请输出为 `acore.exe`。
- 不需要本地访问历史（SQLite）的自定义构建可以加 `-tags acore_no_access_history`。

更多编译说明见 [编译 Acore](/development/intro/compile.md)。

## 图形化客户端

Acore 没有官方的图形化客户端。Acore 服务端的 VLESS、VMess、Trojan、Shadowsocks（包括 REALITY、XTLS Vision、XHTTP、WebSocket、gRPC 等标准传输）与上游 Xray-core 线协议兼容，可以用基于 Xray-core 的常见客户端连接，例如 [v2rayN](https://github.com/2dust/v2rayN)、[v2rayNG](https://github.com/2dust/v2rayNG)。

AXPath 等 Acore 独有的特性需要客户端和服务端都运行 Acore。

## UUID 生成器

可以用 `acore uuid` 生成 UUID，用法见 [命令参数](./command.md#acore-uuid)。
