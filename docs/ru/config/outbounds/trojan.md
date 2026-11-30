# Trojan

Протокол [Trojan](https://trojan-gfw.github.io/trojan/protocol).

::: danger
Trojan предназначен для работы в правильно настроенном зашифрованном TLS-туннеле.
:::

## OutboundConfigurationObject

```json
{
  "address": "127.0.0.1",
  "port": 1234,
  "password": "password",
  "email": "love@example.com",
  "level": 0
}
```

> `address`: address

Адрес сервера, поддерживаются IPv4, IPv6 и доменные имена. Обязательный параметр.

> `port`: number

Порт сервера, обычно тот же, что и порт, прослушиваемый сервером. Обязательный параметр, не может быть 0.

> `password`: string

Пароль. Обязательный параметр, любая строка.

> `email`: string

Адрес электронной почты, необязательный параметр, используется для идентификации пользователя.

> `level`: number

Уровень пользователя, для соединения будет использоваться [локальная политика](/ru/config/policy.md#levelpolicyobject), соответствующая этому уровню пользователя.

Значение level соответствует значению `level` в разделе [policy](/ru/config/policy.md#policyobject). Если не указано, используется значение по умолчанию - 0.

> `flow`: string

Поле `flow` в Trojan удалено; его указание приводит к ошибке. Если нужен XTLS, используйте [VLESS](/ru/config/outbounds/vless.md).
