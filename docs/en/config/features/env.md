# Environment Variables

Acore can read several environment variables to adjust resource paths, config loading behavior, and a few low-level toggles.

Variables in the table below that have a dot form accept both naming forms (the dot form is looked up first, then the uppercase underscore form):

- dot form: e.g. `acore.location.asset`
- uppercase underscore form: e.g. `ACORE_LOCATION_ASSET`

::: warning The old XRAY_* variables no longer work
Acore only reads `acore.*` / `ACORE_*` names. Upstream Xray-core's `xray.*` / `XRAY_*` (such as `XRAY_LOCATION_ASSET` and `XRAY_BROWSER_DIALER`) are not read; rename them when migrating from upstream.
:::

| Variable (dot form) | Uppercase underscore form | Default |
| --- | --- | --- |
| `acore.location.asset` | `ACORE_LOCATION_ASSET` | Executable directory |
| `acore.location.config` | `ACORE_LOCATION_CONFIG` | Executable directory |
| `acore.location.confdir` | `ACORE_LOCATION_CONFDIR` | Empty |
| `acore.location.cert` | `ACORE_LOCATION_CERT` | Executable directory |
| `acore.location.tool` | `ACORE_LOCATION_TOOL` | Executable directory |
| `acore.buf.readv` | `ACORE_BUF_READV` | Enabled |
| `acore.buf.splice` | `ACORE_BUF_SPLICE` | Enabled |
| `acore.buf.splice.speed` | `ACORE_BUF_SPLICE_SPEED` | Enabled |
| `acore.vmess.padding` | `ACORE_VMESS_PADDING` | Unset |
| `acore.cone.disabled` | `ACORE_CONE_DISABLED` | Unset (Cone enabled) |
| `acore.ray.buffer.size` | `ACORE_RAY_BUFFER_SIZE` | Depends on CPU architecture |
| `acore.browser.dialer` | `ACORE_BROWSER_DIALER` | Empty (off) |
| `acore.xudp.show` | `ACORE_XUDP_SHOW` | Off |
| `acore.xudp.basekey` | `ACORE_XUDP_BASEKEY` | Empty |
| `acore.tun.fd` | `ACORE_TUN_FD` | Empty |
| `acore.udp.gso.max_size` | `ACORE_UDP_GSO_MAX_SIZE` | `65535` |
| `acore.reality.dest_dial.max_concurrency` | `ACORE_REALITY_DEST_DIAL_MAX_CONCURRENCY` | `0` (unlimited) |
| `acore.reality.dest_dial.max_qps` | `ACORE_REALITY_DEST_DIAL_MAX_QPS` | `0` (unlimited) |
| `acore.axpath.receive_credit_mb` | `ACORE_AXPATH_RECEIVE_CREDIT_MB` | `1024` |
| `acore.axpath.max_server_sessions` | `ACORE_AXPATH_MAX_SERVER_SESSIONS` | `1024` |
| `acore.axpath.max_pending_handshakes` | `ACORE_AXPATH_MAX_PENDING_HANDSHAKES` | `256` |
| — | `ACORE_AXPATH_IDLE_SUBFLOWS` | `1` |
| — | `ACORE_MUX_WARM_HOLD_SEC` | `300` |
| — | `ACORE_XRAY26_COMPAT` | Unset |
| — | `LOG_MEMORY_LINES` | `2000` |
| — | `SETTINGS_FILE` | Empty (location determined automatically) |
| — | `UI_STATE_FILE` | Empty (UI state is written to `acore.ui.*`) |
| — | `LOG_FILE`, `BALANCER_TAGS`, `ACORE_GRPC`, `ACORE_METRICS`, `RESTART_COMMAND` | Empty |
| — | `OBSERVATORY_PROBE_MODE` | `tcp` |
| — | `HYSTERIA_BRUTAL_DEBUG`, `HYSTERIA_BBR_DEBUG` | Off |

