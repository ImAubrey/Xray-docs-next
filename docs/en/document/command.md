# Command Line Parameters

::: tip
Acore uses Go-style commands and parameters: `acore <command> [arguments]`. A parameter can be written as `-name value`, `-name=value`, or `--name=value`. Boolean parameters are written simply as `-test`; to turn one off, write it in the form `-json=false`.
:::

## Getting Basic Commands

Run `acore help` to see all commands with a short description of each:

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

`acore help <command>` (for example `acore help run` or `acore help api adi`) shows the detailed usage of a command. Commands that have subcommands also accept the form `acore api help`.

Compatibility forms:

- Running `acore` with no arguments is the same as `acore run`.
- When the first argument starts with `-`, the arguments are handled as `acore run` arguments; for example, `acore -c config.json` is the same as `acore run -c config.json`.
- `acore -version` is the same as `acore version`, and `acore -h` is the same as `acore help`.

## acore run

Specify one or more configuration files and run. This is the default command.

Usage:

```
acore run [-c config.json] [-confdir dir] [-format auto|json|yaml|toml|protobuf] [-test] [-dump] [-json-to-yaml] [-yaml-to-json] [-src file|dir] [-dst file|dir] [-yaml-flip n] [-yaml-no-alias] [-multi]
```

On startup, Acore first prints its version information and then loads the configuration. If the configuration cannot be loaded or the instance cannot be created, it prints `Failed to start: ...` and exits with exit code `23` (this is what `RestartPreventExitStatus=23` in the systemd unit refers to). While running, it exits normally on `SIGINT` or `SIGTERM`.

### Flags

`-config=` / `-c=`

Specifies a configuration file. It can be given multiple times; the files are merged in the order given (see [Multiple Config Files](/en/config/features/multiple.md) for the merge rules). A configuration source can be:

- A local file path
- `stdin:`: read from standard input
- A URL starting with `http://` or `https://`: fetched with HTTP GET (30-second timeout, a 200 response is required)
- `http+unix:///path/to/xxx.sock/path`: fetched with an HTTP request over a Unix socket; the socket file name must end in `.sock`

With `-format=auto` (the default), Acore detects the format from the file extension:

- `*.json` / `*.jsonc` -> JSON (both allow `//` and `/* */` comments)
- `*.yaml` / `*.yml` -> YAML
- `*.toml` -> TOML
- `*.pb` -> Protobuf (only a single file can be used)
- `stdin:` -> JSON

When the format cannot be determined from the extension (for example, a URL without an extension), specify it with `-format`.

`-confdir=`

Specifies a directory containing multiple configuration fragments. Acore reads the files in that directory (not its subdirectories) with the extensions `.json`, `.jsonc`, `.yaml`, `.yml`, and `.toml`, merges them in file name order, and places them after the files given with `-c`.

- `acore.ui.json`, `acore.ui.yaml`, and `acore.ui.yml` are state files for the panel and metrics, and are not loaded as configuration.
- When `-format=json|yaml|toml` is specified, only files of that format are loaded.
- If the given directory does not exist, it is ignored rather than reported as an error.

::: warning
If `confdir` contains both JSON (`*.json`/`*.jsonc`) and YAML (`*.yaml`/`*.yml`) files, Acore fails with an error.
:::

`-format=`

Configuration format: `auto` (default), `json`, `yaml`, `toml`, `protobuf`. When set to a value other than `auto`, all `-c/-config` files are parsed as that format.

`-test`

Test the configuration only: load the configuration and create the core instance, but do not start the service. On success it prints `Configuration OK.` and exits with `0`; on failure it exits with `23`.

`-dump`

Print the merged configuration (as JSON) and exit without starting the service. Before printing, it runs the same post-processing as a real start; for example, subscriptions that do not need runtime management (`subscription-inbound` is empty, and the subscription has no `interval`/`cron` and does not enable `observatory`) are fetched and expanded at load time. A `subscription` block that is empty after expansion does not appear in the output, while subscriptions that need runtime management stay in the output. See [Subscription](/en/config/subscription.md) for details. `-dump` detects the format from the extension and only handles `.json`/`.jsonc`/`.yaml`/`.yml`/`.toml` files; it does not handle protobuf or `stdin:`.

