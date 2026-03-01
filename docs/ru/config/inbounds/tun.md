# TUN

::: danger
В текущем Xray-core нет разбора конфигурации inbound `protocol: "tun"`, поэтому включить TUN inbound через конфиг нельзя. Эта страница сохранена как историческая/совместимая заметка.
:::

Если ваша цель — направить системный трафик в Xray, рассмотрите альтернативы:

- Прозрачный прокси: используйте [Tunnel (dokodemo-door)](./tunnel.md) вместе с настройками прозрачного проксирования (`followRedirect` + `sockopt.tproxy` и т.п.). См. [TProxy](../../document/level-2/tproxy.md).
- Туннель через виртуальный интерфейс: рассмотрите [WireGuard inbound](./wireguard.md) (или outbound).
