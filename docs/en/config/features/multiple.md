# Multiple Configuration Files

Acore supports the use of multiple configuration files.

The main purpose of multiple configuration files is to disperse the configuration of different functional modules, facilitating management and maintenance.

For example, GUI clients usually only implement fixed functions like node selection, making it difficult to graphically implement complex configurations; by leaving a custom configuration directory `confdir`, complex functions can be configured there. For server deployment scripts, simply adding files to `confdir` can achieve multi-protocol configuration.

## Multi-file Startup

::: tip
The startup log will indicate each configuration file read in sequence. Pay attention to whether the startup information matches your expected order. You can control the order by adding numeric prefixes to file names, such as `01_filename`, `02_filename`. The larger the number, the later it is sorted.
:::

```shell
$ acore run -confdir /usr/local/etc/acore/
```

You can also use `-c` multiple times, or together with `-confdir`:

```shell
$ acore run -c base.json -c outbounds.yaml -confdir ./confs
```

Loading order: first the files given by `-c` (in argument order), then the files in `confdir` (sorted by filename). Files loaded later override or supplement files loaded earlier, following the rules below. `-c` can also be `stdin:` (parsed as JSON by default), an `http(s)://` address, or an HTTP address reached through a Unix socket such as `http+unix:///run/app.sock/config.json` (the socket file name must end with `.sock`); for remote addresses the format is also determined by the trailing extension, and `-format` is required when there is no recognizable extension.

You can also use `acore.location.confdir` or `ACORE_LOCATION_CONFDIR` to specify `confdir`.

The `-confdir` parameter takes precedence over environment variables: if the parameter specifies an existing directory, the path in the environment variable is not read; if the directory given by the parameter does not exist, the directory from the environment variable is used instead (if it exists).

### Files in confdir

- Only files directly in the directory are read; subdirectories are not searched recursively.
- Files are recognized by extension: `.json`, `.jsonc` (JSON), `.yaml`, `.yml` (YAML), `.toml` (TOML); other files are ignored.
- `acore.ui.json`, `acore.ui.yaml` and `acore.ui.yml` are the settings and state files of the [UI panel](../ui.md) and are not read as configuration fragments.
- **A directory cannot contain both JSON and YAML fragments**; otherwise Acore fails immediately (`contains both JSON and YAML configs`). TOML fragments can be placed together with either.
- When `-format json|yaml|toml` is specified, only files of that format in the directory are read.

### Formats

- JSON supports comments (JSONC). YAML and TOML are converted to JSON before parsing, and the field names are exactly the same as in JSON (such as `streamSettings` and `domainStrategy`).
- By default, the format of each file is determined by its extension; when `-format` is set to `json`, `yaml`, `toml` or `protobuf`, all `-c` files are parsed in that format.
- Multiple `-c` files can use different formats (for example, one JSON and one YAML) and are merged by the same rules.
- A protobuf (`.pb`) configuration can only be used as a single file and cannot be merged with other files.

## Rules Explanation

### Ordinary Objects (`{}`)

For top-level objects, the later file overrides the earlier one: a top-level item that appears in a later file (such as `log`, `routing`, `dns`, `firewall` or `policy`) **replaces the earlier item of the same name as a whole**, without deep merging; items that do not appear keep their earlier values.

Exceptions:

- `subscription`: a non-empty `subscription-inbound` in the later file replaces the earlier one; the `outbound`, `database` and `full` arrays are appended after the earlier ones.
- `accessHistory`: may only appear in one file; appearing in multiple files is an error (`duplicate accessHistory configuration`).

### Arrays (`[]`)

`inbounds` and `outbounds` in the configuration are array structures, and they have special rules:

- Look for existing elements with the same `tag` and overwrite them; if not found:
  - For `inbounds`, append to the end (order within inbounds doesn't matter).
  - For `outbounds`, prepend to the beginning (the first outbound is the default); however, if the filename contains "tail" (case-insensitive), append to the end.

::: warning
Elements without a `tag` are matched by `tag` too: an inbound/outbound without a `tag` in a later file overrides the first earlier element that also has no `tag`. When splitting a configuration, give every inbound and outbound a `tag`.
:::

## Configuration Example

Assume there are the following three configuration files in the `confs` folder.

- 01.json

```json
{
  "log": {
    "loglevel": "warning"
  },
  "inbounds": [
    {
      "tag": "socks",
      "protocol": "socks",
      "listen": "0.0.0.0",
      "port": 8888
    }
  ],
  "outbounds": [
    {
      "tag": "direct",
      "protocol": "freedom"
    }
  ]
}
```

- 02.json

```json
{
  "log": {
    "loglevel": "debug"
  },
  "inbounds": [
    {
      "tag": "socks",
      "protocol": "socks",
      "listen": "127.0.0.1",
      "port": 1080
    }
  ],
  "outbounds": [
    {
      "tag": "block",
      "protocol": "blackhole"
    }
  ]
}
```

- 03_tail.json

```json
{
  "outbounds": [
    {
      "tag": "direct2",
      "protocol": "freedom"
    }
  ]
}
```

The three configurations will be merged as follows:

```json
{
  "log": {
    "loglevel": "debug" // Top-level object overwrites the former
  },
  "inbounds": [
    {
      "tag": "socks", // Overwrites the former when tag is the same
      "protocol": "socks",
      "listen": "127.0.0.1",
      "port": 1080
    }
  ],
  "outbounds": [
    {
      "tag": "block", // outbounds added to the front
      "protocol": "blackhole"
    },
    {
      "tag": "direct",
      "protocol": "freedom"
    },
    {
      "tag": "direct2", // Filename of 03_tail.json contains 'tail' keyword, added to the end
      "protocol": "freedom"
    }
  ]
}
```

::: tip
You can use the `acore run -confdir=./confs -dump` command to view the merged configuration. `-dump` prints the JSON after merging and load-time processing (such as subscription expansion and `sendThrough` array expansion), so field spelling and order may differ from the original files.

To convert the merged result into a YAML or JSON file, use `-json-to-yaml` / `-yaml-to-json` together with `-src` / `-dst`; see [Command Arguments](../../document/command.md).
:::
