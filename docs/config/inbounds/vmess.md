# VMess

[VMess](/development/protocols/vmess.md) 是一个加密传输协议，通常作为 Acore 客户端和服务器之间的桥梁。

::: danger
VMess 依赖于系统时间，请确保运行 Acore 的系统 UTC 时间误差在 120 秒之内，时区无关。在 Linux 系统中可以安装`ntp`服务来自动同步系统时间。
:::

## InboundConfigurationObject

```json
{
  "clients": [
    {
      "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
      "level": 0,
      "userTag": "customer:alice"
    }
  ]
}
```

> `clients`: \[ [ClientObject](#clientobject) \]

一个数组，代表一组服务端认可的用户.

其中每一项是一个用户[ClientObject](#clientobject)。不同用户的 `id`（按映射后的 UUID 比较）不能相同，否则启动报错。

> `default`: [DefaultObject](#defaultobject)

仅为兼容旧配置而保留，可以解析但没有实际作用：它原本用于动态端口（`detour`）自动生成的用户，Acore 没有该功能。

### ClientObject

```json
{
  "id": "5783a3e7-e373-51cd-8642-c83782b807c5",
  "level": 0,
  "userTag": "customer:alice"
}
```

> `id`: string

Vmess 的用户 ID，可以是任意不超过 30 字节的字符串, 也可以是一个合法的 UUID.

::: tip
自定义字符串和其映射的 UUID 是等价的, 这意味着你将可以这样在配置文件中写 id 来标识同一用户,即

- 写 `"id": "我爱🍉老师1314"`,
- 或写 `"id": "5783a3e7-e373-51cd-8642-c83782b807c5"` (此 UUID 是 `我爱🍉老师1314` 的 UUID 映射)  
:::

其映射标准在 [VLESS UUID 映射标准：将自定义字符串映射为一个 UUIDv5](https://github.com/XTLS/Xray-core/issues/158)（上游讨论）

你可以使用命令 `acore uuid -i "自定义字符串"` 生成自定义字符串所映射的的 UUID。
也可以使用命令 `acore uuid` 生成随机的 UUID.

> `level`: number

用户等级，连接会使用这个用户等级对应的 [本地策略](/config/policy.md#levelpolicyobject)。

level 的值, 对应 [policy](/config/policy.md#policyobject) 中 `level` 的值。 如不指定, 默认为 0。

> `userTag`: string

该用户的标识，路由规则的 `user` 条件按它匹配（见 [路由](/config/routing.md#ruleobject)），也用于统计与用户管理 API。可选；不填写时为 `<入站tag>:client:<指纹>`。`email` 是它的兼容别名，两者同时写时必须相同。格式限制见 [入站协议列表](/config/inbounds/)。

::: danger
同一个入站内，各用户的 `userTag`（或 `email`）不可以重复（不区分大小写），否则启动失败。
:::

> `security`、`experiments`

这两个字段主要用于 [VMess 出站](/config/outbounds/vmess.md)。入站可以写：`security` 和 `experiments` 中的 `AuthenticatedLength` 不起作用，服务端根据客户端请求自动识别加密方式和这些选项；`experiments` 中的 `NoTerminationSignal` 在入站用户上生效，服务端回传数据结束时不再发送断开连接标志。

### DefaultObject

```json
{
  "level": 0
}
```

> `level`: number

用户等级。见上文 `default` 的说明，该对象在 Acore 中不起作用。
