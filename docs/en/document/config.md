# Configure and Run

After you have [downloaded and installed](./install.md) Acore, you need to configure it.

For demonstration purposes, only the simplest configuration is introduced here. To configure more complex features, please refer to the instructions in [Configuration](/en/config/).

::: tip
Most of the upstream configuration template collection [XTLS/Xray-examples](https://github.com/XTLS/Xray-examples) can be used as a reference directly, but some of its examples use forms that Acore has removed (such as the `h2`/`http`/`quic` transports and the top-level `transport`). Those configurations fail with an error in Acore and need to be adjusted according to the configuration documentation on this site.
:::

::: danger
To avoid your traffic being decrypted,<br>
you should use `acore uuid` or `uuidgen` to generate a unique UUID.<br>
On the server side, put it in `inbounds[0].settings.clients[0].id`.<br>
On the client side, put it in `outbounds[0].settings.vnext[0].users[0].id`.<br>
:::

## Server Configuration

You need a server outside the firewall to run Acore on the server side. The configuration is as follows:

```json
{
  "inbounds": [
    {
      "port": 10086, // Server listening port
      "protocol": "vmess",
      "settings": {
        "clients": [
          {
            "id": "b831381d-6324-4d53-ad4f-8cda48b30811" // Remember to replace this field, generate using `acore uuid` or `uuidgen`
          }
        ]
      }
    }
  ],
  "outbounds": [
    {
      "protocol": "freedom"
    }
  ]
}
```

Make sure that the `id` and port in the server configuration match the client's, and you will be able to connect normally.

## Client Configuration

On your PC (or mobile phone), run Acore with the following configuration:

```json
{
  "inbounds": [
    {
      "port": 1080, // SOCKS proxy port. Configure the proxy in your browser to point to this port.
      "listen": "127.0.0.1",
      "protocol": "socks",
      "settings": {
        "udp": true
      }
    }
  ],
  "outbounds": [
    {
      "protocol": "vmess",
      "settings": {
        "vnext": [
          {
            "address": "server", // Server address. Change it to your own server IP or domain name.
            "port": 10086, // Server port
            "users": [
              {
                "id": "b831381d-6324-4d53-ad4f-8cda48b30811" // Remember to replace this field, generate using `acore uuid` or `uuidgen`
              }
            ]
          }
        ]
      }
    },
    {
      "protocol": "freedom",
      "tag": "direct"
    }
  ],
  "routing": {
    "domainStrategy": "IPOnDemand",
    "rules": [
      {
        "ip": ["geoip:private", "geoip:cn"], // Bypass LAN and mainland China IP ranges
        "destination": "direct"
      }
    ]
  }
}
```

The only places you need to change in the above configuration are your server IP and user UUID, as noted in the configuration. The above configuration forwards all traffic to your server except for LAN traffic (e.g., accessing the router) and mainland China IP ranges (e.g., accessing Bilibili, AcFun).

::: tip
In Acore, the target field of a routing rule is called `destination`, and it accepts either an outbound tag or a balancer tag. The upstream Xray-core fields `outboundTag` and `balancerTag` still work; all three are equivalent. See [Routing](/en/config/routing.md) for details.
:::

Configuration files may contain `//` comments. Besides JSON, they can also be written in YAML or TOML; see [Command Line Parameters](./command.md).

## Run

- On Windows and macOS, the configuration file is usually `config.json` in the same directory as the Acore program.
  - Simply run `acore` (`acore.exe` on Windows) in that directory. With no arguments, Acore first looks for `config.json` (as well as `config.jsonc`, `config.toml`, `config.yaml`, and `config.yml`) in the current working directory, and if none is found, it looks for `config.json` in the directory containing the program. For the full order, see [Command Line Parameters](./command.md#acore-run).
- On Linux, the recommended location for the configuration file is `/usr/local/etc/acore/config.json`.
  - Run `acore run -c /usr/local/etc/acore/config.json`.
  - Or use systemd, as described in [Download and Install](./install.md), to run Acore as a service in the background.

After changing the configuration, you can check whether it loads with `acore run -test -c <config file>` before starting or restarting the service.

For more detailed instructions, please refer to the [Configuration Documentation](/en/config/) and the [Absolute Beginner's Plain Guide](./level-0/).
