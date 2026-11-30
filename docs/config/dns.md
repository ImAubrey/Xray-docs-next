# 内置 DNS 服务器

## DNS 服务器

Acore 内置的 DNS 模块，主要有三大用途：

- 在路由阶段，解析域名为 IP, 并且根据域名解析得到的 IP 进行规则匹配以分流。是否解析域名及分流和路由配置模块中 `domainStrategy` 的值有关，只有在设置以下两种值时，才会使用内置 DNS 服务器进行 DNS 查询：
  - "IPIfNonMatch", 请求一个域名时，进行路由里面的 domain 进行匹配，若无法匹配到结果，则对这个域名使用内置 DNS 服务器进行 DNS 查询，并且使用查询返回的 IP 地址再重新进行 IP 路由匹配。
  - "IPOnDemand", 当匹配时碰到任何基于 IP 的规则，将域名立即解析为 IP 进行匹配。

- 解析目标地址进行连接：
  - 如 在 `freedom` 出站中，将 `domainStrategy` 设置为 `UseIP`, 由此出站发出的请求, 会先将域名通过内置服务器解析成 IP, 然后进行连接。
  - 如 在 `sockopt` 中，将 `domainStrategy` 设置为 `UseIP`, 此出站发起的系统连接，将先由内置服务器解析为 IP, 然后进行连接。

- 透明代理时劫持 DNS 流量；或直接对外暴露 53 端口充当递归 DNS 服务器（配合 [DNS 出站](/config/outbounds/dns.md)）。