Variables with "—" in the dot-form column are read directly by the code, and only the single spelling shown in the table is recognized.

## Asset Location (geoip/geosite, etc.) {:#resource-file-path}

- Name: `acore.location.asset` or `ACORE_LOCATION_ASSET`
- Default: Acore executable directory

Specifies the directory for asset files (such as `geoip.dat`, `geosite.dat`, and the files referenced by `ext:file:tag` in routing). Data files downloaded by [subscriptions](../subscription.md) are written here as well.

On non-Windows systems, if the asset file is not found in the directory above, Acore also tries the following locations in order (stopping at the first match):

- `/usr/local/share/acore/`
- `/usr/share/acore/`
- `/opt/share/acore/`

On Windows, only the directory above is searched.

## Config Directory (config.json)

- Name: `acore.location.config` or `ACORE_LOCATION_CONFIG`
- Default: Acore executable directory

Specifies a directory where Acore looks for `config.json`.

::: tip
When `acore run` is started without `-c/-config` (and no usable `confdir`), it first searches the working directory for `config.json`, `config.jsonc`, `config.toml`, `config.yaml` and `config.yml` in that order, then falls back to `config.json` under this directory, and finally reads from STDIN. See [Command Arguments](../../document/command.md).
:::

## Multiple Config Directory (confdir)

- Name: `acore.location.confdir` or `ACORE_LOCATION_CONFDIR`
- Default: `""`

When running `acore run` without an existing directory given by the `-confdir` flag, if this variable points to an existing directory, Acore loads all files of recognized formats (`json/jsonc/yaml/yml/toml`) from that directory and merges them in filename order (see [Multiple Config Files](./multiple.md) for the rules).

::: warning
If `confdir` contains both JSON (`*.json/*.jsonc`) and YAML (`*.yaml/*.yml`) files, Acore fails immediately.
:::

## Certificate Directory (relative path resolution)

- Name: `acore.location.cert` or `ACORE_LOCATION_CERT`
- Default: Acore executable directory

If a certificate file referenced from `tlsSettings` or elsewhere (e.g. `certificateFile` / `keyFile`) is a **relative** path, it is resolved under this directory. Absolute paths are not affected.

## Tool Directory (xctl, etc.)

- Name: `acore.location.tool` or `ACORE_LOCATION_TOOL`
- Default: Acore executable directory

Used to locate external tools (such as `xctl`): this directory is tried first, then the system `PATH`. This variable is kept from upstream; currently none of `acore`'s own commands call external tools.

## IO Optimizations (readv / splice)

### `readv` reader optimization

- Name: `acore.buf.readv` or `ACORE_BUF_READV`
- Default: enabled (unset, or set to `auto` / `enable`)

Controls whether `readv(2)` is used for eligible connections. Set it to any other value (e.g. `disable`) to turn it off.

### `splice` zero-copy (Freedom)

- Name: `acore.buf.splice` or `ACORE_BUF_SPLICE`
- Default: enabled (unset, or set to `auto` / `enable`)

Controls whether the Freedom outbound uses splice/zero-copy forwarding when the conditions are met. Set it to any other value (e.g. `disable`) to turn it off. splice is only used on Linux and Android.

splice is attempted as soon as the protocol handoff, buffer draining, and underlying connection conditions are met. Vision publishes readiness separately for the read and write directions; the write direction may only be taken over after the current write has returned successfully. Completing a normal TLS/REALITY handshake does not by itself allow bypassing the encryption layer.

Connections with a firewall flow observer keep the user-space observation path and do not bypass `Read`/`Write` inspection; merely enabling the firewall without creating an observer for the connection does not affect splice. Rate limiting, activity timers, connection statistics and cancellation keep working.

### `splice` rate limiting

- Name: `acore.buf.splice.speed` or `ACORE_BUF_SPLICE_SPEED`
- Default: enabled (unset, or set to `auto` / `enable` / `enabled` / `true` / `1` / `yes` / `on`)

