# 【第 7 章】Acore 服务器篇

## 7.1 博观而约取，厚积而薄发

本文撰写过程中，大佬开玩笑的吐槽到：你这教程，居然连载了 6 章都还没到正题，不知道的还以为你是“手把手教你建网站”教程呢。（我竟无法反驳.jpg!）

其实这样的结构是我多番思考之后的决定，毕竟只有打好基础，才能在后面事半功倍快速反超。我见过许多新人连`nano`都无法正确使用，也不会用`WinSCP`，远程手写编辑出来的`config.json`自然错误百出，连查错也变得举步维艰。

::: warning
经过了前 6 章的准备，各位已经跟我一起翻越了 Linux 基本操作、VPS 远程管理、网页搭建、域名管理、证书申请等等几座大山。是不是回头看看，觉得其实非常简单呢？现在我们有了如此扎实的准备，接下来安装和配置 Acore 时会有一种【水到渠成】的轻快感觉。
:::

后面要做的事情非常简单：

1. 安装（下载、校验、放到固定位置、注册成系统服务）
2. 配置（如安装 TLS 证书、`config.json`）
3. 运行
4. 优化（如更新内核、开启`bbr`、网站`http`访问自动跳转`https`等）

## 7.2 安装 Acore

首先，Acore 就是 [ImAubrey/acore](https://github.com/ImAubrey/acore) 开源项目（基于 `MPL-2.0` 开源协议，派生自上游 [XTLS/Xray-core](https://github.com/XTLS/Xray-core)）编译出来的一个二进制程序 `acore`。你把这个程序放在服务器运行，它就是服务器端；你把它下载到本地电脑运行，它就是客户端。主要区别来源于【配置】。

Acore **没有**官方的一键安装脚本，我们就手动安装。别担心，一共也就十来条命令，而且每一条都会用到前面学过的知识，正好复习一下。安装完成后，文件会放在下面这些位置（以后查错时会经常用到）：

| 位置 | 用途 |
| :-- | :-- |
| `/usr/local/bin/acore` | Acore 程序本体 |
| `/usr/local/etc/acore/config.json` | Acore 配置文件 |
| `/usr/local/share/acore/geoip.dat`、`geosite.dat` | 分流规则要用的 IP / 域名数据库 |
| `/var/log/acore/access.log`、`error.log` | 访问日志、错误日志 |
| `/etc/systemd/system/acore.service` | 让 `systemd` 管理 Acore 的服务文件 |

::: tip
其他安装方式（比如 Docker 镜像 `ghcr.io/imaubrey/acore`、从源码编译）请看[下载安装](/document/install.md)。本文坚持手动安装，因为每一步你都看得见、改得了。
:::

1. 小小白白 Linux 基础命令：

   |   编号   |   命令名称   |                 命令说明                 |
   | :------: | :----------: | :--------------------------------------: |
   | `cmd-14` |     `rm`     |                 删除命令                 |
   | `cmd-15` | `sha256sum`  |       计算文件的 SHA-256 校验值          |
   | `cmd-16` |   `unzip`    |             解压 zip 压缩包              |
   | `cmd-17` |  `install`   | 复制文件并同时设置权限和所有者，或建立文件夹 |

2. 确认 VPS 的 CPU 架构，好知道该下载哪个压缩包：

   ```shell
   uname -m
   ```

   - 显示 `x86_64`：下载 `Acore-linux-64.zip`（本文以它为例）
   - 显示 `aarch64`：下载 `Acore-linux-arm64-v8a.zip`，下面命令里的文件名也要跟着换

   所有版本都在 [Acore 的 Releases 页面](https://github.com/ImAubrey/acore/releases)，每个压缩包旁边都有一个同名的 `.dgst` 校验文件。

3. 安装解压工具，建立一个临时文件夹并下载压缩包和校验文件：

   ```shell
   sudo apt update && sudo apt install unzip
   ```

   ```shell
   mkdir -p ~/acore_install && cd ~/acore_install
   ```

   ```shell
   wget https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip
   wget https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip.dgst
   ```

   ::: tip
   `latest/download` 会自动指向最新的正式版本。如果你想安装某个指定版本，把链接里的 `latest/download` 换成 `download/v版本号` 即可（Acore 的版本号是日期，比如 `download/v2026.11.29`）。
   :::

4. 校验压缩包。下载的文件有没有损坏、有没有被人调包，对一对“指纹”就知道了：

   ```shell
   sha256sum Acore-linux-64.zip
   cat Acore-linux-64.zip.dgst
   ```

   第一条命令会输出一长串字符（这就是压缩包的 SHA-256 指纹）；第二条命令会显示 `.dgst` 文件里记录的 MD5、SHA1、SHA-256、SHA-512 四种指纹。请找到 `.dgst` 里 `SHA2-256=`（或 `SHA256=`）开头的那一行，**两串字符必须完全一致**才能继续。如果不一致，删掉重新下载。

5. 解压，并看一看里面有什么：

   ```shell
   unzip Acore-linux-64.zip -d acore && ls acore
   ```

   你应该能看到 `acore`（程序本体）、`geoip.dat`、`geosite.dat`（分流规则数据，来自 [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)），以及 `README.md`、`LICENSE` 等说明文件。

6. 把文件安装到各自的位置：

   ```shell
   cd ~/acore_install/acore
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -d /usr/local/share/acore /usr/local/etc/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo install -d -o nobody -g nogroup /var/log/acore
   ```

   简单解读一下这几条命令：
   - 第 2 行：把 `acore` 复制到 `/usr/local/bin/`，权限 `755`（所有人可执行）
   - 第 3 行：`-d` 表示建立文件夹，这里建了数据文件夹和配置文件夹
   - 第 4 行：把两个 `.dat` 文件复制进数据文件夹，权限 `644`（所有人可读）
   - 第 5 行：建立日志文件夹，并把它的所有者设为 `nobody`。这是因为 Acore 等会儿会以 `nobody` 这个低权限用户的身份运行，它需要能在这里写日志

7. 检查一下安装是否成功：

   ```shell
   acore version
   ```

   看到类似 `Acore 2026.11.29 (Acore, Penetrates Everything.) ...` 的输出，就说明程序已经可以运行了。从 v2026.11.29 起，这里显示的是发布日期；如果你装的是更早的发布，这里显示的是 `Acore 25.12.8 (...)`，同样表示安装成功。

8. 建立 `systemd` 服务文件，让系统来管理 Acore（开机自启、崩溃重启等）：

   ```shell
   sudo nano /etc/systemd/system/acore.service
   ```

   把下面的内容完整的复制进去，然后保存(`ctrl+o`)退出(`ctrl+x`)：

   ```ini
   [Unit]
   Description=Acore Service
   Documentation=https://github.com/ImAubrey/acore
   After=network.target nss-lookup.target

   [Service]
   User=nobody
   CapabilityBoundingSet=CAP_NET_ADMIN CAP_NET_BIND_SERVICE
   AmbientCapabilities=CAP_NET_ADMIN CAP_NET_BIND_SERVICE
   NoNewPrivileges=true
   ExecStart=/usr/local/bin/acore run -c /usr/local/etc/acore/config.json
   Restart=on-failure
   RestartPreventExitStatus=23
   LimitNPROC=10000
   LimitNOFILE=1000000

   [Install]
   WantedBy=multi-user.target
   ```

   ::: tip 啰嗦君
   - `User=nobody`：用低权限的 `nobody` 用户运行 Acore，万一出了问题，波及面也最小
   - `CAP_NET_BIND_SERVICE`：普通用户默认不能监听 `1024` 以下的端口（比如 `443`），这一项单独给它开了这个权限
   - `ExecStart`：服务启动时实际执行的命令，`run -c` 后面就是配置文件的位置
   - `RestartPreventExitStatus=23`：Acore 发现配置文件有错时会以 `23` 退出，这时就不要反复重启了，等你改好配置再说
   :::

9. 让 `systemd` 重新读取服务文件：

   ```shell
   sudo systemctl daemon-reload
   ```

   注意：现在还没有配置文件，所以先**不要**启动服务。我们会在 7.5 节启动它。

10. 安装完成之后可以删除临时文件夹

    ```shell
    cd ~ && rm -r ~/acore_install
    ```

    ::: warning
    使用 `rm` 命令删除文件的时候，默认其实就是删除现在所在的文件夹下的文件。但是，**我依然写了完整的路径**： `~/acore_install`，这是我使用 `rm` 时的一个安全习惯。`-r` 参数的意思是连同文件夹里的内容一起删除，用它的时候更要看清楚路径。如果你听过一些“程序员从删库到跑路”之类的段子，大概就知道为什么了。
    :::

## 7.3 给 Acore 配置 TLS 证书

虽然我们前面已经申请好了 TLS 证书，但是按照 [`acme.sh`的官方说明](https://github.com/acmesh-official/acme.sh/wiki/%E8%AF%B4%E6%98%8E#3-copy%E5%AE%89%E8%A3%85-%E8%AF%81%E4%B9%A6)，申请后的证书不建议直接使用。正确的方法是使用 `--install-cert` 命令安装给需要的程序。我们现在就来把证书安装给 Acore 使用。

1. 为了规避非 root 账户的各种潜在的权限困扰，我们在 vpsadmin 账户下建立一个证书文件夹

   ```shell
   mkdir ~/acore_cert
   ```

2. 使用`acme.sh`的`--install-cert`正确安装（拷贝）证书文件

   ```shell
   acme.sh --install-cert -d 二级域名.你的域名.com --ecc \
               --fullchain-file ~/acore_cert/acore.crt \
               --key-file ~/acore_cert/acore.key
   ```

3. `acore.key`文件默认对其他用户不可读，而 Acore 是以 `nobody` 用户运行的，所以需要赋予其可读性权限

   ```shell
   chmod 644 ~/acore_cert/acore.key
   ```

   ::: tip
   `nobody` 想读到证书，除了证书文件本身可读，还要能“走进” `/home/vpsadmin` 这个文件夹。如果第 5 章的网页能正常打开，说明 `Nginx` 已经能走进去了，`nobody` 也一样，这里无需处理。如果网页也打不开，可以用 `ls -ld /home/vpsadmin` 看一下权限，显示为 `drwx------` 时，用 `chmod o+x /home/vpsadmin` 允许其他用户进入（但不能列出里面的文件）。
   :::

4. `acme.sh` 每天会自动检查一次证书，快到期时自动续期。续期之后，它会按照刚才 `--install-cert` 记下的位置，把新证书再拷贝到 `~/acore_cert/`（已经存在的文件会保留原来的权限），再加上 Acore 的【证书热更新】（见下面第 3 步的说明），新证书其实不用你动手也能生效。不过为了保险（确保私钥对 `nobody` 可读、让新证书立刻生效），也顺便学一学 Linux 里非常常用的定时任务，我们再新增一个系统的自动周期任务，每月把【安装证书、设置权限、重启服务】这几步做一遍。
   1. 小小白白 Linux 基础命令：

      |   编号   |   命令名称   |        命令说明        |
      | :------: | :----------: | :--------------------: |
      | `cmd-18` | `crontab -e` | 编辑当前用户的定时任务 |

   2. 建立一个脚本文件（`acore-cert-renew.sh`）

      ```shell
      nano ~/acore_cert/acore-cert-renew.sh
      ```

   3. 把下面的内容复制进去，记得替换你的真实域名，然后保存退出

      ```bash
      #!/bin/bash

      /home/vpsadmin/.acme.sh/acme.sh --install-cert -d a-name.yourdomain.com --ecc --fullchain-file /home/vpsadmin/acore_cert/acore.crt --key-file /home/vpsadmin/acore_cert/acore.key
      echo "Acore Certificates Renewed"

      chmod 644 /home/vpsadmin/acore_cert/acore.key
      echo "Read Permission Granted for Private Key"

      sudo systemctl restart acore
      echo "Acore Restarted"
      ```

      ::: warning
      Acore 支持【证书热更新】：配置里用 `certificateFile` / `keyFile` 指定的证书文件，Acore 默认每 3600 秒（1 小时）检查一次，内容有变化就自动重新加载，无需重启。所以脚本最后的重启命令并不是必需的，留着它是为了让新证书立刻生效，也顺便给热更新上个保险：如果某次检查时证书文件读不出来（比如权限不对），Acore 会在错误日志里记一笔，并停止之后的自动检查，直到下次重启。（脚本里的 `sudo` 能在定时任务中正常运行，是因为第 4 章给 `vpsadmin` 设置了 `NOPASSWD`。如果你当时选择了每次都要输入密码，定时任务里的 `sudo` 会失败，那就删掉重启那两行，交给证书热更新即可。）

      另外，`acme.sh` 有一个 `--reloadcmd` 参数，可以在证书续期并重新安装后自动执行特定命令（比如重启 Acore），也能做到同样的事情。但因为 `crontab` 是 Linux 系统中一个非常有用、非常常用的功能，所以本文保留 `crontab` 的方式来更新证书。（对 `reloadcmd` 感兴趣的同学可以查看 `acme.sh` 的[官方文档](https://github.com/acmesh-official/acme.sh)）
      :::

   4. 给这个文件增加【可执行】权限

      ```shell
      chmod +x ~/acore_cert/acore-cert-renew.sh
      ```

   5. 运行 `crontab -e`，添加一个自动任务【每月自动运行一次`acore-cert-renew.sh`】 (注意不要加`sudo`，因为我们增加的是`vpsadmin`账户的自动任务。初次运行时会让你选择编辑器，当然是选择熟悉的`nano`啦！)

      ```shell
      crontab -e
      ```

   6. 把下面的内容增加在文件最后，保存退出即可。

      ```
      # 1:00am, 1st day each month, run `acore-cert-renew.sh`
      0 1 1 * *   bash /home/vpsadmin/acore_cert/acore-cert-renew.sh
      ```

      保存后可以用 `crontab -l` 看一眼，确认这一行已经写进去了。

## 7.4 配置 Acore

首先，各个配置项的详细说明都可以在本站的[配置文件](/config/)章节找到。本文配置一个最精简的方式：【单 `VLESS` 协议入站 + `80` 端口回落】，满足大多数场景的最大速度及必要安全。

1. 生成一个合法的 `UUID` 并保存备用（`UUID`可以简单粗暴的理解为像指纹一样几乎不会重复的 ID）

   ```shell
   acore uuid
   ```

2. 日志文件不需要提前建立。7.2 节我们已经建好了日志文件夹 `/var/log/acore/` 并交给了 `nobody`，Acore 启动时会自己在里面建立 `access.log`（访问日志）和 `error.log`（错误日志）。

   ::: warning
   Acore 建立的日志文件只有 `nobody` 自己能读写（权限 `600`），所以之后查看日志时要加 `sudo`，比如 `sudo tail /var/log/acore/error.log`。
   :::

3. 使用`nano`创建 Acore 的配置文件

   ```shell
   sudo nano /usr/local/etc/acore/config.json
   ```

4. 将下面的文件全部复制进去，并将之前生成的`UUID`填入写着 `// 填写你的 UUID` 的那一行 `"id": "",` 之中。（填好之后的样子是 `"id": "uuiduuid-uuid-uuid-uuid-uuiduuiduuid"`），本文的这个配置文件中增加了我的各种啰嗦注解，以方便你理解每一个配置模块的功能是什么。（Acore 读取 `.json` 配置时会自动忽略 `//` 开头的注释，所以注释可以原样保留）

   ```json
   // 参考：本站「配置文件」章节（/config/）
   // 常用的 config 文件，不论服务器端还是客户端，都有 5 个部分。外加小小白解读：
   // ┌─ 1_log       日志设置 - 日志写什么，写哪里（出错时有据可查）
   // ├─ 2_dns       DNS 设置 - DNS 怎么查（防 DNS 污染、防偷窥、避免国内外站匹配到国外服务器等）
   // ├─ 3_routing   分流设置 - 流量怎么分类处理（是否过滤广告、是否国内外分流）
   // ├─ 4_inbounds  入站设置 - 什么流量可以流入 Acore
   // └─ 5_outbounds 出站设置 - 流出 Acore 的流量往哪里去
   {
     // 1_日志设置
     "log": {
       "loglevel": "warning", // 内容从少到多: "none", "error", "warning", "info", "debug"
       "access": "/var/log/acore/access.log", // 访问记录
       "error": "/var/log/acore/error.log" // 错误记录
     },
     // 2_DNS 设置
     "dns": {
       "servers": [
         "https+local://1.1.1.1/dns-query", // 首选 1.1.1.1 的 DoH 查询，牺牲速度但可防止 ISP 偷窥
         "localhost"
       ]
     },
     // 3_分流设置
     "routing": {
       "domainStrategy": "IPIfNonMatch",
       "rules": [
         // 3.1 防止服务器本地流转问题：如内网被攻击或滥用、错误的本地回环等
         {
           "ip": [
             "geoip:private" // 分流条件：geoip 文件内，名为"private"的规则（本地）
           ],
           "destination": "block" // 分流去向：交给 tag 为"block"的出站处理（黑洞屏蔽）
         },
         // 3.2 防止服务器直连国内
         {
           "ip": ["geoip:cn"],
           "destination": "block"
         },
         // 3.3 屏蔽广告
         {
           "domain": [
             "geosite:category-ads-all" // 分流条件：geosite 文件内，名为"category-ads-all"的规则（各种广告域名）
           ],
           "destination": "block" // 分流去向：交给 tag 为"block"的出站处理（黑洞屏蔽）
         }
       ]
     },
     // 4_入站设置
     // 4.1 这里只写了一个最简单的 VLESS + XTLS Vision + TLS 入站。如有其他需要，请参考本站文档自行添加。
     "inbounds": [
       {
         "tag": "vless-in",
         "port": 443,
         "protocol": "vless",
         "settings": {
           "clients": [
             {
               "id": "", // 填写你的 UUID
               "flow": "xtls-rprx-vision",
               "level": 0,
               "userTag": "vpsadmin" // 用户标识，会出现在访问日志里，名字随便起
             }
           ],
           "decryption": "none", // VLESS 入站必须写这一项
           "fallbacks": [
             {
               "dest": 80 // 默认回落到防探测的代理（本机 80 端口的 Nginx）
             }
           ]
         },
         "streamSettings": {
           "network": "raw", // 传输方式：raw，就是很多客户端里显示的 tcp（写 "tcp" 也可以）
           "security": "tls",
           "tlsSettings": {
             "alpn": ["http/1.1"],
             "certificates": [
               {
                 "certificateFile": "/home/vpsadmin/acore_cert/acore.crt",
                 "keyFile": "/home/vpsadmin/acore_cert/acore.key"
               }
             ]
           }
         }
       }
     ],
     // 5_出站设置
     "outbounds": [
       // 5.1 第一个出站是默认规则，freedom 就是对外直连（vps 已经是外网，所以直连）
       {
         "tag": "direct",
         "protocol": "freedom"
       },
       // 5.2 屏蔽规则，blackhole 协议就是把流量导入到黑洞里（屏蔽）
       {
         "tag": "block",
         "protocol": "blackhole"
       }
     ]
   }
   ```

   ::: tip 啰嗦君
   如果你看过别的教程，可能会对其中几处写法感到眼生，这里说明一下：
   - `"destination"`：Acore 的路由规则用它来指定流量的去向（出站或负载均衡的 `tag`）。别的教程里的 `"outboundTag"` 在 Acore 中仍然可以用，两者写一个即可，同时写且不一致会报错。
   - `"userTag"`：Acore 里用户标识的正式名称。别的教程里写的 `"email"` 仍然可以用，两者同时写时必须相同。
   - `"network": "raw"`：就是以前的 `"tcp"`，Acore 两种写法都认。
   :::

5. 检查配置文件有没有写错（这一步非常重要，**每次修改配置后都建议做一次**）：

   ```shell
   sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json
   ```

   最后一行显示 `Configuration OK.` 就说明配置没有问题；否则它会告诉你哪里出了错，比如漏了 `"decryption": "none"`、JSON 少了逗号、UUID 格式不对等。

   ::: warning 为什么要加 `sudo -u nobody`？
   `-test` 检查时会真的去读取证书、打开日志文件。用 `nobody` 的身份来检查，就和服务真正运行时的权限一模一样：证书读不到、日志写不了，这一步就能提前发现。反过来，如果你用 `root` 身份（`sudo acore ...`）检查，而日志文件还不存在，它会以 `root` 的身份把日志文件建出来，之后 `nobody` 反而写不进去了。
   :::

## 7.5 启动 Acore 服务！！（并查看服务状态）

如果你是跟随本文一步步设置过来，其实就已经避开了最常见**日志文件权限不足**、**证书文件权限不足** 这两个大坑。那么现在运行 Acore 自然应该无比顺利。

1. 先设置开机自动运行，然后输入启动命令，享受启动 Acore 的历史性时刻吧！！！

   ```shell
   sudo systemctl enable acore
   sudo systemctl start acore
   ```

2. 仅仅`start`我们并不能确定是否成功的开启了 Acore 的服务，要确定它的状态，就要用到下面的命令。

   ```shell
   sudo systemctl status acore
   ```

   你会看到类似下面的输出（按 `q` 退出）：

   ```
   ● acore.service - Acore Service
        Loaded: loaded (/etc/systemd/system/acore.service; enabled; ...)
        Active: active (running) since ...
   ```

   看到那个绿色的、令人愉悦的 `active (running)` 了吗？它就是说 Acore 已经在正确的运行了

3. 再看一眼错误日志，确认启动过程没有报错：

   1. 小小白白 Linux 基础命令：

      |   编号   |   命令名称   |           命令说明           |
      | :------: | :----------: | :--------------------------: |
      | `cmd-19` | `systemctl`  |  `systemd`基本服务管理命令   |
      | `cmd-20` |    `tail`    |       查看文件的最后几行       |
      | `cmd-21` | `journalctl` | 查看 `systemd` 服务输出的日志 |

   2. 查看错误日志的最后 20 行：

      ```shell
      sudo tail -n 20 /var/log/acore/error.log
      ```

      其中应该有一行包含 `Acore 版本号 started` 的记录，这就是启动成功的标志。以后想一边操作一边看新日志，可以把 `-n 20` 换成 `-f`（按 `ctrl+c` 退出）。

   3. 如果 `status` 显示的是 `failed`，或者服务启动后马上又停了，就看看 `systemd` 记下的程序输出，配置错误的具体原因（`Failed to start: ...`）会写在这里：

      ```shell
      sudo journalctl -u acore -n 50 --no-pager
      ```

## 7.6 回顾 `systemd` 进行基本的服务管理

到现在为止，我们已经使用过了`systemctl`相关的`start`, `status`, `reload`, `enable`, `daemon-reload` 等命令，这些都是基于`systemd`管理模块对 Linux 系统中各种服务进行管理的通用命令。现在正好熟悉一下相关的其他几个命令。

1. 若你需要暂时关闭 Acore 的服务，那就用`stop`命令

   ```shell
   sudo systemctl stop acore
   ```

2. 若你需要重启 Acore 的服务（比如修改了配置文件之后），那就用`restart`命令

   ```shell
   sudo systemctl restart acore
   ```

3. 若你需要禁用 Acore 的服务（电脑重启后禁止 Acore 自动运行），那就用`disable`命令

   ```shell
   sudo systemctl disable acore
   ```

4. 若你需要启用 Acore 的服务（电脑重启后确保 Acore 自动运行），那就用`enable`命令

   ```shell
   sudo systemctl enable acore
   ```

5. 若你修改了服务文件 `/etc/systemd/system/acore.service` 本身，要先让 `systemd` 重新读取它，再重启服务

   ```shell
   sudo systemctl daemon-reload && sudo systemctl restart acore
   ```

## 7.7 服务器优化之一：开启 BBR

1. 传说中的`BBR`

我相信，你在搜索各种科学上网技术的时候，肯定不止一次的听过`bbr`这个东西，在各种博客添油加醋之下，让人觉得它神乎其神。更有`bbrplus`, `bbr2`, `魔改bbr` 等一大堆衍生品。仿佛神油一般，用了就能野鸡线路变专线。

那么，这东西究竟是什么？它有没有用？又该用哪一个版本呢？

2. 实际的`BBR`

**BBR** = **B**ottleneck **B**andwidth and **R**ound-trip propagation time，是一种 TCP 的**拥塞控制算法**。简单粗暴的理解就是**数据流量的交通管理**
：当公路不再塞车的时候，每辆车自然就能保持较快的车速了。

那么它有没有用呢？一般而言，`有BBR` 和 `没有BBR` 会有可以感知的差别（速度、稳定性、延迟方面都会有一些改善），所以 **【非常建议开启 `BBR`】**。

但开启之后，`BBR` 在 `4.x` 和 `5.x` 之间的差异往往比较微妙、见仁见智，造成体验差别的决定性因素仍然是线路质量。所以 **【不必纠结版本、不必盲目追新、跟随你的发行版更新内核即可】**

3. `bbrplus`, `bbr2`, `魔改bbr` 和其他各种听起来就酷炫的版本是不是更好？

一句话：**不是！不要用这些！这些都为了吸引眼球乱起的名字！**

`BBR` 的更新和发布，都是跟随 Linux 的内核（`Kernel`）进行的。换言之，只要你用的是比较新的内核，就自然会使用到新版`BBR`。

而这些名字看起来很酷炫的东西，说白了就是仍未正式发布的、尚在测试阶段的内核及其对应的`BBR`版本。这些脚本也仅仅就是通过下载预览版的内核（甚至第三方魔改内核）来率先开启而已。

内核的稳定是一台服务器稳定运行的基石。**【BBR 测试版带来的细微性能差异绝对不值得更换不稳定的内核。】** 请选择你所在的 Linux 发行版所支持的最新内核，这样可以最大限度的保持服务器的长期稳定和兼容。

::: warning
所谓魔改`bbr`的【领先】是有非常强的时效性的。比如很多 `bbrplus` 脚本，因为几年来都没有更新，到现在还会把你的内核换成 `4.19`，要知道现在稳定如 Debian 已经是 `5.9`
的时代了，那么这个脚本放在 2018 年 1 月也许领先了一点，到 2018 年 10 月 4.19 正发布时就已经失去了意义，放在现在甚至可以说是完完全全的【降级】和【劣化】
:::

4. `fq`, `fq_codel`, `fq_pie`, `cake`和其他算法哪个好？

一句话：**看不懂的话，请保持`fq`，足够、且不会劣化你的线路**

5. 锐速、Finalspeed、LotServer 和其他“加速工具”

一句话：**不要用这些！把他们丢进历史的垃圾桶吧！**

它能解决的也只有丢包率的问题。不太准确的比喻，就是本来你用一辆车送你的货，有时候车半路就坏了（丢包），用了这些以后，你直接派出 3
份一样的货，让三辆车同时送，只要有一辆没坏就能送到。马路上都是你的车，自然就能把别人挤下去。但可想而知，你挤别人的时候，别人也会来挤你，而整个机房的出口道路一共就那么宽，最终势必就变成集体大堵车了。

::: warning 说明
它们的原理不是算法优化、不是提速、大多数是简单粗暴的**多倍发包**。对于【丢包率非常高】的差线路可能有一点作用，但【对丢包率低的好线路没有任何优化作用，反而会成倍的消耗你的流量】，进而造成服务器和你的邻居不必要的压力。

如果你的线路真的丢包率奇高，真正靠谱的解决方案是【换线路】。
:::

6. 啰嗦了这么多，就是因为围绕 `BBR` 忽悠小白的错误概念和坑人脚本实在是太多了。我希望你们现在对 `BBR` 有了相对清晰的理解。接下来，我们就动手安装最新的 Debian 内核并开启`BBR` 吧！（真的很简单）

7. 给 Debian 10 添加官方 `backports` 源，获取更新的软件库

```shell
sudo nano /etc/apt/sources.list
```

::: warning 说明
本文以 Debian 10 为例，所以使用 `/etc/apt/sources.list` 仍无问题，但如果你并不是根据本文从头开始，或者使用了其他 Linux
发行版，那么建议你建立 `/etc/apt/sources.list.d/` 文件夹，并在这个文件夹内建立自己的配置文件，形如 `/etc/apt/sources.list.d/vpsadmin.list`
，以此保证兼容性，也可避免默认文件在不可预见的情况下被覆盖而导致配置丢失。
:::

8.  然后把下面这一条加在最后，并保存退出。

```
deb http://archive.debian.org/debian buster-backports main
```

9.  刷新软件库并查询 Debian 官方的最新版内核并安装。请务必安装你的 VPS 对应的版本（本文以比较常见的【amd64】为例）。

```shell
sudo apt update && sudo apt -t buster-backports install linux-image-amd64
```

::: warning 注意

如果你的 VPS 支持，可以尝试【云服务器专用内核】`linux-image-cloud-amd64`，优点就是精简、资源占用低，缺点嘛是有同学反馈不支持的系统强行安装会导致无法开机（Kernel 无法识别）。

为了避免无法识别的悲剧，请确保：

- 尝试前做一个系统快照，或者
- 你有 `vnc` 可以救场（并且你知道怎么用）

:::

10. 修改 `kernel` 参数配置文件 `sysctl.conf` 并指定开启 `BBR`

```shell
sudo nano /etc/sysctl.conf
```

::: warning 说明
本文以 Debian 10 为例，所以使用 `/etc/sysctl.conf` 仍无问题，但如果你并不是跟着本文从头开始，或者使用了其他 Linux 发行版，那么建议你建立 `/etc/sysctl.d/`
文件夹，并在这个文件夹内建立自己的配置文件，形如 `/etc/sysctl.d/vpsadmin.conf`，以此保证兼容性，因为部分发行版在 `systemd`
207 版本之后便不再从 `/etc/sysctl.conf` 读取参数。使用自定义配置文件也可避免默认文件在不可预见的情况下被覆盖而导致配置丢失。
:::

11. 把下面的内容添加进去

```
net.core.default_qdisc=fq
net.ipv4.tcp_congestion_control=bbr
```

12. 重启 VPS、使内核更新和`BBR`设置都生效

```shell
sudo reboot
```

13. 完整流程演示如下：

::: tip 啰嗦君
因为我做展示的 VPS 支持云服务器专用内核，所以动图中我用了 `linux-image-cloud-amd64`
。如果你不确定你的 VPS 是否支持，那请务必按照第 9 步的命令，使用常规内核 `linux-image-amd64`。
:::

![更新Debian内核并开启`BBR`](./ch07-img06-bbr-proper.gif)

14. 确认`BBR`开启

如果你想确认 `BBR` 是否正确开启，可以使用下面的命令：

```shell
lsmod | grep bbr
```

此时应该返回这样的结果：

```
tcp_bbr
```

如果你想确认 `fq` 算法是否正确开启，可以使用下面的命令：

```shell
lsmod | grep fq
```

此时应该返回这样的结果：

```
sch_fq
```

## 7.8 服务器优化之二：开启 HTTP 自动跳转 HTTPS

1. 之前我们已经搭建了 `80` 端口的 `http` 网页，并以此申请了 TLS 证书。

但如果你尝试过用浏览器访问我们的这个界面，就会发现 `http` 访问并不会像大多数网站一样自动升级为 `https` 访问。换言之，我们现在的设置下，`http(80)` 和 `https(443)`
之间完全是独立的。如果要解决这个问题，就需要做一些修改。

2. 编辑 Nginx 的配置文件

```shell
sudo nano /etc/nginx/nginx.conf
```

3. 在我们设置过的 80 端口 Server 中加入下面的语句，并保存退出（可同时删除`root`和`index`两行）

```
return 301 https://$http_host$request_uri;
```

4. 在与 `80` 端口同级的位置增加一个本地端口监听来提供网页展示。本文以 `8080` 端口做演示。（可以是任意端口）

```
server {
   listen 127.0.0.1:8080;
   root /home/vpsadmin/www/webpage;
   index index.html;
   add_header Strict-Transport-Security "max-age=63072000" always;
}
```

5. 重启 Nginx 服务

```shell
sudo systemctl restart nginx
```

6. 修改 Acore 的回落设置，将回落从 `80` 端口改为 `8080` 端口。（找到 `"dest": 80`, 并改成 `"dest": 8080`）

```shell
sudo nano /usr/local/etc/acore/config.json
```

改完之后，修改的那一段应该是这样的：

```json
"fallbacks": [
  {
    "dest": 8080 // 默认回落到防探测的代理（本机 8080 端口的 Nginx）
  }
]
```

7. 检查配置，然后重启 Acore 服务，即完成了设置

```shell
sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json
sudo systemctl restart acore
```

8. 当你输入 `http://a-name.yourdomain.com`的时候，它应该已经会自动跳转 https 了

![http自动跳转https生效](./ch07-img08-http-to-https-check.png)

## 7.9 服务器优化之三：更丰富的回落

如果你需要更丰富的回落功能，可以参考 [《回落 (fallbacks) 功能简析》](/document/level-1/fallbacks-lv1.md)

## 7.10 你的进度

恭喜！！到这一步，你已经拥有了可以正常科学上网的服务器、同时也有了可以防止主动探测攻击的伪装网站。接下来，只要给你的客户端装上合适的软件，就可以享受顺畅的网络了！

> ⬛⬛⬛⬛⬛⬛⬛⬜ 87.5%

## 7.11 日常维护：升级、更新规则文件与卸载

这一节现在不用做，先收藏起来，以后用得到的时候再回来看。

1. 升级 Acore

   按照 7.2 节第 2 ~ 5 步下载新版本的压缩包、校验并解压，然后替换程序本体（顺便把规则文件也换成压缩包里的新版），检查配置后重启服务：

   ```shell
   cd ~/acore_install/acore
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json
   sudo systemctl restart acore
   acore version
   ```

   `acore version` 显示的就是新的版本号（v2026.11.29 之前的各个发布都显示 `25.12.8`，没法用它区分，可以看第一行中的提交号）。最后别忘了用 `cd ~ && rm -r ~/acore_install` 删除临时文件夹。

2. 更新分流规则文件 `geoip.dat` 和 `geosite.dat`

   新版 Acore 的压缩包里已经带了当时最新的规则文件，按上面的步骤升级时已经顺便替换了。如果只想单独更新它们，可以从 [Loyalsoldier/v2ray-rules-dat 的 Releases 页面](https://github.com/Loyalsoldier/v2ray-rules-dat/releases)下载：

   ```shell
   mkdir -p ~/acore_install && cd ~/acore_install
   wget https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geoip.dat
   wget https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geosite.dat
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo systemctl restart acore
   cd ~ && rm -r ~/acore_install
   ```

3. 卸载 Acore

   如果有一天你不再需要它，按下面的顺序删除即可：

   ```shell
   sudo systemctl disable --now acore
   sudo rm /etc/systemd/system/acore.service
   sudo systemctl daemon-reload
   sudo rm /usr/local/bin/acore
   sudo rm -r /usr/local/share/acore /usr/local/etc/acore /var/log/acore
   ```

   然后运行 `crontab -e` 删掉 7.3 节添加的那一行定时任务，再用 `rm -r ~/acore_cert` 删除证书文件夹。

   ::: warning
   `sudo rm -r` 删除的东西是找不回来的。执行之前请再看一遍路径，尤其是 `/usr/local/etc/acore` 里的配置文件，如果以后还想用，先备份一份。
   :::