```bash
acore run -dump -confdir /usr/local/etc/acore/
```

`-json-to-yaml` / `-yaml-to-json`

Convert the configuration to YAML / JSON, write it to a file, and exit without starting the service. The two cannot be used together, and both require `-src` and `-dst`. Conversion reads only `-src` and ignores `-c` and `-confdir`. The result is the configuration after merging and post-processing; `subscription` is handled the same way as with `-dump`. JSON, YAML, and TOML input is supported; protobuf is not.

`-src=`

The conversion input: a file, a directory, or `stdin:`. For a directory, the configuration files in it are read in file name order and merged (same rules as `-confdir`).

`-dst=`

Where the conversion output goes:

- An existing file, or a path ending in `.json`, `.yaml`, or `.yml`: written directly to that file.
- Anything else is treated as a directory (created if it does not exist). When `-src` is a directory, the output is written to `<dst>/config.yaml` (or `config.json`); when `-src` is a file, it is written to `<dst>/<source file name>.yaml` (or `.json`), e.g. `server.json` -> `server.yaml`.
- When `-src` is `stdin:`, give `-dst` as a file path.

`-multi`

When `-src` is a directory, convert each file in it separately and write each to a file with the same name under the `-dst` directory (with the extension replaced by the target format), instead of merging them into one file. In this mode `-dst` must be a directory. It has no effect when `-src` is a file.

`-yaml-flip=`

The folding level for YAML output. The default is `0`, which means block style is used throughout (no `{}` or `[]` forms). When set to `N` (N > 0), mappings and sequences at depth `N` or deeper use flow style. Only applies to YAML output.

`-yaml-no-alias`

When writing YAML, expand anchors and aliases (`&`, `*`) into plain values, for tools that do not support YAML aliases.

::: tip Canonical field names
When converting to YAML with `-format` specified explicitly, Acore rewrites compatibility field names to their canonical names: in routing rules, `outboundTag`/`balancerTag` -> `destination`, `domains` -> `domain`, and `source` -> `sourceIP`; in the observatory configuration, `testURL`/`probeURL` -> `testUrl`, `probeInterval` -> `interval`, and `failed-interval` -> `failedInterval`.
:::

Conversion examples:

```bash
# Specify the input and output files
acore run -json-to-yaml -src config.json -dst config.yaml

# Output to a directory (writes out/config.yaml)
acore run -json-to-yaml -src config.json -dst ./out

# Source is a directory (merged and written to out/config.yaml)
acore run -json-to-yaml -src ./confs -dst ./out

# Source is a directory, convert each file into out/
acore run -json-to-yaml -multi -src ./confs -dst ./out

# Read from STDIN (stdin: must be given explicitly)
cat config.json | acore run -json-to-yaml -src stdin: -dst config.yaml

# Convert YAML back to JSON
acore run -yaml-to-json -src config.yaml -dst config.json
```

::: tip Config auto-discovery order
Acore determines which configuration to load in this order:

1. The files given with `-c/-config`, plus the files in the `-confdir` directory. If `-confdir` is not given (or the directory does not exist), the directory named by the environment variable `acore.location.confdir` (`ACORE_LOCATION_CONFDIR`) is used instead. As long as at least one file is found this way, only these files are loaded.
2. Otherwise, look for `config.json`, `config.jsonc`, `config.toml`, `config.yaml`, and `config.yml` in the working directory, in that order, and use the first one found.
3. Otherwise, use `config.json` in the directory named by the environment variable `acore.location.config` (`ACORE_LOCATION_CONFIG`); if that variable is not set, the directory containing the executable is used.
4. If none of these exist, read from STDIN (equivalent to `-c stdin:`, parsed as JSON).

The upstream `xray.location.*` / `XRAY_*` environment variable names are not read. For more environment variables, see [Environment Variables](/en/config/features/env.md).
:::

## acore version

