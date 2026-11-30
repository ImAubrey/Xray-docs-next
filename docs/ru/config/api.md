# API

Настройка API предоставляет интерфейсы на основе [gRPC](https://grpc.io/) для удалённого вызова; подкоманды `acore api` — это клиент командной строки для этих интерфейсов.

Интерфейсы включаются модулем конфигурации `api`. Есть два способа подключения:

- **Прямое прослушивание**: задайте `listen`, и Acore будет напрямую обслуживать gRPC на этом адресе без настройки входящих подключений и маршрутизации. В этом случае API-соединения не проходят ни через одно входящее подключение, и статистика входящего трафика не включает трафик API.
- **Через входящее подключение**: `listen` не задаётся. Acore регистрирует исходящее подключение с тем же именем, что и `tag`; нужно вручную настроить входящее подключение и направить его на это исходящее подключение с помощью [правил маршрутизации](/ru/config/routing.md), см. ниже раздел [Связанные настройки](#связанные-настроики).

::: warning
Большинству пользователей этот API не нужен, новички могут просто пропустить этот раздел.
:::

## ApiObject

`ApiObject` соответствует полю `api` в конфигурационном файле.

```json
{
  "api": {
    "tag": "api",
    "listen": "127.0.0.1:8080",
    "services": [
      "HandlerService",
      "LoggerService",
      "StatsService",
      "RoutingService"
    ]
  }
}
```

> `tag`: string

Тег исходящего подключения, **обязательный** (пустое значение приводит к ошибке, даже если задан `listen`).

> `listen`: string

Адрес и порт, на которых прослушивает API-сервер, например `"127.0.0.1:8080"`. Необязательный параметр.

Если он задан, API слушает напрямую и одноимённое исходящее подключение не регистрируется; если опущен, нужно добавить входящее подключение и правило маршрутизации, как показано в разделе [Связанные настройки](#связанные-настроики).

::: danger
Сам gRPC API не имеет аутентификации (кроме `MetricsService`, см. ниже). Прослушивайте только локальный адрес или доверенную сеть.
:::

> `services`: \[string\]

Список включаемых сервисов. Имена не чувствительны к регистру, допустимые значения см. в разделе [Список поддерживаемых API](#список-поддерживаемых-api). Нераспознанные имена игнорируются.

## Связанные настройки

Добавьте входящее подключение api в раздел inbounds:

```json
"inbounds": [
  {
    "listen": "127.0.0.1",
    "port": 10085,
    "protocol": "dokodemo-door",
    "settings": {
      "address": "127.0.0.1"
    },
    "tag": "api"
  }
]
```

Добавьте правило маршрутизации для входящего подключения api в раздел routing:

```json
"routing": {
  "rules": [
    {
      "inboundTag": [
        "api"
      ],
      "destination": "api"
    }
  ]
}
```

Добавьте api в основную конфигурацию:

```json
"api": {
  "tag": "api",
  "services": [
    "StatsService"
  ]
}
```

## Список поддерживаемых API

Имена, которые можно указать в `services`, и полные имена соответствующих gRPC-сервисов:

| Имя | gRPC-сервис | Назначение |
| --- | --- | --- |
| `HandlerService` | `acore.app.proxyman.command.HandlerService` | Управление входящими и исходящими подключениями и пользователями |
| `RoutingService` | `acore.app.router.command.RoutingService` | Правила маршрутизации и балансировщики нагрузки |
| `LoggerService` | `acore.app.log.command.LoggerService` | Перезапуск журналов |
| `StatsService` | `acore.app.stats.command.StatsService` | Статистика трафика и пользователей онлайн |
| `ConnectionService` (псевдоним `ConnectionsService`) | `acore.app.conntrack.command.ConnectionService` | Список активных соединений |
| `ObservatoryService` | `acore.core.app.observatory.command.ObservatoryService` | Результаты наблюдения |
| `StartupService` | `acore.app.startup.command.StartupService` | Параметры запуска |
| `MetricsService` (псевдоним `MetricsGrpcService`) | `acore.app.metrics.MetricsService` | gRPC-версия metrics |
| `ReflectionService` | gRPC Server Reflection | Список сервисов |

::: tip Совместимость с клиентами upstream
`HandlerService`, `RoutingService`, `LoggerService` и `StatsService` дополнительно регистрируются под старыми именами `v2ray.core.app.*`. Имена сервисов `xray.app.*` из upstream Xray-core Acore не регистрирует, поэтому gRPC-клиенты, сгенерированные по `.proto` из upstream, нужно перегенерировать по `.proto` Acore (`go-main/app/*/command/*.proto`).
:::

### HandlerService

API для изменения входящих и исходящих подключений. RPC: `AddInbound`, `RemoveInbound`, `AlterInbound`, `ListInbounds`, `GetInboundUsers`, `GetInboundUsersCount`, `AddOutbound`, `RemoveOutbound`, `AlterOutbound`, `ListOutbounds`. Доступные функции:

- добавление, удаление и получение списка входящих подключений;
- добавление, удаление и получение списка исходящих подключений;
- добавление и удаление пользователей во входящем подключении, запрос списка пользователей и их количества (поддерживаются VMess, VLESS, Trojan, Shadowsocks (включая многопользовательский 2022) и Hysteria).

### RoutingService

API для правил маршрутизации и балансировщиков нагрузки:

- `AddRule`: добавление или замена правил маршрутизации (`acore api adrules`, с `-append` правила добавляются в конец);
- `RemoveRule`: удаление правила маршрутизации по `ruleTag` (`acore api rmrules`);
- `GetBalancerInfo`: информация о балансировщике нагрузки (`acore api bi`);
- `OverrideBalancerTarget`: принудительный выбор указанной цели балансировщиком или сброс переопределения (`acore api bo`), см. [Балансировка нагрузки](/ru/config/balancer.md#переопределение-во-время-работы);
- `TestRoute`: проверка, какое исходящее подключение будет выбрано для заданного контекста маршрутизации.

`SubscribeRoutingStats` в Acore не включён; вызов возвращает `Routing statistics not enabled.`.

`acore api sib` тоже реализован через этот сервис: он создаёт правило по исходным IP, которое направляет соединения с этих адресов на указанное исходящее подключение (например, blackhole).

### LoggerService

`RestartLogger`: закрывает и заново открывает встроенный журнал; можно использовать вместе с logrotate для ротации файлов журналов (`acore api restartlogger`).

### StatsService

Встроенная служба статистики, см. [Статистика](/ru/config/stats.md).

### ConnectionService (ConnectionsService)

API отслеживания соединений. `GetConnections` возвращает текущие активные соединения; по умолчанию они агрегируются по пятёрке (5-tuple), а при `per_connection` = true возвращаются по одному (`acore api connections [--per-connection]`).

### ObservatoryService

`GetOutboundStatus`: получение результатов проверок [observatory](/ru/config/observatory.md) (доступность, задержка и т. д.).

### StartupService

`GetStartupInfo`: возвращает параметры запуска (`argv`), список файлов конфигурации, `confdir`, формат конфигурации и рабочий каталог.

### MetricsService (локальное расширение)

gRPC-сервис metrics: соединения, кэш DNS, узлы и балансировщики, правила, чтение и запись конфигурации, настройки и состояние UI, перезапуск и горячая перезагрузка, журналы и т. д. Подробнее см. [Метрики](/ru/config/metrics.md).

`MetricsService` в `api.services` аутентифицируется по верхнеуровневому `metrics.access_key` (metadata `x-access-key`); если верхнеуровневый `metrics` не настроен или `access_key` пуст, аутентификация не выполняется.

### ReflectionService

Позволяет gRPC-клиентам получать список API сервера, например:

```bash
grpcurl -plaintext 127.0.0.1:8080 list
```

## Команды acore api

Все подкоманды поддерживают `-s` / `-server` (по умолчанию `127.0.0.1:8080`) и `-t` / `-timeout` (в секундах, по умолчанию `3`); `bi` дополнительно поддерживает `-json` для вывода исходного JSON. Подробную справку выводит `acore help api <подкоманда>`.

| Подкоманда | Нужный сервис | Назначение |
| --- | --- | --- |
| `lsi` / `lso` | HandlerService | Список входящих / исходящих подключений |
| `adi` / `ado` | HandlerService | Добавить входящие / исходящие подключения из JSON-файла конфигурации |
| `rmi` / `rmo` | HandlerService | Удалить входящие / исходящие подключения по файлу конфигурации или tag |
| `adu` / `rmu` | HandlerService | Добавить пользователей во входящее подключение / удалить пользователя по email |
| `inbounduser` / `inboundusercount` | HandlerService | Пользователи входящего подключения / их количество |
| `adrules` / `rmrules` | RoutingService | Добавить / удалить правила маршрутизации |
| `sib` | RoutingService | Блокировать соединения по исходным IP |
| `bi` / `bo` | RoutingService | Запрос / переопределение балансировщика нагрузки |
| `restartlogger` | LoggerService | Перезапуск журналов |
| `stats` / `statsquery` | StatsService | Прочитать один счётчик / найти счётчики по шаблону |
| `statssys` | StatsService | Системная статистика времени выполнения |
| `statsonline` / `statsonlineiplist` | StatsService | Число IP пользователя онлайн / список IP онлайн |
| `statsgetallonlineusers` | StatsService | Список всех пользователей онлайн |
| `connections` | ConnectionService | Список активных соединений |

Аргументами `adi`, `ado`, `adu`, `adrules` (а также файловыми аргументами `rmi`, `rmo`) могут быть локальный файл, URL `http(s)://` или `stdin:`.

## Примеры вызова API

Примеры вызовов, собранные сообществом upstream (для upstream Xray-core; имена сервисов нужно заменить, как описано выше): [Xray-API-documents](https://github.com/XTLS/Xray-API-documents) (upstream).
