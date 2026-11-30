# Enhancing Proxy Security via Cloudflare Warp

Acore has a built-in WireGuard outbound ([configuration reference](/en/config/outbounds/wireguard)) that can connect to Cloudflare Warp directly. It is useful for three main reasons:

1. Through recent discussions and [experiments](https://github.com/net4people/bbs/issues/129#issuecomment-1308102504), we know that routing traffic back to China via a proxy is insecure. One countermeasure is to route return traffic to a blackhole. The downside is that if `geosite` and `geoip` rules are not updated in time, or if beginners don't know how to configure routing properly on the client side, legitimate traffic enters the blackhole, affecting the user experience.
   By routing return traffic (traffic destined for China) to Cloudflare Warp instead, we can achieve the same level of security without impacting the user experience.
2. It is well known that most proxy providers ("Airports") log user domain access history, and some even audit and block certain user traffic. One way to protect user privacy is to use a chain proxy on the client side.
   The WireGuard lightweight VPN protocol used by Warp adds a layer of encryption within the proxy layer. For the proxy provider, the destination of all user traffic appears to be Warp, thereby maximizing privacy protection.
3. Ease of use. A single Acore instance can handle routing, the WireGuard tunnel, and chain proxy settings.

## Applying for a Warp Account

### Thanks to Cloudflare for promoting a free internet. You can now use the Warp service for free, and it will automatically select the nearest server when connecting

#### Method 1

1. Use a VPS to download [wgcf](https://github.com/ViRb3/wgcf/releases).
2. Run `wgcf register` to generate `wgcf-account.toml`.
3. Run `wgcf generate` to generate `wgcf-profile.conf`. Copy the content as follows:

```ini
[Interface]
PrivateKey = My_Private_Key
Address = 172.16.0.2/32
Address = 2606:4700:110:8949:fed8:2642:a640:c8e1/128
DNS = 1.1.1.1
MTU = 1280
[Peer]
PublicKey = Warp_Public_Key
AllowedIPs = 0.0.0.0/0
AllowedIPs = ::/0
Endpoint = engage.cloudflareclient.com:2408
```

#### Method 2

1. Use the third-party script [warp-reg.sh](https://github.com/chise0713/warp-reg.sh) and run it as described in its README (read the script before running it).

- Output:

```json
{
  "endpoint": {
    "v4": "162.159.192.7",
    "v6": "[2606:4700:d0::a29f:c007]"
  },
  "reserved_dec": [35, 74, 190],
  "reserved_hex": "0x234abe",
  "reserved_str": "I0q+",
  "private_key": "yL0kApRiZW4VFfNkKAQ/nYxnMFT3AH0dfVkj1GAlr1k=",
  "public_key": "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=",
  "v4": "172.16.0.2",
  "v6": "2606:4700:110:81f3:2a5b:3cad:9d4:9ea6"
}
```

2. Copy the output content.

#### Method 3

1. Install the third-party tool [wgcf-cli](https://github.com/ArchiveNetwork/wgcf-cli) as described in its README.

2. Run `wgcf-cli register` to register. Output:

```json
❯ wgcf-cli register
{
    "endpoint": {
        "v4": "162.159.192.7:0",
        "v6": "[2606:4700:d0::a29f:c007]:0"
    },
    "reserved_str": "6nT5",
    "reserved_hex": "0xea74f9",
    "reserved_dec": [
        234,
        116,
        249
    ],
    "private_key": "WIAKvgUlq5fBazhttCvjhEGpu8MmGHcb1H0iHSGlU0Q=",
    "public_key": "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=",
    "addresses": {
        "v4": "172.16.0.2",
        "v6": "2606:4700:110:8d9c:3c4e:2190:59d1:2d3c"
    }
}
```

- The complete file will be saved to `wgcf.json` in the working directory.

3. Run `wgcf-cli generate --xray` to generate a WireGuard outbound config. It will save the content to `wgcf.xray.json`. The tool generates an outbound in the upstream Xray-core format, which Acore can use directly.

- Example file:

```json
{
  "protocol": "wireguard",
  "settings": {
    "secretKey": "6CRVRLgFwGajnikoVOPTDNZnDhx3EydhPsMgpxHfBCY=",
    "address": [
      "172.16.0.2/32",
      "2606:4700:110:857a:6a95:fe27:1870:2a9d/128"
    ],
    "peers": [
      {
        "publicKey": "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=",
        "allowedIPs": ["0.0.0.0/0", "::/0"],
        "endpoint": "162.159.192.1:2408"
      }
    ],
    "reserved": [240, 25, 146],
    "mtu": 1280
  },
  "tag": "wireguard"
}
```

## Routing Traffic Back to China via Warp on the Server Side

Add a new WireGuard outbound to your existing outbounds:

```json
{
  "protocol": "wireguard",
  "settings": {
    "secretKey": "My_Private_Key",
    "address": [
      "172.16.0.2/32",
      "2606:4700:110:8949:fed8:2642:a640:c8e1/128"
    ],
    "peers": [
      {
        "publicKey": "Warp_Public_Key",
        "endpoint": "engage.cloudflareclient.com:2408"
      }
    ],
    "reserved": [0, 0, 0], // If you have it, paste 'reserved' here
    "mtu": 1280
  },
  "tag": "wireguard-1"
}
```

::: tip WireGuard outbound fields
- `secretKey` and `publicKey` accept base64 (standard or URL-safe encoding) or hexadecimal.
- `reserved` must be empty or exactly 3 bytes. It can be written as a number array (the `reserved_dec` in the output above) or as a base64 string (the `reserved_str`).
- `mtu` defaults to 1420; Warp recommends 1280, which matches the configuration generated by wgcf.
- `peers[].allowedIPs` defaults to `["0.0.0.0/0", "::/0"]`; when `address` is omitted, a set of reserved addresses is used.
- `domainStrategy` controls how target domain names are resolved. The default is `ForceIP`; the other options are `ForceIPv4`, `ForceIPv6`, `ForceIPv4v6` and `ForceIPv6v4`.
- For the other fields (`workers`, `peers[].keepAlive`, `peers[].preSharedKey`, etc.), see [WireGuard outbound](/en/config/outbounds/wireguard). The `noKernelTun` used in upstream tutorials is parsed by Acore but has no effect: Acore always uses a user-space network stack and does not create a system virtual network interface.
:::

Recommended routing strategy: `IPIfNonMatch`.

Add the following to your existing routing rules:

```json
            {
                "domain": [
                    "geosite:cn"
                ],
                "outboundTag": "wireguard-1"
            },
            {
                "ip": [
                    "geoip:cn"
                ],
                "outboundTag": "wireguard-1"
            }
```

## Using Warp Chain Proxy on the Client Side

```json
{
   "outbounds":[
      {
         "protocol":"wireguard",
         "settings":{
            "secretKey":"My_Private_Key",
            "address":[
               "172.16.0.2/32",
               "2606:4700:110:8949:fed8:2642:a640:c8e1/128"
            ], // Change to the Warp addresses obtained at registration
            "peers":[
               {
                  "publicKey":"Warp_Public_Key",
                  "endpoint":"engage.cloudflareclient.com:2408"
               }
            ],
            "reserved":[0, 0, 0], // If you have it, paste 'reserved' here
            "mtu":1280
         },
         "streamSettings":{
            "sockopt":{
               "dialerProxy":"proxy"
            }
         },
         "tag":"wireguard-1"
      },
      {
         "tag":"proxy",
         "protocol":"vmess",
         "settings":{
            "vnext":[
               {
                  "address":"My_Server_IP",
                  "port":My_Port,
                  "users":[
                     {
                        "id":"My_UUID",
                        "security":"auto"
                     }
                  ]
               }
            ]
         },
         "streamSettings":{
            "network":"raw"
         }
      }
   ]
}
```

The `sockopt.dialerProxy` of `wireguard-1` points to `proxy`, so WireGuard's UDP packets are sent to Warp through the `proxy` outbound, and the proxy provider only sees traffic going to Warp. In Acore, `dialerProxy` can also be a balancer tag; see [SockoptObject](/en/config/transport#sockoptobject). To send traffic through Warp, point a routing rule at `wireguard-1`.
