# [Chapter 9] Appendix

## 1. Index of Basic Linux Commands for Beginners

|    ID    | Command Name        | Description                                        |                       Featured Chapter                        |
| :------: | :------------------ | :------------------------------------------------- | :-----------------------------------------------------------: |
| `cmd-01` | `apt update`        | Check for software updates                         |          [[Chapter 3: Remote Login]](./ch03-ssh.md)           |
| `cmd-02` | `apt upgrade`       | Execute software updates                           |          [[Chapter 3: Remote Login]](./ch03-ssh.md)           |
| `cmd-03` | `nano`              | Text editor                                        |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-04` | `systemctl restart` | Restart a service                                  |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-05` | `adduser`           | Add a new user to the system                       |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-06` | `apt install`       | Install a software package                         |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-07` | `visudo`            | Dedicated editor for sudo privileges               |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-08` | `sudo`              | Run a command with `root` privileges               |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-09` | `chmod`             | Change permissions of a file/folder                |    [[Chapter 4: Security Protection]](./ch04-security.md)     |
| `cmd-10` | `mkdir`             | Create a new directory (folder)                    |      [[Chapter 5: Website Building]](./ch05-webpage.md)       |
| `cmd-11` | `systemctl reload`  | Reload a service                                   |      [[Chapter 5: Website Building]](./ch05-webpage.md)       |
| `cmd-12` | `wget`              | Access (or download) a web file                    | [[Chapter 6: Certificate Management]](./ch06-certificates.md) |
| `cmd-13` | `acme.sh`           | Commands related to acme.sh certificate management | [[Chapter 6: Certificate Management]](./ch06-certificates.md) |
| `cmd-14` | `rm`                | Remove (delete) command                            |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-15` | `sha256sum`         | Compute the SHA-256 checksum of a file             |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-16` | `unzip`             | Extract a zip archive                              |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-17` | `install`           | Copy files with permissions set, create folders    |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-18` | `crontab -e`        | Edit current user's scheduled tasks                |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-19` | `systemctl`         | Basic `systemd` service management command         |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-20` | `tail`              | Show the last few lines of a file                  |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-21` | `journalctl`        | View the logs output by `systemd` services         |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |
| `cmd-22` | `reboot`            | Reboot the Linux system                            |      [[Chapter 7: Acore Server]](./ch07-acore-server.md)      |

## 2. Index of Important Linux Configuration Files for Beginners

|    ID     | Config File Location                    | File Description                          |                  Featured Chapter                   |
| :-------: | :-------------------------------------- | :---------------------------------------- | :-------------------------------------------------: |
| `conf-01` | `/etc/ssh/sshd_config`                  | SSH remote login program settings         |     [[Chapter 3: Remote Login]](./ch03-ssh.md)      |
| `conf-02` | `/etc/nginx/nginx.conf`                 | Nginx program settings                    | [[Chapter 5: Website Building]](./ch05-webpage.md)  |
| `conf-03` | `/etc/apt/sources.list`                 | apt software source list                  | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `conf-04` | `/etc/apt/sources.list.d/vpsadmin.list` | User-defined software source list         | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `conf-05` | `crontab -e`                            | Current user's scheduled tasks            | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `conf-06` | `/etc/sysctl.conf`                      | Manual kernel parameter settings          | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `conf-07` | `/etc/sysctl.d/vpsadmin.conf`           | User-defined kernel parameter config file | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |

## 3. Index of Important Acore Files for Beginners

|     ID     | File Location                                   | File Description                    |                  Featured Chapter                   |
| :--------: | :---------------------------------------------- | :---------------------------------- | :-------------------------------------------------: |
| `acore-01` | `/usr/local/bin/acore`                          | The Acore program itself            | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-02` | `/usr/local/etc/acore/config.json`              | Acore configuration file            | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-03` | `/usr/local/share/acore/geoip.dat`              | IP routing rule data                | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-04` | `/usr/local/share/acore/geosite.dat`            | Domain routing rule data            | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-05` | `/etc/systemd/system/acore.service`             | The `systemd` service file of Acore | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-06` | `/home/vpsadmin/acore_cert/acore.crt`           | TLS certificate                     | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-07` | `/home/vpsadmin/acore_cert/acore.key`           | TLS private key                     | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-08` | `/home/vpsadmin/acore_cert/acore-cert-renew.sh` | Certificate auto-install script     | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-09` | `/var/log/acore/access.log`                     | Acore access log                    | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |
| `acore-10` | `/var/log/acore/error.log`                      | Acore error log                     | [[Chapter 7: Acore Server]](./ch07-acore-server.md) |

## 4. Index of Common Acore Commands for Beginners

| Command                                                              | Description                                                     |                   Featured Chapter                    |
| :------------------------------------------------------------------- | :-------------------------------------------------------------- | :---------------------------------------------------: |
| `acore version`                                                      | Show the Acore version number                                   |  [[Chapter 7: Acore Server]](./ch07-acore-server.md)  |
| `acore uuid`                                                         | Generate a random UUID                                          |  [[Chapter 7: Acore Server]](./ch07-acore-server.md)  |
| `sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json` | Check the configuration file as the service user, without running it |  [[Chapter 7: Acore Server]](./ch07-acore-server.md)  |
| `acore run -c <config file>`                                         | Run Acore with the specified configuration file                 | [[Chapter 8: Acore Clients]](./ch08-acore-clients.md) |
| `sudo systemctl start/stop/restart/status acore`                     | Start / stop / restart / check the status of the Acore service  |  [[Chapter 7: Acore Server]](./ch07-acore-server.md)  |
| `sudo tail -n 20 /var/log/acore/error.log`                           | Show the last 20 lines of the Acore error log                   |  [[Chapter 7: Acore Server]](./ch07-acore-server.md)  |
| `sudo journalctl -u acore -n 50 --no-pager`                          | Show the startup output of the Acore service (to diagnose startup failures) |  [[Chapter 7: Acore Server]](./ch07-acore-server.md)  |
