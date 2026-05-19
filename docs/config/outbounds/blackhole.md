# Blackhole

Blackhole（黑洞）是一个出站数据协议，它会阻碍所有数据的出站，配合 [路由配置](../routing.md) 一起使用，可以达到禁止访问某些网站的效果。

## OutboundConfigurationObject

```json
{
  "response": {
    "type": "none"
  }
}
```

> `response`: [ResponseObject](#responseobject)

配置黑洞的响应数据。

Blackhole 会在收到待转发数据之后，发送指定的响应数据，然后关闭连接，待转发的数据将被丢弃。
如不指定此项，Blackhole 将直接关闭连接。

### ResponseObject

```json
{
  "type": "none"
}
```

> `type`: "http" | "none"

当 `type` 为 `"none"`（默认值）时，Blackhole 将直接关闭连接。

当 `type` 为 `"http"` 时，Blackhole 会发回一个简单的 HTTP 403 数据包，然后关闭连接。

### 扩展类型（本地）

本地版本支持更多响应类型：

- `http-XXX`：返回自定义 HTTP 状态码，如 `http-200` / `http-301` / `http-404`
- `tls`：发送 TLS Alert（默认 `handshake_failure`）
- `tls-XX`：发送指定 TLS Alert 码，如 `tls-40` / `tls-70`

当 `type` 为 `http-301` 或 `http-302` 时，可附带重定向地址参数（写入响应头 `Location`）：

- `redirect_url`：推荐字段
- `url`：兼容别名
- `location`：兼容别名

说明：

- 仅在 `301/302` 且 URL 非空时写入 `Location`。
- URL 包含换行（CR/LF）时会被忽略（防止响应头注入）。

常见 TLS Alert 码：

- `40`：handshake_failure
- `70`：protocol_version
- `80`：internal_error
- `112`：unrecognized_name
- `116`：certificate_required

示例：

```json
{
  "response": {
    "type": "http-451"
  }
}
```

```json
{
  "response": {
    "type": "http-302",
    "redirect_url": "https://example.com/path?a=1&b=2"
  }
}
```

```json
{
  "response": {
    "type": "tls-70"
  }
}
```