Controls whether connections rate-limited by the [firewall](../firewall.md) may keep using splice. Each rate-limited direction starts with batches of up to 64 KiB and can grow to 128 or 256 KiB when throughput stays high. `burstBytes` still caps each batch. The number of enlarged pipes is bounded, and idle directions release their extra capacity. Set this to `disable` / `disabled` / `false` / `0` / `no` / `off` to use user-space copying in directions with a rate limiter. Other values use the default.

## VMess Padding Override

- Name: `acore.vmess.padding` or `ACORE_VMESS_PADDING`
- Default: unset (default behavior of the VMess security type)

If this variable is set (regardless of its value), the VMess outbound force-enables global padding (mainly affecting `security: "none"` and similar cases that do not pad by default).

## UDP Cone Toggle

- Name: `acore.cone.disabled` or `ACORE_CONE_DISABLED`
- Default: not disabled (Cone enabled)

If the value is **exactly** `true`, Cone behavior is disabled. This affects the session mapping of UDP inbounds such as Socks, Shadowsocks and Trojan; whether the VMess outbound and VLESS outbounds without Vision flow use XUDP for UDP (except ports 53 and 443; with `xtls-rprx-vision`, VLESS UDP always uses XUDP); and XUDP globalID generation.

## Default Buffer Size (Policy)

- Name: `acore.ray.buffer.size` or `ACORE_RAY_BUFFER_SIZE`

Sets the default `policy.bufferSize` (unit: MB); `0` means unlimited. When unset, the default depends on the CPU architecture: 0 for `arm`, `mips` and `mipsle`, 4 KB for `arm64`, `mips64` and `mips64le`, and 512 KB for other architectures. See [Policy](../policy.md).

## Browser Dialer

- Name: `acore.browser.dialer` or `ACORE_BROWSER_DIALER`

When set to a listen address (e.g. `127.0.0.1:8080`), enables Browser Dialer. See [Browser Dialer](./browser_dialer.md).

## XUDP Debug

### Enable debug logs

- Name: `acore.xudp.show` or `ACORE_XUDP_SHOW`
- Default: off

If set to `true` (case-insensitive), Acore prints XUDP debug information (such as globalID).

### Pin BaseKey

- Name: `acore.xudp.basekey` or `ACORE_XUDP_BASEKEY`
- Default: empty (globalID is an unkeyed BLAKE3 digest of the source address)

Used as the BLAKE3 key for XUDP globalID. The value must be Base64-URL (raw, no `=`) encoding of **32 bytes**; an invalid value makes Acore panic and exit about 100 ms after startup.

## TUN File Descriptor

- Name: `acore.tun.fd` or `ACORE_TUN_FD`
- Default: empty

Hands an already opened TUN device file descriptor to the [`tun` inbound](../inbounds/tun.md), instead of letting Acore create the interface itself:

- Linux: optional. The descriptor must be ≥ 3 and must be a TUN device using `IFF_NO_PI`, otherwise it is an error. When the `tun` inbound sets `name`, the device name must match it, otherwise it is an error; when this variable is set and `name` is left empty, Acore neither generates nor checks a name.
- Android: required (from VpnService); Acore does not create the interface itself on Android.
- iOS / macOS: when set, the descriptor provided by NetworkExtension is used.

Other platforms do not read this variable.

## UDP GSO Limit

- Name: `acore.udp.gso.max_size` or `ACORE_UDP_GSO_MAX_SIZE`
- Default: `65535`

Linux only. When sending batches of UDP packets to the same destination, this is the maximum number of bytes merged into a single UDP GSO write, in the range 0–65535 (out-of-range values are clamped). Set it to `0` to disable GSO and use plain batched sending. Acore falls back automatically when the system does not support GSO.

## REALITY Fallback Dial Limits

