# HTTP

HTTP protocol.

::: danger
**The HTTP protocol does not encrypt transmission, so it is not suitable for transmission over the public internet. It makes it easier to become a "zombie" (bot) used for attacks.**
:::

::: tip
`http` can only proxy the TCP protocol; UDP-based protocols cannot pass through (UDP requests fail with an error immediately).
:::

## OutboundConfigurationObject

```json
{
  "address": "192.168.108.1",
  "port": 3128,
  "user": "my-username",
  "pass": "my-password",
  "level": 0,
  "email": "love@example.com",
  "headers": {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/53.0.2785.143 Safari/537.36",
    "Accept-Language": "zh-CN,zh;q=0.8,zh-TW;q=0.7,zh-HK;q=0.5,en-US;q=0.3,en;q=0.2"
  }
}
```

::: tip
Currently, `security` and `tlsSettings` in `streamSettings` are effective in the HTTP outbound protocol, so it can connect to HTTPS proxies. When TLS negotiates `h2`, HTTP/2 CONNECT is used (HTTP/2 connections to the same server are reused); otherwise HTTP/1.1 CONNECT is used.
:::

> `address`: string

HTTP proxy server address. Required.

> `port`: int

HTTP proxy server port. Required.

> `user`: string

Username, string type. Required if the remote server requires authentication; otherwise, do not include this item. When set, it is sent as `Proxy-Authorization: Basic`.

> `pass`: string

Password, string type. Required if the remote server requires authentication; otherwise, do not include this item.

> `level`: number

User level. The connection will use the [local policy](/en/config/policy.md#levelpolicyobject) corresponding to this user level. Optional if the remote server requires authentication; otherwise, do not include this item.

The value of `userLevel` corresponds to the value of `level` in [policy](/en/config/policy.md#policyobject). If not specified, the default is 0.

> `email`: string

Email address, used to identify the user. Optional if the remote server requires authentication; otherwise, do not include this item.

> `headers`: map{ string, string }

HTTP headers, a map of key-value pairs. Each key represents the name of an HTTP header. All key-value pairs will be attached to every CONNECT request.

::: v-pre
Values are parsed as Go templates and can reference `{{.Source}}` (the source of the inbound connection) and `{{.Target}}` (the destination of this request), for example `"X-Target": "{{.Target}}"`. A template syntax error makes that request fail.
:::
