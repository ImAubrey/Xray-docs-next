# UI Dashboard

The Acore dashboard, **acore-dash**, is a purely static web frontend for viewing connections, nodes and load balancers, routing and firewall rules, logs and access history. It also provides configuration editing, hot reload, restart and other operations. It has no backend of its own: the browser calls the core's [Metrics](/en/config/metrics.md) HTTP API directly.

## Components and Data Flow

- Frontend source: `ui/dash/acore-dash` in the repository (React + Vite), released as `acore-dash.zip`.
- Backend: the core's `metrics` module. Enable [`metrics`](/en/config/metrics.md) in the configuration (setting `access_key` as well is recommended).

The `ui/web` directory in the repository is an older single-file frontend that is not included in the release packages; this page only describes acore-dash.

Data flow:

1. Host the acore-dash build output with any static file server and open it in a browser (the build uses relative paths, so it can be served under a subpath);
2. Enter the metrics address (for example `http://127.0.0.1:11111`) and the access key on the page;
3. The browser calls the metrics interfaces directly with the `X-Access-Key` request header. metrics responses carry `Access-Control-Allow-Origin: *`, so the dashboard can be served from a different origin than the core.

The address, key, refresh interval, unsaved rule drafts and other values entered on the page are kept in the browser's local storage and only apply to the current browser.

::: warning
The access history interfaces have stricter cross-origin rules: when `access_key` is not set, they only accept same-origin requests from a loopback address. To use the dashboard's history page remotely, set `access_key`.
:::

## Starting and Building

```bash
cd ui/dash/acore-dash
npm ci
npm run build     # output in dist/
```

Local development:

```bash
npm run dev       # listens on 0.0.0.0:5173
```

By default, the build output treats the API address as the same origin as the page (suitable for serving the dashboard and metrics under one site behind a reverse proxy); you can also enter any metrics address on the page. At build time, the environment variable `VITE_API_BASE` sets the default API address. In development mode, the frontend requests `/api` on the same origin by default, and Vite strips the `/api` prefix and proxies `/api/*` to `VITE_API_PROXY_TARGET` (default `http://localhost:5100`).

## Core-Side UI File

metrics maintains a UI settings file that holds both the UI settings and the UI state:

- `acore.ui.json`: UI/metrics settings, plus the UI state (`controller.uiState`), read and written through `/settings` and `/ui/state` respectively.
- When the main configuration file (the one that contains `log`) is YAML, `acore.ui.yaml` is written instead (`acore.ui.yml` when the extension is `.yml`).

The file location is determined in this order:

1. The environment variable `SETTINGS_FILE` (relative paths are resolved against the startup working directory);
2. When started with `-confdir`, that directory;
3. Otherwise, the directory of the main configuration file;
4. Otherwise, the startup working directory.

The format depends only on the file name: a name ending in `.yaml` or `.yml` is read and written as YAML, and any other name (including `.toml`) as JSON. A `.toml` file named in `SETTINGS_FILE` must therefore contain JSON; TOML syntax is not supported.

If the settings file exists but cannot be parsed (for example truncated JSON, a YAML syntax error, or TOML written into a `.toml` file), the core logs a warning when it loads the file and leaves the file untouched: saves through `/settings`, `/ui/state` and the matching gRPC calls then fail with an error that names the file and the parse error, instead of replacing the file's content with defaults. Once the file is fixed, the next settings read (opening or refreshing the dashboard, or `GET /settings`) reloads it and saving works again. If the file is broken while the core is running, saves are refused from the next settings read on. A missing file is not an error; the first save creates it.

When loading `-confdir`, `acore.ui.json` / `acore.ui.yaml` / `acore.ui.yml` are skipped and are not merged as configuration fragments.

If you need a separate UI state file (for compatibility with older versions), specify it with the environment variable `UI_STATE_FILE`. The UI state is then no longer written to `acore.ui.*`.

::: warning
When using a separate UI state file (`UI_STATE_FILE`), do not place it in the `-confdir` directory.
:::

### UI Settings Fields

The fields read and written by `/settings` are listed below; the parentheses give the environment variable used as the default when the field is not in the file:

- `logFile` (`LOG_FILE`): The log file read by `/logs`. When empty, the in-memory log buffer is read.
- `balancerTags` (`BALANCER_TAGS`, comma-separated): `/nodes` returns only these load balancer groups.
- `probeMode` (`OBSERVATORY_PROBE_MODE`): `tcp` or `http`. When there is no controllable observatory, `/observatory/probe` reads and writes this value.
- `acoreGrpc` (`ACORE_GRPC`), `acoreMetrics` (`ACORE_METRICS`), `restartCommand` (`RESTART_COMMAND`): Stored only, for external tools; the core does not read them.

### UI State

The UI state is the dashboard's own data (such as selections on the nodes page). Manual load balancer selections in it are restored as override targets when the core starts: an override set through `POST /balancer/override` is written here and stays in effect after a restart. See [Load Balancing](/en/config/balancer.md#runtime-override).

## Interfaces Used by the Dashboard

The dashboard uses only metrics HTTP interfaces, including connections (`/connections*`), nodes and load balancers (`/nodes`, `/balancer/override`, `/observatory/probe*`), rules (`/rules`, `/rules/runtime`), configuration read/write (`/config/*`), DNS (`/dns/*`), settings and state (`/settings`, `/ui/state`), logs (`/logs*`), control (`/core/hotreload`, `/core/restart`) and access history (`/access-history/*`).

See [Metrics](/en/config/metrics.md) for interface details.
