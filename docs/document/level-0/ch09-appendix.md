# 【第 9 章】附录

## 1. 小小白白 Linux 基础命令索引

|   编号   | 命令名称            | 命令说明                     |                  出现篇章                   |
| :------: | :------------------ | :--------------------------- | :-----------------------------------------: |
| `cmd-01` | `apt update`        | 查询软件更新                 |       [《远程登录篇》](./ch03-ssh.md)       |
| `cmd-02` | `apt upgrade`       | 执行软件更新                 |       [《远程登录篇》](./ch03-ssh.md)       |
| `cmd-03` | `nano`              | 文本编辑器                   |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-04` | `systemctl restart` | 重启某个服务                 |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-05` | `adduser`           | 给系统新增用户               |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-06` | `apt install`       | 安装某个软件                 |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-07` | `visudo`            | 修改 sudo 权限设置专用编辑器 |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-08` | `sudo`              | 用`root`权限运行某个命令     |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-09` | `chmod`             | 修改目标文件/文件夹的权限    |    [《安全防护篇》](./ch04-security.md)     |
| `cmd-10` | `mkdir`             | 新建文件夹                   |     [《网站建设篇》](./ch05-webpage.md)     |
| `cmd-11` | `systemctl reload`  | 重新加载某个服务             |     [《网站建设篇》](./ch05-webpage.md)     |
| `cmd-12` | `wget`              | 访问（或下载）某个网页文件   |  [《证书管理篇》](./ch06-certificates.md)   |
| `cmd-13` | `acme.sh`           | acme.sh 证书管理相关的命令   |  [《证书管理篇》](./ch06-certificates.md)   |
| `cmd-14` | `rm`                | 删除命令                     | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-15` | `sha256sum`         | 计算文件的 SHA-256 校验值    | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-16` | `unzip`             | 解压 zip 压缩包              | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-17` | `install`           | 复制文件并设置权限、建文件夹 | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-18` | `crontab -e`        | 编辑当前用户的定时任务       | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-19` | `systemctl`         | `systemd`基本服务管理命令    | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-20` | `tail`              | 查看文件的最后几行           | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-21` | `journalctl`        | 查看`systemd`服务输出的日志  | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `cmd-22` | `reboot`            | 重启 Linux 系统              | [《Acore 服务器篇》](./ch07-acore-server.md) |

## 2. 小小白白 Linux 重要配置文件索引

|   编号    | 配置文件位置                            | 文件说明                       |                  出现篇章                   |
| :-------: | :-------------------------------------- | :----------------------------- | :-----------------------------------------: |
| `conf-01` | `/etc/ssh/sshd_config`                  | SSH 远程登录程序设置           |       [《远程登录篇》](./ch03-ssh.md)       |
| `conf-02` | `/etc/nginx/nginx.conf`                 | Nginx 程序设置                 |     [《网站建设篇》](./ch05-webpage.md)     |
| `conf-03` | `/etc/apt/sources.list`                 | apt 软件源列表                 | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `conf-04` | `/etc/apt/sources.list.d/vpsadmin.list` | 用户自定义软件源列表           | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `conf-05` | `crontab -e`                            | 当前用户的定时任务             | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `conf-06` | `/etc/sysctl.conf`                      | 手动设置 kernel 参数           | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `conf-07` | `/etc/sysctl.d/vpsadmin.conf`           | 用户自定义 kernel 参数配置文件 | [《Acore 服务器篇》](./ch07-acore-server.md) |

## 3. 小小白白 Acore 重要文件索引

|    编号    | 文件位置                                        | 文件说明                   |                  出现篇章                   |
| :--------: | :---------------------------------------------- | :------------------------- | :-----------------------------------------: |
| `acore-01` | `/usr/local/bin/acore`                          | Acore 程序本体             | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-02` | `/usr/local/etc/acore/config.json`              | Acore 配置文件             | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-03` | `/usr/local/share/acore/geoip.dat`              | IP 分流规则数据            | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-04` | `/usr/local/share/acore/geosite.dat`            | 域名分流规则数据           | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-05` | `/etc/systemd/system/acore.service`             | Acore 的 `systemd` 服务文件 | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-06` | `/home/vpsadmin/acore_cert/acore.crt`           | TLS 证书                   | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-07` | `/home/vpsadmin/acore_cert/acore.key`           | TLS 私钥                   | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-08` | `/home/vpsadmin/acore_cert/acore-cert-renew.sh` | 证书自动安装脚本           | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-09` | `/var/log/acore/access.log`                     | Acore 访问日志             | [《Acore 服务器篇》](./ch07-acore-server.md) |
| `acore-10` | `/var/log/acore/error.log`                      | Acore 错误日志             | [《Acore 服务器篇》](./ch07-acore-server.md) |

## 4. 小小白白 Acore 常用命令索引

| 命令                                                               | 命令说明                                  |                  出现篇章                    |
| :----------------------------------------------------------------- | :---------------------------------------- | :------------------------------------------: |
| `acore version`                                                    | 显示 Acore 的版本号                       | [《Acore 服务器篇》](./ch07-acore-server.md)  |
| `acore uuid`                                                       | 生成一个随机 UUID                         | [《Acore 服务器篇》](./ch07-acore-server.md)  |
| `sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json` | 以服务的身份检查配置文件，不真正运行      | [《Acore 服务器篇》](./ch07-acore-server.md)  |
| `acore run -c 配置文件`                                            | 用指定的配置文件运行 Acore               | [《Acore 客户端篇》](./ch08-acore-clients.md) |
| `sudo systemctl start/stop/restart/status acore`                   | 启动/停止/重启/查看 Acore 服务            | [《Acore 服务器篇》](./ch07-acore-server.md)  |
| `sudo tail -n 20 /var/log/acore/error.log`                         | 查看 Acore 错误日志的最后 20 行           | [《Acore 服务器篇》](./ch07-acore-server.md)  |
| `sudo journalctl -u acore -n 50 --no-pager`                        | 查看 Acore 服务的启动输出（排查启动失败） | [《Acore 服务器篇》](./ch07-acore-server.md)  |