此外，内置 DNS 的成功应答，以及经 [DNS 出站](/config/outbounds/dns.md) 返回给客户端的 A / AAAA 应答（劫持给内置 DNS 的，或按 `direct` 原样转发的），都会记录“域名 ↔ IP”关联（全局一份）；后者还按客户端源 IP 各记一份。这些关联供路由的 [`domainRecover`](/config/routing.md#routingobject) 为纯 IP 连接恢复域名。

::: tip TIP 1
DNS 服务器发出的查询默认进入路由系统匹配（`+local` 模式除外）。服务器地址使用域名时，注意可能的回环问题，`hosts` 可能有帮助。
:::

::: tip TIP 2
内置 DNS 只处理 IP 查询（A 和 AAAA 记录），CNAME 记录将会重复查询直至返回 A/AAAA 记录为止。其他类型的查询不会进入内置 DNS 服务器，由 [DNS 出站](/config/outbounds/dns.md) 的 `rules` 决定直连、丢弃或返回空应答。
:::

## DNS 处理流程

域名将先执行 Hosts 映射检查（详见 `hosts` 字段），命中 IP 时直接返回（TTL 固定为 10 秒）；映射到另一个域名时改用该域名继续查询；没有查出需要的 IP，则继续使用 DNS 服务器进行查询。

而后核心将开始构建一个列表，核心会根据请求的域名，将服务器进行排序，遵循以下规则。

- 预先筛选：由出站发起的解析（如 `freedom` / `sockopt` 的 `domainStrategy`）带有该出站的 tag。若有服务器的 `outboundTags` 匹配这个 tag，则只在这些服务器中选择；没有任何服务器匹配，或解析不是由出站发起（如路由阶段的解析）时，所有服务器都可参与。
- 构建列表 1：包含 `domains` 字段成功命中了请求域名的服务器，顺序与配置文件中相同。
- 检查 `disableFallback` 若为真则跳过构建列表 2。
- 检查 `disableFallbackIfMatch` 若为真且列表 1 不为空则跳过构建列表 2。
- 构建列表 2：包含不在列表 1 且 `skipFallback` 不为真的服务器，顺序与配置文件中相同。
- 最终服务器列表 = 列表 1 + 列表 2。若最终列表为空，使用第一个可参与的服务器，并输出警告。

注：任何 `finalQuery` 为真的 DNS 服务器都将直接截断后面的部分。

执行 DNS 查询时，核心将依次使用最终服务器列表中的服务器进行查询，并使用 `expectedIPs` 和 `unexpectedIPs` 过滤结果，为空则尝试列表中的下一个。（`enableParallelQuery` 为真时行为略有不同，详见其字段描述）

`fakedns` 服务器只回答经 DNS 出站劫持的查询；核心自身发起的解析（路由、出站等）会跳过它。

```mermaid
flowchart TD
  A["DNS 请求"] --> H{"匹配 hosts?"}
  H -- "IP" --> R1["直接返回 IP（TTL 10s）"]
  H -- "域名" --> H2["改用映射的域名"]
  H -- "否" --> F
  H2 --> F["按 outboundTags 筛选可参与的服务器"]
  F --> L1["列表 1：domains 命中的服务器（配置顺序）"]
  L1 --> FB{"disableFallback，或 disableFallbackIfMatch 且列表 1 非空?"}
  FB -- "是" --> Q
  FB -- "否" --> L2["追加列表 2：其余 skipFallback 为 false 的服务器"]
  L2 --> Q["依次（或并行分组）查询，遇到 finalQuery 截断"]
  Q --> E{"expectedIPs / unexpectedIPs 过滤后有 IP?"}
  E -- "是" --> R2["返回 IP，并记录域名 ↔ IP 关联"]
  E -- "否" --> N["尝试下一个服务器，全部失败则返回空"]
```

## DnsObject

`DnsObject` 对应配置文件的 `dns` 项。

```json
{
  "dns": {
    "hosts": {
      "baidu.com": "127.0.0.1",
      "dns.google": ["8.8.8.8", "8.8.4.4"]
    },
    "servers": [
      "8.8.8.8",
      "8.8.4.4",
      {
        "address": "1.2.3.4",
        "port": 5353,
        "domains": ["domain:example.com"],
        "expectedIPs": ["geoip:cn"],
        "skipFallback": false,
        "clientIp": "1.2.3.4"
      },
      {
        "address": "https://8.8.8.8/dns-query",
        "domains": ["geosite:netflix"],
        "skipFallback": true,
        "queryStrategy": "UseIPv4"
      },
      {
        "address": "https://1.1.1.1/dns-query",
        "domains": ["geosite:openai"],
        "skipFallback": true,
        "queryStrategy": "UseIPv6"
      },
      "localhost"
    ],
    "clientIp": "1.2.3.4",
    "queryStrategy": "UseIP",
    "disableCache": false,
    "cacheSize": 8388608,
    "optimisticCache": true,
    "serveExpiredTTL": 0,
    "disableFallback": false,
    "disableFallbackIfMatch": false,
    "enableParallelQuery": false,
    "useSystemHosts": false,
    "tag": "dns_inbound"
  }
}
```

> `hosts`: map{string: address} | map{string: [address]}

静态 IP 列表，其值为一系列的 "域名": "地址" 或 "域名": ["地址 1","地址 2"]。其中地址可以是 IP 或者域名。在解析域名时，如果域名匹配这个列表中的某一项：

- 当该项的地址为 IP 时，则解析结果为该项的 IP.
- 当该项的地址为域名时，将在 hosts 列表中使用此域名重复进行递归匹配，深度最高为 5，如果最后没有查出 IP，则这个域名会被交由后续的 DNS 服务器进行解析。
- 当地址中同时设置了多个 IP 和域名，则只会返回第一个域名，其余 IP 和域名均被忽略。
- 当地址中的第一个值为井号后加数字(如 `#3`)时，如果在使用 DNS 出站，核心会返回空的响应以及该数字编号对应的 rcode 以拒绝请求，如果请求来自内部查询则会单纯视为失败。
- 当被解析域名匹配列表中多个域名时，所有关联的 IP 都会被返回。

其匹配格式（`domain:` `full:` `keyword:` `regexp:` `dotless:` `geosite:` `ext:` 等）同常用的 [路由系统](/config/routing.md#ruleobject) 中的 domain. 不同的是无前缀时此处默认使用 `full:` 前缀（类似常见的 hosts 文件写法）。`hosts` 中的 `geosite:` / `ext:` 会在启动时展开成域名列表，不支持 `!` 反选。

> `servers`: \[string | [DnsServerObject](#dnsserverobject) \]

一个 DNS 服务器列表，支持的类型有两种：DNS 地址（字符串形式）和 [DnsServerObject](#dnsserverobject) 。列表为空时使用本机预设的 DNS（等同只有 `"localhost"`）。

当值为 `"localhost"` 时，表示使用本机预设的 DNS 配置。`localhost` 服务器会自动把无点域名以及 `local`、`localdomain`、`localhost`、`lan`、`home.arpa`、`example`、`invalid`、`test` 下的域名加入它的优先匹配列表（相当于额外的 `domains`），这些内网名称会优先交给系统 DNS 解析。

当它的值是一个 DNS 服务器的 IP 地址时，如 `"8.8.8.8"`，Acore 会使用此地址的 53 端口通过 UDP 进行 DNS 查询。该查询遵循路由规则。需要其他端口时，使用 [DnsServerObject](#dnsserverobject) 的 `port` 字段。

当值是 `"tcp://host:port"` 的形式，如 `"tcp://8.8.8.8:53"`，Acore 会使用 `DNS over TCP` 进行查询。该查询遵循路由规则。不指定端口时，默认使用 53 端口。

当值是 `"tcp+local://host:port"` 的形式，如 `"tcp+local://8.8.8.8:53"`，Acore 会使用 `TCP 本地模式 (TCPL)` 进行查询。即 DNS 请求不会经过路由组件，直接通过 Freedom outbound 对外请求，以降低耗时。不指定端口时，默认使用 53 端口。

当值是 `"https://host:port/dns-query"` 的形式，如 `"https://dns.google/dns-query"`，Acore 会使用 `DNS over HTTPS` (RFC8484, 简称 DOH) 进行查询。有些服务商拥有 IP 别名的证书，可以直接写 IP 形式，比如 `https://1.1.1.1/dns-query`。也可使用非标准端口和路径，如 `"https://a.b.c.d:8443/my-dns-query"`

当值是 `"h2c://host:port/dns-query"` 的形式，如 `"h2c://dns.google/dns-query"`，Acore 会使用 `DNS over HTTPS` 的请求格式但是将会以明文 h2c 发出请求，不能直接使用，在这种情况下需要自行配置 Freedom 出站 + streamSettings 设置 TLS 为其配置 TLS 以包装成正常的 DOH 请求。用于特殊目的，比如想要自定义 DOH 请求的 SNI 或者使用 utls 的指纹时使用。

当值是 `"https+local://host:port/dns-query"` 的形式，如 `"https+local://dns.google/dns-query"`，Acore 会使用 `DOH 本地模式 (DOHL)` 进行查询，即 DOH 请求不会经过路由组件，直接通过 Freedom outbound 对外请求，以降低耗时。一般适合在服务端使用。也可使用非标端口和路径。`"h2c+local://"` 是对应的明文 h2c 本地模式。

当值是 `"quic+local://host"` 的形式，如 `"quic+local://dns.adguard.com"`，Acore 会使用 `DNS over QUIC 本地模式 (DOQL)` 进行查询，即 DNS 请求不会经过路由组件，直接通过 Freedom outbound 对外请求。该方式需要 DNS 服务器支持 DNS over QUIC。默认使用 853 端口进行查询，可以使用非标端口。

当值是 `fakedns` 时，将使用 [FakeDNS](/config/fakedns.md) 功能进行查询。

::: tip TIP 1
当使用 `localhost` 时，本机的 DNS 请求不受 Acore 控制，需要额外的配置才可以使 DNS 请求由 Acore 转发。
:::

::: tip TIP 2
不同规则初始化得到的 DNS 客户端会在 Acore 启动日志中以 `info` 级别体现，比如 `local DOH`、`remote DOH` 和 `udp` 等模式。
:::

::: tip TIP 3
可以在 [日志](/config/log.md) 中设置 `"dnsLog": true` 打开 DNS 查询日志。
:::

> `clientIp`: string

EDNS Client Subnet 扩展中使用的 IP 地址。

需要是一个有效的 IPv4 或者 IPv6. 实际发送时会自动抹掉最后几位，IPv4 和 IPv6 分别以 /24 和 /96 的子网发送。

> `queryStrategy`: "UseIP" | "UseIPv4" | "UseIPv6" | "UseSystem"

限制 DNS 模块中所有服务器的能力，以及由 Acore 自身发起的 IP 查询类型的默认值。取值不区分大小写，也接受 `use_ipv4`、`use-ipv4` 等写法；无法识别的值按 `UseIP` 处理。

默认值 `UseIP` 允许查询 A + AAAA。由 Acore 自身发起的查询未指定 IP 类型时，同时向上游 DNS 服务器查询 A 和 AAAA 记录。`UseIPv4` 只查询且只允许查询 A 记录；`UseIPv6` 只查询且只允许查询 AAAA 记录。

`UseSystem` 自适应操作系统网络环境。查询前分别检查本机是否有可用的 IPv4 和 IPv6 路由（对公网地址建立 UDP 套接字，不发送数据），以此限制所有服务器的能力并设置查询类型的默认值。在图形环境（Windows、macOS、Android、iOS，以及有 X11 / Wayland 会话的 Linux / BSD）上实时检查（结果缓存 100 毫秒），其他环境只在首次查询时检查一次。

```json
    "dns": {
        "servers": [
            "https://1.1.1.1/dns-query",
            {
                "address": "https://8.8.8.8/dns-query",
                "domains": [
                    "geosite:netflix"
                ],
                "skipFallback": true,
                "queryStrategy": "UseIPv4" // netflix 的域名查询 A 记录
            },
            {
                "address": "https://1.1.1.1/dns-query",
                "domains": [
                    "geosite:openai"
                ],
                "skipFallback": true,
                "queryStrategy": "UseIPv6" // openai 的域名查询 AAAA 记录
            }
        ],
        "queryStrategy": "UseIP" // 全局同时查询 A 和 AAAA 记录
    }
```

::: tip TIP 1
全局 `"queryStrategy"` 值优先，子项只能在全局允许的范围内进一步收窄。子项的 `"queryStrategy"` 与全局值冲突（收窄后既不能查 A 也不能查 AAAA）时，配置加载失败，报错 `no QueryStrategy available for ...`。
:::

::: tip TIP 2
当子项中不写 `"queryStrategy"` 参数时，使用全局 `"queryStrategy"` 参数值。
:::

例如：<br>
全局 `"queryStrategy": "UseIPv6"` 与 子项 `"queryStrategy": "UseIPv4"` 冲突。<br>
全局 `"queryStrategy": "UseIPv4"` 与 子项 `"queryStrategy": "UseIPv6"` 冲突。<br>
全局 `"queryStrategy": "UseIP"` 与 子项 `"queryStrategy": "UseIPv6"` 不冲突。<br>
全局 `"queryStrategy": "UseIP"` 与 子项 `"queryStrategy": "UseIPv4"` 不冲突。

```json
    "dns": {
        "servers": [
            "https://1.1.1.1/dns-query",
            {
                "address": "https://8.8.8.8/dns-query",
                "domains": [
                    "geosite:netflix"
                ],
                "skipFallback": true,
                "queryStrategy": "UseIPv6" // 全局 "UseIPv4" 与 子项 "UseIPv6" 冲突
            }
        ],
        "queryStrategy": "UseIPv4"
    }
```

上例中子项与全局冲突，配置无法加载。去掉子项的 `"queryStrategy"`（或改为 `"UseIPv4"`）后，netflix 的域名由该子项查询 A 记录。

> `disableCache`: true | false

`true` 禁用 DNS 缓存，默认为 `false`，即不禁用。

它不会对 `localhost` DNS (系统 DNS) 生效，它总是跟随 golang 的 DNS 缓存行为(cgo 与 pure go 可能略有不同)。

> `cacheSize`: number

DNS 缓存总大小预算，单位是字节，默认为 `8388608`（8 MiB），`0` 或不填即默认值。

预算平均分给每个服务器的域名解析缓存（domain -> IP）和一份 IP 反查缓存（IP -> domain，供 `domainRecover` 使用），即每份约为 `cacheSize / (服务器数 + 1)`，每份至少 256 KiB（因此服务器很多时实际占用可能超过 `cacheSize`）。达到上限时会先清理已过期缓存（包含乐观缓存也已过期的记录），再继续淘汰较旧缓存。

> `optimisticCache`: true | false

`true` 启用 DNS 乐观缓存，默认为 `true`，即默认启用。

该开关同时作用于域名解析缓存（domain -> IP）与 IP 反查缓存（IP -> domain），且仅在未禁用缓存时生效（受 `disableCache` 约束）。

> `serveStale`: true | false

兼容旧字段，行为与 `optimisticCache` 相同。默认值为 `true`。

当 `optimisticCache` 和 `serveStale` 同时设置时，以 `optimisticCache` 为准。

> `serveExpiredTTL`: number

乐观缓存有效期，单位是秒，默认为 0 即永不过期。

若服务器已启用了缓存，并开启了乐观缓存，当缓存已过期但仍在乐观缓存窗口内时，会立即返回缓存中陈旧记录并后台刷新。该行为同时用于 domain -> IP 与 IP -> domain 反查缓存，可以降低延迟。

> `disableFallback`: true | false

`true` 禁用 DNS 的 fallback 查询，默认为 `false`，即不禁用。

> `disableFallbackIfMatch`: true | false

`true` 当 DNS 服务器的优先匹配域名列表命中时，禁用 fallback 查询，默认为 `false`，即不禁用。

> `enableParallelQuery`: true | false

`true` 启用并行查询，默认为 `false`，即不启用。

DNS 回退（failover）默认是串行的，即默认仅在选中的 DNS 服务器查询失败或 `expectedIPs` 和 `unexpectedIPs` 不匹配后才向下一台服务器发起查询。

启用并行查询后，会预先向所有被选中的 DNS 服务器异步发起查询，并执行“动态分组，组内竞速，组间回退”的策略。

动态分组，被选中的服务器列表中**相邻**的服务器如果 `clientIp` `skipFallback` `queryStrategy` `tag` `domains` `outboundTags` `expectedIPs` `unexpectedIPs` **完全**一样，被视为同一个组。

组内竞速，同组内只要任意一 DNS 服务器查询成功且 `expectedIPs` 和 `unexpectedIPs` 匹配到了 IP，则本组视为成功，同时忽略本组其它服务器的结果。

组间回退，若第一个组还在查询，则等待。若第一个组成功，则返回 IP。若第一个组所有服务器都查询失败或 IP 不匹配，则回退到下一个组。最终若所有组都失败，则返回空解析。

> `useSystemHosts`: true | false

如果为真，将系统 hosts 文件（Windows 为 `%SystemRoot%\System32\drivers\etc\hosts`，其他系统为 `/etc/hosts`）附加到内置 DNS 的 hosts 中。

> `tag`: string

由内置 DNS 发出的查询流量，除 `localhost`、`fakedns`、`TCPL`、`DOHL`（含 `h2c+local`）和 `DOQL` 模式外，都可以用此标识在路由使用 `inboundTag` 进行匹配。不设置时使用随机生成的标识。

### DnsServerObject

```json
{
  "address": "1.2.3.4",
  "port": 5353,
  "domains": ["domain:example.com"],
  "expectedIPs": ["geoip:cn"],
  "unexpectedIPs": ["geoip:cloudflare"],
  "skipFallback": false,
  "finalQuery": false,
  "outboundTags": ["proxy-*"],
  "tag": "dns-tag",
  "clientIp": "1.2.3.4",
  "queryStrategy": "UseIPv4",
  "timeoutMs": 4000,
  "disableCache": false
}
```

> `address`: address

DNS 服务器地址，支持的写法与 `servers` 中的字符串形式相同（IP、`localhost`、`tcp://`、`tcp+local://`、`https://`、`h2c://`、`https+local://`、`h2c+local://`、`quic+local://`、`fakedns`）。

当它的值是一个 DNS `"IP"` 地址时，如 `"8.8.8.8"`，Acore 会使用此地址的指定 UDP 端口进行 DNS 查询。该查询遵循路由规则。默认使用 53 端口。

当值是 `"tcp://host"` 的形式，如 `"tcp://8.8.8.8"`，Acore 会使用 `DNS over TCP` 进行查询。该查询遵循路由规则。默认使用 53 端口。

当值是 `"tcp+local://host"` 的形式，如 `"tcp+local://8.8.8.8"`，Acore 会使用 `TCP 本地模式 (TCPL)` 进行查询。即 DNS 请求不会经过路由组件，直接通过 Freedom outbound 对外请求，以降低耗时。不指定端口时，默认使用 53 端口。

当值是 `"https://host:port/dns-query"` 的形式，如 `"https://dns.google/dns-query"`，Acore 会使用 `DNS over HTTPS` (RFC8484, 简称 DOH) 进行查询。有些服务商拥有 IP 别名的证书，可以直接写 IP 形式，比如 `https://1.1.1.1/dns-query`。也可使用非标准端口和路径，如 `"https://a.b.c.d:8443/my-dns-query"`

当值是 `"https+local://host:port/dns-query"` 的形式，如 `"https+local://dns.google/dns-query"`，Acore 会使用 `DOH 本地模式 (DOHL)` 进行查询，即 DOH 请求不会经过路由组件，直接通过 Freedom outbound 对外请求，以降低耗时。一般适合在服务端使用。也可使用非标端口和路径。

当值是 `"quic+local://host:port"` 的形式，如 `"quic+local://dns.adguard.com"`，Acore 会使用 `DOQ 本地模式 (DOQL)` 进行查询，即 DNS 请求不会经过路由组件，直接通过 Freedom outbound 对外请求。该方式需要 DNS 服务器支持 DNS over QUIC。默认使用 853 端口进行查询，可以使用非标端口。

当值是 `fakedns` 时，将使用 FakeDNS 功能进行查询。

::: tip 关于 local 模式和 DNS 服务器本身的域名
由 DNS 模块发出的 DNS 请求有两种情况：

local 模式将直接由核心向外连接，这种情况下如果地址是一个域名将交由系统本身进行解析，逻辑较为简单。

非 local 默认将视为一个从 tag 为 dns.tag（即上文 `DnsObject` 的 `tag` 字段）的入站进来的请求，将经过正常的核心处理流程，可能会被路由模块分配去本地 freedom 或者其他远端出站，它将被 freedom 的 domainStrategy 解析(注意可能的回环) 或者直接以域名的形式被传送到远端根据服务端本身的解析方式解析。

由于普通人可能难以理清其中的逻辑，建议(特别是在透明代理的环境下)，直接在 DNS 模块的 `hosts` 选项中直接为带域名的服务器设置它们对应的 IP 防止出现回环。

顺便 DNS 模块非 local 模式发出的 DNS 请求将会自动在路由模块中跳过 IPIfNonMatch 和 IPOnDemand 的解析过程，防止它们的解析会被送回 DNS 模块导致回环。
:::

> `port`: number

DNS 服务器端口，如 `53`。此项缺省时默认为 `53`。只对 IP / 域名形式的 UDP 服务器生效；`tcp://`、`tcp+local://`、DOH、DOHL、DOQL 等 URL 形式的端口应在 URL 中指定。

> `domains`: \[string\]

一个域名列表，此列表包含的域名，将优先使用此服务器进行查询。域名格式和 [路由配置](/config/routing.md#ruleobject) 中相同。`geosite:` 条件与路由共用 GeoSite 分类索引，不再逐条展开；这里会忽略 `geosite:!xxx` 的反选含义（按正向分类处理）。

别名：`domain`（两者同时写时合并）。

> `expectedIPs`:\[string\]

一个 IP 范围列表，格式和 [路由配置](/config/routing.md#ruleobject) 中的 `ip` 相同。

当配置此项时，Acore DNS 会对返回的 IP 进行校验，只返回包含 expectedIPs 列表中的地址。

如果列表中存在 \* 那么如果过滤后不存在 IP, 仍然返回原 IP 使请求不至于失败。

别名：`expectIPs`（未写 `expectedIPs` 时生效）。

> `unexpectedIPs`: [string]

`expectedIPs` 的反向版本，去掉包含于这个列表的 IP. 星号的作用相同。

> `skipFallback`: true | false

`true`，在进行 DNS fallback 查询时将跳过此服务器, 默认为 `false`，即不跳过。

> `outboundTags`: \[string\]

限定此服务器为哪些出站发起的解析服务。由出站发起的解析（`freedom` / `sockopt` 的 `domainStrategy` 等）会带上该出站的 tag；只要有服务器的 `outboundTags` 匹配这个 tag，就只在这些匹配的服务器中选择，再按上文的处理流程排序。

- 每一项可以是完整的出站 tag，`"*"`（匹配任意出站），或含 `*` 通配的模式（如 `"proxy-*"`）；
- 没有任何服务器匹配时，所有服务器都可参与；路由阶段等非出站发起的解析不受此字段限制；
- 别名：`outboundTag`（两者同时写时合并）。

> `timeoutMs`: number

DNS 服务器超时时间，默认 4000 ms.

它不会对 `localhost` DNS (系统 DNS) 生效，它总是跟随 golang 的 DNS 超时行为(cgo 与 pure go 可能略有不同)。

> `finalQuery`: true | false

如果设置为真，该 DNS 服务器的请求会是最终尝试，不会触发 fallback 行为。

> `queryStrategy`: "UseIP" | "UseIPv4" | "UseIPv6" | "UseSystem"

若未指定，将继承自全局配置；若指定，则允许更进一步限制此服务器能力，以及设置由 Acore 自身发起的 IP 查询类型的默认值。

注意：它始终受全局 `queryStrategy` 的约束，冲突时配置加载失败。

### 以下配置项若未指定，将继承自全局配置，也可以在这里覆盖全局配置

> `tag`: string

> `clientIp`: string

> `disableCache`: true | false

> `optimisticCache`: true | false

> `serveStale`: true | false

> `serveExpiredTTL`: number
