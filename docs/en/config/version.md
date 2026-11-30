# Version Restriction (version)

`version` is optional and declares the range of core versions this configuration can run on. When sharing a configuration, it prevents the configuration from accidentally running on an unexpected version: at startup the core checks its own version and refuses to start if the requirement is not met.

## VersionObject

```json
{
  "version": {
    "min": "2026.11.29",
    "max": ""
  }
}
```

> `min`: string

The lowest allowed version. When the core version is lower, startup fails with the error `this config must be run on version <min> or higher`.

> `max`: string

The highest allowed version. When the core version is higher, startup fails with the error `this config should be run on version <max> or lower`.

Both `min` and `max` are optional. Leaving them unset or empty means no restriction.

## Comparison Rules

The comparison uses the core's own version number, which is the version shown on the first line of `acore version`:

- **Releases from v2026.11.29 on**: the release date `YYYY.MM.DD`, for example `2026.11.29`. The date is written in the source (set by the release commit), so a binary you build yourself from the same source shows it too.
- **v2026.11.25 and earlier releases**, and binaries built from older source that does not contain that change: the upstream baseline version `25.12.8`.

How versions are compared:

- Version numbers are split on `.` and compared segment by segment as integers; when the numbers of segments differ, the missing segments are filled with `0` (`25.12` is the same as `25.12.0`). Any segment that is not an integer causes an error (`invalid version component`).
- The version does not need to actually exist, as long as every segment is an integer. To restrict the range of Acore date versions, use the `YYYY.MM.DD` format.

Because the first segment of a date version (such as `2026`) is far larger than `25`:

- On v2026.11.29 and later, a `min` written as an upstream Xray-core version (such as `"25.8.3"`) is always met, while a `max` written as an upstream version (such as `"25.12.8"`) makes Acore refuse to start. Before upgrading, remove such a `max` or change it to the date format.
- A date lower bound such as `"min": "2026.11.29"` makes older versions whose version number is `25.12.8` refuse to start, so it can be used to require v2026.11.29 or later.

The compatibility version reported in the REALITY handshake has a separate source: `Version_x`, `Version_y` and `Version_z` in `go-main/core/core.go` are still 25.12.8. From v2026.11.29 on they play no part in this comparison; earlier releases build `25.12.8` directly from these three numbers and compare against it.

## Checking the Core Version

The first line printed by `acore version` has this format:

```text
Acore 2026.11.29 (Acore, Penetrates Everything.) <build> (<Go version> <os>/<arch>)
```

v2026.11.25 and earlier releases show `Acore 25.12.8 (...)`. `<build>` is the commit embedded at build time with `-X github.com/ImAubrey/acore/core.build=<commit>` (packages in Releases take it from `git describe --always --dirty`; it is `Custom` for self-built binaries that do not set it). See [Command Arguments](/en/document/command.md#acore-version) for details.
