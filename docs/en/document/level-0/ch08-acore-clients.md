# [Chapter 8] Acore Clients

## 8.1 Brief Description of Acore's Working Principles

To configure and use Acore correctly, you need to properly understand how it works. For newcomers, you can first take a look at the simplified diagram below (many complex settings have been omitted, and the routing rules are just common examples):

```mermaid
graph LR;

    A("App makes a request<br/>browser, Telegram, games, etc.") -.-> P("App proxy settings<br/>or a forwarding tool")
    P -- "inbounds: flow in" --> C["Acore client<br/>routing"]

    C -- "outbounds: flow out" --> CD["direct<br/>domestic traffic goes direct"]
    C --> CP["proxy<br/>foreign traffic is forwarded"]
    C --> CB["block<br/>traffic is blocked (e.g., ads)"]
    CD -.-> CN("Domestic servers")

    CP == "through the firewall, inbounds: flow in" ==> S["Acore server<br/>routing"]

    S -- "outbounds: flow out" --> SD["direct<br/>traffic outside the firewall goes direct"]
    S --> SP["proxy<br/>chained forwarding"]
    S --> SB["block<br/>traffic is blocked (e.g., BT downloads)"]
    SD -.-> SN("Foreign servers")

    C:::acoreclass
    S:::acoreclass
    classDef acoreclass fill:#FFFFDE
```

The key points are:

1. Apps must, either actively or via a forwarding tool, send data so it **[flows in (`inbounds`)]** to the Acore client.

2. After traffic enters the client, it is processed by the **[Client Routing (`routing`)]** according to rules, and then sent to **[flow out (`outbounds`)]** of the Acore client in different directions. For example:
   1. Domestic traffic connects directly (`direct`).
   2. Foreign traffic is forwarded to the VPS (`proxy`).
   3. Ad traffic is blocked (`block`).

3. Foreign traffic forwarded to the VPS will cross the firewall and **[flow in (`inbounds`)]** to the Acore server side.

4. After traffic enters the server side, just like on the client, it is processed by the **[Server Routing (`routing`)]** according to rules, and then sent to **[flow out (`outbounds`)]** in different directions:
   1. Since it is already outside the firewall, traffic connects directly by default, allowing you to access those "non-existent" websites (`direct`).
   2. If you need to perform chained forwarding between different VPSs, you can continue to configure forwarding rules (`proxy`).
   3. You can continue to disable various traffic you want to ban on the server side, such as ads, BitTorrent downloads, etc. (`block`).

:::warning Note

Please remember that Acore's routing configuration is extremely flexible. The explanation above is just one of infinite possibilities.

With the help of the `geosite.dat` and `geoip.dat` files, you can flexibly control the direction of traffic outflow from the perspectives of [Domain Name] and [IP], leaving no blind spots. This is much, much more powerful than the old, singular, and generalized `GFWList`, allowing for very fine-grained tuning: for example, you can specify Apple domains to connect directly or be forwarded, Amazon domains to be proxied or forwarded, Baidu domains to be blocked, etc...

Now, [A Brief Analysis of Routing Functionality](/en/document/level-1/routing-lv1-part1.md) is online. I suggest that students interested in routing functions continue to follow this article to complete the basic client configuration first, and then go there for detailed learning.
:::

## 8.2 Connecting Client and Server Correctly

Now that you understand how Acore works, the next configuration step is simply **[telling your client how to connect to the VPS server]**. This is exactly the same as what you are already familiar with: telling `PuTTY` how to remotely connect to a server. The only difference is that the connection elements for Acore are more than just the four elements of [IP Address] + [Port] + [Username] + [Password].

In fact, the connection elements are determined by the [protocol](/en/config/inbounds/) in use. In the `config.json` configuration file in Chapter 7, we used the `VLESS` protocol + `XTLS Vision` flow control + `TLS`. So, looking at the content of that configuration file, we know the connection elements for this protocol combination are:

