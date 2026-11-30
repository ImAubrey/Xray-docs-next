# Compilation Documentation

## Prerequisites

Acore uses [Golang](https://go.dev/) as its programming language. The required Go version is given by the `go` directive in `go-main/go.mod` (currently `go 1.26.0`); the Go version actually used for each release is stated in the corresponding release notes.

::: tip TIP
Install Golang: [go.dev/doc/install](https://go.dev/doc/install)
:::

> If you are using Windows, please **be sure** to use PowerShell.

## Pull Acore Source Code

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore/go-main && go mod download
```

> You can also use the official GitHub CLI: `gh repo clone ImAubrey/acore`

The Go module lives in the `go-main/` directory of the repository, with the module path `github.com/ImAubrey/acore`. The repository root also contains directories such as `ui/`, `tools/`, `plugins/` and `docs/`, which are not part of this Go module.

Note: In network environments where Google cannot be accessed normally, dependencies cannot be pulled correctly. You need to set `GOPROXY` first:

```bash
go env -w GOPROXY=https://goproxy.io,direct
```

## Build Binary

:::warning
The commands in this section need to be run inside the `go-main/` directory.
:::

### Windows (Powershell)

```powershell
$env:CGO_ENABLED=0
go build -o acore.exe -trimpath -buildvcs=false -ldflags "-s -w -buildid=" ./main
```

### macOS, Linux

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

Running the above commands generates the `acore` executable (`acore.exe` on Windows) in the directory. Run `./acore version` to check the version.

::: tip
If you need to compile a debuggable program (i.e., you can attach `dlv` to the running program for debugging), please remove the `-s -w` options from `ldflags`.

- `-w`: Disable DWARF generation (debug info). After using this option, you cannot use gdb for debugging.
- `-s`: Disable the symbol table.

Debugging with VS Code or another IDE is usually more convenient.
:::

### Optional Build Tags

- `acore_no_access_history`: leaves out the local access history writer and the SQLite driver (the `accessHistory` configuration becomes unavailable).

```bash
CGO_ENABLED=0 go build -tags acore_no_access_history -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

## Cross Compilation

Here is an example of compiling for a Linux server in a Windows (Powershell) environment:

```powershell
$env:CGO_ENABLED=0
$env:GOOS="linux"
$env:GOARCH="amd64"

go build -o acore -trimpath -buildvcs=false -ldflags "-s -w -buildid=" ./main
```

On Linux or macOS, you can set the environment variables directly in front of the command:

```bash
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

After uploading to the server, remember to execute `chmod +x acore` in the server terminal.

- For 32-bit ARM, use `GOARCH=arm` with `GOARM=5`, `6` or `7` to select the instruction set version.
- For 32-bit MIPS devices without hardware floating point, add `GOMIPS=softfloat`.

::: tip
Run `go tool dist list` to view all supported systems and architectures.
:::

### Android

The Android targets in release builds enable CGO and use the clang from Android NDK r28b (API level 24) as the C compiler:

```bash
export NDK=/path/to/android-ndk-r28b
CGO_ENABLED=1 GOOS=android GOARCH=arm64 \
  CC="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android24-clang" \
  go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

For `GOARCH=amd64`, switch the compiler to `x86_64-linux-android24-clang`.

## Release Builds

The release build steps are defined in `.github/workflows/release.yml` in the repository (triggered when a Release is published). Some releases were cross-compiled locally with the same parameters as that workflow; the corresponding release notes are authoritative. In summary:

- **Platform matrix**:
  - Windows: amd64, 386, arm64
  - Linux: amd64, 386, arm (GOARM 5/6/7), arm64, riscv64, loong64, mips, mipsle, mips64, mips64le, ppc64, ppc64le, s390x
  - macOS: amd64, arm64
  - FreeBSD: amd64, 386, arm64, arm (GOARM 7)
  - OpenBSD: amd64, 386, arm64, arm (GOARM 7)
  - Android: arm64, amd64 (with CGO enabled, see above)
- **Package names**: `Acore-<platform>.zip`, with platform names taken from `.github/build/friendly-filenames.json` (such as `linux-64`, `linux-arm64-v8a`, `windows-64`, `macos-arm64-v8a`, `android-arm64-v8a`, `freebsd-64`); Android amd64 is `android-amd64`.
- **Archive contents**: `acore` (`acore.exe` on Windows, plus `acore_no_window.vbs` and `acore_no_window.ps1` for starting without a window), `geoip.dat` and `geosite.dat` from Loyalsoldier/v2ray-rules-dat, and the repository's `docs/README.md` and `docs/LICENSE`. The 32-bit `mips` / `mipsle` packages also contain a soft-float build, `acore_softfloat`.
- **Checksum files**: each zip has a `.dgst` file containing MD5, SHA1, SHA256 and SHA512 digests. Recent releases also include `SHA256SUMS`, which lists the SHA256 of every asset.
- **Windows 7**: `.github/workflows/release-win7.yml` builds the `win7-64` and `win7-32` packages with the patched toolchain from upstream [XTLS/go-win7](https://github.com/XTLS/go-win7). Current releases do not include these two packages.

The `acore-flowd` collector and `acore-dash` dashboard archives are built separately and are not part of `release.yml`.

## Reproducible Build

Use the following command to build (replace `<short commit ID>` with the abbreviated hash of the corresponding commit; release builds use the output of `git describe --always --dirty`):

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -gcflags="all=-l=4" -ldflags="-X github.com/ImAubrey/acore/core.build=<short commit ID> -s -w -buildid=" -v ./main
```

For MIPS/MIPSLE architectures, you should use:

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -gcflags="-l=4" -ldflags="-X github.com/ImAubrey/acore/core.build=<short commit ID> -s -w -buildid=" -v ./main
```

The value written by `-X github.com/ImAubrey/acore/core.build=...` appears in the output of `acore version`; when it is not set, it is `Custom`.

::: warning
Please first make sure that the Golang version you are using matches the one used to compile the Release, and treat the corresponding release notes as authoritative. For example, the notes for v2026.11.13 state that it was built with go1.26.2 and that `-gcflags="all=-l=4"` was omitted because of a linker problem in that Go version.
:::

## Compiling for Windows 7

Replace the Golang tools with the version provided in upstream [go-win7](https://github.com/XTLS/go-win7), and then proceed with the compilation steps above.

## Building Other Components

- **acore-flowd** (IPFIX collector): a separate Go module. Run `go build -o acore-flowd ./cmd/acore-flowd` in `tools/acore-flowd/`. It uses a pure-Go SQLite driver, so cross-compiling does not need CGO. See `tools/acore-flowd/README.md` for details.
- **Documentation site**: see `docs/site/README.md` in the repository.