Prints the Acore version, Go version, operating system, architecture, and related information.

Usage:

```
acore version
```

Example output:

```
Acore 2026.11.29 (Acore, Penetrates Everything.) <build> (<Go version> <os>/<arch>)
A unified platform for anti-censorship.
```

- Version number: from v2026.11.29 on it is the release date `YYYY.MM.DD`, that is, the date in the release tag (`vYYYY.MM.DD`). v2026.11.25 and earlier releases, and binaries built from older source that does not contain that change, show `25.12.8`, the version of the upstream Xray-core baseline that Acore was derived from. The `min`/`max` of the top-level [`version`](/en/config/version.md) object in the configuration are compared with the version number shown here.
- `<build>` is the commit embedded at build time: for packages in Releases it is generated by `git describe --always --dirty`; for your own builds it shows `Custom` if not set.

## acore api

Calls the gRPC API of a running Acore instance. You need to enable the [API](/en/config/api.md) in the configuration first, and enable the services used by the subcommand in `api.services`.

Usage:

```
acore api <subcommand> [arguments]
```

All subcommands accept the following parameters:

- `-s`, `-server <address:port>`: API server address, default `127.0.0.1:8080`.
- `-t`, `-timeout <seconds>`: call timeout, default `3`.

::: warning
`acore api` connects to the API service over plaintext gRPC without authentication. The API should only listen on the local loopback address or on a trusted internal network.
:::

Subcommands that read configuration files (`adi`, `ado`, `adu`, `adrules`, `rmi`, `rmo`) accept a local file path, `stdin:`, or an `http(s)://` URL. The files are in JSON format (with the same structure as a full configuration; only `inbounds`, `outbounds`, or `routing` is read). `adi`, `ado`, `adrules`, `rmi`, and `rmo` read from standard input when no file argument is given.

| Subcommand | Purpose | Arguments | Required service |
| :--- | :--- | :--- | :--- |
| `restartlogger` | Restart the logger | — | `LoggerService` |
| `stats` | Get the value of one statistics counter | `-name <counter name>`, `-reset` to reset after reading | `StatsService` |
| `statsquery` | Query counters by name pattern | `-pattern <pattern>`, `-reset` to reset after reading | `StatsService` |
| `statssys` | Get runtime statistics (uptime, goroutines, memory, GC, etc.) | — | `StatsService` |
| `statsonline` | Get a user's current number of online sessions | `-email <user>` | `StatsService` |
| `statsonlineiplist` | Get a user's online IPs and their last access time | `-email <user>` | `StatsService` |
| `statsgetallonlineusers` | List all online users | — | `StatsService` |
| `bi` | Show a balancer's override target and the currently selected outbound | `<balancer tag>`, `-json` for JSON output | `RoutingService` |
| `bo` | Override a balancer's selection so that it always picks the given outbound | `-b`/`-balancer <balancer tag>` `<outbound tag>`; `-r`/`-remove` to cancel the override | `RoutingService` |
| `adrules` | Add routing rules | `<config file>...`; `-append` to append after the existing rules; by default it replaces all existing routing rules and balancers | `RoutingService` |
| `rmrules` | Remove routing rules by `ruleTag` | `<ruleTag>...` | `RoutingService` |
| `sib` | Block by source IP: add a routing rule that matches on `source` | `-outbound <outbound tag>`, `-inbound <inbound tag>`, `-ruletag <rule tag>` (default `sourceIpBlock`), `-reset` to remove the old rule with the same tag first; `<IP>...` (must be given on the command line, not read from standard input) | `RoutingService` |
| `adi` | Add inbounds | `<config file>...` | `HandlerService` |
| `ado` | Add outbounds | `<config file>...` | `HandlerService` |
| `rmi` | Remove inbounds | `<config file\|inbound tag>...` | `HandlerService` |
| `rmo` | Remove outbounds | `<config file\|outbound tag>...` | `HandlerService` |
| `lsi` | List inbounds | `-isOnlyTags=true` to return tags only | `HandlerService` |
| `lso` | List outbounds | — | `HandlerService` |
| `adu` | Add users to inbounds | `<config file>...`: for each inbound in the file, matched by `tag`, add the users that have an `email` | `HandlerService` |
| `rmu` | Remove users from an inbound | `-tag <inbound tag>` `<email>...` | `HandlerService` |
| `inbounduser` | Query an inbound's users | `-tag <inbound tag>`, `-email <user>` (returns all users when omitted) | `HandlerService` |
| `inboundusercount` | Query an inbound's user count | `-tag <inbound tag>` | `HandlerService` |
| `connections` | List the active connections tracked by Acore | `-per-connection` to return each connection individually instead of merging by 5-tuple | `ConnectionService` |