- Server [Address]: `a-name.yourdomain.com`
- Server [Port]: `443`
- Connection [Protocol]: `vless`
- Connection [Authentication]: `uuiduuid-uuid-uuid-uuid-uuiduuiduuid` (the UUID you generated in Section 7.4)
- Connection [Encryption]: `none` (VLESS's own encryption is not enabled; encryption is left to the TLS below)
- Connection [Flow]: `xtls-rprx-vision`
- Connection [Transport]: `raw` (called `tcp` in many clients)
- Connection [Security]: `tls`, with SNI (`serverName`) set to `a-name.yourdomain.com` and insecure certificates not allowed (`"allowInsecure": false`)
- Connection [Fingerprint]: `chrome` (optional; makes the TLS handshake look like the Chrome browser)

On the wire, the VLESS, XTLS Vision, and TLS of an Acore server are interoperable with the upstream Xray-core, so **common GUI clients based on Xray-core can connect directly** to your Acore server. These clients still have the upstream Xray-core built in, and there is no need to replace it. For example:

- **v2rayN - Suitable for Windows, Linux, macOS**
  - Please get the latest version from its [GitHub Repository Release Page](https://github.com/2dust/v2rayN/releases)
  - Please configure according to the client's instructions

- **v2rayNG - Suitable for Android Platform**
  - Please get the latest version from its [GitHub Repository Release Page](https://github.com/2dust/v2rayNG/releases)
  - Please configure according to the client's instructions

Other platforms (such as iOS) also have clients that support `VLESS` + `XTLS Vision`. This article doesn't recommend any specific one; just look for "supports VLESS and the `xtls-rprx-vision` flow". Each client has its own unique configuration interface, and it is not realistic to take screenshots of each one. Therefore, please be sure to read the instructions for these clients carefully, and then fill in the above elements in the appropriate places.

Most clients also support **[importing a share link from the clipboard]**, so you don't have to fill in every field by hand. Putting the elements above together according to the [upstream share link proposal](https://github.com/XTLS/Xray-core/issues/91) gives a link like the one below (replace the UUID and domain with your own; the text after `#` is the name you give this node):

```
vless://uuiduuid-uuid-uuid-uuid-uuiduuiduuid@a-name.yourdomain.com:443?encryption=none&flow=xtls-rprx-vision&security=tls&sni=a-name.yourdomain.com&fp=chrome&type=tcp#my-vps
```

:::warning Note
Everything this tutorial uses (VLESS, XTLS Vision, TLS) is standard functionality, so a client running the upstream Xray-core works perfectly well. However, Acore also has some features of its own (such as the multipath transport [AXPath](/en/config/transports/axpath.md)). These features require **both the server and the client to be Acore**; when you get there, use the method in the bonus tasks below and run `acore` directly on your computer as the client.
:::

At this step, your full set of configurations is ready for normal use!

## 8.3 Bonus Task 1: Manually Configuring `acore` on PC

Although you could stop at the previous step, if you are a student with strong curiosity and a good memory, you will definitely recall that I said in the previous chapter about the `acore` program: "If you run this program on a server, it is the server side; if you download it to your local computer and run it, it is the client side." So, how exactly do you use `acore` directly as a client?

To answer this question, I added this bonus chapter. It's a bit beyond the syllabus and a bit troublesome, but I spent the ink on this because this method has its advantages:

- You can use all of Acore's features, including the ones the upstream Xray-core doesn't have.
- Flexible and free routing configuration capabilities: anything you can write in the configuration file, you can use.
- Save system resources (GUI interfaces will inevitably consume resources; the amount depends on the client's implementation).

Its disadvantage is probably that [hand-writing configuration files] is a bit troublesome. But actually, think about it, you have already successfully written it once on the server, so what is the difference now? Next, as usual, let's break down the steps:

1. First, get the archive for your platform from the [Acore Releases page](https://github.com/ImAubrey/acore/releases) (for example, `Acore-windows-64.zip` for Windows, or `Acore-macos-arm64-v8a.zip` for Macs with Apple silicon). Verify it against the `SHA2-256=` line of its `.dgst` file as in Chapter 7, then extract it to a suitable folder. (Windows doesn't have `sha256sum`; in PowerShell you can compute the SHA-256 with `Get-FileHash Acore-windows-64.zip`. It displays uppercase letters, so ignore letter case when comparing. On macOS, use `shasum -a 256 Acore-macos-arm64-v8a.zip`.)
2. Besides the program itself (`acore.exe` on Windows, `acore` on other systems), the archive also contains `geoip.dat` and `geosite.dat`. Keep these two files in the same folder as the program; by default, Acore looks for them in the folder where the program is located.
3. Create a blank configuration file in the same folder: `config.json`. (I surely don't need to nag about how to create a new file on the platform you use every day.)
4. Fill in the client configuration.
   - I will use the three basic categories of traffic splitting demonstrated in the `8.1` principle explanation (Domestic traffic direct, International traffic forwarded to VPS, Ad traffic blocked), combined with the connection elements from `8.2`, to write a configuration file.
   - Please replace `id` with the `UUID` that matches your server.
   - Please replace `address` with your real domain name.
   - Please replace `serverName` with your real domain name.
   - Explanations for each configuration module have been (very verbosely) placed on the corresponding configuration points.

   ```json
   // Reference: the "Configuration File" section of this site (/en/config/)

   // A common config file, whether for server or client, has 5 parts. plus Newbie interpretation:
   // ┌─ 1_log          Log Settings - What to write, where to write (evidence for troubleshooting)
   // ├─ 2_dns          DNS Settings - How to query DNS (prevent DNS pollution, prevent snooping, avoid matching domestic/foreign sites to foreign servers, etc.)
   // ├─ 3_routing      Routing Settings - How to classify and process traffic (filter ads? split domestic/foreign traffic?)
   // ├─ 4_inbounds     Inbound Settings - What traffic can flow into Acore
   // └─ 5_outbounds    Outbound Settings - Where the traffic flowing out of Acore goes

   {
     // 1_Log Settings
     // Note: In this example, I commented out the log files by default because Windows, macOS, and Linux need different paths. Please configure them yourself.
     // When no log file is set, logs are printed directly in the command-line window.
     "log": {
       // "access": "/path/to/acore_log/access.log",    // Access record
       // "error": "/path/to/acore_log/error.log",    // Error record
       "loglevel": "warning" // Content from least to most: "none", "error", "warning", "info", "debug"
     },

     // 2_DNS Settings
     "dns": {
       "servers": [
         // 2.1 Foreign domains use foreign DNS queries
         {
           "address": "1.1.1.1",
           "domains": ["geosite:geolocation-!cn"]
         },
         // 2.2 Domestic domains use domestic DNS queries, expecting a domestic IP return. If not a domestic IP, discard and use the next query.
         {
           "address": "223.5.5.5",
           "domains": ["geosite:cn"],
           "expectedIPs": ["geoip:cn"] // "expectIPs" from other tutorials also works
         },
         // 2.3 As a backup for 2.2, perform a secondary query for domestic websites
         {
           "address": "114.114.114.114",
           "domains": ["geosite:cn"]
         },
         // 2.4 Final backup: if all above fail, use local machine DNS
         "localhost"
       ]
     },

     // 3_Routing Settings
     // Traffic splitting means traffic meeting certain conditions is handed to the outbound whose `tag` is given in destination (corresponding to content in 5.x)
     "routing": {
       "domainStrategy": "IPIfNonMatch",
       "rules": [
         // 3.1 Ad domain blocking
         {
           "domain": ["geosite:category-ads-all"],
           "destination": "block"
         },
         // 3.2 Domestic domains direct connection
         {
           "domain": ["geosite:cn"],
           "destination": "direct"
         },
         // 3.3 Foreign domains proxy
         {
           "domain": ["geosite:geolocation-!cn"],
           "destination": "proxy"
         },
         // 3.4 Traffic for domestic DNS query "223.5.5.5" is split to go through direct outbound
         {
           "ip": ["223.5.5.5"],
           "destination": "direct"
         },
         // 3.5 Domestic IPs direct connection
         {
           "ip": ["geoip:cn", "geoip:private"],
           "destination": "direct"
         }
         // 3.6 Default Rule
         // In Acore, any traffic that does not match the above routing rules will default to using the setting of the [First Outbound (5.1)]. So be sure to put the VPS forwarding outbound first.
       ]
     },

     // 4_Inbound Settings
     "inbounds": [
       // 4.1 Generally, socks5 protocol is used by default for local forwarding
       {
         "tag": "socks-in",
         "protocol": "socks",
         "listen": "127.0.0.1", // This is the address for local forwarding via socks5
         "port": 10800, // This is the port for local forwarding via socks5
         "settings": {
           "udp": true
         }
       },
       // 4.2 A few APPs are incompatible with socks protocol and need http protocol for forwarding, use the port below
       // (In fact, the socks port in 4.1 also accepts http proxy requests directly; this inbound is for programs that only work with a dedicated http port)
       {
         "tag": "http-in",
         "protocol": "http",
         "listen": "127.0.0.1", // This is the address for local forwarding via http
         "port": 10801 // This is the port for local forwarding via http
       }
     ],

     // 5_Outbound Settings
     "outbounds": [
       // 5.1 Default forwarding to VPS
       // Must be placed first. As explained in routing 3.6, this acts as the default rule; all unmatched traffic goes here.
       {
         "tag": "proxy",
         "protocol": "vless",
         "settings": {
           "vnext": [
             {
               "address": "a-name.yourdomain.com", // Replace with your real domain
               "port": 443,
               "users": [
                 {
                   "id": "uuiduuid-uuid-uuid-uuid-uuiduuiduuid", // Consistent with server-side
                   "flow": "xtls-rprx-vision",
                   "encryption": "none", // Required for VLESS outbounds
                   "level": 0
                 }
               ]
             }
           ]
         },
         "streamSettings": {
           "network": "raw", // Same as the server side (writing "tcp" also works)
           "security": "tls",
           "tlsSettings": {
             "serverName": "a-name.yourdomain.com", // Replace with your real domain
             "allowInsecure": false, // Disallow insecure certificates
             "fingerprint": "chrome" // Use uTLS library to simulate Chrome / Firefox / Safari or randomized fingerprint
           }
         }
       },
       // 5.2 Direct outbound using `freedom` protocol. Called when routing specifies 'direct'.
       {
         "tag": "direct",
         "protocol": "freedom"
       },
       // 5.3 Block traffic using `blackhole` protocol. Called when routing specifies 'block'.
       {
         "tag": "block",
         "protocol": "blackhole"
       }
     ]
   }
   ```

:::tip Advanced
If the configuration file you have was not written by you, but generated by clients such as v2rayN / v2rayNG in the style of upstream Xray-core 26, some of its syntax is not recognized by Acore when you hand it directly to `acore`: unrecognized fields are silently ignored, so the corresponding features never take effect. Acore has an environment variable, `ACORE_XRAY26_COMPAT=1` (value `1` or `true`), that can rewrite such a JSON configuration into a form it understands; parts that cannot be rewritten cause an error right away or a warning in the log. In the current code, however, it only takes effect when the configuration is handed directly to the core by an embedding program (such as the mobile binding) and on runtime subscription refreshes; when you run from the command line with `acore run -c config.json` as in this chapter, **setting it does not rewrite anything** (this may be a bug in the code and has been reported separately). So if this kind of configuration is all you have, change it by hand following [Migrating from Xray-core](/en/about/migrate.md#xray-26-configuration-compatibility), then check it with `acore run -test -c config.json`.
:::

## 8.4 Bonus Task 2: Manually Running `acore` on PC

After writing the configuration file, how do you make `acore` run? Double-clicking seems to have no reaction?

First, you need to find the [Command Line Interface] on your computer.

1. Linux desktop and macOS users are certainly familiar with this; just search for `Console` or `Terminal`.
2. Windows users can search for and use `Cmd` or `Powershell` programs (WSL users, sit down, your `Console` works too, of course).

Secondly, what we need to do is [make `acore` find and read the configuration file `config.json`, and then run]. So:

1. On Windows, assuming your Acore program location is `C:\Acore-windows-64\acore.exe` and the configuration file location is `C:\Acore-windows-64\config.json`, the correct startup command is:

   ```shell
   C:\Acore-windows-64\acore.exe run -c C:\Acore-windows-64\config.json
   ```

   :::tip Explanation
   The `run` here is the "run" subcommand (you can leave it out, since `run` is the default command of `acore`), and `-c` is the parameter that specifies the configuration file path, telling `acore` to look for the configuration file at the location following it. Replace `run` with `run -test` to only check the configuration without actually running it, just like on the server.
   :::

2. Similarly, on Linux and macOS, assuming your Acore program location is `/usr/local/bin/acore` and the configuration file location is `/usr/local/etc/acore/config.json`, the correct startup command is:

   ```shell
   /usr/local/bin/acore run -c /usr/local/etc/acore/config.json
   ```

   :::tip Explanation
   Every system has system path variables, so you don't necessarily have to write the absolute path when typing the `acore` program. But writing it is definitely not wrong, so I demonstrated it that way.
   :::

3. When you see something like `Acore <version> started` in the command line, the client is up and running. Next, set the proxy of your browser or system to `127.0.0.1` on port `10800` (SOCKS5) or `10801` (HTTP), and you can start using it. To stop it, press `ctrl+c` in this window.

## 8.5 Bonus Task 3: Auto-start `acore` on PC Boot

If you really tried running `acore` manually, you must have found a small problem with this method:

1. Every time Acore runs, a dark window appears, which is ugly.
2. It cannot run automatically at startup; manually typing it every time is very inconvenient.

I can tell you with certainty: **It is completely solvable**. Here are a few hints; the rest is your homework!

- Windows: The archive comes with `acore_no_window.vbs` and `acore_no_window.ps1`, which run `acore.exe -config config.json` with a hidden window. Note that they use a relative path, so the configuration file must be named `config.json` and sit in the same folder as `acore.exe` and these two scripts. Double-click `acore_no_window.vbs` to run Acore in the background. To start it automatically at boot, create a shortcut to it and put the shortcut in the "Startup" folder (type `shell:startup` in the File Explorer address bar to open it), and make sure the [Start in] field in the shortcut's properties is the folder containing `acore.exe`. There is no window while it runs in the background; to stop it, end `acore.exe` in Task Manager.
- Linux: The `systemd` service file from Chapter 7 can be used directly with slight modifications (mainly the location of the configuration file).
- macOS: You can look into the system's built-in `launchd`.

## 8.6 Mission Accomplished

I believe that students who have the patience to read this far are learners with both curiosity and the ability to take action! I want to solemnly congratulate you now, because by this point, you have completely **[started from the first command, completed the VPS server deployment, and successfully configured and used Acore on the client]**! This is undoubtedly a huge victory!

I believe you are no longer afraid of `Linux` and no longer unfamiliar with Acore!

**Here, the Absolute Beginner's Plain Guide concludes successfully!**

> ⬛⬛⬛⬛⬛⬛⬛⬛ 100%

## 8.7 TO INFINITY AND BEYOND

**But what you see now is far from the full picture of Acore.**

Acore is a powerful and rich collection of network tools. It provides numerous modules as a platform, which can solve various problems through flexible configuration combinations like a Swiss Army knife. This article only skimmed the surface using the **simplest** and **most intuitive** configuration for a **basic demonstration**.

If you feel that it is completely sufficient now, then enjoy the information freedom it brings you. But if your curiosity still cannot rest, then go ahead and continue to dig into its infinite possibilities!

For more information, you can find it here:

1. [Configuration File](/en/config/) - The complete configuration reference on this site, with the meaning and default value of every field
2. [Beginner Skills](/en/document/level-1/) - Detailed explanations of fallbacks, routing, and other features
3. [Acore's GitHub repository](https://github.com/ImAubrey/acore) - Source code and [releases](https://github.com/ImAubrey/acore/releases); if you run into a problem, search the [Issues](https://github.com/ImAubrey/acore/issues) first, and ask only if you can't find an answer

![TO INFINITY AND BEYOND!](./ch08-img02-buzz.png)

:::tip A Postscript that isn't really a Postscript

I hope this small journey I accompanied you on can become a small boost in your online life.

The tools and information in this article will inevitably become slightly outdated, but you will surely grow into an expert. Sometime in the future, if you occasionally recall this tutorial and the original intention with which I wrote it, I sincerely hope you can pass on the torch, share the latest knowledge with newcomers, and let this small boost continue to be passed down firmly in the community.

This is a world where heavy snow seals the mountains and dark clouds loom. People walk lonely on their respective paths trying to find sunlight. If we cannot watch out for and encourage each other when we occasionally cross paths, then ultimately, I fear only the desolation of "a thousand mountains with no birds flying, ten thousand paths with no human footprints" will remain.
:::