- Name: `acore.reality.dest_dial.max_concurrency` or `ACORE_REALITY_DEST_DIAL_MAX_CONCURRENCY`
- Name: `acore.reality.dest_dial.max_qps` or `ACORE_REALITY_DEST_DIAL_MAX_QPS`
- Default: both `0` (unlimited)

A REALITY server forwards connections that fail verification to `target`. These two variables limit, per target address, the number of simultaneously open fallback connections (an integer) and the number of new fallback connections per second (may be fractional); new connections beyond the limit wait in a queue. They keep the borrowed site from being overwhelmed when the server is heavily probed. See [RealityObject](../transport.md#realityobject).

## AXPath Resource Limits

Read once at process startup and applied to all [AXPath](../transports/axpath.md) usage in the process:

- `acore.axpath.receive_credit_mb` / `ACORE_AXPATH_RECEIVE_CREDIT_MB`: receive buffer budget in MiB, default `1024`, maximum `1048576`. Each session reserves its own receive window from it for its lifetime; with the default 4 subflows, one session reserves 16 MiB, so a 1 GiB budget holds 64 sessions.
- `acore.axpath.max_server_sessions` / `ACORE_AXPATH_MAX_SERVER_SESSIONS`: maximum number of sessions accepted as a server, default `1024`, maximum `1048576`.
- `acore.axpath.max_pending_handshakes` / `ACORE_AXPATH_MAX_PENDING_HANDSHAKES`: number of subflow handshakes each AXPath listener processes at the same time, default `256`, maximum `65536`.

Values above the maximum are treated as the maximum; values that are not integers, or are 0 or negative, fall back to the default with a warning. Connections rejected because a limit was reached are logged with a hint about which variable to raise.

## AXPath Idle Subflows

- Name: `ACORE_AXPATH_IDLE_SUBFLOWS` (this is the only spelling)
- Default: `1`

Client only. When Mux reports that a session has no active streams, the [AXPath](../transports/axpath.md) session keeps only this many subflows (`booster` paths are closed first) and refills them in parallel as soon as a new stream arrives. Range 0–255; `0` disables shrinking, and a value not smaller than the session's subflow count has the same effect. Values that are not integers or are out of range fall back to the default. Read once at process startup. Available since v2026.11.21-mux.1.

## Mux Warm Hold Time

- Name: `ACORE_MUX_WARM_HOLD_SEC` (this is the only spelling)
- Default: `300` (seconds)

After the last stream ends, an outbound with [Mux](../outbound.md#muxobject) enabled keeps one idle underlying connection for this many seconds, so the next batch of requests can reuse it without setting up TCP, TLS/REALITY and the proxy handshake again. While it is held, a Mux keepalive frame is sent about every 48 seconds, and the underlying transport is told that there are no active streams (AXPath uses this to shrink its subflows; see the previous section). Other idle connections are closed as before. `0` disables the warm hold (idle connections are closed after two check cycles, about 16–32 seconds); the maximum is 24 hours, and larger values are treated as 24 hours; values that are not integers or are negative fall back to the default. Read once at process startup. Available since v2026.11.21-mux.1.

## Metrics and UI Dashboard

These variables only matter when [`metrics`](../metrics.md) is configured:

- `LOG_MEMORY_LINES`: the number of lines kept in the in-memory log buffer, which `GET /logs`, `/logs/stream` and the dashboard read; default `2000`; values that are not positive integers fall back to the default. See [Log](../log.md#runtime-adjustments).
- `SETTINGS_FILE`: the path of the UI settings file (`acore.ui.*`); a relative path is resolved against the working directory at startup. For the lookup order when it is not set, see [UI Dashboard](../ui.md#core-side-ui-file).
- `UI_STATE_FILE`: writes the UI state to a separate file instead of `acore.ui.*`. Do not put it in the `-confdir` directory.
- `LOG_FILE`, `BALANCER_TAGS` (comma-separated), `OBSERVATORY_PROBE_MODE` (`tcp` or `http`; any other value is treated as `tcp`), `ACORE_GRPC`, `ACORE_METRICS`, `RESTART_COMMAND`: defaults for the corresponding fields of the UI settings file (`logFile`, `balancerTags`, `probeMode`, `acoreGrpc`, `acoreMetrics`, `restartCommand`) when those fields are not written. For their meaning, see [UI settings fields](../ui.md#ui-settings-fields).

## Hysteria Congestion Control Debugging

- Name: `HYSTERIA_BRUTAL_DEBUG`, `HYSTERIA_BBR_DEBUG`
- Default: off

When set to a value that Go parses as true, such as `true` or `1`, the Brutal or BBR congestion control of [Hysteria](../transports/hysteria.md) prints debug information directly to standard output (not through the log module). Only for troubleshooting.

## Referencing Environment Variables in the Configuration

Port fields (such as an inbound's `port`) and address fields (such as an inbound's `listen` or an outbound server's `address`) can be written as `"env:VARIABLE"`; the value of that environment variable is read when the configuration is loaded, and both the dotted form and the uppercase underscore form of the variable name are accepted. See [Inbounds](../inbound.md) for details.

## Upstream Xray-core 26 Configuration Compatibility {:#xray-26-config-compatibility}

- Name: `ACORE_XRAY26_COMPAT` (this is the only spelling)
- Default: unset (no rewriting)

When set to `1` or `true` (case-insensitive), Acore's JSON loader first rewrites configurations aimed at upstream Xray-core 26.x (as generated by v2rayN and v2rayNG) into a form Acore can express, before decoding them: whatever can be expressed is rewritten directly, items that are dropped or merged (such as `sockopt.happyEyeballs` and `burstObservatory`) produce a warning, and anything that cannot be expressed (such as the `masque` and `xdrive` transports) is an error. For what is rewritten, see [Migrating from Xray-core](/en/about/migrate.md#xray-26-configuration-compatibility).

::: warning Scope: no effect when files are loaded from the command line
The adapter is only called in the JSON loader registered in `go-main/main/json/json.go`. In the current code, the only entry points that actually get rewritten are those that hand the JSON to `core.LoadConfig("json", …)` as a byte stream (`io.Reader`):

- programs that embed Acore as a Go library and call `core.StartInstance("json", config bytes)` (they need to import `main/distro/all` or `main/json`);
- `Start` and `Check` of the mobile binding `go-main/mobile` (since v2026.11.21-mux.1);
- the step that builds outbounds after each refresh of a runtime-mode [subscription](../subscription.md) (`core/subscription_runtime.go`).

The following entry points are **not rewritten**:

- `acore run` reading the configuration with `-c` (including `-c stdin:`) or `-confdir`, as well as `-test` and `-dump`. They go through the file branch of `core.LoadConfig` (`core.ConfigBuilderForFiles`, that is, `infra/conf/serial.BuildConfig`) and do not pass through this loader;
- reloads and restarts triggered through [Metrics](../metrics.md), subcommands that read JSON such as `acore api adi` / `ado`, and load-time-mode subscriptions;
- YAML, TOML and protobuf configurations.

Having no effect when files are loaded from the command line may be a bug in the code and has been reported separately. Clients that start the core by having `acore run -c` read a configuration file therefore get no rewriting; change the configuration by hand following [Migrating from Xray-core](/en/about/migrate.md#xray-26-configuration-compatibility).

In addition, even when the rewrite does apply, TCP fragmentation (`fragment`) and UDP noise (`noise`) in `finalmask` are only rewritten into "a Freedom outbound + `sockopt.dialerProxy`". When `dialerProxy` points to a Freedom outbound, Acore dials directly without running that outbound's forwarding flow (see `dialerProxy` in [SockoptObject](../transport.md#sockoptobject)), so these `fragment` / `noises` settings have no effect.
:::
