# Transparent Proxy: Bypassing Acore Traffic via GID

In existing `iptables` transparent proxy guides (**[New V2Ray Plain English Guide - Transparent Proxy](https://guide.v2fly.org/app/transparent_proxy.html)**, **[New V2Ray Plain English Guide - Transparent Proxy (TPROXY)](https://guide.v2fly.org/app/tproxy.html)**, **[Transparent Proxy (TProxy) Configuration Tutorial](/en/document/level-2/tproxy)**), Acore's own traffic is excluded by marking packets (`mark`). Specifically, a mark is applied to Acore's outbound traffic, and `iptables` rules send traffic carrying that mark out directly, which excludes Acore's traffic from the proxy and prevents routing loops.

There are several issues with this approach:

1. **[Unexplained traffic entering the PREROUTING chain](https://github.com/v2ray/v2ray-core/issues/2621)**.
2. Android systems have their own marking mechanism, making this solution unusable on Android.

The solution in this tutorial does not require setting marks. Theoretically, it offers higher performance and avoids the issues mentioned above.

## Concept

TProxy traffic can only be received by the root user (`uid==0`) or other users with `CAP_NET_ADMIN` privileges (Acore has to set `IP_TRANSPARENT` on the transparent inbound socket).

`iptables` rules can route traffic based on UID (User ID) and GID (Group ID).

Run Acore with a dedicated GID (while it also has root or `CAP_NET_ADMIN` privileges), and set `iptables` rules that do not proxy traffic from that GID, which excludes Acore's own traffic. Two ways to do this are described below: on systems that use systemd, set `Group=` on the service unit (recommended); on systems without systemd, such as OpenWrt or Android, run Acore as a user with `uid==0` but `gid!=0`.

## Configuration Process

### 1. Prerequisites

**Android System**

1. System must be rooted.
2. Install **[busybox](https://play.google.com/store/apps/details?id=stericson.busybox)**.
3. Have a terminal capable of executing commands, such as `adb shell`, `termux`, etc.

**Other Linux Systems**

Requires dependencies: `sudo`, `iptables-mod-tproxy`, and `iptables-mod-extra`.

Most systems come with these built-in. For OpenWrt, run:

```bash
opkg install sudo iptables-mod-tproxy iptables-mod-extra
```

Acore's Linux release builds are statically compiled (`CGO_ENABLED=0`) and do not depend on libopenssl. Verifying TLS certificates does require the system root certificates, though; if they are missing on OpenWrt, install them:

```bash
opkg install ca-certificates
```

### 2. Add User (Skip for Android users)

Android systems do not support managing users via the `/etc/passwd` file, so please ignore this and proceed to the next step.

**Systems using systemd (recommended)**

You only need to create a new group; a user with UID 0 is not required:

```bash
sudo groupadd -g 23333 acore_tproxy
```

Then add a drop-in on top of the `acore.service` from [Download and Install](/en/document/install) so that Acore runs with this group. That service unit runs as `User=nobody` and gets `CAP_NET_ADMIN` through `AmbientCapabilities`, so it can receive TProxy traffic:

```bash
sudo mkdir -p /etc/systemd/system/acore.service.d
printf '[Service]\nGroup=acore_tproxy\n' | sudo tee /etc/systemd/system/acore.service.d/tproxy-gid.conf
sudo systemctl daemon-reload
sudo systemctl restart acore
```

The Acore process now has GID 23333; check it with `ps -o pid,user,group,cmd -C acore`. Note that the configuration files, certificates and log directory must be readable by the `nobody` user (and the log directory writable).

**Systems without systemd (such as OpenWrt)**

```bash
grep -qw acore_tproxy /etc/passwd || echo "acore_tproxy:x:0:23333:::" >> /etc/passwd
```

Here, `acore_tproxy` is the username, `0` is the UID, and `23333` is the GID. The username and GID can be customized, but the UID must be 0.
To check if the user was added successfully, run:

```bash
sudo -u acore_tproxy id
```

The displayed result should show UID as 0 and GID as 23333.

### 3. Configure/Run Acore and Set iptables Rules

Modify based on the existing `iptables` transparent proxy guides (**[New V2Ray Plain English Guide - Transparent Proxy](https://guide.v2fly.org/app/transparent_proxy.html)**, **[New V2Ray Plain English Guide - Transparent Proxy (TPROXY)](https://guide.v2fly.org/app/tproxy.html)**, **[Transparent Proxy (TProxy) Configuration Tutorial](/en/document/level-2/tproxy)**):

1. Modify the JSON configuration file to delete content related to `mark`.
2. Modify `iptables` rules to delete content related to `mark`, and add the option `-m owner ! --gid-owner 23333` to the rule applied in the OUTPUT chain.

For example:

```bash
iptables -t mangle -A OUTPUT -j ACORE_SELF
```

Change to:

```bash
iptables -t mangle -A OUTPUT -m owner ! --gid-owner 23333 -j ACORE_SELF
```

3. Change the way Acore is run so that it runs with GID 23333. Refer to [this section](#_3-configure-max-open-files-run-acore-client).

## Below is a complete configuration process for implementing global TProxy

### 1. Complete the Prerequisites and User Addition steps above

### 2. Prepare Acore Configuration File

Configure an Acore `dokodemo-door` inbound to listen on port 12345, and enable `followRedirect` and `tproxy`. Setting `sniffing` is not required:

```json
{
  "inbounds": [
    {
      "port": 12345,
      "protocol": "dokodemo-door",
      "settings": {
        "network": "tcp,udp",
        "followRedirect": true
      },
      "streamSettings": {
        "sockopt": {
          "tproxy": "tproxy"
        }
      }
    }
  ],
  "outbounds": [
    {
      Your Server Configuration
    }
  ]
}
```

### 3. Configure Max Open Files & Run Acore Client

For issues regarding the maximum number of open files, see: **[Too many open files issue](https://guide.v2fly.org/app/tproxy.html#解决-too-many-open-files-问题)**.

**Systems using systemd**

When Acore runs from the `acore.service` in [Download and Install](/en/document/install), the unit's `LimitNOFILE=1000000` already sets the maximum number of open files. Adding the `Group=acore_tproxy` drop-in from the previous step is all you need; you do not have to run the commands below. The server uses the same unit and needs no further changes.

**Android System**

```bash
ulimit -SHn 1000000
setuidgid 0:23333 "Command to run Acore"&
```

**Other Linux Systems**

```bash
ulimit -SHn 1000000
sudo -u acore_tproxy "Command to run Acore"&
```

For example:

```bash
ulimit -SHn 1000000
sudo -u acore_tproxy acore run -c /usr/local/etc/acore/config.json &
```

_First command:_

Changes the maximum number of open files. It is only effective for the current terminal and must be run every time before starting Acore. This command sets the maximum file limit for the client.

_Second command:_

Runs the Acore client as a user with `uid=0` and a non-zero `gid`. The `&` at the end indicates running in the background.

**Check if Max Open Files was set successfully**

```bash
cat /proc/<PID of Acore>/limits
```

Find the `max open files` item; it should match the value you set. You can get the PID by running `ps`, `ps -aux`, `ps -a`, or `pidof acore`.

Check both the server and the client.

### 4. Set iptables Rules

**Proxy IPv4**

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100

# Proxy LAN devices
iptables -t mangle -N ACORE
# "Gateway IPv4 subnet" is obtained by running "ip address | grep -w inet | awk '{print $2}'". There are usually multiple.
iptables -t mangle -A ACORE -d Gateway_IPv4_Subnet_1 -j RETURN
iptables -t mangle -A ACORE -d Gateway_IPv4_Subnet_2 -j RETURN
...

# Direct connection for Multicast/Class E/Broadcast addresses
iptables -t mangle -A ACORE -d 224.0.0.0/3 -j RETURN


# If the gateway serves as the main router, add this line.
# See "Other Notes on iptables Transparent Proxy" in "Introduction to Transparent Proxy" on this site.
# Gateway_LAN_IPv4_Subnet is one of the results from "ip address | grep -w "inet" | awk '{print $2}'".
iptables -t mangle -A ACORE ! -s Gateway_LAN_IPv4_Subnet -j RETURN

# Mark TCP packets with 1, forward to port 12345
# The mark must match "fwmark 1" in the ip rule above so that policy routing delivers the traffic to the local Acore dokodemo-door
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
# Apply rules
iptables -t mangle -A PREROUTING -j ACORE

# Proxy the Gateway itself
iptables -t mangle -N ACORE_MASK
iptables -t mangle -A ACORE_MASK -m owner --gid-owner 23333 -j RETURN
iptables -t mangle -A ACORE_MASK -d Gateway_IPv4_Subnet_1 -j RETURN
iptables -t mangle -A ACORE_MASK -d Gateway_IPv4_Subnet_2 -j RETURN
...
iptables -t mangle -A ACORE_MASK -d 224.0.0.0/3 -j RETURN
iptables -t mangle -A ACORE_MASK -j MARK --set-mark 1
iptables -t mangle -A OUTPUT -p tcp -j ACORE_MASK
iptables -t mangle -A OUTPUT -p udp -j ACORE_MASK
```

**Proxy IPv6 (Optional)**

```bash
ip -6 rule add fwmark 1 table 106
ip -6 route add local ::/0 dev lo table 106

# Proxy LAN devices
ip6tables -t mangle -N ACORE6
# "Gateway IPv6 subnet" is obtained by running "ip address | grep -w inet6 | awk '{print $2}'".
ip6tables -t mangle -A ACORE6 -d Gateway_IPv6_Subnet_1 -j RETURN
ip6tables -t mangle -A ACORE6 -d Gateway_IPv6_Subnet_2 -j RETURN
...

# If the gateway serves as the main router, add this line.
# See "Other Notes on iptables Transparent Proxy" in "Introduction to Transparent Proxy" on this site.
# Gateway_LAN_IPv6_Subnet is one of the results from "ip address | grep -w "inet6" | awk '{print $2}'".
ip6tables -t mangle -A ACORE6 ! -s Gateway_LAN_IPv6_Subnet -j RETURN

ip6tables -t mangle -A ACORE6 -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
ip6tables -t mangle -A ACORE6 -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
ip6tables -t mangle -A PREROUTING -j ACORE6

# Proxy the Gateway itself
ip6tables -t mangle -N ACORE6_MASK
ip6tables -t mangle -A ACORE6_MASK -m owner --gid-owner 23333 -j RETURN
ip6tables -t mangle -A ACORE6_MASK -d Gateway_IPv6_Subnet_1 -j RETURN
ip6tables -t mangle -A ACORE6_MASK -d Gateway_IPv6_Subnet_2 -j RETURN
...
ip6tables -t mangle -A ACORE6_MASK -j MARK --set-mark 1
ip6tables -t mangle -A OUTPUT -p tcp -j ACORE6_MASK
ip6tables -t mangle -A OUTPUT -p udp -j ACORE6_MASK
```
