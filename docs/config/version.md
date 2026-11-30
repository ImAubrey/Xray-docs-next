# 版本限制（version）

`version` 可选，用于声明这份配置可以运行的内核版本范围。分享配置时可以防止它在不期望的版本上意外运行：启动时内核会检查自身版本，不满足要求就拒绝启动。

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

允许的最低版本。内核版本低于它时启动失败，报错 `this config must be run on version <min> or higher`。

> `max`: string

允许的最高版本。内核版本高于它时启动失败，报错 `this config should be run on version <max> or lower`。

`min` 与 `max` 均为可选，不设置或留空代表不设限。

## 比较规则

比较的对象是内核自身的版本号，也就是 `acore version` 第一行显示的版本号：

- **v2026.11.29 起的发布**：发布日期 `YYYY.MM.DD`，例如 `2026.11.29`。这个日期写在源码里（由发布提交设置），用同一份源码自行编译的程序也显示它。
- **v2026.11.25 及更早的发布**，以及用不含该改动的较早源码自行编译的程序：上游基线版本号 `25.12.8`。

比较方式：

- 版本号按 `.` 分段逐段比较整数，段数不同时用 `0` 补齐（`25.12` 等同于 `25.12.0`）。任何一段不是整数都会报错（`invalid version component`）。
- 不要求是实际存在的版本，只要各段都是整数即可。要限定 Acore 日期版本的范围，请使用 `YYYY.MM.DD` 格式。

由于日期版本的第一段（如 `2026`）远大于 `25`：

- 在 v2026.11.29 及以后的版本上，按上游 Xray-core 版本号写的 `min`（如 `"25.8.3"`）总能满足；按上游版本号写的 `max`（如 `"25.12.8"`）会让 Acore 拒绝启动。升级前请删除这类 `max`，或改为日期格式。
- `"min": "2026.11.29"` 这类日期下限会让版本号为 `25.12.8` 的旧版本拒绝启动，可用来要求 v2026.11.29 及以后的版本。

REALITY 握手中上报的兼容版本号另有来源：`go-main/core/core.go` 中的 `Version_x`、`Version_y`、`Version_z` 仍是 25.12.8。从 v2026.11.29 起它与这里的比较无关；更早的发布直接用这三个数拼出 `25.12.8` 参与比较。

## 查看内核版本

`acore version` 第一行的格式为：

```text
Acore 2026.11.29 (Acore, Penetrates Everything.) <build> (<Go 版本> <os>/<arch>)
```

v2026.11.25 及更早的发布显示 `Acore 25.12.8 (...)`。其中 `<build>` 是编译时通过 `-X github.com/ImAubrey/acore/core.build=<commit>` 写入的提交号（Releases 中的包取自 `git describe --always --dirty`，自行编译未设置时为 `Custom`）。详见 [命令参数](/document/command.md#acore-version)。
