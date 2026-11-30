# 多文件配置

Acore 程序支持使用多个配置文件。

多配置文件的主要作用在于分散不同作用模块配置，便于管理和维护。

例如，对于 GUI 的客户端，一般只实现节点选择等固定的功能，对于太复杂的配置难以图形化实现，只需留一个 `confdir` 的自定义配置目录供配置复杂的功能；对于服务器的部署脚本，只需往 `confdir` 添加文件即可实现配置多种协议。

## 多文件启动

::: tip
启动信息中会提示依次读入的每个配置文件，留意启动信息是否符合你预设的顺序。可以在每个文件名前面增加前缀数字的方式控制顺序。如 `01_文件名`, `02_文件名`，数字越大排序越靠后。
:::

```shell
$ acore run -confdir /usr/local/etc/acore/
```

也可以多次使用 `-c`，或者与 `-confdir` 一起使用：

```shell
$ acore run -c base.json -c outbounds.yaml -confdir ./confs
```

加载顺序：先是 `-c` 指定的文件（按参数顺序），然后是 `confdir` 中的文件（按文件名排序）。后加载的文件覆盖或补充先加载的文件，规则见下文。`-c` 也可以是 `stdin:`（默认按 JSON 解析）、`http(s)://` 地址，或 `http+unix:///run/app.sock/config.json` 这样经 Unix socket 访问的 HTTP 地址（socket 文件名须以 `.sock` 结尾）；远程地址同样按末尾的扩展名判断格式，没有可识别的扩展名时需要用 `-format` 指定。

也可使用 `acore.location.confdir` 或 `ACORE_LOCATION_CONFDIR` 指定 `confdir`。

参数 `-confdir` 的作用优先于环境变量：如果参数指定了存在的目录，则不再读取环境变量中的路径；参数指向的目录不存在时，会改用环境变量中的目录（如果存在）。

### confdir 中的文件

- 只读取目录本身的文件，不递归子目录。
- 按扩展名识别：`.json`、`.jsonc`（JSON）、`.yaml`、`.yml`（YAML）、`.toml`（TOML）；其他文件忽略。
- `acore.ui.json`、`acore.ui.yaml`、`acore.ui.yml` 是 [UI 面板](../ui.md) 的设置与状态文件，不作为配置片段读取。
- **同一个目录中不能同时有 JSON 与 YAML 片段**，否则直接报错（`contains both JSON and YAML configs`）。TOML 片段可以和其中任何一种放在一起。
- 指定了 `-format json|yaml|toml` 时，只读取目录中对应格式的文件。

### 格式

- JSON 支持注释（JSONC）。YAML、TOML 会先转换为 JSON 再解析，字段名与 JSON 完全相同（如 `streamSettings`、`domainStrategy`）。
- 默认按每个文件的扩展名判断格式；`-format` 指定为 `json`、`yaml`、`toml` 或 `protobuf` 时，所有 `-c` 文件都按该格式解析。
- 多个 `-c` 文件可以使用不同格式（例如一个 JSON、一个 YAML），会按同样的规则合并。
- protobuf（`.pb`）配置只能单独使用一个文件，不能与其他文件合并。

## 规则说明

### 普通对象（`{}`）

顶级对象后者覆盖前者：后加载的文件中出现的顶级项（如 `log`、`routing`、`dns`、`firewall`、`policy`）**整体替换**先前的同名项，不做深层合并；没有出现的项保留先前的值。

例外：

- `subscription`：后者的 `subscription-inbound` 非空时替换前者；`outbound`、`database`、`full` 数组追加到前者之后。
- `accessHistory`：只能在一个文件中出现，出现在多个文件中会报错（`duplicate accessHistory configuration`）。

### 数组（`[]`）

在配置中的 `inbounds` 和 `outbounds` 是数组结构，他们有特殊的规则：

- 查找原有 `tag` 相同的元素进行覆盖；若无法找到：
  - 对于 inbounds，添加至最后（inbounds 内元素顺序无关）
  - 对于 outbounds，添加至最前（outbounds 默认首选出口）；但如果文件名含有 tail（大小写均可），添加至最后。

::: warning
没有 `tag` 的元素也按 `tag` 匹配：后面文件中没有 `tag` 的入站/出站，会覆盖前面第一个同样没有 `tag` 的元素。拆分配置时请给每个入站和出站设置 `tag`。
:::

## 配置例子

假设 `confs` 文件夹下有以下三个配置文件。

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

三个配置将会合并为：

```json
{
  "log": {
    "loglevel": "debug" // 顶级对象覆盖前者
  },
  "inbounds": [
    {
      "tag": "socks", // tag 相同时覆盖前者
      "protocol": "socks",
      "listen": "127.0.0.1",
      "port": 1080
    }
  ],
  "outbounds": [
    {
      "tag": "block", // outbounds 添加至最前
      "protocol": "blackhole"
    },
    {
      "tag": "direct",
      "protocol": "freedom"
    },
    {
      "tag": "direct2", // 03_tail.json 文件名中包含 tail 关键字，添加至最后
      "protocol": "freedom"
    }
  ]
}
```

::: tip
可以使用 `acore run -confdir=./confs -dump` 命令查看合并后的配置。`-dump` 输出的是合并并经过加载期处理（如订阅展开、`sendThrough` 数组展开）之后的 JSON，字段的写法和顺序可能与原文件不同。

要把合并结果转换成 YAML 或 JSON 文件，可使用 `-json-to-yaml` / `-yaml-to-json` 配合 `-src` / `-dst`，见 [命令参数](../../document/command.md)。
:::
