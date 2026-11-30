# Hysteria

Клиентская реализация протокола Hysteria 2. В `protocol` можно указать `"hysteria"`, `"hysteria2"` или `"hy2"` — все три значения эквивалентны.

Эта страница очень проста, так как протокол hysteria фактически разделен на простой протокол управления прокси и оптимизированный низкоуровневый транспорт QUIC. В Acore протокол прокси и низкоуровневый транспорт разделены, подробности (пароль аутентификации, brutal, перескок портов, обфускация и т. п.) см. в разделе [hysteriaSettings](/ru/config/transports/hysteria.md) низкоуровневого транспорта. Серверная часть описана в разделе [входящее подключение Hysteria](/ru/config/inbounds/hysteria.md).

Для использования нужно установить `streamSettings.network` равным `"hysteria"` и включить TLS; проксирование UDP тоже зависит от этого транспорта — при другом транспорте UDP-запросы завершаются ошибкой.

## OutboundConfigurationObject

```json
{
  "version": 2,
  "address": "192.168.108.1",
  "port": 3128
}
```

> `version`: number

Версия Hysteria, должна быть равна 2, иначе запуск завершится ошибкой.

> `address`: string

Адрес прокси-сервера Hysteria, обязательно.

> `port`: int

Порт прокси-сервера Hysteria, обязательно.

Полный пример:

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
