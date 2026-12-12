# Метрики

metrics — HTTP-интерфейс управления и наблюдения Acore. Помимо expvar и pprof он предоставляет список соединений, узлы и балансировщики нагрузки, правила маршрутизации и брандмауэра, чтение и запись файлов конфигурации, горячую перезагрузку и перезапуск, журналы, кэш DNS, историю доступа и другие интерфейсы. [Панель UI (acore-dash)](/ru/config/ui.md) обращается к этим интерфейсам напрямую.

## Соответствующая конфигурация

Добавьте `metrics` (MetricsObject) в верхний уровень конфигурации:

```json
{
  "metrics": {
    "tag": "Metrics",
    "listen": "127.0.0.1:11111",
    "access_key": "change-me"
  }
}
```

> `tag`: string

Тег исходящего подключения для metrics. Acore регистрирует одноимённое исходящее подключение; если направить на него трафик входящего подключения `dokodemo-door` с помощью правила маршрутизации, metrics будет доступен через это входящее подключение.

> `listen`: string

Напрямую прослушивать адрес и порт и обслуживать HTTP. Даже при заданном `listen` одноимённое исходящее подключение всё равно регистрируется, поэтому оба способа можно использовать одновременно.

Если `tag` пуст, а `listen` задан, `tag` автоматически принимает значение `Metrics`; если не задано ни то, ни другое, запуск завершается ошибкой.

> `access_key`: string

Ключ доступа к HTTP / gRPC metrics. Пустое значение означает отсутствие аутентификации.

- HTTP: заголовок запроса `X-Access-Key` или параметр запроса `access_key`.
- gRPC (`MetricsService`): metadata `x-access-key` (также принимаются `access-key` / `access_key`).
- Интерфейсы истории доступа (`/access-history/*`, `/config/access-history`) принимают только заголовок `X-Access-Key`; если ключ не задан, принимаются только запросы с loopback-адреса, у которых `Host` — loopback-адрес и нет межсайтового `Origin`.

::: danger
metrics может читать и записывать файлы конфигурации и перезапускать ядро. При прослушивании внешнего адреса обязательно задайте `access_key` и открывайте доступ только в доверенной сети.
:::

## Способы использования

### pprof

`/debug/pprof/` доступен только при заданном `access_key` (иначе возвращается 404), и при обращении тоже нужно передавать ключ, например `http://127.0.0.1:11111/debug/pprof/?access_key=change-me`; также можно использовать `go tool pprof`.

Сообщая о чрезмерном потреблении памяти или утечке памяти, приложите вывод `/debug/pprof/heap` и `/debug/pprof/goroutine`.

### expvars

Откройте `http://127.0.0.1:11111/debug/vars`.

Содержит следующие переменные:

- `stats`: счётчики трафика всех inbound, outbound и user (нужно включить [stats](/ru/config/stats.md) и соответствующую статистику в [policy](/ru/config/policy.md));
- `observatory`: результаты наблюдения [observatory](/ru/config/observatory.md).

Пример вывода (стандартное содержимое expvar, такое как `cmdline` и `memstats`, опущено):

<details><summary>Нажмите, чтобы посмотреть</summary><br>

```json
{
  "observatory": {
    "tcp_outbound": {
      "alive": true,
      "delay": 782,
      "outbound_tag": "tcp_outbound",
      "last_seen_time": 1648477189,
      "last_try_time": 1648477189
    },
    "udp_outbound": {
      "alive": true,
      "delay": 779,
      "outbound_tag": "udp_outbound",
      "last_seen_time": 1648477191,
      "last_try_time": 1648477191
    }
  },
  "stats": {
    "inbound": {
      "api": {
        "downlink": 0,
        "uplink": 0
      },
      "dns_server_inbound_5300": {
        "downlink": 14286,
        "uplink": 5857
      },
      "http_inbound": {
        "downlink": 74460,
        "uplink": 10231
      },
      "https_inbound": {
        "downlink": 0,
        "uplink": 0
      },
      "metrics": {
        "downlink": 6327,
        "uplink": 1347
      },
      "socks_inbound": {
        "downlink": 19925615,
        "uplink": 5512
      },
      "tproxy_tcp_inbound": {
        "downlink": 4739161,
        "uplink": 1568869
      },
      "tproxy_udp_inbound": {
        "downlink": 0,
        "uplink": 2608142
      }
    },
    "outbound": {
      "blackhole_outbound": {
        "downlink": 0,
        "uplink": 0
      },
      "direct": {
        "downlink": 97714548,
        "uplink": 3234617
      },
      "dns_server_outbound": {
        "downlink": 7116,
        "uplink": 2229
      },
      "manual_tproxy_outbound_tcp_1": {
        "downlink": 0,
        "uplink": 0
      },
      "manual_tproxy_outbound_udp_1": {
        "downlink": 0,
        "uplink": 0
      },
      "tcp_outbound": {
        "downlink": 23873238,
        "uplink": 1049595
      },
      "udp_outbound": {
        "downlink": 639282,
        "uplink": 74634
      }
    },
    "user": {}
  }
}
```

