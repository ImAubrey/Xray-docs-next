# 【第 8 章】Acore 客户端篇

## 8.1 Acore 的工作原理简述

要正确的配置和使用 Acore，就需要正确的理解其工作原理，对于新人，可以先看看下面简化的示意图（省略了许多复杂的设置，路由规则也只是常用示例）：

```mermaid
graph LR;

    A("APP 发起需求<br/>浏览器、TG、游戏等") -.-> P("APP 设置代理<br/>或借助转发工具")
    P -- "inbounds 流入" --> C["Acore 客户端<br/>路由分流 routing"]

    C -- "outbounds 流出" --> CD["direct<br/>国内流量直连"]
    C --> CP["proxy<br/>国外流量转发"]
    C --> CB["block<br/>流量屏蔽（如广告）"]
    CD -.-> CN("国内服务器")

    CP == "穿过防火墙，inbounds 流入" ==> S["Acore 服务器端<br/>路由分流 routing"]

    S -- "outbounds 流出" --> SD["direct<br/>防火墙外流量直连"]
    S --> SP["proxy<br/>链式转发"]
    S --> SB["block<br/>流量屏蔽（如 BT 下载）"]
    SD -.-> SN("国外服务器")

    C:::acoreclass
    S:::acoreclass
    classDef acoreclass fill:#FFFFDE
```

这其中的关键点是：

1. APP 要主动或借助转发工具，将数据【流入(`inbounds`)】Acore 客户端

2. 流量进入客户端后，会被【客户端路由(`routing`)】按规则处理后，向不同方向【流出`(outbounds)`】Acore 客户端。比如：
   1. 国内流量直连（`direct`）
   2. 国外流量转发 VPS（`proxy`）
   3. 广告流量屏蔽（`block`）

3. 向 VPS 转发的国外流量，会跨过防火墙，【流入(`inbounds`)】 Acore 服务器端

4. 流量进入服务器端后，与客户端一样，会被【服务器端路由(`routing`)】按规则处理后，向不同方向【流出`(outbounds)`】：
   1. 因为已经在防火墙之外，所以流量默认直连，你就可以访问到不存在网站们了（`direct`）
   2. 如果需要在不同的 VPS 之间做链式转发，就可以继续配置转发规则（`proxy`）
   3. 你可以在服务器端继续禁用各种你想禁用的流量，如广告、BT 下载等（`block`）

:::warning 注意

请务必记得，Acore 的路由配置非常灵活，上面的说明只是无限可能性中的一种。

借助 `geosite.dat` 和 `geoip.dat` 这两个文件，可以很灵活的从【域名】和【IP】这两个角度、不留死角的控制流量流出的方向。这比曾经单一笼统的 `GFWList` 强大很多很多，可以做到非常细致的微调：比如可以指定 Apple 域名直连或转发、指定亚马逊域名代理或转发，百度的域名屏蔽等等。。。）

现在，[《路由 (routing) 功能简析》](/document/level-1/routing-lv1-part1.md) 已经上线，我建议对路由功能有兴趣的同学，先继续跟着本文完成客户端的基础配置，之后再去这里详细学习。
:::

## 8.2 客户端与服务器端正确连接

现在你已经理解了 Acore 的工作原理，那么接下来的配置，其实就是【告诉你的客户端如何连接 VPS 服务器】。这和你已经很熟悉的、告诉`PuTTY`如何远程连接服务器是一样的。只不过 Acore 连接时的要素不止是【IP 地址】+【端口】+【用户名】+【密码】这四要素了。

实际上，连接要素是由不同的[协议](/config/inbounds/)决定的。本文在第 7 章的配置文件 `config.json` 里，我们使用的是 `VLESS` 协议 + `XTLS Vision` 流控 + `TLS`。所以看看那个配置文件的内容就能知道，这个协议组合的连接要素有：

- 服务器【地址】: `a-name.yourdomain.com`
- 服务器【端口】: `443`
- 连接的【协议】: `vless`
- 连接的【验证】: `uuiduuid-uuid-uuid-uuid-uuiduuiduuid`（你在 7.4 节生成的 UUID）
- 连接的【加密】: `none`（不启用 VLESS 自带的加密，加密交给下面的 TLS）
- 连接的【流控】: `xtls-rprx-vision`
- 连接的【传输】: `raw`（很多客户端里叫 `tcp`）
- 连接的【安全】: `tls`，SNI（`serverName`）填 `a-name.yourdomain.com`，不允许不安全证书（`"allowInsecure": false`）
- 连接的【指纹】: `chrome`（可选，让 TLS 握手看起来像 Chrome 浏览器）

