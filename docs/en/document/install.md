# Download and Install

There are three ways to get Acore: download a prebuilt package from [GitHub Releases](https://github.com/ImAubrey/acore/releases), use the Docker image `ghcr.io/imaubrey/acore`, or build it from source.

::: warning
Acore has no official one-click installation script and is not published to package managers such as apt, Homebrew, AUR, or Scoop. Installation scripts, packages, and Docker images for Xray found online install upstream Xray-core, not Acore.
:::

## Platform Support

Releases provide prebuilt packages for the following operating systems and architectures:

- Windows: x86 (32-bit), amd64, arm64
- macOS: amd64 (Intel), arm64 (Apple silicon)
- Linux: x86, amd64, arm (v5 / v6 / v7), arm64, loong64, mips / mipsle (softfloat builds included), mips64 / mips64le, ppc64 / ppc64le, riscv64, s390x
- FreeBSD: x86, amd64, arm v7, arm64
- OpenBSD: x86, amd64, arm v7, arm64
- Android: arm64, amd64

Acore is built with Go (see `go-main/go.mod` for the version, currently go 1.26). Its minimum operating system requirements are the same as those of the Go version used; see Go's [Minimum Requirements](https://go.dev/wiki/MinimumRequirements).

::: tip Windows 7
Current Go versions no longer support Windows 7, so the regular Windows packages do not run on Windows 7. The repository contains a workflow (`.github/workflows/release-win7.yml`) that builds `Acore-win7-64.zip` and `Acore-win7-32.zip` with a patched Go toolchain, but the published Releases currently do not include these two packages.
:::

## Download Acore

Each version is named by date: tags look like `vYYYY.MM.DD`, and the release name is "Acore vYYYY.MM.DD". All prebuilt packages are ZIP archives named `Acore-<platform>.zip`, each accompanied by a `.dgst` digest file with the same name:

| OS | Architecture | File name |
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

The files actually listed on each version's Release page are authoritative.

Files in the archive:

- `acore` (`acore.exe` on Windows): the main program
- `geoip.dat`, `geosite.dat`: IP and domain category data used by routing and DNS, from [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)
- `README.md`, `LICENSE`: readme and license (MPL-2.0)
- `CONFIG.md`: notes on configuration loading and merging (included in the currently published packages)
- Windows packages also contain `acore_no_window.vbs` and `acore_no_window.ps1`, which start Acore with `-config config.json` without opening a console window
- The `linux-mips32` and `linux-mips32le` packages also contain `acore_softfloat`, for devices without a hardware floating-point unit

The Release also contains `acore-flowd-<os>-<arch>.zip` (a NetFlow/IPFIX collector, e.g. `acore-flowd-linux-amd64.zip`) and `acore-dash.zip` (the panel front end). These are optional components and are not needed to run Acore itself.

## Verify Installation Packages

Each `Acore-<platform>.zip` has an `Acore-<platform>.zip.dgst` that contains, in order, the MD5, SHA1, SHA-256, and SHA-512 digests of the archive, one per line in the form `SHA2-256= <digest>`. After downloading, check the SHA-256:

```bash
f=Acore-linux-64.zip
sha256sum "$f"                       # on macOS: shasum -a 256 "$f"
grep -E '^SHA(2-)?256=' "$f.dgst"   # the two digests must match exactly
```

You can also let `sha256sum` do the comparison:

```bash
f=Acore-linux-64.zip
echo "$(grep -E '^SHA(2-)?256=' "$f.dgst" | awk '{print $2}')  $f" | sha256sum -c -
# Output "Acore-linux-64.zip: OK" means the check passed
```

Current Releases also include a `SHA256SUMS` file that lists the SHA-256 of every other file in that version (each `.zip` and `.dgst`). Download it into the same directory as the archives to check all downloaded files at once:

```bash
sha256sum -c --ignore-missing SHA256SUMS
```

On Windows, run `Get-FileHash .\Acore-windows-64.zip -Algorithm SHA256` in PowerShell and compare the output with the SHA-256 line in the `.dgst` file (PowerShell prints uppercase letters; ignore case when comparing).

For further assurance, you can build it yourself from the corresponding commit as described in [Build from Source](#build-from-source).

## Linux Installation

The following uses `linux-64` as an example; for other architectures, substitute the file name. File layout after installation:

| Path | Content |
| :--- | :--- |
| `/usr/local/bin/acore` | Main program |
| `/usr/local/etc/acore/config.json` | Configuration file (you can also put multiple configuration fragments in `/usr/local/etc/acore/` and load them with `-confdir`) |
| `/usr/local/share/acore/geoip.dat`, `geosite.dat` | Routing data files |
| `/var/log/acore/access.log`, `error.log` | Logs (these two paths must be set in the `log` section of the configuration) |

### Manual Installation

1. Download the archive and the digest file, and verify them as described in [Verify Installation Packages](#verify-installation-packages):

   ```bash
   curl -LO https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip
   curl -LO https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip.dgst
   ```

   `latest` points to the newest stable release. To pick a specific version, replace `latest/download` with `download/vYYYY.MM.DD`.

2. Extract and install:

   ```bash
   unzip Acore-linux-64.zip -d acore-pkg
   cd acore-pkg
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -d /usr/local/share/acore /usr/local/etc/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo install -d -o nobody -g nogroup /var/log/acore
   ```

   ::: tip
   Some distributions (such as the RHEL and Fedora family) have no `nogroup` group; replace `nogroup` in the last line with `nobody`.
   :::

   On non-Windows systems, Acore looks for `geoip.dat` and `geosite.dat` in this order: the directory named by the environment variable `ACORE_LOCATION_ASSET` (the directory containing the program if not set) -> `/usr/local/share/acore/` -> `/usr/share/acore/` -> `/opt/share/acore/`. So placing them in `/usr/local/share/acore/` needs no extra settings.

3. Write the configuration to `/usr/local/etc/acore/config.json` (see [Configure and Run](./config.md)), then check it:

   ```bash
   acore run -test -c /usr/local/etc/acore/config.json
   ```

   The output `Configuration OK.` means the configuration can be loaded.

### systemd Service

Create `/etc/systemd/system/acore.service`:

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

Then enable and start it:

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now acore
systemctl status acore       # check the running status
journalctl -u acore -e       # view the startup output
```

Notes:

- The service runs as the `nobody` user. `CAP_NET_BIND_SERVICE` allows it to listen on ports below 1024, and `CAP_NET_ADMIN` is for features that need that capability, such as TProxy and `tun`. Certificates, configuration, and other files must be readable by `nobody`.
- When the configuration cannot be loaded, `acore run` exits with exit code 23. `RestartPreventExitStatus=23` stops systemd from restarting it over and over; fix the configuration and then run `systemctl restart acore`.
- To use multiple configuration fragments, change `ExecStart` to `/usr/local/bin/acore run -confdir /usr/local/etc/acore/`.

### Upgrade

Replace the binary and restart the service:

```bash
sudo install -m 755 acore /usr/local/bin/acore
sudo systemctl restart acore
acore version
```

### Update geodata

Download new `geoip.dat` and `geosite.dat` from the [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat/releases) Releases, replace the files of the same name in `/usr/local/share/acore/`, and then run `sudo systemctl restart acore`.

### Uninstall

```bash
sudo systemctl disable --now acore
sudo rm /etc/systemd/system/acore.service /usr/local/bin/acore
sudo rm -r /usr/local/share/acore /usr/local/etc/acore /var/log/acore
sudo systemctl daemon-reload
```

## Windows Installation

1. Download the ZIP for your architecture (e.g. `Acore-windows-64.zip`) and verify it. After extraction you get `acore.exe`, `geoip.dat`, and `geosite.dat`.
2. Put `config.json` in the same directory.
3. Run `acore.exe` in that directory, or [run it from the command line with parameters](./command.md), for example `acore.exe run -c config.json`.

On Windows, Acore only looks for `geoip.dat` and `geosite.dat` in the program's directory (or the directory named by the environment variable `ACORE_LOCATION_ASSET`), so keep them together with `acore.exe`. To run it in the background, you can use `acore_no_window.vbs` or `acore_no_window.ps1` from the archive (they start Acore in the current directory with `-config config.json`).

## macOS Installation

1. Download `Acore-macos-arm64-v8a.zip` (Apple silicon) or `Acore-macos-64.zip` (Intel) and verify it. After extraction you get the executable `acore`.
2. Put `config.json` in the same directory and run `./acore run -c config.json`; see [Command Line Parameters](./command.md) for the parameters.

`geoip.dat` and `geosite.dat` can be placed in the same directory as `acore`, or in `/usr/local/share/acore/`.

::: tip
Files downloaded with a browser may carry a quarantine attribute, which makes macOS block them from running. Run `xattr -d com.apple.quarantine ./acore` to remove the attribute.
:::

## Docker Installation

The Acore image is `ghcr.io/imaubrey/acore`. It is built and pushed by the repository's `.github/workflows/docker.yml` in GitHub Actions along with each release. The tags that can actually be pulled are whatever exists on ghcr.io; if you cannot pull one, you can [build the image yourself](#build-the-image-yourself) as described below. The image is built as follows:

- Tags: the version number without the leading `v` (e.g. `vYYYY.MM.DD` becomes `YYYY.MM.DD`); stable releases also update `latest`.
- Architectures: `linux/amd64`, `linux/arm64/v8`, `linux/arm/v7`, `linux/arm/v6`, `linux/386`, `linux/ppc64le`, `linux/s390x`, `linux/riscv64`, `linux/loong64`.
- The base image is `gcr.io/distroless/static:nonroot`: there is no shell, and it runs as a non-root user (UID/GID 65532).
- The entry point is `/usr/local/bin/acore` and the default arguments are `-confdir /usr/local/etc/acore/`, which loads all configuration fragments in the configuration directory.

Example:

```bash
docker run -d --name acore --restart=on-failure \
  -v /srv/acore/config:/usr/local/etc/acore \
  -v /srv/acore/log:/var/log/acore \
  -p 443:443 \
  ghcr.io/imaubrey/acore:latest
```

The mounted configuration directory must be readable by UID 65532, and the log directory must be writable. The time zone inside the container defaults to `Etc/UTC`; you can change it with, for example, `-e TZ=Asia/Shanghai`.

### Docker Image File Structure

- `/usr/local/bin/acore`: the Acore main program (owner root:root, permissions 755)
- `/usr/local/etc/acore/`: configuration directory (volume mount point; directory permissions 755, file permissions 644). The image ships the following configuration fragments, merged in file name order:
  - `00_log.json`: writes the error log to `/var/log/acore/error.log` with `loglevel` set to `warning`, and does not record an access log
  - `01_api.json`, `02_dns.json`, `03_routing.json`, `04_policy.json`, `05_inbounds.json`, `06_outbounds.json`, `07_transport.json`, `08_stats.json`, `09_reverse.json`: placeholder files whose content is the empty object `{}`
- `/usr/local/share/acore/`: resource file directory, holding the Loyalsoldier `geoip.dat` and `geosite.dat` downloaded at build time (permissions as above)
- `/var/log/acore/`: log directory (volume mount point; directory owner root:root, permissions 755), containing `access.log` and `error.log` (owner 65532:65532, permissions 600)

::: warning
`07_transport.json` is only an empty placeholder. Acore has removed the top-level `transport` (global transport configuration), and writing non-empty content there makes startup fail. Put transport parameters in the `streamSettings` of each inbound and outbound instead.
:::

### Build the Image Yourself

Build with `.github/docker/Dockerfile` from the repository root (BuildKit is required; geodata is downloaded from Loyalsoldier/v2ray-rules-dat during the build):

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore
docker build -f .github/docker/Dockerfile -t acore:local .
```

The `linux/386`, `linux/arm/v6`, `linux/riscv64`, and `linux/loong64` architectures have no corresponding distroless base image, so `docker.yml` builds them with `.github/docker/Dockerfile.usa` instead. Neither Dockerfile embeds the commit at build time, so `acore version` inside the image shows `Custom`.

## Build from Source

You need Go (see `go-main/go.mod` for the version). Geodata is not part of the source tree; download it separately from Loyalsoldier/v2ray-rules-dat.

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore/go-main
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

- To embed the commit (shown in `acore version`), add `-X github.com/ImAubrey/acore/core.build=$(git describe --always --dirty)` to `-ldflags`. If not set, it shows `Custom`.
- Cross-compiling: set `GOOS` and `GOARCH` (plus `GOARM`, `GOMIPS`, and so on), for example `GOOS=linux GOARCH=arm64`. For Windows targets, name the output `acore.exe`.
- Custom builds that do not need local access history (SQLite) can add `-tags acore_no_access_history`.

For more build instructions, see [Compiling Acore](/en/development/intro/compile.md).

## Graphical Clients

Acore has no official graphical client. The VLESS, VMess, Trojan, and Shadowsocks protocols of an Acore server (including standard transports and features such as REALITY, XTLS Vision, XHTTP, WebSocket, and gRPC) are wire-compatible with upstream Xray-core, so you can connect with common Xray-core-based clients such as [v2rayN](https://github.com/2dust/v2rayN) and [v2rayNG](https://github.com/2dust/v2rayNG).

Acore-specific features such as AXPath require both the client and the server to run Acore.

## UUID Generator

You can generate a UUID with `acore uuid`; see [Command Line Parameters](./command.md#acore-uuid) for usage.