</details>

Для более наглядной визуализации можно использовать [Netdata](https://github.com/netdata/netdata) (плагин python.d):

1. Отредактируйте соответствующий файл конфигурации (`sudo /etc/netdata/edit-config python.d/go_expvar.conf`).
2. Используйте конфигурацию наподобие следующей:

<details><summary>Нажмите, чтобы посмотреть</summary><br>

```yaml
acore:
  name: 'acore'
  update_every: 2
  url: 'http://127.0.0.1:11111/debug/vars'
  collect_memstats: false
  extra_charts:
     - id: 'inbounds'
       options:
         name: 'inbounds'
         title: 'Acore System Inbounds'
         units: bytes
         family: acore
         context: acore.inbounds
         chart_type: line
       lines:
         - expvar_key: stats.inbound.tproxy_tcp_inbound.downlink
           id: 'tcp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_udp_inbound.downlink
           id: 'udp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.http_inbound.downlink
           id: 'http.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.https_inbound.downlink
           id: 'https.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.socks_inbound.downlink
           id: 'socks.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_tcp_inbound.uplink
           id: 'tcp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.tproxy_udp_inbound.uplink
           id: 'udp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.http_inbound.uplink
           id: 'http.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.https_inbound.uplink
           id: 'https.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.inbound.socks_inbound.uplink
           id: 'socks.uplink'
           algorithm: incremental
           expvar_type: int
     - id: 'outbounds'
       options:
         name: 'outbounds'
         title: 'Acore System Outbounds'
         units: bytes
         family: acore
         context: acore.outbounds
         chart_type: line
       lines:
         - expvar_key: stats.outbound.tcp_outbound.downlink
           id: 'tcp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.udp_outbound.downlink
           id: 'udp.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.direct.downlink
           id: 'direct.downlink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.tcp_outbound.uplink
           id: 'tcp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.udp_outbound.uplink
           id: 'udp.uplink'
           algorithm: incremental
           expvar_type: int
         - expvar_key: stats.outbound.direct.uplink
           id: 'direct.uplink'
           algorithm: incremental
           expvar_type: int
     - id: 'observatory'
       options:
         name: 'observatory'
         title: 'Acore Observatory Metrics'
         units: milliseconds
         family: acore
         context: acore.observatory
         chart_type: line
       lines:
         - expvar_key: observatory.tcp_outbound.delay
           id: tcp
           expvar_type: int
         - expvar_key: observatory.udp_outbound.delay
           id: udp
           expvar_type: int
```

</details>

Пользователи OpenWrt также могут использовать плагин LuCI из репозитория `plugins/luci/luci-app-acore-metrics`, который показывает вывод metrics API на странице LuCI.

::: warning
Плагин пересылает запросы браузера в metrics API. Сначала он пробует `luci.httpclient`, но для этого нужен пакет `luci-lib-httpclient`, от которого плагин не зависит. Без него каждый запрос выполняется запуском `uclient-fetch` или `wget` на роутере, и ключ доступа (заголовок `X-Access-Key`, а также `access_key=` в URL, если браузер передал ключ в параметрах запроса) и тело POST-запросов передаются этой программе в аргументах командной строки. Любой локальный пользователь роутера может прочитать их через `ps w` или `/proc/<pid>/cmdline`. Панель постоянно опрашивает API, поэтому достаточно недолго понаблюдать за списком процессов, чтобы получить ключ, а ключ позволяет читать и изменять конфигурацию и перезапускать ядро. Роутер, на котором команды может выполнять только root, это не затрагивает (root и так может прочитать `/etc/config/acore-luci`). Если на роутере могут выполнять команды пользователи или службы, которым вы не доверяете, не используйте на нём этот плагин и задайте для metrics ключ, который больше нигде не используется. Проверка: откройте панель и несколько раз выполните `ps w | grep -e uclient-fetch -e wget` от имени обычного пользователя на роутере.
:::

## HTTP API (локальный)

Все перечисленные ниже интерфейсы возвращают JSON (кроме потоков SSE), а ответы содержат `Access-Control-Allow-Origin: *`, поэтому их можно вызывать со страниц с другим источником (origin). При заданном `access_key` требуется аутентификация.

### Соединения и трафик

- `GET /connections`: снимок соединений (агрегированные группы соединений, суммарный объём и скорость в обоих направлениях; суммарный объём учитывает и уже закрытые соединения).
- `GET /connections/stream?interval=1000`: снимки соединений через SSE; `interval` в миллисекундах, по умолчанию 1000, минимум 200.
- `POST /connections/close`: закрыть соединения.
  Тело запроса: `{ "ids": [1,2,3] }`
  Ответ: `{ "requested": 3, "closed": [1,2], "failed": [3] }`
- `GET /connections/counters`: исходные счётчики соединений conntrack, например:
  - `/connections/counters?type=srcIp&mode=active`
  - `/connections/counters?type=srcIp&mode=new&windowSeconds=30`
  - `/connections/counters?type=srcDstIp&mode=active&sourceIP=192.168.1.10&destinationIP=1.1.1.1`
  - `/connections/counters?type=srcPrefix&mode=active&sourcePrefix=192.168.1.0/24`

Параметры запроса `/connections/counters`:

- `type`: `srcIp` / `dstIp` / `srcDstIp` / `srcPrefix` / `dstPrefix`
- `mode`: `active` (по умолчанию) / `new`
- `windowSeconds`: обязателен при `mode=new`, 1–300; при `mode=active` указывать нельзя
- `sourceIP` / `destinationIP`: необязательные, фильтр по IP; если для `srcIp` указан `sourceIP`, для `dstIp` — `destinationIP`, а для `srcDstIp` — оба, возвращается значение одного счётчика
- `sourcePrefix` / `destinationPrefix`: обязательны для типов `srcPrefix` / `dstPrefix`
- `limit`: необязательный, ограничивает число возвращаемых счётчиков

Эти счётчики не разделяются по правилам брандмауэра; `limit` брандмауэра использует внутренние счётчики, изолированные по правилам, поэтому значения могут различаться, см. [Брандмауэр](/ru/config/firewall.md).

У входящих подключений с [`is-dns-inbound`](/ru/config/inbound.md) (начиная с v2026.11.29) клиентские UDP-потоки не попадают в отслеживание соединений и не отображаются в `/connections` и этих счётчиках.

Часто используемые поля метаданных соединения (`metadata`):

- `network`, `type` (протокол, `unknown`, если не распознан), `inboundName`
- `sourceIP`, `sourcePort`
- `localIP`, `localPort`
- `acoreSrcIP`, `acoreSrcPort` (локальный адрес, фактически используемый исходящим соединением Acore)
- `destinationIP`, `destinationPort`, `host`
- `inboundTag`, `outboundTag`, `user`
- `alpn`, `ech`, `tlsOuterSNI`, `ja4`, `ja4Tag`, `tcpFirstLength`, `domainSource`, `firewallFlow`
- `categories`, `geositeDomain`, `geositeVersion`, `geoipVersion`, `geoipFile`

### Узлы / балансировка / наблюдение

- `GET /nodes`: список исходящих подключений (`outbounds`), группы балансировки (`groups`) и состояние наблюдения (`statuses`). Если в настройках UI задан `balancerTags`, возвращаются только эти группы балансировки. Если исходящее подключение с [группами входа AXPath](/ru/config/transports/axpath.md#группы-входа) не наблюдается observatory, его состояние в `statuses` берётся из замеров рукопожатия групп входа (начиная с v2026.11.21-mux.1).
- `POST /balancer/override`: вручную переопределить выбор балансировщика нагрузки.
  Тело запроса: `{ "balancerTag": "auto", "target": "proxy-a" }`
  `balancerTag` обязателен; пустая строка в `target` сбрасывает переопределение и возвращает автоматический выбор; `target` может быть тегом исходящего подключения или тегом другого балансировщика (он разрешается дальше во время работы). Переопределение записывается в файл состояния UI и автоматически восстанавливается при следующем запуске, см. [Балансировка нагрузки](/ru/config/balancer.md#переопределение-во-время-работы).
- `GET /observatory/probe`: прочитать режим проверки (`tcp` / `http`).
- `POST /observatory/probe`: задать режим проверки, тело запроса `{ "mode": "tcp" }`. Меняется только состояние во время работы, в файл конфигурации ничего не записывается.
- `POST /observatory/probe/trigger`: немедленно запустить цикл проверок.

### Маршрутизация и правила

- `GET /rules`: текущие правила маршрутизации (включая исходный proto), балансировщики нагрузки, динамические правила, активированные триггерами брандмауэра (`dynamicRules`), корзины триггеров, которые блокируют или ограничивают трафик (`activeTriggers`), и сводка измерения пропускной способности по правилам (`bandwidthMonitors`). Экземпляры [динамических правил (dynamicRules)](/ru/config/dynamicrules.md#observability) тоже перечислены в `dynamicRules` (с `source: "dynamicRules"`), семейства сведены в `dynamicRuleFamilies`, а экземпляры сверх 500 учитываются в `dynamicRulesTruncated`. Если в правила маршрутизации вставлены семейства, `ruleOrder` показывает объединённый порядок, в котором действительно проверяются статические правила и семейства (сам `rules` не меняется).
- `GET /rules/runtime`: возвращает только `dynamicRules`, `dynamicRuleFamilies`, `dynamicRulesTruncated`, `activeTriggers`, `bandwidthMonitors` и `updatedAt`; подходит для частого опроса. Поля триггеров описаны в разделе [Брандмауэр](/ru/config/firewall.md).

### DNS

- `GET /dns/cache`: занятость встроенного кэша DNS и статистика записей.
- `POST /dns/cache/flush`: очистить кэш DNS.
- `GET /dns/query/types`: типы записей, доступные для запроса.
- `POST /dns/query`: запросить домен через встроенный DNS, тело запроса `{ "domain": "example.com", "type": "A", "outboundTag": "" }`; возвращает записи, TTL и состояние кэша до и после запроса.

### Чтение и запись конфигурации (JSON/JSONC)

Эти интерфейсы читают и записывают файлы конфигурации, использованные при запуске (JSON, JSONC или YAML). Для `GET` файл можно указать через `?path=`, для `POST` — полем `"path"` в теле запроса; если не указано, автоматически выбирается файл, содержащий соответствующий раздел.

- `GET /config/routing` / `POST /config/routing`: чтение и запись `routing`. Тело запроса: `{ "routing": { ... } }` или сам объект routing; `rules` и `balancers` должны быть массивами.
- `GET /config/firewall` / `POST /config/firewall`: чтение и запись `firewall`. Тело запроса: `{ "firewall": { ... } }` или сам объект firewall.
- `GET /config/dynamicRules` / `POST /config/dynamicRules`: чтение и запись [`dynamicRules`](/ru/config/dynamicrules.md). Чтение всегда возвращает объектную форму `{ "dynamicRules": { "rules": [ ... ] }, "foundDynamicRules": true }` (если секции в конфигурации нет, `rules` пуст, а `foundDynamicRules` равно false). Тело запроса: `{ "dynamicRules": { "rules": [ ... ] } }`, `{ "dynamicRules": [ ... ] }` или просто `{ "rules": [ ... ] }`; при записи проверяется только структура, а сами правила проверяются при горячей перезагрузке.
- `GET /config/outbounds` / `POST /config/outbounds`: чтение / перезапись `outbounds` (тело запроса должно быть `{ "outbounds": [ ... ] }`).
- `GET /config/inbounds` / `POST /config/inbounds`: чтение / перезапись `inbounds` (тело запроса должно быть `{ "inbounds": [ ... ] }`).
- `GET /config/main` / `POST /config/main`: чтение и запись `log`, `dns`, `metrics`, `stats`, `observatory` основной конфигурации, тело запроса `{ "main": { ... } }`.
- `GET /config/observatory` / `POST /config/observatory`: чтение и запись `observatory`, тело запроса `{ "observatory": { ... } }`.
- `GET /config/subscription` / `POST /config/subscription`: чтение и запись `subscription`.
  Запись: `{ "subscription": { ... }, "path": "/usr/local/etc/acore/config.json" }`
  Удаление: `{ "subscription": null }`
- `GET /config/access-history` / `POST /config/access-history`: чтение и запись отдельного файла конфигурации истории доступа, см. [История доступа](/ru/config/accesshistory.md).

::: tip
Перечисленные интерфейсы записи `/config/*` только сохраняют файлы на диск и не меняют работающий экземпляр сразу. После изменения вызовите `/core/hotreload` или `/core/restart`, чтобы конфигурация вступила в силу.
:::

### Информация о запуске

- `GET /startup`: возвращает параметры запуска (`argv`), файлы конфигурации (`configFiles`), `confDir`, `configFormat` и рабочий каталог (`cwd`).

### Настройки и состояние UI

- `GET /settings` / `POST /settings`: чтение и запись файла настроек UI `acore.ui.json` (если основная конфигурация в YAML — `acore.ui.yaml` / `acore.ui.yml`).
- `GET /ui/state` / `POST /ui/state`: чтение и запись `controller.uiState` в том же файле (`POST` выполняет слияние).

Расположение файла и поля см. в разделе [Панель UI](/ru/config/ui.md#фаилы-ui-на-стороне-ядра).

### Журналы и перезапуск

- `GET /logs?tail=200&level=info`: прочитать конец журнала. `tail` по умолчанию 200, максимум 2000. Если в настройках UI задан `logFile`, читается этот файл, иначе — буфер журнала в памяти.
- `GET /logs/stream?tail=200&level=info`: журнал через SSE; `type` каждого сообщения — `init`, `append` или `error`.
- `GET /logs/config`: узнать переопределение уровня журнала в памяти.
- `POST /logs/config`: задать уровень журнала в памяти, тело запроса `{ "level": "debug" }` (допустимы `default`, `error`, `warning`, `info`, `debug`) или `{ "debug": true }`. Влияет только на уровень записи в буфер в памяти и не меняет вывод в файлы и stdout, заданный конфигурацией [log](/ru/config/log.md).

- `POST /core/hotreload`: по умолчанию заново прочитать файлы конфигурации запуска и применить указанные части без перезапуска ядра. Тело запроса `{ "targets": ["routing"] }`; допустимые цели: `routing` (по умолчанию), `outbounds`, `inbounds`, `firewall`, [`dynamicRules`](/ru/config/dynamicrules.md#hot-reload), `subscription`, `dns`, `observatory`, `main` (`dns` + `observatory` + `log`), `all` (всё перечисленное). Сначала конфигурация полностью проверяется; при ошибке проверки сразу возвращается ошибка. После успешной проверки интерфейс немедленно возвращает `id` задачи, применение идёт в фоне, а результат можно узнать через `/core/restart/status`. Для `outbounds` / `inbounds` обработчики пересоздаются по новой конфигурации, а при неудачной замене выполняется откат к прежним обработчикам; `routing` и другие цели обычно влияют только на новые соединения (перезагрузка брандмауэра заново проверяет активные соединения по новым правилам, см. [Брандмауэр](/ru/config/firewall.md)).
  - Конфигурацию можно передать прямо в теле запроса: если `config` — JSON-объект, он читается как JSON; если строка — в формате `format` (`json`, `yaml` или `toml`, по умолчанию `json`). С `config` файлы запуска не читаются. Ядро, которое при запуске прочитало конфигурацию из стандартного ввода, можно горячо перезагрузить только так; без `config` запрос завершается ошибкой, а не читает другой файл из рабочего каталога. gRPC-вызов `HotReload` принимает поля `config` (байты) и `format`, дополнительно поддерживается `protobuf`.
  - HTTP-запрос с `config` требует, чтобы для metrics был задан `access_key` (иначе 403), и заголовок `Content-Type: application/json` (иначе 415): так другие веб-страницы не могут отправить конфигурацию через браузер. Тело запроса ограничено 8 МиБ. Пока идёт перезапуск или горячая перезагрузка, запрос сразу получает 409, а его тело не читается.
  - Каждая цель применяется отдельно. Если в цели из нескольких частей, например `main` или `all`, одна часть не применилась, уже применённые части в обратном порядке возвращаются к прежней конфигурации (исходящие получают обратно прежние объекты на прежних местах); цели, успешно применённые до неё, остаются, следующие цели не выполняются. Поля `rolledBack`, `rollbackOk` и `rollbackError` в `/core/restart/status` сообщают результат отката.
  - Откат возвращает конфигурацию; соединения, закрытые во время перезагрузки, не восстанавливаются. Три вещи вернуть нельзя: динамические правила trigger, которые сбрасывает перезагрузка брандмауэра, вместе с соединениями, закрытыми по новым правилам; экземпляры, сброшенные при изменении содержимого `dynamicRules`; и задачи подписок, перезапущенные целью `subscription` (они могли уже заменить исходящие подписок). Если откат сталкивается с ними, `rollbackOk` равно false, а `rollbackError` объясняет причину.
  - `outbounds` сначала создаёт изменённые исходящие, ставит их на место одним шагом и только потом закрывает старые: во время замены поиск исходящего по тегу не возвращает пустой результат, а неизменённые исходящие и их соединения не затрагиваются. Затрагиваются только исходящие из конфигурации (теги прежней применённой и новой конфигурации): исходящие, которые во время работы добавляют `api`, `tag` у metrics, обратный прокси, подписки или gRPC, не трогаются, пока новая конфигурация не назовёт их тег. Если исходящее по умолчанию заменено или удалено, по умолчанию становится первое вновь созданное исходящее; если новых нет — первое исходящее новой конфигурации. `inbounds` должен закрыть старый слушатель, прежде чем открыть новый, поэтому на время замены входящий ненадолго недоступен.
- `POST /core/restart`: проверить конфигурацию запуска и пересоздать экземпляр внутри процесса (сам процесс не завершается).
- `GET /core/restart/status`: состояние последней задачи перезапуска или горячей перезагрузки; задачу можно указать через `?id=`.

Одновременно может выполняться только одна задача перезапуска или горячей перезагрузки; при конфликте возвращается 409.

::: warning
`flowExport`, `accessHistory`, `ebpfTproxy`, `api`, `metrics`, `policy`, `stats` и т. п. не являются целями горячей перезагрузки; после их изменения нужен `/core/restart` или перезапуск процесса.
:::

### История доступа

Доступно начиная с v2026.11.24.

- `GET /access-history/status`: состояние компонента истории доступа (`disabled`, `unsupported` или рабочее состояние), счётчик отброшенных записей очереди, а также включён ли на этом узле `flowExport`.
- `POST /access-history/query`: запрос истории доступа, например `{"sourceIp":"192.0.2.8","limit":50}`. Начиная с v2026.11.25 также поддерживаются просмотр по времени или по группам (`view`), сортировка, множественный выбор и фильтрация по исходящему подключению и правилам (`filters`).

Подробнее см. [История доступа](/ru/config/accesshistory.md).

## Metrics gRPC (MetricsService)

Чтобы включить сервис, добавьте `MetricsService` (или `MetricsGrpcService`) в [`api.services`](/ru/config/api.md); имя gRPC-сервиса — `acore.app.metrics.MetricsService`. Аутентификация выполняется по metadata `x-access-key` (то же значение, что и `access_key`).

Поддерживаемые RPC:

- Соединения: `GetConnections` / `StreamConnections` / `CloseConnections`
- DNS: `GetDNSCacheStats` / `FlushDNSCache` / `GetDNSQueryTypes` / `QueryDNS`
- Узлы и наблюдение: `GetNodes` / `OverrideBalancer` / `GetObservatoryProbe` / `SetObservatoryProbe` / `TriggerObservatoryProbe`
- Правила и конфигурация: `GetRules` / `GetRoutingConfig` / `UpdateRoutingConfig` / `GetOutboundsConfig` / `UpdateOutboundsConfig` / `GetInboundsConfig` / `UpdateInboundsConfig` / `GetMainConfig` / `UpdateMainConfig` / `GetObservatoryConfig` / `UpdateObservatoryConfig` / `GetSubscriptionConfig` / `UpdateSubscriptionConfig`
- Настройки и запуск: `GetStartupInfo` / `GetSettings` / `UpdateSettings` / `GetUIState` / `UpdateUIState`
- Управление: `RestartCore` / `GetRestartStatus` / `HotReload`
- Журналы: `GetLogs` / `GetLogsConfig` / `SetLogsConfig` / `StreamLogs`

`ConnectionMetadata` содержит поля `local_ip` / `local_port` и `acore_src_ip` / `acore_src_port`, которые помогают найти реальное соединение на выходе.
