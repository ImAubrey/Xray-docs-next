# [Chapter 7] Acore Server Guide

## 7.1 Extensive Preparation, Effortless Execution

During the writing of this article, a pro jokingly complained to me: "Your tutorial has been running for 6 chapters and still hasn't reached the main topic? People who don't know better might think this is a 'Build Your Own Website' tutorial." (I couldn't even refute that.jpg!)

Actually, this structure was a decision made after much deliberation. Only by laying a solid foundation can you achieve twice the result with half the effort later on and overtake others quickly. I've seen many newcomers who can't even use `nano` correctly, don't know how to use `WinSCP`, and naturally, the `config.json` they hand-edit remotely is full of errors, making debugging a struggle.

::: warning
After the preparations in the first 6 chapters, we have climbed over several mountains together: Basic Linux operations, VPS remote management, website setup, domain management, certificate application, etc. Looking back, doesn't it seem quite simple? Now that we have such solid preparation, the upcoming installation and configuration of Acore will feel completely natural and effortless.
:::

What needs to be done next is very simple:

1. Installation (download, verify, put the files in fixed locations, register it as a system service)
2. Configuration (e.g., installing TLS certificates, `config.json`)
3. Running
4. Optimization (e.g., updating the kernel, enabling `bbr`, auto-redirecting `http` to `https`, etc.)

## 7.2 Installing Acore

First, Acore is a binary program, `acore`, built from the [ImAubrey/acore](https://github.com/ImAubrey/acore) open-source project (licensed under `MPL-2.0` and derived from the upstream [XTLS/Xray-core](https://github.com/XTLS/Xray-core)). If you run this program on a server, it is the server side; if you download it to your local computer and run it, it is the client side. The main difference lies in the [Configuration].

Acore does **not** have an official one-click installation script, so we will install it manually. Don't worry: it's only about a dozen commands, and every one of them uses something you learned in the earlier chapters, so it doubles as a review. After installation, the files will live in the following locations (you will refer to them often when troubleshooting):

| Location | Purpose |
| :-- | :-- |
| `/usr/local/bin/acore` | The Acore program itself |
| `/usr/local/etc/acore/config.json` | Acore configuration file |
| `/usr/local/share/acore/geoip.dat`, `geosite.dat` | IP / domain databases used by routing rules |
| `/var/log/acore/access.log`, `error.log` | Access log, error log |
| `/etc/systemd/system/acore.service` | Service file that lets `systemd` manage Acore |

::: tip
For other installation methods (such as the Docker image `ghcr.io/imaubrey/acore` or building from source), see [Download and Install](/en/document/install.md). This article sticks to manual installation, because you can see, and change, every step.
:::

1. Linux 101 - Basic Commands:

   |  Number  | Command Name |                         Command Description                          |
   | :------: | :----------: | :------------------------------------------------------------------: |
   | `cmd-14` |     `rm`     |                            Delete command                            |
   | `cmd-15` | `sha256sum`  |                  Compute the SHA-256 checksum of a file              |
   | `cmd-16` |   `unzip`    |                         Extract a zip archive                        |
   | `cmd-17` |  `install`   | Copy files while setting their permissions and owner, or create folders |

2. Check the CPU architecture of your VPS so you know which archive to download:

   ```shell
   uname -m
   ```

   - If it shows `x86_64`: download `Acore-linux-64.zip` (used as the example in this article)
   - If it shows `aarch64`: download `Acore-linux-arm64-v8a.zip`, and change the file names in the commands below accordingly

   All versions are on the [Acore Releases page](https://github.com/ImAubrey/acore/releases). Next to every archive there is a `.dgst` checksum file with the same name.

3. Install the unzip tool, create a temporary folder, and download the archive and its checksum file:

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
   `latest/download` always points to the latest stable release. If you want to install a specific version, replace `latest/download` in the link with `download/v<version>` (Acore version numbers are dates, for example `download/v2026.11.29`).
   :::

4. Verify the archive. Comparing "fingerprints" tells you whether the downloaded file is damaged or has been swapped out by someone:

   ```shell
   sha256sum Acore-linux-64.zip
   cat Acore-linux-64.zip.dgst
   ```

   The first command prints a long string of characters (this is the SHA-256 fingerprint of the archive). The second command shows the four fingerprints recorded in the `.dgst` file: MD5, SHA1, SHA-256, and SHA-512. Find the line in the `.dgst` file that starts with `SHA2-256=` (or `SHA256=`). **The two strings must match exactly** before you continue. If they don't, delete the files and download them again.

5. Extract the archive and take a look at what's inside:

   ```shell
   unzip Acore-linux-64.zip -d acore && ls acore
   ```

   You should see `acore` (the program itself), `geoip.dat` and `geosite.dat` (routing rule data from [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)), plus documentation files such as `README.md` and `LICENSE`.

6. Install the files to their respective locations:

   ```shell
   cd ~/acore_install/acore
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -d /usr/local/share/acore /usr/local/etc/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo install -d -o nobody -g nogroup /var/log/acore
   ```

   A quick explanation of these commands:
   - Line 2: copy `acore` to `/usr/local/bin/` with permission `755` (executable by everyone)
   - Line 3: `-d` means "create folders"; this creates the data folder and the configuration folder
   - Line 4: copy the two `.dat` files into the data folder with permission `644` (readable by everyone)
   - Line 5: create the log folder and set its owner to `nobody`. This is because Acore will run as the low-privilege user `nobody` in a moment, and it needs to be able to write logs here

7. Check whether the installation succeeded:

   ```shell
   acore version
   ```

   If you see output like `Acore 2026.11.29 (Acore, Penetrates Everything.) ...`, the program is ready to run. From v2026.11.29 on, this shows the release date; if you installed an earlier release, it shows `Acore 25.12.8 (...)`, which also means the installation succeeded.

8. Create a `systemd` service file so that the system manages Acore (starting it on boot, restarting it after a crash, etc.):

   ```shell
   sudo nano /etc/systemd/system/acore.service
   ```

   Copy the content below into it in full, then save (`ctrl+o`) and exit (`ctrl+x`):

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

   ::: tip Mr. Verbose
   - `User=nobody`: run Acore as the low-privilege `nobody` user, so that if something goes wrong, the damage is kept as small as possible
   - `CAP_NET_BIND_SERVICE`: by default, regular users cannot listen on ports below `1024` (such as `443`); this line grants that one permission
   - `ExecStart`: the command actually executed when the service starts; the path after `run -c` is the location of the configuration file
   - `RestartPreventExitStatus=23`: Acore exits with code `23` when it finds an error in the configuration file. In that case there is no point restarting it over and over; wait until you have fixed the configuration
   :::

9. Have `systemd` reload the service files:

   ```shell
   sudo systemctl daemon-reload
   ```

   Note: there is no configuration file yet, so **do not** start the service now. We will start it in Section 7.5.

10. After installation, you can delete the temporary folder:

    ```shell
    cd ~ && rm -r ~/acore_install
    ```

    ::: warning
    When using the `rm` command to delete files, it defaults to deleting files in the current folder. However, **I still wrote the full path**: `~/acore_install`. This is a safety habit of mine when using `rm`. The `-r` parameter deletes a folder together with everything inside it, so check the path even more carefully when you use it. If you've heard jokes about "programmers deleting the database and running away," you probably understand why.
    :::

## 7.3 Configuring TLS Certificates for Acore

Although we have already applied for TLS certificates earlier, according to the [official documentation of `acme.sh`](https://github.com/acmesh-official/acme.sh/wiki/%E8%AF%B4%E6%98%8E#3-copy%E5%AE%89%E8%A3%85-%E8%AF%81%E4%B9%A6), it is not recommended to use the issued certificates directly. The correct method is to use the `--install-cert` command to install them for the program that needs them. Now, let's install the certificate for Acore to use.

1. To avoid various potential permission issues with non-root accounts, we create a certificate folder under the vpsadmin account.

   ```shell
   mkdir ~/acore_cert
   ```

2. Use `acme.sh`'s `--install-cert` to correctly install (copy) the certificate files.

   ```shell
   acme.sh --install-cert -d subdomain.yourdomain.com --ecc \
               --fullchain-file ~/acore_cert/acore.crt \
               --key-file ~/acore_cert/acore.key
   ```

3. The `acore.key` file is not readable by other users by default, and Acore runs as the `nobody` user, so we need to grant it read permission.

   ```shell
   chmod 644 ~/acore_cert/acore.key
   ```

   ::: tip
   For `nobody` to read the certificate, the certificate file itself must be readable, and `nobody` must also be able to "walk into" the `/home/vpsadmin` folder. If the webpage from Chapter 5 opens normally, `Nginx` can already get in, and so can `nobody`, so there is nothing to do here. If the webpage doesn't open either, check the permissions with `ls -ld /home/vpsadmin`. If it shows `drwx------`, run `chmod o+x /home/vpsadmin` to allow other users to enter it (without being able to list the files inside).
   :::

4. `acme.sh` checks the certificate once a day and renews it automatically when it is close to expiring. After renewal, it copies the new certificate to `~/acore_cert/` again, using the locations recorded by the `--install-cert` command you just ran (files that already exist keep their original permissions). Combined with Acore's [Certificate Hot Reload] (see the note under step 3 below), the new certificate actually takes effect without you lifting a finger. Still, to be safe (making sure the private key stays readable by `nobody` and the new certificate takes effect immediately), and to learn about scheduled tasks, which are used all the time in Linux, we will add a system periodic task that runs the steps [install the certificate, set permissions, restart the service] once a month.
   1. Linux 101 - Basic Commands:

      |  Number  | Command Name |           Command Description           |
      | :------: | :----------: | :-------------------------------------: |
      | `cmd-18` | `crontab -e` | Edit the current user's scheduled tasks |

   2. Create a script file (`acore-cert-renew.sh`):

      ```shell
      nano ~/acore_cert/acore-cert-renew.sh
      ```

   3. Copy the content below into it, remembering to replace it with your real domain name, then save and exit.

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
      Acore supports [Certificate Hot Reload]: for certificate files specified with `certificateFile` / `keyFile` in the configuration, Acore checks them every 3600 seconds (1 hour) by default and reloads them automatically when their content changes, with no restart needed. So the restart command at the end of the script is not strictly necessary. It is kept to make the new certificate take effect immediately, and as a safety net for hot reload: if the certificate files cannot be read during a check (for example, because the permissions are wrong), Acore records an error in the error log and stops further automatic checks until the next restart. (The `sudo` in the script works inside a scheduled task because Chapter 4 set up `NOPASSWD` for `vpsadmin`. If you chose to enter a password every time back then, `sudo` will fail in the scheduled task; in that case, delete the two restart lines and leave it to certificate hot reload.)

      In addition, `acme.sh` has a `--reloadcmd` parameter that automatically runs a specific command (such as restarting Acore) after the certificate is renewed and reinstalled, which achieves the same thing. However, since `crontab` is a very useful and commonly used feature in Linux, this article keeps the `crontab` method for renewing certificates. (Those interested in `reloadcmd` can check the [official documentation](https://github.com/acmesh-official/acme.sh) of `acme.sh`.)
      :::

   4. Add [Executable] permission to this file.

      ```shell
      chmod +x ~/acore_cert/acore-cert-renew.sh
      ```

   5. Run `crontab -e` to add an automatic task [Run `acore-cert-renew.sh` automatically once a month] (Note: do not add `sudo`, because we are adding the automatic task for the `vpsadmin` account. When running it for the first time, it will ask you to choose an editor; choose the familiar `nano`, of course!).

      ```shell
      crontab -e
      ```

   6. Add the following content to the end of the file, save, and exit.

      ```
      # 1:00am, 1st day each month, run `acore-cert-renew.sh`
      0 1 1 * *   bash /home/vpsadmin/acore_cert/acore-cert-renew.sh
      ```

      After saving, you can take a look with `crontab -l` to confirm the line has been written.

## 7.4 Configuring Acore

First, detailed descriptions of every configuration item can be found in the [Configuration File](/en/config/) section of this site. This article configures the most streamlined setup: [Single `VLESS` protocol inbound + Port `80` fallback], satisfying maximum speed and necessary security for most scenarios.

1. Generate a valid `UUID` and save it for later use (`UUID` can be simply understood as an ID, like a fingerprint, that almost never repeats).

   ```shell
   acore uuid
   ```

2. You don't need to create the log files in advance. In Section 7.2 we already created the log folder `/var/log/acore/` and handed it over to `nobody`. When Acore starts, it creates `access.log` (access log) and `error.log` (error log) in it by itself.

   ::: warning
   The log files Acore creates can only be read and written by `nobody` itself (permission `600`), so add `sudo` when you view the logs later, for example `sudo tail /var/log/acore/error.log`.
   :::

3. Use `nano` to create the Acore configuration file.

   ```shell
   sudo nano /usr/local/etc/acore/config.json
   ```

4. Copy the entire file below into it, and fill in the previously generated `UUID` in the `"id": "",` line marked `// Fill in your UUID`. (After filling it in, it looks like `"id": "uuiduuid-uuid-uuid-uuid-uuiduuiduuid"`). I have added various verbose annotations to this configuration file to help you understand the function of each configuration module. (Acore automatically ignores comments starting with `//` when it reads a `.json` configuration, so you can keep the comments as they are.)

   ```json
   // Reference: the "Configuration File" section of this site (/en/config/)
   // Common config files, whether server or client, have 5 parts. Plus newbie interpretation:
   // ┌─ 1_log       Log Settings - What to write, where to write (evidence available when errors occur)
   // ├─ 2_dns       DNS Settings - How to query DNS (prevent DNS pollution, prevent snooping, avoid matching domestic sites to foreign servers, etc.)
   // ├─ 3_routing   Routing Settings - How to classify and process traffic (whether to filter ads, split domestic/international traffic)
   // ├─ 4_inbounds  Inbound Settings - What traffic can flow into Acore
   // └─ 5_outbounds Outbound Settings - Where the traffic flowing out of Acore goes
   {
     // 1_Log Settings
     "log": {
       "loglevel": "warning", // Content from least to most: "none", "error", "warning", "info", "debug"
       "access": "/var/log/acore/access.log", // Access record
       "error": "/var/log/acore/error.log" // Error record
     },
     // 2_DNS Settings
     "dns": {
       "servers": [
         "https+local://1.1.1.1/dns-query", // Prefer 1.1.1.1 DoH query, sacrifices speed but prevents ISP snooping
         "localhost"
       ]
     },
     // 3_Routing Settings
     "routing": {
       "domainStrategy": "IPIfNonMatch",
       "rules": [
         // 3.1 Prevent local server loop issues: e.g., intranet attacks or abuse, wrong local loops, etc.
         {
           "ip": [
             "geoip:private" // Routing condition: rules named "private" in the geoip file (local)
           ],
           "destination": "block" // Routing destination: hand over to the outbound tagged "block" (blackhole blocking)
         },
         // 3.2 Prevent the server from directly connecting to domestic (CN) IPs
         {
           "ip": ["geoip:cn"],
           "destination": "block"
         },
         // 3.3 Block Ads
         {
           "domain": [
             "geosite:category-ads-all" // Routing condition: rules named "category-ads-all" in the geosite file (various ad domains)
           ],
           "destination": "block" // Routing destination: hand over to the outbound tagged "block" (blackhole blocking)
         }
       ]
     },
     // 4_Inbound Settings
     // 4.1 Only the simplest VLESS + XTLS Vision + TLS inbound is written here. If you need others, please add them by referring to the documentation on this site.
     "inbounds": [
       {
         "tag": "vless-in",
         "port": 443,
         "protocol": "vless",
         "settings": {
           "clients": [
             {
               "id": "", // Fill in your UUID
               "flow": "xtls-rprx-vision",
               "level": 0,
               "userTag": "vpsadmin" // User identifier shown in the access log; name it whatever you like
             }
           ],
           "decryption": "none", // Required for VLESS inbounds
           "fallbacks": [
             {
               "dest": 80 // Default fallback to the probe-resistant proxy (Nginx on local port 80)
             }
           ]
         },
         "streamSettings": {
           "network": "raw", // Transport: raw, shown as tcp in many clients (writing "tcp" also works)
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
     // 5_Outbound Settings
     "outbounds": [
       // 5.1 The first outbound is the default rule, freedom is direct connection (VPS is already on the external network, so direct connection)
       {
         "tag": "direct",
         "protocol": "freedom"
       },
       // 5.2 Blocking rule, blackhole protocol sends traffic into a black hole (blocking)
       {
         "tag": "block",
         "protocol": "blackhole"
       }
     ]
   }
   ```

   ::: tip Mr. Verbose
   If you have read other tutorials, a few things here may look unfamiliar, so here is a quick explanation:
   - `"destination"`: Acore routing rules use it to specify where the traffic goes (the `tag` of an outbound or a balancer). The `"outboundTag"` you see in other tutorials still works in Acore; write only one of the two. Writing both with different values is an error.
   - `"userTag"`: the official name of the user identifier in Acore. The `"email"` used in other tutorials still works; if you write both, they must be the same.
   - `"network": "raw"`: this is the former `"tcp"`; Acore accepts either spelling.
   :::

5. Check the configuration file for mistakes (this step is very important; **it is recommended to do it every time you change the configuration**):

   ```shell
   sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json
   ```

   If the last line shows `Configuration OK.`, the configuration is fine. Otherwise, it tells you what went wrong, such as a missing `"decryption": "none"`, a missing comma in the JSON, or a malformed UUID.

   ::: warning Why `sudo -u nobody`?
   The `-test` check really reads the certificate and opens the log files. Running the check as `nobody` gives it exactly the same permissions as the service has when it actually runs, so if the certificate cannot be read or the logs cannot be written, you will find out at this step. Conversely, if you run the check as `root` (`sudo acore ...`) while the log files don't exist yet, it will create them as `root`, and afterwards `nobody` won't be able to write to them.
   :::

## 7.5 Start Acore Service!! (And check service status)

If you have followed this article step by step, you have actually avoided the most common pitfalls of **insufficient log file permissions** and **insufficient certificate file permissions**. So now, running Acore should naturally be incredibly smooth.

1. First enable start on boot, then enter the start command and enjoy the historic moment of starting Acore!!!

   ```shell
   sudo systemctl enable acore
   sudo systemctl start acore
   ```

2. Just `start` doesn't confirm whether we have successfully started the Acore service. To determine its status, use the following command.

   ```shell
   sudo systemctl status acore
   ```

   You will see output similar to the following (press `q` to exit):

   ```
   ● acore.service - Acore Service
        Loaded: loaded (/etc/systemd/system/acore.service; enabled; ...)
        Active: active (running) since ...
   ```

   See that green, delightful `active (running)`? It means Acore is running correctly.

3. Take another look at the error log to confirm that nothing went wrong during startup:

   1. Linux 101 - Basic Commands:

      |  Number  | Command Name |               Command Description               |
      | :------: | :----------: | :---------------------------------------------: |
      | `cmd-19` | `systemctl`  |      Basic `systemd` service management command      |
      | `cmd-20` |    `tail`    |          Show the last few lines of a file          |
      | `cmd-21` | `journalctl` |    View the logs output by `systemd` services     |

   2. View the last 20 lines of the error log:

      ```shell
      sudo tail -n 20 /var/log/acore/error.log
      ```

      There should be a line containing `Acore <version> started`; this is the sign of a successful start. Later, if you want to watch new log entries while you work, replace `-n 20` with `-f` (press `ctrl+c` to exit).

   3. If `status` shows `failed`, or the service stops right after starting, look at the program output recorded by `systemd`. The specific reason for a configuration error (`Failed to start: ...`) is written here:

      ```shell
      sudo journalctl -u acore -n 50 --no-pager
      ```

## 7.6 Reviewing `systemd` for Basic Service Management

So far, we have used `systemctl` related commands like `start`, `status`, `reload`, `enable`, `daemon-reload`, etc. These are general commands for managing various services in the Linux system based on the `systemd` management module. Now is a good time to familiarize yourself with a few other related commands.

1. If you need to temporarily stop the Acore service, use the `stop` command:

   ```shell
   sudo systemctl stop acore
   ```

2. If you need to restart the Acore service (for example, after changing the configuration file), use the `restart` command:

   ```shell
   sudo systemctl restart acore
   ```

3. If you need to disable the Acore service (prevent Acore from running automatically after the computer restarts), use the `disable` command:

   ```shell
   sudo systemctl disable acore
   ```

4. If you need to enable the Acore service (ensure Acore runs automatically after the computer restarts), use the `enable` command:

   ```shell
   sudo systemctl enable acore
   ```

5. If you changed the service file `/etc/systemd/system/acore.service` itself, have `systemd` reload it first, then restart the service:

   ```shell
   sudo systemctl daemon-reload && sudo systemctl restart acore
   ```

## 7.7 Server Optimization 1: Enable BBR

1.  The Legendary `BBR`

    I believe that when you search for various scientific internet access technologies (censorship circumvention), you must have heard of `bbr` more than once. Under the embellishment of various blogs, it seems miraculous. There are also a bunch of derivatives like `bbrplus`, `bbr2`, `modified bbr`, etc., as if they were magic oils that can turn a cheap line into a dedicated line.

    So, what exactly is this thing? Is it useful? And which version should be used?

2.  The Actual `BBR`

    **BBR** = **B**ottleneck **B**andwidth and **R**ound-trip propagation time. It is a TCP **congestion control algorithm**. To understand it simply and crudely, it is **traffic management for data**: when the highway is not jammed, every car can naturally maintain a faster speed.

    So is it useful? Generally speaking, there is a perceptible difference between `With BBR` and `Without BBR` (improvements in speed, stability, and latency), so **[It is highly recommended to enable `BBR`]**.

    However, after enabling it, the difference between `BBR` in `4.x` and `5.x` is often subtle and subjective. The decisive factor causing the experience difference is still the line quality. So **[Do not obsess over versions, do not blindly chase the new, just follow your distribution's kernel updates]**.

3.  Are `bbrplus`, `bbr2`, `modified bbr` and other versions with cool-sounding names better?

    In one word: **No! Don't use these! These are names made up just to attract attention!**

    The update and release of `BBR` follow the Linux kernel (`Kernel`). In other words, as long as you use a relatively new kernel, you will naturally use the new version of `BBR`.

    And those things with cool names are essentially unreleased kernels still in the testing phase and their corresponding `BBR` versions. These scripts merely enable them by downloading preview kernels (or even third-party modified kernels).

    Kernel stability is the cornerstone of a stable server operation. **[The subtle performance difference brought by the BBR beta version is absolutely not worth swapping for an unstable kernel.]** Please choose the latest kernel supported by your Linux distribution, which maximizes the long-term stability and compatibility of the server.

    ::: warning
    The so-called "lead" of modified `bbr` has a very strong timeliness. For example, many `bbrplus` scripts have not been updated for several years, and even now they will replace your kernel with `4.19`. You should know that stable distributions like Debian are already in the `5.9` era. So maybe this script was a little ahead in January 2018, but by October 2018 when 4.19 was officially released, it had lost its meaning. Putting it in use now can even be considered a complete [Downgrade] and [Degradation].
    :::

4.  Which algorithm is better: `fq`, `fq_codel`, `fq_pie`, `cake` or others?

    In one word: **If you don't understand, please keep `fq`. It is sufficient and will not degrade your line.**

5.  RuiSu (ServerSpeeder), Finalspeed, LotServer, and other "Acceleration Tools"

    In one word: **Do not use these! Throw them into the trash bin of history!**

    The only problem they can solve is the packet loss rate. To use an imprecise analogy: originally you used one car to deliver your goods, sometimes the car broke down halfway (packet loss). After using these, you directly send out 3 identical copies of the goods, letting three cars deliver at the same time. As long as one doesn't break down, it gets delivered. The road is full of your cars, so naturally, you squeeze others out. But predictably, when you squeeze others, others will also squeeze you. The exit road of the entire computer room is only so wide, and eventually, it is bound to turn into a massive collective traffic jam.

    ::: warning Note
    Their principle is not algorithm optimization or speed boosting; most are simple and crude **multi-packet sending**. For poor lines with [very high packet loss rates], they might have some effect, but for good lines with low packet loss rates, [they have no optimization effect, and instead will multiply your traffic consumption], thereby causing unnecessary pressure on the server and your neighbors.

    If your line really has a ridiculously high packet loss rate, the truly reliable solution is to [Change the Line].
    :::

6.  I've been rambling so much because there are too many misconceptions and pitfall scripts fooling newbies surrounding `BBR`. I hope you now have a relatively clear understanding of `BBR`. Next, let's install the latest Debian kernel and enable `BBR`! (It's really simple)

7.  Add the official `backports` source to Debian 10 to get updated software libraries.

    ```shell
    sudo nano /etc/apt/sources.list
    ```

    ::: warning Note
    This article takes Debian 10 as an example, so using `/etc/apt/sources.list` is fine. However, if you are not starting from scratch following this article, or are using another Linux distribution, I suggest you create a `/etc/apt/sources.list.d/` folder and create your own configuration file inside this folder, like `/etc/apt/sources.list.d/vpsadmin.list`. This ensures compatibility and avoids configuration loss caused by default files being overwritten in unforeseen circumstances.
    :::

8.  Then add the following line at the end, save, and exit.

    ```
    deb http://archive.debian.org/debian buster-backports main
    ```

9.  Refresh the software library, query the latest official Debian kernel, and install it. Please be sure to install the version corresponding to your VPS (this article uses the common [amd64] as an example).

    ```shell
    sudo apt update && sudo apt -t buster-backports install linux-image-amd64
    ```

    ::: warning Attention
    If your VPS supports it, you can try the [Cloud Server Dedicated Kernel] `linux-image-cloud-amd64`. The advantage is that it is streamlined and uses fewer resources. The downside is that some users reported that forcing installation on unsupported systems leads to boot failure (Kernel cannot be recognized).

    To avoid the tragedy of being unable to recognize the kernel, please ensure:

    - Take a system snapshot before trying, or
    - You have `vnc` to save the situation (and you know how to use it)

    :::

10. Modify the `kernel` parameter configuration file `sysctl.conf` and specify enabling `BBR`.

    ```shell
    sudo nano /etc/sysctl.conf
    ```

    ::: warning Note
    This article takes Debian 10 as an example, so using `/etc/sysctl.conf` is fine. However, if you are not starting from scratch following this article, or are using another Linux distribution, I suggest you create a `/etc/sysctl.d/` folder and create your own configuration file inside this folder, like `/etc/sysctl.d/vpsadmin.conf`. This ensures compatibility because some distributions no longer read parameters from `/etc/sysctl.conf` after `systemd` version 207. Using a custom configuration file also avoids configuration loss caused by default files being overwritten in unforeseen circumstances.
    :::

11. Add the following content into it:

    ```
    net.core.default_qdisc=fq
    net.ipv4.tcp_congestion_control=bbr
    ```

12. Reboot the VPS to make the kernel update and `BBR` settings take effect.

    ```shell
    sudo reboot
    ```

13. The complete process demonstration is as follows:

    ::: tip Mr. Verbose
    Because the VPS I used for the demonstration supports the cloud server dedicated kernel, I used `linux-image-cloud-amd64` in the GIF. If you are not sure whether your VPS supports it, please be sure to follow the command in step 9 and use the regular kernel `linux-image-amd64`.
    :::

    ![Update Debian Kernel and Enable BBR](./ch07-img06-bbr-proper.gif)

14. Confirm `BBR` is enabled

    If you want to confirm if `BBR` is enabled correctly, you can use the following command:

    ```shell
    lsmod | grep bbr
    ```

    It should return a result like this:

    ```
    tcp_bbr
    ```

    If you want to confirm if the `fq` algorithm is enabled correctly, you can use the following command:

    ```shell
    lsmod | grep fq
    ```

    It should return a result like this:

    ```
    sch_fq
    ```

## 7.8 Server Optimization 2: Enable Auto-Redirect from HTTP to HTTPS

1. We previously set up an `http` webpage on port `80` and used it to apply for a TLS certificate.

   But if you tried to access our interface using a browser, you would find that `http` access does not automatically upgrade to `https` access like most websites. In other words, under our current settings, `http(80)` and `https(443)` are completely independent. To solve this problem, some modifications are needed.

2. Edit the Nginx configuration file.

   ```shell
   sudo nano /etc/nginx/nginx.conf
   ```

3. Add the following statement to the Server block listening on port 80 that we set up, then save and exit (you can also delete the `root` and `index` lines):

   ```
   return 301 https://$http_host$request_uri;
   ```

4. Add a local port listener at the same level as port `80` to serve the webpage. This article uses port `8080` for demonstration. (It can be any port).

   ```
   server {
      listen 127.0.0.1:8080;
      root /home/vpsadmin/www/webpage;
      index index.html;
      add_header Strict-Transport-Security "max-age=63072000" always;
   }
   ```

5. Restart the Nginx service.

   ```shell
   sudo systemctl restart nginx
   ```

6. Modify the Acore fallback setting, changing the fallback from port `80` to port `8080`. (Find `"dest": 80` and change it to `"dest": 8080`).

   ```shell
   sudo nano /usr/local/etc/acore/config.json
   ```

   After the change, the modified section should look like this:

   ```json
   "fallbacks": [
     {
       "dest": 8080 // Default fallback to the probe-resistant proxy (Nginx on local port 8080)
     }
   ]
   ```

7. Check the configuration, then restart the Acore service to complete the setup.

   ```shell
   sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json
   sudo systemctl restart acore
   ```

8. When you enter `http://a-name.yourdomain.com`, it should now automatically redirect to https.

   ![http auto redirect to https active](./ch07-img08-http-to-https-check.png)

## 7.9 Server Optimization 3: Richer Fallbacks

If you need richer fallback functionality, you can refer to [A Brief Analysis of Fallbacks](/en/document/level-1/fallbacks-lv1.md).

## 7.10 Your Progress

Congratulations!! At this step, you already possess a server capable of proper scientific internet access (censorship circumvention), and also a camouflage website that prevents active probing attacks. Next, just install the appropriate software on your client, and you can enjoy a smooth network!

> ⬛⬛⬛⬛⬛⬛⬛⬜ 87.5%

## 7.11 Routine Maintenance: Upgrading, Updating Rule Files, and Uninstalling

You don't need to do anything in this section now. Bookmark it and come back when you need it.

1. Upgrading Acore

   Follow steps 2 to 5 of Section 7.2 to download the archive of the new version, verify it, and extract it. Then replace the program itself (and, while you're at it, replace the rule files with the new ones from the archive), check the configuration, and restart the service:

   ```shell
   cd ~/acore_install/acore
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json
   sudo systemctl restart acore
   acore version
   ```

   `acore version` shows the new version number (every release before v2026.11.29 shows `25.12.8`, so it cannot tell them apart; check the commit on the first line instead). Finally, don't forget to delete the temporary folder with `cd ~ && rm -r ~/acore_install`.

2. Updating the routing rule files `geoip.dat` and `geosite.dat`

   Every new Acore archive already contains the latest rule files available at the time, so upgrading with the steps above replaces them as well. If you only want to update the rule files on their own, download them from the [Loyalsoldier/v2ray-rules-dat Releases page](https://github.com/Loyalsoldier/v2ray-rules-dat/releases):

   ```shell
   mkdir -p ~/acore_install && cd ~/acore_install
   wget https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geoip.dat
   wget https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geosite.dat
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo systemctl restart acore
   cd ~ && rm -r ~/acore_install
   ```

3. Uninstalling Acore

   If one day you no longer need it, delete everything in the following order:

   ```shell
   sudo systemctl disable --now acore
   sudo rm /etc/systemd/system/acore.service
   sudo systemctl daemon-reload
   sudo rm /usr/local/bin/acore
   sudo rm -r /usr/local/share/acore /usr/local/etc/acore /var/log/acore
   ```

   Then run `crontab -e` to delete the scheduled task line added in Section 7.3, and delete the certificate folder with `rm -r ~/acore_cert`.

   ::: warning
   Whatever `sudo rm -r` deletes cannot be recovered. Check the paths once more before running it, especially the configuration file in `/usr/local/etc/acore`. If you might want to use it again later, back it up first.
   :::
