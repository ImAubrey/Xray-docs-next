# Traffic Statistics Configuration Tutorial

This article shows how to enable traffic statistics in Acore, query the statistics with the `acore api` command line, and summarize the output with a script. The approach is the same as in the [Traffic Statistics Plain Language Guide](https://guide.v2fly.org/advanced/traffic.html); the commands and output format follow Acore.

## Enabling Statistics

Three parts need to be configured together:

1. [`stats`](/en/config/stats): its presence enables statistics; it takes no parameters.
2. [`api`](/en/config/api): enable `StatsService` so that `acore api` can query it.
3. [`policy`](/en/config/policy): turn on the items you want to count. User statistics are enabled per user level in `levels`; inbound/outbound statistics are enabled in `system`.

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
- `api.listen` makes the API listen on that address directly, so no API inbound or routing rule is needed. With this setup, the API's own connections are not counted in the inbound traffic statistics. You can also keep using the dokodemo-door inbound + routing rule setup; see [API Interface](/en/config/api).
- User traffic is only counted for users that have an `email` set, and that `email` is what appears in the statistic name.
- `statsUserOnline` is used for online session and online IP statistics; you can leave it off if you only need traffic statistics.
:::

Available statistics (all values are in bytes):

| Name | Meaning |
| --- | --- |
| `inbound>>>[tag]>>>traffic>>>uplink` / `downlink` | Uplink / downlink traffic of the given inbound |
| `outbound>>>[tag]>>>traffic>>>uplink` / `downlink` | Uplink / downlink traffic of the given outbound |
| `user>>>[email]>>>traffic>>>uplink` / `downlink` | Uplink / downlink traffic of the given user |

## Viewing Traffic Information

Viewing traffic information is one of the features of the `acore` command line. Set `--server` (short form `-s`) to the address in `api.listen`; when omitted, it defaults to `127.0.0.1:8080`.

```bash
acore api statsquery --server=127.0.0.1:10085                   # View all statistics
acore api statsquery --server=127.0.0.1:10085 -pattern "user>>>" # Only statistics whose name contains user>>>
acore api statsquery --server=127.0.0.1:10085 -reset             # Reset the counters after reading
acore api stats --server=127.0.0.1:10085 -name "inbound>>>vless-in>>>traffic>>>downlink" # Query a single statistic
acore help api statsquery                                         # Show the command help
```

- `-pattern` matches statistic names by substring; empty means all.
- `-reset` returns the current values and then resets the counters to zero, which suits periodic collection.
- `-t`/`-timeout` sets the call timeout in seconds (default 3).
- `acore api stats` reports `not found` when the queried name does not exist.

Output example:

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

`value` is a number. Statistics whose value is 0 are printed without a `value` field (such as `outbound>>>direct` in the example above); treat them as 0 when processing.

### Other Statistics Commands

| Command | Purpose | Requires |
| --- | --- | --- |
| `acore api statssys` | Process status: uptime, number of goroutines, memory allocation, GC, etc. | `StatsService` |
| `acore api statsonline -email <email>` | Current number of online sessions for the given user | `statsUserOnline` |
| `acore api statsonlineiplist -email <email>` | Online IPs of the given user and their last access time | `statsUserOnline` |
| `acore api statsgetallonlineusers` | All currently online users | `statsUserOnline` |

These commands also need the `--server` parameter. For the full list of subcommands, see [Command Line Parameters](/en/document/command) or `acore help api`.

## Processing Traffic Information

Save the following script to `traffic.sh` and grant it execution permission with `chmod 755 traffic.sh`. Adjust the `_APISERVER` (API address) and `_ACORE` (executable path) lines to match your setup. Run `./traffic.sh` to view the statistics, or `./traffic.sh reset` to view them and then reset the counters.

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

The `else if (match($0, /}/) && f)` line in the script handles the case mentioned above where `value` is omitted for a value of 0.

## Reading via the Metrics HTTP Endpoint

If [Metrics](/en/config/metrics) is configured, you can also read the same statistics over HTTP, without calling `acore api`:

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

Besides the standard Go fields such as `cmdline` and `memstats`, the returned JSON has a `stats` field that organizes the values by type, tag (or email) and direction (here, items with a value of 0 are included as well), for example:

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

This data also depends on the switches in `stats` and `policy`. When `metrics.access_key` is set, requests must carry the `X-Access-Key` request header (or the `access_key` query parameter). Metrics also provides endpoints such as `/connections` for viewing traffic per connection; see [Metrics](/en/config/metrics) for details.