- For `rmi` and `rmo`, if an argument can be read as a file, the tags listed in that file are removed; otherwise the argument itself is treated as a tag.
- `adu` supports VMess, VLESS, Trojan, and Shadowsocks (including Shadowsocks 2022 multi-user) inbounds; users without an `email` are skipped.
- `connections` is a subcommand added by Acore.

Examples:

```bash
acore api stats -s 127.0.0.1:10085 -name "inbound>>>socks-in>>>traffic>>>downlink"
acore api statsquery -s 127.0.0.1:10085 -pattern "user>>>"
acore api adi -s 127.0.0.1:10085 new-inbound.json
acore api rmi -s 127.0.0.1:10085 "tag name"
acore api bo -s 127.0.0.1:10085 -b my-balancer proxy-hk
acore api connections -s 127.0.0.1:10085
```

## acore convert

Converts configuration files to protobuf, or converts a typedMessage to JSON.

Usage:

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

Merges and builds one or more configurations (JSON, YAML, or TOML, detected by extension) and writes the result as a protobuf file.

- `-o`, `-outpbfile <file>`: the output protobuf file. The file name must not end in a configuration extension such as `.json`, `.yaml`, or `.toml`.
- `-d`, `-debug`: print the build result as JSON and exit (no file is written). This is for debugging only; do not use this output as a configuration.
- `-t`, `-type`: include type information in the debug output.

`-debug` is required when `-outpbfile` is not given.

```bash
# Merge three configs into mix.pb
acore convert pb -outpbfile mix.pb c1.json c2.json c3.json

# Use -debug to view the content of mix.pb
acore convert pb -debug mix.pb

# Start Acore with mix.pb (a protobuf config can only be used on its own)
acore run -c mix.pb

# Detailed instructions
acore help convert pb
```

### acore convert json

```
acore convert json [-type] [stdin:] [typedMessage file]
```

Converts a typedMessage (`{"type": "...", "value": "<base64>"}`) to JSON. `-t`, `-type` includes type information in the output.

```bash
tmsg='{
  "type": "acore.proxy.shadowsocks.Account",
  "value": "CgMxMTEQBg=="
}'

echo ${tmsg} | acore convert json stdin:
```

Output:

```json
{
  "cipherType": "AES_256_GCM",
  "password": "111"
}
```

## acore tls

TLS-related tools.

Usage:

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

Generates a self-signed TLS certificate and private key.

- `-domain <domain>`: a domain name to include in the certificate; can be given multiple times.
- `-name <name>`: the certificate's Common Name, default `Acore Inc`.
- `-org <name>`: the certificate's organization name, default `Acore Inc`.
- `-ca`: generate a CA certificate.
- `-json`: print to standard output as JSON (two string arrays, `certificate` and `key`, that can be pasted directly into a configuration). On by default; turn it off with `-json=false`.
- `-file <prefix>`: save the certificate and private key as `<prefix>.crt` and `<prefix>.key`.
- `-expire <duration>`: validity period, default `2160h` (90 days).

```bash
acore tls cert -domain example.com -file /usr/local/etc/acore/self -json=false
```

### acore tls ping

```
acore tls ping [-ip <ip>] <domain>
```

Performs two TLS handshakes with the target (one without SNI and without certificate verification, one with SNI and with certificate verification), and prints the negotiated TLS version, whether post-quantum key exchange (X25519MLKEM768) was used, the total length and number of certificates in the chain, and the leaf certificate's signature algorithm, public key algorithm, and domain names.

