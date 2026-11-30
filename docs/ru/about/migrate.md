# Переход с Xray-core

На этой странице описано, что нужно изменить при замене вышестоящего [XTLS/Xray-core](https://github.com/XTLS/Xray-core) на Acore. Acore производен от Xray-core v25.12.8 (а точнее — от следующего за ним коммита upstream main `a54e1f2`, 2025-12-31; после v25.12.8 в upstream было ещё 19 коммитов). Внутренний номер совместимой версии, используемый в рукопожатии REALITY, по-прежнему 25.12.8 (начиная с v2026.11.29 `acore version` показывает дату выпуска, см. [ниже](#version-min-version-max)), поэтому большинство конфигураций Xray можно использовать без изменений. Внимания требуют исполняемый файл и пути, переменные среды, несколько неподдерживаемых записей, а также конфигурации в стиле Xray 26, созданные v2rayN / v2rayNG.

::: tip Сначала проверьте конфигурацию
Перед заменой проверьте существующую конфигурацию с помощью Acore:

```bash
acore run -test -c /usr/local/etc/acore/config.json
```

`-test` только разбирает и собирает конфигурацию, не запуская службу.
:::

## Исполняемый файл, команды и пути

| Что | Вышестоящий Xray-core | Acore |
| --- | --- | --- |
| Исполняемый файл | `xray` / `xray.exe` | `acore` / `acore.exe` |
| Пакет релиза | `Xray-<платформа>.zip` | `Acore-<платформа>.zip` и `.dgst` |
| Путь к исполняемому файлу | `/usr/local/bin/xray` | `/usr/local/bin/acore` |
| Конфигурация | `/usr/local/etc/xray/` | `/usr/local/etc/acore/` |
| geodata | `/usr/local/share/xray/` | `/usr/local/share/acore/` |
| Журналы | `/var/log/xray/` | `/var/log/acore/` |
| Служба systemd | `xray.service` | `acore.service` |

- **Официального скрипта установки в одну команду нет.** Скачайте `Acore-<платформа>.zip` и `.dgst` со страницы [Releases](https://github.com/ImAubrey/acore/releases), проверьте контрольную сумму и установите вручную; шаги и юнит systemd описаны на странице [Загрузка и установка](/ru/document/install.md). Образ, который собирает Docker-workflow репозитория (`.github/workflows/docker.yml`), называется `ghcr.io/imaubrey/acore`.
- **Названия подкоманд не изменились**, меняется только имя программы на `acore`: `acore run` (команда по умолчанию), `acore version`, `acore api`, `acore convert pb`, `acore tls`, `acore uuid`, `acore x25519`, `acore wg`, `acore mldsa65`, `acore mlkem768`, `acore vlessenc`. См. [Командные аргументы](/ru/document/command.md).
- **Пути поиска geodata** (не Windows) проверяются в таком порядке: `ACORE_LOCATION_ASSET` (по умолчанию — каталог исполняемого файла), `/usr/local/share/acore/`, `/usr/share/acore/`, `/opt/share/acore/`. Старые каталоги вроде `/usr/local/share/xray/` не просматриваются, поэтому скопируйте `geoip.dat` и `geosite.dat` в новый каталог. В Windows поиск выполняется только в `ACORE_LOCATION_ASSET` или в каталоге исполняемого файла.
- **Конфигурация по умолчанию**: если `-confdir` не указан, сначала проверяется, существует ли каталог, на который указывает `ACORE_LOCATION_CONFDIR`; если существует, конфигурация читается из него как из каталога конфигураций. Если файлов конфигурации всё ещё нет, Acore по очереди ищет в рабочем каталоге `config.json`, `config.jsonc`, `config.toml`, `config.yaml`, `config.yml`, затем `config.json` в `ACORE_LOCATION_CONFIG` (по умолчанию — каталог исполняемого файла); если ничего не найдено, конфигурация читается из стандартного ввода.

## Переименование переменных среды

Префикс всех переменных среды изменён с `xray` на `acore`. Допускаются и запись через точку, и запись заглавными буквами с подчёркиваниями (`acore.location.asset` равнозначно `ACORE_LOCATION_ASSET`). **Старые имена `xray.*` / `XRAY_*` не читаются**: непереименованные переменные молча перестают действовать.

| Имя в вышестоящем проекте | Имя в Acore |
| --- | --- |
| `XRAY_LOCATION_ASSET` | `ACORE_LOCATION_ASSET` |
| `XRAY_LOCATION_CONFIG` | `ACORE_LOCATION_CONFIG` |
| `XRAY_LOCATION_CONFDIR` | `ACORE_LOCATION_CONFDIR` |
| `XRAY_LOCATION_CERT` | `ACORE_LOCATION_CERT` |
| `XRAY_BUF_READV` | `ACORE_BUF_READV` |
| `XRAY_BUF_SPLICE` | `ACORE_BUF_SPLICE` |
| `XRAY_VMESS_PADDING` | `ACORE_VMESS_PADDING` |
| `XRAY_CONE_DISABLED` | `ACORE_CONE_DISABLED` |
| `XRAY_RAY_BUFFER_SIZE` | `ACORE_RAY_BUFFER_SIZE` |
| `XRAY_BROWSER_DIALER` | `ACORE_BROWSER_DIALER` |
| `XRAY_XUDP_SHOW` / `XRAY_XUDP_BASEKEY` | `ACORE_XUDP_SHOW` / `ACORE_XUDP_BASEKEY` |

Полный список (включая новые переменные Acore для AXPath, ограничений на подключение к цели REALITY и др.) приведён на странице [Переменные среды](/ru/config/features/env.md).

## Совместимость конфигурации

Имена полей совпадают с вышестоящим проектом, и большинство конфигураций менять не нужно. Обработки требуют следующие случаи.

### Записи, вызывающие ошибку

| Запись | Что делать |
| --- | --- |
| `"network": "h2"` / `"h3"` / `"http"` | Перейдите на XHTTP (stream-one, H2/H3), см. [XHTTP](/ru/config/transports/xhttp.md) |
| `"network": "quic"` | Перейдите на XHTTP (stream-one, H3) |
| `"security": "xtls"` (старый XTLS) | Используйте `"flow": "xtls-rprx-vision"` поверх TLS или REALITY |
| Верхнеуровневый `transport` (глобальная настройка транспорта) | Перенесите настройки в `streamSettings` каждого входящего и исходящего подключения |
| `noise` у Freedom (одиночный объект) | Замените массивом `noises` |
| `flow` у Trojan | Удалите |
| `serverNameToVerify` в TLS | Замените на `verifyPeerCertInNames` |

Транспорты `grpc`, `ws` и `httpupgrade` по-прежнему работают, но при запуске выводится предупреждение об их устаревании.

### Маршрутизация и балансировщики

- Поля правил `outboundTag` / `balancerTag` по-прежнему работают и внутри сводятся к единому `destination`. Если в одном правиле эти два поля (или любое из них и `destination`) имеют разные значения, возникает ошибка.
- **Исходящие подключения и балансировщики используют общее пространство тегов**: вышестоящий проект допускает одинаковые имена у исходящего подключения и балансировщика, а Acore при запуске сообщает об ошибке — переименуйте одно из них.
- Балансировщики могут ссылаться друг на друга, но без циклов: цикл приводит к ошибке запуска.
- Правило без какой-либо цели обязано задавать `ruleTag`.

Подробнее: [Маршрутизация](/ru/config/routing.md).

### observatory

В Acore есть только один [`observatory`](/ru/config/observatory.md), и его используют стратегии балансировки `leastPing` и `leastLoad`. Отдельного `burstObservatory` из вышестоящего проекта нет: **он молча игнорируется как неизвестное поле** (`ACORE_XRAY26_COMPAT` умеет объединять его автоматически, но не действует при загрузке файлов через `acore run -c`, см. [ниже](#совместимость-с-конфигурациями-xray-26)). Объедините настройки вручную:

| Поле в `burstObservatory` | Куда перенести в `observatory` |
| --- | --- |
| `subjectSelector` | Объединить с `subjectSelector` |
| `pingConfig.destination` | `probeURL` (или `testUrl`) |
| `pingConfig.interval` | `probeInterval` (или `interval`) |

Значения `observatory` по умолчанию: адрес проверки `https://connectivitycheck.gstatic.com/generate_204`, интервал `10s`, интервал повторной проверки после сбоя (`failedInterval`) `2s`, `failed` равно `1`. Для проверки по TCP задайте `"tcping": true`.

### Функции вышестоящего проекта, которых нет в Acore

- **Есть в вышестоящем проекте, удалены в Acore**: `sockopt.happyEyeballs` (используйте параллельное подключение `tcpConcurrent` / `tcpConcurrentTimeout` у [исходящего подключения](/ru/config/outbound.md)) и отдельный `burstObservatory` (см. выше).
- **Добавлены в вышестоящий проект после точки ответвления Acore (`a54e1f2`)**: `finalmask`, транспорты `masque` и `xdrive` и др. Поля `finalmask` в Acore нет: обфускация и параметры QUIC для Hysteria задаются в `hysteriaSettings`, маскировка и шифрование mKCP — в `header` / `seed` внутри `kcpSettings`, а фрагментацию TCP и UDP-шум обеспечивают `fragment` / `noises` исходящего подключения Freedom. Последние действуют только на соединения, которые пересылает само это исходящее подключение Freedom: когда другое исходящее подключение указывает на него через `sockopt.dialerProxy`, Acore подключается напрямую, и `fragment` / `noises` не применяются (см. [Freedom](/ru/config/outbounds/freedom.md)).

Загрузчик молча игнорирует неизвестные поля, поэтому записи вроде `finalmask`, `happyEyeballs`, `burstObservatory` **не вызывают ошибку, но и не действуют**; `"network": "masque"` / `"xdrive"` же приводят к ошибке «неизвестный транспорт». Конфигурации, созданные v2rayN / v2rayNG, исправьте вручную по этому разделу: описанное ниже преобразование совместимости не действует при загрузке файлов через `acore run -c` / `-confdir`.

### API и protobuf

- Префикс имён служб gRPC API изменён с `xray.` на `acore.`, например `acore.app.proxyman.command.HandlerService`, `acore.app.stats.command.StatsService`. Клиенты, сгенерированные по proto-файлам вышестоящего проекта, нужно перегенерировать по файлам `.proto` из каталога `go-main/` репозитория Acore.
- То же касается конфигураций в формате protobuf: их нужно заново сгенерировать командой `acore convert pb`; файлы `.pb`, созданные вышестоящим Xray-core, напрямую использовать нельзя.

### `version.min` / `version.max`

Поле [`version`](/ru/config/version.md) в конфигурации ограничивает версии ядра, на которых конфигурация может работать; версии сравниваются по числовым компонентам по очереди. Сравнение идёт с номером версии, который показывает `acore version`: релизы начиная с v2026.11.29 показывают версию-дату (например, `2026.11.29`), более ранние релизы Acore, а также программы, самостоятельно собранные из более старых исходников без этого изменения, — внутреннюю совместимую версию `25.12.8`. На релизах v2026.11.29 и новее значение `max`, записанное по номеру версии вышестоящего Xray-core (например, `"25.12.8"`), приведёт к отказу Acore запускаться: перед обновлением удалите его или замените версией в формате даты. Значение `min`, записанное по номеру версии вышестоящего проекта, всегда выполняется, и его можно удалить.

## Совместимость с конфигурациями Xray 26

v2rayN и v2rayNG создают конфигурации для Xray-core 26.x. Если задать переменную среды `ACORE_XRAY26_COMPAT=1` (или `true`), загрузчик JSON в Acore перед декодированием выполняет преобразование: то, что можно выразить, заменяется записью Acore; для отброшенных или объединённых элементов выводится предупреждение; то, что выразить нельзя, сразу приводит к ошибке. Преобразование затрагивает только `streamSettings` исходящих подключений в `outbounds`, а также верхнеуровневые `burstObservatory` / `observatory`; входящие подключения не преобразуются. Без этой переменной конфигурация загружается как есть. Конфигурации YAML / TOML / protobuf не преобразуются.

::: warning Не действует при загрузке файлов из командной строки
В текущем коде преобразование выполняется только на входах, где JSON передаётся в `core.LoadConfig("json", …)` потоком байтов: во встраивающих программах, вызывающих `core.StartInstance("json", …)` как библиотеку Go, в мобильной привязке `go-main/mobile` (начиная с v2026.11.21-mux.1) и на шаге сборки исходящих подключений после обновления подписок во время работы. `acore run -c <файл>`, `-c stdin:` и `-confdir` проходят через процесс слияния файлов `infra/conf/serial` и **не преобразуются**; то же относится к `-test`, `-dump` и перезагрузке, вызванной через Metrics. Возможно, это дефект кода; о нём сообщено отдельно. Полный список входов см. на странице [Переменные среды](/ru/config/features/env.md#совместимость-с-xray-26). При запуске таких конфигураций из командной строки исправьте их вручную по таблице ниже.
:::

| Запись Xray 26 | Результат преобразования |
| --- | --- |
| `sockopt.happyEyeballs` | Удаляется, с предупреждением |
| `"network": "masque"` / `"xdrive"` | Ошибка |
| `finalmask.quicParams` (только для транспорта `hysteria`) | Записывается в `hysteriaSettings`: `congestion`, `brutalUp` → `up`, `brutalDown` → `down`, `udpHop.ports` / `udpHop.interval` → `udphop.port` / `udphop.interval`; окно приёма, тайм-аут простоя и другие одноимённые поля копируются как есть; прочие ключи игнорируются с предупреждением; при использовании с другими транспортами — ошибка |
| `salamander` в `finalmask.udp` (только `hysteria`) | `hysteriaSettings.obfs = "salamander"` и `obfsPassword` |
| `mkcp-legacy` в `finalmask.udp` (только `kcp`) | `kcpSettings.header` (`wechat` заменяется на `wechat-video`, `value` становится `domain`) или `kcpSettings.seed` |
| `noise` в `finalmask.udp` | `noises` у Freedom |
| `fragment` в `finalmask.tcp` | `fragment` у Freedom (`packets`, `length`, `maxSplit`, `delay` → `interval`) |
| Другие типы `finalmask` | Ошибка |
| `quicParams`, `salamander`, `mkcp-legacy`, когда транспорт записан псевдонимом (`hysteria2`, `hy2`, `mkcp`) | Ошибка: адаптер сравнивает исходный текст `network` и распознаёт только `hysteria` и `kcp` |
| `burstObservatory` | Объединяется с `observatory` (см. выше), с предупреждением |
| `observatory.enableConcurrency` | Удаляется |

В Acore `fragment` и `noise` относятся к исходящему подключению Freedom, поэтому адаптер добавляет исходящее подключение Freedom (тег `acore-fragment`, при различающихся настройках — по очереди `acore-fragment-2` и т. д.) и направляет на него `sockopt.dialerProxy` исходного исходящего подключения. Если у исходного подключения `dialerProxy` уже задан, этот шаг пропускается с предупреждением.

**В текущем коде после такого преобразования фрагментация и шум не действуют**: когда `dialerProxy` указывает на исходящее подключение Freedom, Acore берёт у него только `sockopt`, `sendThrough`, `targetStrategy`, `domainStrategy` и `redirect`, после чего подключается напрямую, не выполняя процесс пересылки Freedom, поэтому `fragment` / `noises` не применяются (`prepareFreedomDialerProxy` в `transport/internet/dialer.go`). Преобразованная конфигурация загружается и подключается как обычно, только без фрагментации и шума.

Реализация — в файлах репозитория `go-main/main/json/xray26.go` и `go-main/infra/conf/xray26/adapt.go`.
