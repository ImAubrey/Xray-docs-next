# Подписка (Subscription)

Подписки загружают исходящие подключения (узлы) или файлы баз данных из внешних источников и объединяют их при загрузке конфигурации либо периодически обновляют во время работы.

Сейчас есть три типа подписок:

- `full`: зарезервированный интерфейс, пока не реализован (записывается warning, подписка игнорируется)
- `outbound`: загружает и объединяет `outbounds`
- `database`: скачивает и записывает файлы баз данных в каталог ресурсов (по умолчанию `geoip.dat` / `geosite.dat` / `ja4.db`; можно указать и собственное имя файла)

## SubscriptionObject

```jsonc
{
  "subscription": {
    "subscription-inbound": "sub-in",
    "outbound": [
      {
        "name": "mySub",
        "url": "https://example.com/sub",
        "format": "auto",
        "tagPrefix": "sub-",
        "insert": "tail",
        "interval": "30m",
        "observatory": {
          "enabled": true,
          "testUrl": "https://connectivitycheck.gstatic.com/generate_204"
        },
        "enabled": true
      }
    ],
    "database": [
      {
        "type": "geoip",
        "url": "https://example.com/geoip.dat",
        "interval": "24h",
        "enabled": true
      },
      {
        "type": "geosite",
        "url": "https://example.com/geosite.dat",
        "file": "adguard-geosite.dat",
        "cron": "0 3 * * *",
        "enabled": true
      },
      {
        "type": "ja4",
        "url": "https://example.com/ja4.db",
        "interval": "24h",
        "enabled": true
      }
    ]
  }
}
```

::: tip
`subscription.outbound` / `subscription.full` / `subscription.database` можно записывать как одним объектом, так и массивом.

При объединении нескольких файлов конфигурации `subscription` не заменяется целиком: `subscription-inbound` берётся из более позднего файла, а три массива последовательно объединяются.
:::

> `subscription-inbound`: string

(Необязательно) «Виртуальный inboundTag» для трафика загрузки и обновления подписок. Если задан:

- подписки загружаются во время работы, HTTP-запросы выполняются через внутренний модуль маршрутизации Acore, и правила маршрутизации могут сопоставлять этот трафик по `inboundTag` и выбирать исходящее подключение (например, направить загрузку подписок через прокси);
- все включённые подписки `outbound` и `database` переходят в режим работы во время выполнения (см. ниже).

Если не задан, HTTP-загрузка выполняется напрямую через системную сеть, минуя модуль маршрутизации Acore.

В обоих случаях тайм-аут HTTP-запроса — 30 секунд, а ответ с кодом состояния вне диапазона 2xx считается неудачей.

## OutboundSubscriptionObject

`subscription.outbound` разбирает содержимое подписки в набор `outbounds` и объединяет их с текущей конфигурацией.

> `name`: string

Имя подписки; используется для генерации тегов по умолчанию, пометки управляемых исходящих подключений и в журналах. Если пусто, используется `subscription`.

> `url`: string

Источник подписки:

