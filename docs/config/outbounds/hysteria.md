# Hysteria

Hysteria 2 协议的客户端实现。`protocol` 写 `"hysteria"`、`"hysteria2"` 或 `"hy2"` 均可，三者等价。

这个页面非常简单，因为 hysteria 协议实际上分为一个简单的代理控制协议和经过调优的 QUIC 底层传输，在 Acore 中代理协议和底层传输被拆分，更多内容（如认证密码、brutal、端口跳跃、混淆）详见底层传输的 [hysteriaSettings](/config/transports/hysteria.md)。服务端见 [Hysteria 入站](/config/inbounds/hysteria.md)。

使用时需要把 `streamSettings.network` 设为 `"hysteria"` 并启用 TLS；UDP 代理也依赖该传输，换用其他传输时 UDP 请求会报错。

## OutboundConfigurationObject

```json
{
  "version": 2,
  "address": "192.168.108.1",
  "port": 3128
}
```

> `version`: number

Hysteria 版本，必须为 2，否则启动报错。

> `address`: string

Hysteria 代理服务器地址，必填。

> `port`: int

Hysteria 代理服务器端口，必填。

完整示例：

```json
{
  "tag": "hy2-out",
  "protocol": "hysteria",
  "settings": {
    "version": 2,
    "address": "example.com",
    "port": 443
  },
  "streamSettings": {
    "network": "hysteria",
    "security": "tls",
    "tlsSettings": {
      "serverName": "example.com"
    },
    "hysteriaSettings": {
      "version": 2,
      "auth": "5783a3e7-e373-51cd-8642-c83782b807c5"
    }
  }
}
```
