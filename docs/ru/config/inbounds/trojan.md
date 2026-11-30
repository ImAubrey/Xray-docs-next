# Trojan

Протокол [Trojan](https://trojan-gfw.github.io/trojan/protocol).

::: danger
Trojan предназначен для работы в правильно настроенном зашифрованном TLS-туннеле.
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

Массив, представляющий группу пользователей, одобренных сервером.

Каждый элемент в массиве - это пользователь [ClientObject](#clientobject). У разных пользователей `password` не должны совпадать, иначе запуск завершится ошибкой.

> `fallbacks`: \[ [FallbackObject](/ru/config/features/fallback.md) \]

Массив, содержащий ряд конфигураций fallback-маршрутизации (необязательно).
Подробную информацию о настройке fallbacks см. в разделе [FallbackObject](/ru/config/features/fallback.md#fallbacks-конфигурация).

::: tip
Trojan в Acore имеет полную поддержку fallbacks; настройка полностью совпадает с VLESS.
Условия запуска fallback также аналогичны VLESS: длина первого пакета < 58 или 57-й байт не равен `\r` (поскольку Trojan не имеет версии протокола) или ошибка аутентификации.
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

Обязательный параметр, любая строка.

> `userTag`: string

Идентификатор этого пользователя; с ним сопоставляется условие `user` в правилах маршрутизации (см. [Маршрутизация](/ru/config/routing.md#ruleobject)), он также используется в статистике и API управления пользователями. Необязательный параметр; если не указан, используется `<tag входящего>:client:<отпечаток>`. `email` — совместимый псевдоним этого поля; если указаны оба, они должны совпадать. Ограничения формата см. в [списке входящих протоколов](/ru/config/inbounds/).

::: danger
В пределах одного входящего подключения значения `userTag` (или `email`) у пользователей не должны повторяться (без учёта регистра), иначе запуск завершится ошибкой.
:::

> `level`: number

Уровень пользователя, для соединения будет использоваться [локальная политика](/ru/config/policy.md#levelpolicyobject), соответствующая этому уровню пользователя.

Значение level соответствует значению `level` в разделе [policy](/ru/config/policy.md#policyobject). Если не указано, используется значение по умолчанию - 0.

> `flow`: string

Поле `flow` в Trojan удалено; его указание приводит к ошибке. Если нужен XTLS, используйте [VLESS](/ru/config/inbounds/vless.md).
