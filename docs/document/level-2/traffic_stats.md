# 流量统计配置教程

本文介绍如何开启 Acore 的流量统计，用 `acore api` 命令行查询统计数据，并用脚本汇总输出。思路与 [流量统计 白话文教程](https://guide.v2fly.org/advanced/traffic.html) 相同，命令和输出格式以 Acore 为准。

## 开启统计

需要同时配置三部分：

1. [`stats`](/config/stats)：存在即开启统计，不需要参数。
2. [`api`](/config/api)：开启 `StatsService`，供 `acore api` 查询。
3. [`policy`](/config/policy)：打开需要统计的项目。用户统计在 `levels` 中按用户等级开启，入站/出站统计在 `system` 中开启。

```json
{
  "stats": {},
  "api": {
    "tag": "api",
    "listen": "127.0.0.1:10085",
    "services": ["StatsService"]
  },
  "policy": {
    "levels": {
      "0": {
        "statsUserUplink": true,
        "statsUserDownlink": true,
        "statsUserOnline": true
      }
    },
    "system": {
      "statsInboundUplink": true,
      "statsInboundDownlink": true,
      "statsOutboundUplink": true,
      "statsOutboundDownlink": true
    }
  }
}
```

::: tip
- `api.listen` 让 API 直接监听该地址，不需要再写 API 入站和路由规则。这种写法下，API 自身的连接不会计入入站流量统计。也可以沿用 dokodemo-door 入站 + 路由规则的写法，见 [API 接口](/config/api)。
- 用户流量只统计设置了 `email` 的用户，统计项名称中使用的就是这个 `email`。
- `statsUserOnline` 用于在线会话与在线 IP 统计，只需要流量统计时可以不开。
:::

可用的统计项（单位均为字节）：

| 名称 | 含义 |
| --- | --- |
| `inbound>>>[tag]>>>traffic>>>uplink` / `downlink` | 指定入站的上行 / 下行流量 |
| `outbound>>>[tag]>>>traffic>>>uplink` / `downlink` | 指定出站的上行 / 下行流量 |
| `user>>>[email]>>>traffic>>>uplink` / `downlink` | 指定用户的上行 / 下行流量 |

## 查看流量信息

查看流量信息是 `acore` 命令行的功能之一。`--server`（简写 `-s`）填写 `api.listen` 的地址；不写时默认为 `127.0.0.1:8080`。

```bash
acore api statsquery --server=127.0.0.1:10085                   # 查看所有统计项
acore api statsquery --server=127.0.0.1:10085 -pattern "user>>>" # 只看名称包含 user>>> 的统计项
acore api statsquery --server=127.0.0.1:10085 -reset             # 读取后清零
acore api stats --server=127.0.0.1:10085 -name "inbound>>>vless-in>>>traffic>>>downlink" # 查询单个统计项
acore help api statsquery                                         # 查看命令说明
```

- `-pattern` 按子串匹配统计项名称，留空表示全部。
- `-reset` 返回当前值后把计数器清零，适合按周期采集。
- `-t`/`-timeout` 设置调用超时（秒），默认 3。
- `acore api stats` 查询的名称不存在时会报错 `not found`。

输出例子：

```json
{
    "stat": [
        {
            "name": "inbound>>>vless-in>>>traffic>>>downlink",
            "value": 1176
        },
        {
            "name": "user>>>love@example.com>>>traffic>>>downlink",
            "value": 2040
        },
        {
            "name": "user>>>love@example.com>>>traffic>>>uplink",
            "value": 2520
        },
        {
            "name": "outbound>>>direct>>>traffic>>>downlink"
        },
        {
            "name": "inbound>>>vless-in>>>traffic>>>uplink",
            "value": 1691
        },
        {
            "name": "outbound>>>direct>>>traffic>>>uplink"
        }
    ]
}
```

`value` 是数字。值为 0 的统计项不输出 `value` 字段（如上例中的 `outbound>>>direct`），处理时按 0 计算即可。

### 其他统计相关命令

| 命令 | 作用 | 前提 |
| --- | --- | --- |
| `acore api statssys` | 进程运行状态：运行时间、goroutine 数、内存分配、GC 等 | `StatsService` |
| `acore api statsonline -email <email>` | 指定用户当前的在线会话数 | `statsUserOnline` |
| `acore api statsonlineiplist -email <email>` | 指定用户的在线 IP 及最近访问时间 | `statsUserOnline` |
| `acore api statsgetallonlineusers` | 当前所有在线用户 | `statsUserOnline` |

以上命令同样需要 `--server` 参数。完整的子命令列表见 [命令参数](/document/command) 或 `acore help api`。

## 流量信息的处理

把以下脚本保存到 `traffic.sh`，并用 `chmod 755 traffic.sh` 授予执行权限。按实际情况修改 `_APISERVER`（API 地址）和 `_ACORE`（可执行文件路径）两行。运行 `./traffic.sh` 查看，运行 `./traffic.sh reset` 查看后清零。

```bash
#!/bin/bash

_APISERVER=127.0.0.1:10085
_ACORE=/usr/local/bin/acore

apidata () {
    local ARGS=
    if [[ $1 == "reset" ]]; then
      ARGS="-reset=true"
    fi
    $_ACORE api statsquery --server=$_APISERVER "${ARGS}" \
    | awk '{
        if (match($1, /"name":/)) {
            f=1; gsub(/^"|link"|,$/, "", $2);
            split($2, p,  ">>>");
            printf "%s:%s->%s\t", p[1],p[2],p[4];
        }
        else if (match($1, /"value":/) && f){
          f = 0;
          gsub(/"/, "", $2);
          printf "%.0f\n", $2;
        }
        else if (match($0, /}/) && f) { f = 0; print 0; }
    }'
}

print_sum() {
    local DATA="$1"
    local PREFIX="$2"
    local SORTED=$(echo "$DATA" | grep "^${PREFIX}" | sort -r)
    local SUM=$(echo "$SORTED" | awk '
        /->up/{us+=$2}
        /->down/{ds+=$2}
        END{
            printf "SUM->up:\t%.0f\nSUM->down:\t%.0f\nSUM->TOTAL:\t%.0f\n", us, ds, us+ds;
        }')
    echo -e "${SORTED}\n${SUM}" \
    | numfmt --field=2 --suffix=B --to=iec \
    | column -t
}

DATA=$(apidata $1)
echo "------------Inbound----------"
print_sum "$DATA" "inbound"
echo "-----------------------------"
echo "------------Outbound----------"
print_sum "$DATA" "outbound"
echo "-----------------------------"
echo
echo "-------------User------------"
print_sum "$DATA" "user"
echo "-----------------------------"
```

脚本中 `else if (match($0, /}/) && f)` 一行处理的就是上面提到的“值为 0 时不输出 `value`”的情况。

## 通过 Metrics HTTP 接口读取

如果配置了 [Metrics](/config/metrics)，也可以直接用 HTTP 读取同一份统计数据，不需要调用 `acore api`：

```json
{
  "metrics": {
    "tag": "Metrics",
    "listen": "127.0.0.1:11111"
  }
}
```

```bash
curl -s http://127.0.0.1:11111/debug/vars
```

返回的 JSON 除 Go 标准的 `cmdline`、`memstats` 等字段外，`stats` 字段按类型、tag（或 email）和方向组织统计值（这里值为 0 的项也会输出），例如：

```json
{
  "stats": {
    "inbound": {
      "vless-in": { "downlink": 1176, "uplink": 1691 }
    },
    "outbound": {
      "direct": { "downlink": 0, "uplink": 0 }
    },
    "user": {
      "love@example.com": { "downlink": 2040, "uplink": 2520 }
    }
  }
}
```

这里的数据同样依赖 `stats` 和 `policy` 中的开关。设置了 `metrics.access_key` 时，请求需要带上 `X-Access-Key` 请求头（或 `access_key` 查询参数）。Metrics 还提供按连接查看流量的 `/connections` 等接口，详见 [Metrics](/config/metrics)。
