# 编译文档

## 前序工作

Acore 使用 [Golang](https://go.dev/) 作为编程语言。所需的 Go 版本见 `go-main/go.mod` 中的 `go` 指令（目前为 `go 1.26.0`）；每次发布实际使用的 Go 版本以对应 Release 说明为准。

::: tip TIP
安装 Golang: [go.dev/doc/install](https://go.dev/doc/install)
:::

> 如果你使用 Windows，请 **务必** 使用 PowerShell。

## 拉取 Acore 源代码

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore/go-main && go mod download
```

> 也可以使用 GitHub 官方工具：`gh repo clone ImAubrey/acore`

Go 模块位于仓库的 `go-main/` 目录，模块路径为 `github.com/ImAubrey/acore`。仓库根目录还有 `ui/`、`tools/`、`plugins/`、`docs/` 等目录，它们不属于这个 Go 模块。

注意：在无法正常访问 Google 的网络环境，依赖无法被正常拉取，需要先设置 `GOPROXY`：

```bash
go env -w GOPROXY=https://goproxy.io,direct
```

## 构建二进制

:::warning
本小节的命令需要在 `go-main/` 目录内运行。
:::

### Windows(Powershell):

```powershell
$env:CGO_ENABLED=0
go build -o acore.exe -trimpath -buildvcs=false -ldflags "-s -w -buildid=" ./main
```

### macOS, Linux:

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

运行以上命令会在目录下生成 `acore` 可执行文件（Windows 为 `acore.exe`）。用 `./acore version` 查看版本。

::: tip
如果需要编译可以进行 debug 的程序，即可以用 dlv 附加到运行的程序进行调试，请去掉 ldflags 中的 `-s -w` 选项。

- `-w` 禁止生成 DWARF 调试信息。使用该选项后，将无法使用 gdb 进行调试。
- `-s` 禁用符号表。

用 VS Code 或其他 IDE 调试通常更方便。
:::

### 可选构建标签

- `acore_no_access_history`：不编入本地访问历史的写入器和 SQLite 驱动（`accessHistory` 配置将不可用）。

```bash
CGO_ENABLED=0 go build -tags acore_no_access_history -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

## 交叉编译：

这里以在 Windows(Powershell) 环境中，编译到 Linux 服务器为例：

```powershell
$env:CGO_ENABLED=0
$env:GOOS="linux"
$env:GOARCH="amd64"

go build -o acore -trimpath -buildvcs=false -ldflags "-s -w -buildid=" ./main
```

在 Linux 或 macOS 上，可以直接在命令前设置环境变量：

```bash
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

上传到服务器后，记得在服务器终端内执行 `chmod +x acore`。

- 32 位 ARM 用 `GOARCH=arm` 加 `GOARM=5`、`6` 或 `7` 选择指令集版本。
- 没有硬件浮点的 32 位 MIPS 设备，加 `GOMIPS=softfloat`。

::: tip
执行 `go tool dist list` 查看所有支持的系统与架构。
:::

### Android

发布构建中的 Android 目标启用 CGO，使用 Android NDK r28b 的 clang（API 级别 24）作为 C 编译器：

```bash
export NDK=/path/to/android-ndk-r28b
CGO_ENABLED=1 GOOS=android GOARCH=arm64 \
  CC="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android24-clang" \
  go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

`GOARCH=amd64` 时把编译器换成 `x86_64-linux-android24-clang`。

## 发布构建

发布构建的步骤定义在仓库的 `.github/workflows/release.yml` 中（发布 Release 时触发）。部分版本是在本地按该工作流的相同参数交叉编译的，以对应 Release 说明为准。概要如下：

- **平台矩阵**：
  - Windows：amd64、386、arm64
  - Linux：amd64、386、arm（GOARM 5/6/7）、arm64、riscv64、loong64、mips、mipsle、mips64、mips64le、ppc64、ppc64le、s390x
  - macOS：amd64、arm64
  - FreeBSD：amd64、386、arm64、arm（GOARM 7）
  - OpenBSD：amd64、386、arm64、arm（GOARM 7）
  - Android：arm64、amd64（启用 CGO，见上文）
- **包名**：`Acore-<平台>.zip`，平台名取自 `.github/build/friendly-filenames.json`（如 `linux-64`、`linux-arm64-v8a`、`windows-64`、`macos-arm64-v8a`、`android-arm64-v8a`、`freebsd-64`），Android amd64 为 `android-amd64`。
- **压缩包内容**：`acore`（Windows 为 `acore.exe`，另附 `acore_no_window.vbs` 与 `acore_no_window.ps1` 用于无窗口启动）、来自 Loyalsoldier/v2ray-rules-dat 的 `geoip.dat` 与 `geosite.dat`、仓库的 `docs/README.md` 与 `docs/LICENSE`。32 位 `mips` / `mipsle` 的包里另有软浮点版本 `acore_softfloat`。
- **校验文件**：每个 zip 配一个 `.dgst`，内含 MD5、SHA1、SHA256、SHA512 摘要。近期的发布另附 `SHA256SUMS`，列出所有附件的 SHA256。
- **Windows 7**：`.github/workflows/release-win7.yml` 用上游的 [XTLS/go-win7](https://github.com/XTLS/go-win7) 补丁版工具链构建 `win7-64`、`win7-32` 包。目前的发布没有附带这两个包。

`acore-flowd` 采集器与 `acore-dash` 面板的压缩包另行构建，不在 `release.yml` 中。

## 可复现构建：

使用以下命令进行构建（`<short commit ID>` 替换为对应提交的缩写哈希，发布构建使用 `git describe --always --dirty` 的输出）：

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -gcflags="all=-l=4" -ldflags="-X github.com/ImAubrey/acore/core.build=<short commit ID> -s -w -buildid=" -v ./main
```

其中对 MIPS/MIPSLE 架构，应该使用：

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -gcflags="-l=4" -ldflags="-X github.com/ImAubrey/acore/core.build=<short commit ID> -s -w -buildid=" -v ./main
```

`-X github.com/ImAubrey/acore/core.build=...` 写入的值会出现在 `acore version` 的输出中，未设置时为 `Custom`。

::: warning
请先确认您使用的 Golang 版本与编译 Release 的一致，并以对应 Release 说明为准：例如 v2026.11.13 的说明写明它使用 go1.26.2 构建，并因该版本 Go 链接器的问题省略了 `-gcflags="all=-l=4"`。
:::

## 编译用于 Windows 7 的版本

将 Golang 工具替换为上游 [go-win7](https://github.com/XTLS/go-win7) 中提供的版本，再按上述步骤进行编译。

## 编译其他组件

- **acore-flowd**（IPFIX 采集器）：有独立的 Go 模块，在 `tools/acore-flowd/` 下执行 `go build -o acore-flowd ./cmd/acore-flowd`。它使用纯 Go 的 SQLite 驱动，交叉编译不需要 CGO。详见 `tools/acore-flowd/README.md`。
- **文档站点**：见仓库 `docs/site/README.md`。