Acore 服务器端的 VLESS、XTLS Vision、TLS 和上游 Xray-core 在线路上是互通的，所以**基于 Xray-core 的常见图形界面客户端都可以直接连接**你的 Acore 服务器，客户端里内置的仍然是上游 Xray-core，不需要替换。比如：

- **v2rayN - 适用于 Windows、Linux、macOS**
  - 请从它的[GitHub 仓库 Release 页面](https://github.com/2dust/v2rayN/releases)获取最新版
  - 请根据该客户端的说明进行设置

- **v2rayNG - 适用于 Android 平台**
  - 请从它的[GitHub 仓库 Release 页面](https://github.com/2dust/v2rayNG/releases)获取最新版
  - 请根据该客户端的说明进行设置

其他平台（比如 iOS）也有支持 `VLESS` + `XTLS Vision` 的客户端，本文不做具体推荐，认准“支持 VLESS 和 `xtls-rprx-vision` 流控”即可。每个客户端都有自己独特的配置界面，逐一截图展示并不现实，所以请你务必仔细阅读这些客户端的说明、然后把上述要素填入合适的地方即可。

大多数客户端还支持【从剪贴板导入分享链接】，这样就不用一项一项手填了。把上面的要素按照[上游的分享链接提案](https://github.com/XTLS/Xray-core/issues/91)拼起来，就是下面这样一条链接（把 UUID 和域名换成你自己的，`#` 后面是你给这个节点起的名字）：

```
vless://uuiduuid-uuid-uuid-uuid-uuiduuiduuid@a-name.yourdomain.com:443?encryption=none&flow=xtls-rprx-vision&security=tls&sni=a-name.yourdomain.com&fp=chrome&type=tcp#my-vps
```

:::warning 注意
本教程用到的都是 VLESS、XTLS Vision、TLS 这些标准功能，所以客户端用上游 Xray-core 完全没问题。但 Acore 也有一些自己独有的功能（比如多路径传输 [AXPath](/config/transports/axpath.md)），这类功能要求**服务器端和客户端都是 Acore**，到时候就需要用下面附加题里的方法，在电脑上直接运行 `acore` 做客户端。
:::

到这一步，你的全套配置就已经可以正常使用啦！

## 8.3 附加题 1：在 PC 端手工配置 `acore`

虽然到上面一步已经可以结束了，但是如果你是个好奇心强、记忆力好的的同学，一定会想起来我在上一章说过，你把`acore` 这个程序“放在服务器运行，它就是服务器端；你把它下载到本地电脑运行，它就是客户端。” 那究竟要怎样直接使用 `acore` 做客户端呢？

为了回答这个问题，我加入了附加题章节，有一点点超纲，有一点点麻烦，但费这个笔墨是因为这个方式有它的优势：

- 可以用上 Acore 的全部功能，包括上游 Xray-core 没有的那些

- 灵活自由的路由配置能力，配置文件里能写的，你都能用上

- 节约系统资源 （GUI 界面一定会有资源消耗，消耗的多少则取决于客户端的实现）

它的劣势应该就是【需要手写配置文件】有点麻烦了。但其实，你想想，服务器上你已经成功的写过一次了，现在又有什么区别呢？接下来，还是老样子，我们分解一下步骤：

1. 首先请从 [Acore 的 Releases 页面](https://github.com/ImAubrey/acore/releases) 获取对应平台的压缩包（比如 Windows 用 `Acore-windows-64.zip`，Apple 芯片的 Mac 用 `Acore-macos-arm64-v8a.zip`），像第 7 章一样用 `.dgst` 文件里 `SHA2-256=` 那一行校验后，解压缩到合适的文件夹（Windows 没有 `sha256sum`，可以在 PowerShell 里用 `Get-FileHash Acore-windows-64.zip` 计算 SHA-256，它显示的是大写字母，对照时不用管大小写；macOS 用 `shasum -a 256 Acore-macos-arm64-v8a.zip`）
2. 压缩包里除了程序本体（Windows 下是 `acore.exe`，其他系统是 `acore`），还有 `geoip.dat` 和 `geosite.dat`。请让这两个文件和程序待在同一个文件夹里，Acore 默认会在程序所在的文件夹里找它们
3. 在同一个文件夹建立空白配置文件：`config.json` （自己常用平台下新建文件大家肯定都会，这就真不用啰嗦了）
4. 填写客户端配置
   - 我就以 `8.1` 原理说明里展示的基本三类分流（国内流量直连、国际流量转发 VPS、广告流量屏蔽），结合 `8.2` 的连接要素，写成一个配置文件
   - 请将 `id` 替换成与你服务器一致的 `UUID`
   - 请将 `address` 替换成你的真实域名
   - 请将 `serverName` 替换成你的真实域名
   - 各个配置模块的说明我都已经（很啰嗦的）放在对应的配置点上了

   ```json
   // 参考：本站「配置文件」章节（/config/）

   // 常用的config文件，不论服务器端还是客户端，都有5个部分。外加小小白解读：
   // ┌─ 1_log          日志设置 - 日志写什么，写哪里（出错时有据可查）
   // ├─ 2_dns          DNS设置 - DNS怎么查（防DNS污染、防偷窥、避免国内外站匹配到国外服务器等）
   // ├─ 3_routing      分流设置 - 流量怎么分类处理（是否过滤广告、是否国内外分流）
   // ├─ 4_inbounds     入站设置 - 什么流量可以流入Acore
   // └─ 5_outbounds    出站设置 - 流出Acore的流量往哪里去

   {
     // 1_日志设置
     // 注意，本例中我默认注释掉了日志文件，因为windows, macOS, Linux 需要写不同的路径，请自行配置
     // 不写日志文件时，日志会直接显示在命令行窗口里
     "log": {
       // "access": "/path/to/acore_log/access.log",    // 访问记录
       // "error": "/path/to/acore_log/error.log",    // 错误记录
       "loglevel": "warning" // 内容从少到多: "none", "error", "warning", "info", "debug"
     },

     // 2_DNS设置
     "dns": {
       "servers": [
         // 2.1 国外域名使用国外DNS查询
         {
           "address": "1.1.1.1",
           "domains": ["geosite:geolocation-!cn"]
         },
         // 2.2 国内域名使用国内DNS查询，并期待返回国内的IP，若不是国内IP则舍弃，用下一个查询
         {
           "address": "223.5.5.5",
           "domains": ["geosite:cn"],
           "expectedIPs": ["geoip:cn"] // 别的教程里的 "expectIPs" 也可以用
         },
         // 2.3 作为2.2的备份，对国内网站进行二次查询
         {
           "address": "114.114.114.114",
           "domains": ["geosite:cn"]
         },
         // 2.4 最后的备份，上面全部失败时，用本机DNS查询
         "localhost"
       ]
     },

     // 3_分流设置
     // 所谓分流，就是将符合某个条件的流量，交给 destination 指定`tag`的出站去处理（对应配置的5.x内容）
     "routing": {
       "domainStrategy": "IPIfNonMatch",
       "rules": [
         // 3.1 广告域名屏蔽
         {
           "domain": ["geosite:category-ads-all"],
           "destination": "block"
         },
         // 3.2 国内域名直连
         {
           "domain": ["geosite:cn"],
           "destination": "direct"
         },
         // 3.3 国外域名代理
         {
           "domain": ["geosite:geolocation-!cn"],
           "destination": "proxy"
         },
         // 3.4 走国内"223.5.5.5"的DNS查询流量分流走direct出站
         {
           "ip": ["223.5.5.5"],
           "destination": "direct"
         },
         // 3.5 国内IP直连
         {
           "ip": ["geoip:cn", "geoip:private"],
           "destination": "direct"
         }
         // 3.6 默认规则
         // 在Acore中，任何不符合上述路由规则的流量，都会默认使用【第一个outbound（5.1）】的设置，所以一定要把转发VPS的outbound放第一个
       ]
     },

     // 4_入站设置
     "inbounds": [
       // 4.1 一般都默认使用socks5协议作本地转发
       {
         "tag": "socks-in",
         "protocol": "socks",
         "listen": "127.0.0.1", // 这个是通过socks5协议做本地转发的地址
         "port": 10800, // 这个是通过socks5协议做本地转发的端口
         "settings": {
           "udp": true
         }
       },
       // 4.2 有少数APP不兼容socks协议，需要用http协议做转发，则可以用下面的端口
       // （其实4.1的socks端口也能直接接受http代理请求，这个入站是留给只认独立http端口的程序的）
       {
         "tag": "http-in",
         "protocol": "http",
         "listen": "127.0.0.1", // 这个是通过http协议做本地转发的地址
         "port": 10801 // 这个是通过http协议做本地转发的端口
       }
     ],

     // 5_出站设置
     "outbounds": [
       // 5.1 默认转发VPS
       // 一定放在第一个，在routing 3.6 里面已经说明了，这等于是默认规则，所有不符合任何规则的流量都走这个
       {
         "tag": "proxy",
         "protocol": "vless",
         "settings": {
           "vnext": [
             {
               "address": "a-name.yourdomain.com", // 替换成你的真实域名
               "port": 443,
               "users": [
                 {
                   "id": "uuiduuid-uuid-uuid-uuid-uuiduuiduuid", // 和服务器端的一致
                   "flow": "xtls-rprx-vision",
                   "encryption": "none", // VLESS 出站必须写这一项
                   "level": 0
                 }
               ]
             }
           ]
         },
         "streamSettings": {
           "network": "raw", // 和服务器端一致（写 "tcp" 也可以）
           "security": "tls",
           "tlsSettings": {
             "serverName": "a-name.yourdomain.com", // 替换成你的真实域名
             "allowInsecure": false, // 禁止不安全证书
             "fingerprint": "chrome" // 通过 uTLS 库 模拟 Chrome / Firefox / Safari 或随机生成的指纹
           }
         }
       },
       // 5.2 用`freedom`协议直连出站，即当routing中指定'direct'流出时，调用这个协议做处理
       {
         "tag": "direct",
         "protocol": "freedom"
       },
       // 5.3 用`blackhole`协议屏蔽流量，即当routing中指定'block'时，调用这个协议做处理
       {
         "tag": "block",
         "protocol": "blackhole"
       }
     ]
   }
   ```

:::tip 进阶
如果你手里的配置文件不是自己写的，而是 v2rayN / v2rayNG 这类客户端按上游 Xray-core 26 的写法生成的，直接交给 `acore` 运行时，其中一部分写法 Acore 不认识，不认识的字段会被悄悄忽略，对应的功能也就没有生效。Acore 有一个环境变量 `ACORE_XRAY26_COMPAT=1`（取值 `1` 或 `true`），可以把这种 JSON 配置改写成自己能理解的形式，改写不了的部分直接报错或在日志里告警。不过按当前代码，它只对把配置直接交给内核的嵌入方式（比如移动端绑定）以及运行时订阅刷新生效；像本章这样用 `acore run -c config.json` 从命令行运行时，**设置了也不会改写**（这可能是代码缺陷，已另行报告）。所以手里只有这类配置时，请对照 [从 Xray-core 迁移](/about/migrate.md#xray-26-配置兼容) 手动修改，再用 `acore run -test -c config.json` 检查一遍。
:::

## 8.4 附加题 2：在 PC 端手工运行 `acore`

写好了配置文件，该怎么让 `acore` 运行起来呢？双击好像并没有反应啊？

首先，你要找到电脑上的【命令行界面】。

1. Linux 桌面、macOS 系统的同学肯定已经比较熟悉了，搜索 `Console` 或者 `Terminal` 就可以
2. Windows 就可以搜索使用 `Cmd` 或者 `Powershell` 等程序（WSL 的同学你坐下，你的 `Console` 当然也可以）

其次，我们要做的事情是【让 `acore` 找到并读取配置文件 `config.json`，然后运行】，所以：

1. 在 Windows 下，假设你的 Acore 程序位置是 `C:\Acore-windows-64\acore.exe`，配置文件位置是`C:\Acore-windows-64\config.json`，那么正确的启动命令就是：

   ```shell
   C:\Acore-windows-64\acore.exe run -c C:\Acore-windows-64\config.json
   ```

   :::tip 说明
   这里的 `run` 是“运行”子命令（不写也行，`acore` 默认就是 `run`），`-c` 是指定配置文件路径的参数，告诉 `acore` 去后面的位置找配置文件。把 `run` 换成 `run -test` 就只检查配置、不真正运行，和服务器上一样。
   :::

2. 相似的，在 Linux 和 macOS 下，假设你的 Acore 程序位置是 `/usr/local/bin/acore`，配置文件位置是`/usr/local/etc/acore/config.json`，那么正确的启动命令就是

   ```shell
   /usr/local/bin/acore run -c /usr/local/etc/acore/config.json
   ```

   :::tip 说明
   每个系统都有系统路径变量，所以写 `acore` 程序时不一定要写绝对路径。但是写了肯定没错，所以我就如此演示了。
   :::

3. 看到命令行里出现 `Acore 版本号 started` 这样的字样，就说明客户端已经跑起来了。接下来把浏览器或系统的代理设置为 `127.0.0.1` 端口 `10800`（SOCKS5）或 `10801`（HTTP），就可以开始使用了。想停止运行时，在这个窗口里按 `ctrl+c`。

## 8.5 附加题 3：在 PC 端开机自动运行 `acore`

如果你真的尝试了手动运行 `acore`，你一定会发现这个方式还有点小问题：

1. 每次运行 Acore 都要出现一个黑乎乎的窗口，很丑
2. 不能开机自动运行，每次都要手工输入，十分不方便

我可以肯定的告诉你：**完全可以解决**。给大家一点提示，剩下的就当作课外作业吧！

- Windows：压缩包里自带了 `acore_no_window.vbs` 和 `acore_no_window.ps1`，它们会以隐藏窗口的方式运行 `acore.exe -config config.json`。注意这里用的是相对路径，所以配置文件要叫 `config.json`，并且和 `acore.exe`、这两个脚本放在同一个文件夹里。双击 `acore_no_window.vbs` 就能在后台运行；想开机自动运行，可以给它建一个快捷方式，放进“启动”文件夹（在资源管理器地址栏输入 `shell:startup` 即可打开），并确认快捷方式属性里的【起始位置】就是 `acore.exe` 所在的文件夹。后台运行时没有窗口，想停止的话，到任务管理器里结束 `acore.exe`
- Linux：第 7 章的 `systemd` 服务文件稍作修改（主要是配置文件的位置）就可以直接用
- macOS：可以研究一下系统自带的 `launchd`

## 8.6 圆满完成！

我相信，有耐心看到这里的同学，都是兼具好奇心和行动力的学习派！我现在要郑重的恭喜你，因为到了这里，你已经完完整整的【**从第一条命令开始，完成了 VPS 服务器部署，并成功的在客户端配置使用 Acore**】了！这毫无疑问是一个巨大的胜利！

我相信，你现在一定对`Linux`不再恐惧，对 Acore 不再陌生了吧！

**至此，小小白白话文圆满结束！**

> ⬛⬛⬛⬛⬛⬛⬛⬛ 100%

## 8.7 TO INFINITY AND BEYOND!

**但现在你看到的，远远不是 Acore 的全貌。**

Acore 是一个强大而丰富的网络工具集合，平台化的提供了众多模块，可以像瑞士军刀一样，通过灵活的配置组合解决各种不同的问题。而本文，仅仅蜻蜓点水的用了**最简单**、**最直观**的配置来做**基础演示**。

如果你觉得现在已经完全够用了，那就好好的享受它给你带来的信息自由。但如果你的好奇心依然不能停歇，那就去继续挖掘它无限的可能性吧！

需要更多信息，可以到这里寻找：

1. [配置文件](/config/) - 本站的完整配置说明，每个字段的含义和默认值都在这里
2. [进阶文档](/document/level-1/) - 回落、路由等功能的详细讲解
3. [Acore 的 GitHub 仓库](https://github.com/ImAubrey/acore) - 源代码和[版本发布](https://github.com/ImAubrey/acore/releases)；遇到问题可以先搜索 [Issues](https://github.com/ImAubrey/acore/issues)，搜不到再提问

![TO INFINITY AND BEYOND!](./ch08-img02-buzz.png)

:::tip 不算后记的后记

希望我陪你走过的这一段小小的旅程，可以成为你网络生活中的一份小小助力。

这篇文章里的工具和信息难免会一点点的陈旧过时，但你一定会逐渐成长为大佬。未来的某个时间，若你能偶尔想起这篇教程、想起我写下本文的初衷，那我衷心希望你能够薪火相传、把最新的知识分享给后来人，让这一份小小的助力在社区里坚定的传递下去。

这是个大雪封山乌云密布的世界，人们孤独的走在各自的路上试图寻找阳光，如果大家偶尔交汇时不能守望相助互相鼓励，那最终剩下的，恐怕只有【千山鸟飞绝 万径人踪灭】的凄凉了吧。
:::
