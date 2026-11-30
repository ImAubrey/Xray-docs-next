# Trojan

[Trojan](https://trojan-gfw.github.io/trojan/protocol) 协议

::: danger
Trojan 被设计工作在正确配置的加密 TLS 隧道
:::

## InboundConfigurationObject

```json
{
  "clients": [
    {
      "password": "password",
      "userTag": "customer:alice",
      "level": 0
    }
  ],
  "fallbacks": [
    {
      "dest": 80
    }
  ]
}
```

> `clients`: \[ [ClientObject](#clientobject) \]

一个数组，代表一组服务端认可的用户.

其中每一项是一个用户 [ClientObject](#clientobject)。不同用户的 `password` 不能相同，否则启动报错。

> `fallbacks`: \[ [FallbackObject](/config/features/fallback.md) \]

一个数组，包含一系列强大的回落分流配置（可选）。
fallbacks 的具体配置请点击[FallbackObject](/config/features/fallback.md#fallbacks-配置)

::: tip
Acore 的 Trojan 有完整的 fallbacks 支持，配置方式与 VLESS 完全一致。
触发回落的条件也与 VLESS 类似：首包长度 < 58 或第 57 个字节不为 `\r`（因为 Trojan 没有协议版本）或身份认证失败。
:::

### ClientObject

```json
{
  "password": "password",
  "userTag": "customer:alice",
  "level": 0
}
```

> `password`: string

必填，任意字符串。

> `userTag`: string

该用户的标识，路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)），也用于统计与用户管理 API。可选；不填写时为 `<入站tag>:client:<指纹>`。`email` 是它的兼容别名，两者同时写时必须相同。格式限制见 [入站协议列表](/config/inbounds/)。

::: danger
同一个入站内，各用户的 `userTag`（或 `email`）不可以重复（不区分大小写），否则启动失败。
:::

> `level`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。

level 的值, 对应 [policy](/config/policy.md#policyobject) 中 `level` 的值。 如不指定, 默认为 0。

> `flow`: string

Trojan 的 `flow` 已被移除，写了会报错。需要 XTLS 请使用 [VLESS](/config/inbounds/vless.md)。