- `<domain>` may include a port, such as `example.com:8443`; the default port is `443`.
- `-ip <IP>`: connect directly to this IP instead of resolving the domain.

### acore tls certChainHash

```
acore tls certChainHash --cert <cert.pem>
```

Calculates the hash of a PEM certificate chain (SHA-256 of each certificate, chained together, printed as Base64), for TLS `pinnedPeerCertificateChainSha256`. `-cert` defaults to `fullchain.pem`.

### acore tls ech

```
acore tls ech [--serverName (string)] [--pem] [-i "ECHServerKeys (base64.StdEncoding)"]
```

Generates a TLS ECH (Encrypted Client Hello) configuration. It prints two items, both in Base64: `ECH config list` (used by the client's `echConfigList`) and `ECH server keys` (used by the server's `echServerKeys`).

- `-serverName <name>`: the public name in the ECH configuration, default `cloudflare-ech.com`.
- `-pem`: print in PEM format instead (two blocks, `ECH CONFIGS` and `ECH KEYS`).
- `-i <ECHServerKeys>`: re-derive the ECH config list from existing server keys.

## acore uuid

Generates a UUID.

Usage:

```
acore uuid [-i "example"]
```

- No arguments: generate a random UUIDv4.
- `-i <string>`: map a string of 1 to 30 bytes to a fixed UUIDv5 (the same input always gives the same output). When the `id` of VLESS or VMess is set to such a short string, Acore converts it to a UUID with the same algorithm.

## acore x25519

Generates an X25519 key pair, used by REALITY and VLESS Encryption.

Usage:

```
acore x25519 [-i "private key (base64.RawURLEncoding)"] [--std-encoding]
```

- No arguments: generate a random private key.
- `-i <private key>`: compute the public key from an existing private key.
- `--std-encoding`: use standard Base64 for input and output (the default is URL-safe Base64 without padding). REALITY configurations require the default encoding.

The output has three lines:

- `PrivateKey`: the private key, for `privateKey` on the REALITY server.
- `Password`: the public key, for `password` on the REALITY client (the old field name `publicKey` still works).
- `Hash32`: the BLAKE3-256 hash of the public key.

## acore wg

Generates a Curve25519 key pair for WireGuard; input and output use standard Base64.

Usage:

```
acore wg [-i "private key (base64.StdEncoding)"]
```

Put the `PrivateKey` from the output into WireGuard's `secretKey`, and the `Password` (public key) into `publicKey` under the peer's `peers`.

## acore mldsa65

Generates an ML-DSA-65 post-quantum signature key pair for REALITY.

Usage:

```
acore mldsa65 [-i "seed (base64.RawURLEncoding)"]
```

- `-i <seed>`: compute from an existing 32-byte seed (URL-safe Base64 without padding); a random one is generated when omitted.
- Put the `Seed` from the output into `mldsa65Seed` on the REALITY server, and `Verify` into `mldsa65Verify` on the client.

## acore mlkem768

Generates an ML-KEM-768 post-quantum key exchange key pair for VLESS Encryption.

Usage:

```
acore mlkem768 [-i "seed (base64.RawURLEncoding)"]
```

- `-i <seed>`: compute from an existing 64-byte seed (URL-safe Base64 without padding); a random one is generated when omitted.
- The output contains `Seed` (the server's private key), `Client` (the public key used by the client), and `Hash32` (the BLAKE3-256 hash of `Client`).

## acore vlessenc

Generates `decryption` (server) and `encryption` (client) values that can be used directly for VLESS Encryption, in the form `mlkem768x25519plus.native.600s.<key>` and `mlkem768x25519plus.native.0rtt.<key>`. The output contains two sets, one with X25519 authentication and one with ML-KEM-768 authentication. Use either set, but the server and client must use the same authentication method. The ephemeral key exchange itself is post-quantum secure regardless of the authentication method.

Usage:

```
acore vlessenc
```