- `http://` / `https://`
- путь к локальному файлу (абсолютный или относительный), также можно записать как `file://<путь>`
- адрес в кодировке Base64, см. [Base64 URL](#base64-url)
- `stdin:` не допускается

Для относительного пути используется первый существующий файл в следующих каталогах (если файла нет ни в одном, используется первый каталог):

- `dir` из `acore run -confdir <dir>`
- каталог файла конфигурации (при нескольких файлах конфигурации все они должны находиться в одном каталоге)
- рабочий каталог при запуске

> `format`: string

Формат содержимого подписки:

- `auto` (по умолчанию): определяется по расширению `url` (для `.yaml/.yml` сначала выполняется разбор как YAML); если YAML не разобран, а также во всех остальных случаях содержимое разбирается как JSON; если и это не удалось — как стандартная share-подписка
- `json` / `jsonc`: JSON / JSONC
- `yaml` / `yml`: YAML (сначала конвертируется в JSON, затем разбирается)
- `share` / `sharelink` / `sharelinks` / `base64` / `b64` / `acore`: стандартная share-подписка (см. ниже)

Нераспознанное значение приводит к ошибке. Старое значение `xray` больше не принимается — используйте `share` (или `acore`).

::: warning
Подписки пока не поддерживают TOML. Даже при расширении `.toml` `format=auto` не сможет корректно разобрать содержимое.
:::

> `tagPrefix`: string

Общий префикс, добавляемый к `tag` исходящих подключений, созданных из подписки (рекомендуется, чтобы избежать конфликтов с локальными outbounds).

> `insert`: "head" | "tail"

Позиция слияния при загрузке конфигурации:

- `tail` (по умолчанию, также принимается `append`): добавить в конец текущих `outbounds`
- `head` (также принимается `prepend`): вставить перед текущими `outbounds`

Другие значения приводят к ошибке. В режиме работы во время выполнения исходящие подключения регистрируются напрямую в работающем экземпляре, и `insert` на выбор маршрута не влияет.

> `enabled`: true | false

Включена ли подписка. По умолчанию `true`.

> `observatory`: true | false | object

(Необязательно) Включить для этой подписки интеграцию с observatory.

- Если включено: после каждого успешного обновления подписки теги созданных узлов добавляются в цели наблюдения observatory (аналогично динамическому добавлению в `subjectSelector`), и сразу запускается цикл проверок
- `true` равносильно `{ "enabled": true }`; также принимаются строки `"true"` / `"false"` и т. п.
- Объектная форма:
  - `enabled`: true | false (если в объекте опущено — `true`)
  - `testUrl`: string (необязательно; отдельный адрес проверки для узлов этой подписки)
  - `testURL` / `probeURL`: совместимые псевдонимы `testUrl`
- Если `testUrl` на уровне подписки не задан, используется верхнеуровневый `observatory.testUrl` (если не задан и он — встроенное значение по умолчанию observatory)

::: tip
Если в конфигурации нет верхнеуровневого `observatory`, Acore автоматически создаёт его со значениями по умолчанию и записывает warning, поэтому узлы подписки действительно проверяются. Подробнее см. [Мониторинг подключений](/ru/config/observatory.md).
:::

> `interval`: string

(Необязательно) Интервал периодического обновления во время работы в формате длительности Go (например, `"10m"` / `"1h"`). Взаимоисключающе с `cron` / `crontab`: если задать оба, будет ошибка.

> `cron`: string

(Необязательно) Расписание периодического обновления во время работы (выражение crontab из 5 стандартных полей: `мин час день месяц день-недели`, например `"0 3 * * *"`). Также поддерживаются дескрипторы `@daily` / `@weekly` / `@every 1h` и т. п.

Псевдоним: `crontab`.

### Режим загрузки и режим работы во время выполнения

Если выполняется любое из следующих условий, подписка работает в **режиме во время выполнения (runtime)**, иначе — в **режиме загрузки**:

- задан `subscription.subscription-inbound`
- задан `interval` или `cron` / `crontab`
- включён `observatory` (только для подписок `outbound`)

Режим загрузки: подписка загружается и объединяется при загрузке конфигурации; ошибка загрузки или разбора приводит к ошибке запуска. В объединённой конфигурации эти элементы подписки больше не сохраняются.

Режим во время выполнения:

- Сразу после запуска ядра выполняется одно обновление, затем обновления идут по `interval` / `cron`.
- Если первое обновление не удалось и расписания нет, попытка повторяется каждую минуту до успеха; если расписание есть, ожидается следующий запуск по расписанию.
- После успешного обновления управляемые этой подпиской исходящие подключения добавляются, удаляются и заменяются по tag: старые подключения, отсутствующие в новом результате, удаляются; при конфликте тега с подключением, которым эта подписка не управляет, узел пропускается с warning.
- Полученные исходящие подключения записываются обратно в файл конфигурации запуска (первый файл JSON / JSONC / YAML, содержащий `outbounds`) с пометкой `managed`, поэтому при следующем запуске они доступны сразу.
- Неудачное обновление только записывает warning и не влияет на работающий экземпляр.

## DatabaseSubscriptionObject

`subscription.database` скачивает и записывает файлы баз данных в каталог ресурсов:

- `geoip.dat` (используется правилами `geoip:`)
- `geosite.dat` (используется правилами `geosite:`)
- `ja4.db` (используется правилами `routing.rules.attrs.ja4`)

> `type`: "geoip" | "geosite" | "ja4"

Тип базы, **обязательный**:

- `geoip`: по умолчанию записывается в `geoip.dat`
- `geosite`: по умолчанию записывается в `geosite.dat`
- `ja4`: по умолчанию записывается в `ja4.db`

> `file`: string

(Необязательно) Имя файла, под которым сохраняется скачанная база. Если пусто, используется имя по умолчанию для `type`; указав его, можно держать сторонние базы рядом с базами по умолчанию.

Например, базу `geosite` можно записать в `adguard-geosite.dat`, а затем ссылаться на неё в правилах маршрутизации как `ext:adguard-geosite.dat:ADGUARD-BLOCK`.

`file` может быть только именем файла непосредственно в каталоге ресурсов: оно не может содержать `/`, `\`, `:` и не может быть абсолютным путём, `.` или `..` — чтобы подписка на базу не могла записать файл за пределы каталога ресурсов.

> `sourceType`: "auto" | "db"

(Необязательно, действует только при `type=ja4`) Тип содержимого источника подписки. Можно также использовать поле-псевдоним `format`; приоритет: `sourceType` > `format`.

- `auto` (по умолчанию), `db`: содержимое должно быть скомпилированной двоичной базой JA4; после успешной проверки оно записывается как есть;
- `json`: больше не поддерживается и приводит к ошибке. Acore больше не компилирует JSON / текст в `ja4.db` при обработке подписки — предоставьте заранее скомпилированный двоичный файл.

> `url`: string

Источник подписки. Поддерживаются `http://` / `https://` / путь к локальному файлу / адрес в кодировке Base64; относительные пути разрешаются так же, как в `subscription.outbound.url`. `stdin:` не допускается.

> `enabled`: true | false

Включена ли подписка. По умолчанию `true`.

> `interval`: string

(Необязательно) Интервал периодического обновления во время работы (например, `"24h"`). Взаимоисключающе с `cron` / `crontab`.

> `cron`: string

(Необязательно) Расписание периодического обновления во время работы. Псевдоним: `crontab`.

Куда записывается файл:

- После успешной загрузки файл записывается в каталог ресурсов под именем из `file`; если `file` не задан, используется имя по умолчанию для `type`. Каталог ресурсов определяется переменной окружения `ACORE_LOCATION_ASSET` (`acore.location.asset`), подробнее см. [Переменные среды](/ru/config/features/env.md).
- Запись атомарна: сначала создаётся временный файл `<имя файла>.tmp`, затем он переименовывается (`rename`) поверх старого, чтобы не оставалось недописанных файлов.

### Процесс подписки на базу JA4

<a id="ja4-subscription-compile-flow"></a>

Если `subscription.database[].type` равен `ja4`:

1. **Момент выполнения**: если условий режима во время выполнения (`subscription-inbound` / `interval` / `cron`) нет, база загружается и записывается при загрузке конфигурации (`infra/conf/subscription.go`); иначе модуль подписок во время выполнения выполняет первое обновление и последующие обновления по расписанию (`core/subscription_runtime.go`).
2. **Загрузка содержимого**: поддерживаются `http://` / `https://` / путь к локальному файлу, `stdin:` не допускается.
3. **Проверка**: вызывается `ja4db.PrepareForSubscription(body, sourceType)` (`common/ja4db/db.go`), который принимает только скомпилированную двоичную базу JA4 и проверяет, что индекс тега `all` в ней читается. Если содержимое не в двоичном формате, в режиме загрузки запуск завершается ошибкой, а в режиме во время выполнения неудачным считается текущее обновление.
4. **Запись**: файл `ja4.db` (или имя из `file`) в каталоге ресурсов атомарно заменяется.
5. **Использование в маршрутизации**: в `routing.rules.attrs.ja4` можно указать сам отпечаток JA4 (точное совпадение) или тег (в `ja4.db` ищется набор отпечатков этого тега и строится хеш-индекс для сопоставления), см. [Маршрутизация](/ru/config/routing.md) (`app/router/condition.go`, `app/router/ja4_db_matcher.go`).

::: warning
После перезаписи файла базы уже построенные правила маршрутизации автоматически не пересоздаются; новые данные начнут использоваться только после перезапуска ядра или перезагрузки маршрутизации через `/core/hotreload` в Metrics.
:::

## Форматы содержимого

### JSON / JSONC

Поддерживаются две структуры:

1. Непосредственно список outbounds:

```jsonc
[
  { "protocol": "freedom", "tag": "direct" },
  { "protocol": "blackhole", "tag": "block" }
]
```

2. Объект-обёртка (читается только `outbounds`):

```jsonc
{
  "outbounds": [{ "protocol": "freedom", "tag": "direct" }]
}
```

::: details Пример ответа в JSON (со streamSettings)
```jsonc
[
  {
    "tag": "sub-vless-ws-tls",
    "protocol": "vless",
    "settings": {
      "address": "vless.example.com",
      "port": 443,
      "id": "d4b9ad8a-1c7f-4b9c-b1f7-7b12e3e2c0a1",
      "encryption": "none"
    },
    "streamSettings": {
      "network": "ws",
      "security": "tls",
      "tlsSettings": { "serverName": "vless.example.com" },
      "wsSettings": { "host": "cdn.example.com", "path": "/acorews" }
    }
  },
  {
    "tag": "sub-trojan-grpc-tls",
    "protocol": "trojan",
    "settings": {
      "address": "trojan.example.com",
      "port": 443,
      "password": "password123"
    },
    "streamSettings": {
      "network": "grpc",
      "security": "tls",
      "tlsSettings": { "serverName": "trojan.example.com" },
      "grpcSettings": { "serviceName": "grpc_service" }
    }
  }
]
```
:::

### YAML

YAML сначала конвертируется в JSON и затем разбирается по правилам JSON, поэтому имена полей должны совпадать с JSON (например, `streamSettings`, `tlsSettings`). Как и в JSON, это может быть список или объект с обёрткой `outbounds:`. Рекомендуется использовать обёртку `outbounds:`: так структура совпадает с глобальной конфигурацией в YAML, а YAML в кодировке Base64 распознаётся только при наличии обёртки `outbounds:`.

```yaml
outbounds:
  - protocol: freedom
    tag: direct
  - protocol: blackhole
    tag: block
```

::: details Пример ответа в YAML (со streamSettings)
```yaml
outbounds:
  - tag: sub-vless-ws-tls
    protocol: vless
    settings:
      address: vless.example.com
      port: 443
      id: "d4b9ad8a-1c7f-4b9c-b1f7-7b12e3e2c0a1"
      encryption: none
    streamSettings:
      network: ws
      security: tls
      tlsSettings:
        serverName: vless.example.com
      wsSettings:
        host: cdn.example.com
        path: /acorews
  - tag: sub-trojan-grpc-tls
    protocol: trojan
    settings:
      address: trojan.example.com
      port: 443
      password: "password123"
    streamSettings:
      network: grpc
      security: tls
      tlsSettings:
        serverName: trojan.example.com
      grpcSettings:
        serviceName: grpc_service
```
:::

## Стандартные Share-подписки (Base64)

Распространённые сервисы подписок отдают текст в кодировке Base64; после декодирования это несколько строк share-ссылок, например (значения нерабочие, только для демонстрации формата):

```text
vless://d4b9ad8a-1c7f-4b9c-b1f7-7b12e3e2c0a1@vless.example.com:443?encryption=none&security=tls&sni=vless.example.com&type=ws&host=cdn.example.com&path=%2Facorews#VLESS%20WS%20TLS
vmess://eyJwcyI6IlZNZXNzIFdTIFRMUyIsImFkZCI6InZtZXNzLmV4YW1wbGUuY29tIiwicG9ydCI6IjQ0MyIsImlkIjoiYTM0ODJlODgtNjg2YS00YTU4LTgxMjYtOTljOWRmNjRiN2JmIiwic2N5IjoiYXV0byIsIm5ldCI6IndzIiwiaG9zdCI6ImNkbi5leGFtcGxlLmNvbSIsInBhdGgiOiIvdm1lc3N3cyIsInRscyI6InRscyIsInNuaSI6InZtZXNzLmV4YW1wbGUuY29tIiwiYWxwbiI6ImgyLGh0dHAvMS4xIiwiZnAiOiJjaHJvbWUifQ==
trojan://password123@trojan.example.com:443?security=tls&sni=trojan.example.com&type=grpc&serviceName=grpc_service#Trojan%20gRPC%20TLS
ss://YWVzLTEyOC1nY206cGFzc3cwcmQ@ss.example.com:8388#SS%20AES-128-GCM
```

::: details Пример тела ответа в Base64 (тело HTTP-ответа)
```text
dmxlc3M6Ly9kNGI5YWQ4YS0xYzdmLTRiOWMtYjFmNy03YjEyZTNlMmMwYTFAdmxlc3MuZXhhbXBsZS5jb206NDQzP2VuY3J5cHRpb249bm9uZSZzZWN1cml0eT10bHMmc25pPXZsZXNzLmV4YW1wbGUuY29tJnR5cGU9d3MmaG9zdD1jZG4uZXhhbXBsZS5jb20mcGF0aD0lMkZhY29yZXdzI1ZMRVNTJTIwV1MlMjBUTFMKdm1lc3M6Ly9leUp3Y3lJNklsWk5aWE56SUZkVElGUk1VeUlzSW1Ga1pDSTZJblp0WlhOekxtVjRZVzF3YkdVdVkyOXRJaXdpY0c5eWRDSTZJalEwTXlJc0ltbGtJam9pWVRNME9ESmxPRGd0TmpnMllTMDBZVFU0TFRneE1qWXRPVGxqT1dSbU5qUmlOMkptSWl3aWMyTjVJam9pWVhWMGJ5SXNJbTVsZENJNkluZHpJaXdpYUc5emRDSTZJbU5rYmk1bGVHRnRjR3hsTG1OdmJTSXNJbkJoZEdnaU9pSXZkbTFsYzNOM2N5SXNJblJzY3lJNkluUnNjeUlzSW5OdWFTSTZJblp0WlhOekxtVjRZVzF3YkdVdVkyOXRJaXdpWVd4d2JpSTZJbWd5TEdoMGRIQXZNUzR4SWl3aVpuQWlPaUpqYUhKdmJXVWlmUT09CnRyb2phbjovL3Bhc3N3b3JkMTIzQHRyb2phbi5leGFtcGxlLmNvbTo0NDM/c2VjdXJpdHk9dGxzJnNuaT10cm9qYW4uZXhhbXBsZS5jb20mdHlwZT1ncnBjJnNlcnZpY2VOYW1lPWdycGNfc2VydmljZSNUcm9qYW4lMjBnUlBDJTIwVExTCnNzOi8vWVdWekxURXlPQzFuWTIwNmNHRnpjM2N3Y21RQHNzLmV4YW1wbGUuY29tOjgzODgjU1MlMjBBRVMtMTI4LUdDTQ==
```
:::

Acore автоматически:

- пробует декодировать содержимое подписки как Base64 (поддерживаются и Base64(JSON/YAML), и Base64(share links), стандартная и URL-безопасная кодировка, с дополнением и без него)
- разбирает распознанные share-ссылки и преобразует их в `outbounds` для объединения

Поддерживаемые схемы share-ссылок:

- `vless://`
- `vmess://` (распространённый формат base64(json))
- `trojan://`
- `ss://` (параметр `plugin` пока не обрабатывается)
- `hysteria2://` / `hy2://` (преобразуются в исходящее подключение `hysteria` с обязательным TLS)

Параметры ссылки `security` (`tls` / `reality`), `sni`, `alpn`, `fp`, а также `pbk`, `sid`, `spx` для REALITY преобразуются в соответствующие настройки; из транспортных параметров разбираются только `host` / `path` / `serviceName` для `ws`, `httpupgrade` и `grpc`, для остальных значений `type` задаётся только `network`.

::: warning
Нераспознанные строки пропускаются с warning; если во всей подписке нет ни одной распознанной share-ссылки, возникает ошибка (в режиме загрузки запуск завершается неудачей).
:::

## Base64 URL

Если сам `url` закодирован в Base64, используйте одну из записей:

- `base64:<BASE64>`
- `b64:<BASE64>`
- `base64://<BASE64>`
- `b64://<BASE64>`

Пример: `b64:aHR0cHM6Ly9leGFtcGxlLmNvbS9zdWI` равносильно `https://example.com/sub`.

Программа сначала декодирует строку в реальный URL/путь, а затем загружает содержимое.

## Правила слияния и тегов

- Если у полученного из подписки outbound пустой `tag`, автоматически создаётся `"<name>-<index>"` (если `name` пусто, используется `subscription`).
- Если задан `tagPrefix`, он добавляется в начало итогового тега.
- Каждый outbound, созданный из подписки, получает пометку управления `"managed": { "subscription": "<name>" }`. При чтении принимаются и старые записи `"managed": "<name>"` и `"subscription": "<name>"`.
- При слиянии сначала удаляются outbounds, уже управляемые той же (одноимённой) подпиской, а затем вставляется новый результат — так удаления, добавления и обновления в подписке вступают в силу.
- Если тег из нового результата совпадает с тегом неуправляемого (локального) outbound или outbound другой подписки, прежний outbound сохраняется, а этот элемент подписки пропускается.

### Локальная перезапись управляемых исходящих подключений (`managed.rewrite`)

Если нужно надолго изменить часть полей узла подписки (например, добавить `mux` или изменить `sockopt`), укажите `managed.rewrite` у этого управляемого исходящего подключения в файле конфигурации:

```jsonc
{
  "tag": "sub-hk-01",
  "protocol": "vless",
  "managed": {
    "subscription": "mySub",
    "rewrite": {
      "mux": { "enabled": true, "concurrency": 8 }
    }
  }
}
```

При каждом обновлении той же подписки, если в результате есть узел с тем же tag, `rewrite` глубоко объединяется с новым узлом (объекты сливаются по уровням, остальные значения заменяются, `null` игнорируется, `tag` перезаписать нельзя); сама перезапись сохраняется вместе с записанным обратно исходящим подключением.

::: tip
Всегда используйте `tagPrefix`, чтобы избежать конфликтов тегов между подпиской и локальной конфигурацией.
:::

## Поведение -dump

`acore run -dump` выполняет загрузку и объединение подписок:

- подписки в режиме загрузки уже развёрнуты в outbounds, и соответствующие элементы подписки в вывод не попадают; если элементов подписки не осталось и `subscription-inbound` не задан, весь блок `subscription {}` опускается.
- элементы подписок в режиме во время выполнения сохраняются в `subscription {}`, а outbounds, обновляемые во время работы, в вывод не попадают.

## Редактирование Subscription через Metrics API

Блок `subscription` можно читать и записывать напрямую через интерфейсы конфигурации metrics:

- `GET /config/subscription`: прочитать текущий `subscription` и путь к исходному файлу (файл можно указать через `?path=`)
- `POST /config/subscription`: записать или удалить `subscription`

Пример (запись):

```json
{
  "path": "/usr/local/etc/acore/config.json",
  "subscription": {
    "subscription-inbound": "sub-in",
    "outbound": [
      {
        "name": "my-sub",
        "url": "https://example.com/sub",
        "enabled": true
      }
    ]
  }
}
```

Пример (удаление всего блока `subscription`):

```json
{
  "subscription": null
}
```

::: tip
Этот интерфейс только изменяет файл конфигурации; после изменения выполните `/core/hotreload` (цель `subscription`) или `/core/restart`, чтобы работающее ядро прочитало новую конфигурацию.
:::
