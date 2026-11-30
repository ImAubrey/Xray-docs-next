# HTTP

HTTP 协议。

::: danger
**http 协议没有对传输加密，不适宜经公网中传输，更容易成为被人用作攻击的肉鸡。**
:::

`http` 入站更有意义的用法是在局域网或本机环境下监听，为其他程序提供本地服务。

::: tip TIP 1
`http proxy` 只能代理 tcp 协议，udp 系的协议均不能通过。
:::

::: tip TIP 2
在 Linux 中使用以下环境变量即可在当前 session 使用全局 HTTP 代理（很多软件都支持这一设置，也有不支持的）。

- `export http_proxy=http://127.0.0.1:8080/` (地址须改成你配置的 HTTP 入站代理地址)
- `export https_proxy=$http_proxy`
  :::

::: tip TIP 3
如果需要在同一个端口同时提供 SOCKS 与 HTTP 代理，可以使用 [Socks 入站](/config/inbounds/socks.md)（`protocol` 也可写作 `mixed`）。
:::

## InboundConfigurationObject

```json
{
  "accounts": [
    {
      "user": "my-username",
      "pass": "my-password",
      "userTag": "customer:alice"
    }
  ],
  "allowTransparent": false,
  "userLevel": 0
}
```

> `accounts`: \[[AccountObject](#accountobject)\]

一个数组，数组中每个元素为一个用户帐号。默认值为空。

当 `accounts` 非空时，HTTP 代理将对入站连接进行 Basic Authentication 验证（读取 `Proxy-Authorization` 头），验证失败时返回 `407 Proxy Authentication Required`。用户名重复时启动报错。

> `allowTransparent`: true | false

当为 `true` 时，会转发所有 HTTP 请求，而非只是代理请求。为 `false`（默认）时，请求行不是绝对 URL（即不是代理请求）的普通 HTTP 请求会得到 `400 Bad Request`。

::: tip
若配置不当，开启此选项会导致死循环。
:::

> `userLevel`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。

userLevel 的值, 对应 [policy](/config/policy.md#policyobject) 中 `level` 的值。 如不指定, 默认为 0。

### AccountObject

```json
{
  "user": "my-username",
  "pass": "my-password",
  "userTag": "customer:alice"
}
```

> `user`: string

用户名，字符串类型。必填。

> `pass`: string

密码，字符串类型。必填。

> `userTag`: string

该帐号的用户标识，路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)）。可选；不填写时为 `<入站tag>:account:<用户名>`。`email` 是它的兼容别名，两者同时写时必须相同。格式限制见 [入站协议列表](/config/inbounds/)。

未通过认证的请求（`accounts` 为空时的全部请求）没有用户标识。
