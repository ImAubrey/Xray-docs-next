# Об Acore

## Что такое Acore

Acore — сетевое прокси-ядро: оно принимает соединения через входящие подключения, обрабатывает их по правилам маршрутизации и политикам межсетевого экрана и пересылает через исходящие подключения. Это один исполняемый файл `acore`; конфигурацию можно писать на JSON/JSONC, YAML, TOML (а также в protobuf).

- Репозиторий: <https://github.com/ImAubrey/acore>
- Релизы: <https://github.com/ImAubrey/acore/releases> (краткое содержание — на странице [Выпуски](/ru/about/news.md))
- Сообщения о проблемах: <https://github.com/ImAubrey/acore/issues>
- Участие в разработке: см. [Участие и обратная связь](/ru/about/sponsor.md)

## Связь с вышестоящим Xray-core

- **Базовая версия**: Acore производен от [XTLS/Xray-core](https://github.com/XTLS/Xray-core) v25.12.8, а точнее — от следующего за ним коммита upstream main `a54e1f2` (2025-12-31; после v25.12.8 в upstream было ещё 19 коммитов). Номер совместимой версии в коде по-прежнему 25.12.8 (`Version_x/y/z` в `go-main/core/core.go`; эти три байта передаются в рукопожатии REALITY). Построчные отличия от этой базы — в файле репозитория [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md).
- **Лицензия**: файлы, производные от Xray-core, сохраняют исходные условия MPL-2.0; собственные изменения Acore, если в файле не указано иное, также публикуются под MPL-2.0. Лицензии зависимостей перечислены в файле репозитория `docs/THIRD_PARTY_LICENSES.md`.
- **Не официальный проект XTLS**: о проблемах Acore сообщайте в [Issues репозитория ImAubrey/acore](https://github.com/ImAubrey/acore/issues), а не в вышестоящий проект.
- **Совместимость**: VLESS, VMess, Trojan, Shadowsocks, а также REALITY, XTLS Vision, XHTTP, WebSocket, gRPC и другие стандартные транспорты совместимы с вышестоящим Xray-core на уровне сетевого протокола, поэтому Acore может работать в паре с вышестоящим Xray-core и основанными на нём клиентами (v2rayN, v2rayNG и др.). Собственные функции Acore, такие как AXPath, требуют Acore на обеих сторонах.
- **Номер версии**: версии Acore нумеруются по дате выпуска в виде `2026.11.29`; тег релиза — `v2026.11.29`, название релиза — «Acore v2026.11.29». Начиная с v2026.11.29 команда `acore version` тоже выводит версию-дату; более ранние релизы, а также программы, самостоятельно собранные из более старых исходников без этого изменения, выводят совместимую версию `25.12.8`. Именно версия, которую показывает `acore version`, сравнивается с [`version.min` / `version.max`](/ru/config/version.md) в конфигурации. Не описывайте Acore номерами версий Xray.
- **Документация на этом сайте**: сайт создан на основе документации Xray сообщества Project X (CC-BY-SA 4.0) и исправлен в соответствии с кодом Acore.

Конкретные шаги перехода с вышестоящего проекта описаны на странице [Переход с Xray-core](/ru/about/migrate.md).

## Основные отличия

Ниже перечислены основные изменения по сравнению с вышестоящим Xray-core. Полное описание полей — на страницах конфигурации, а также в файлах репозитория [CONFIG_JSON.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/CONFIG_JSON.md) и [UPSTREAM_DIFF.md](https://github.com/ImAubrey/acore/blob/main/docs/reference/UPSTREAM_DIFF.md).

### Маршрутизация

Подробнее: [Маршрутизация](/ru/config/routing.md), [Балансировщик нагрузки](/ru/config/balancer.md).

- **Единое поле `destination`**: правило указывает на исходящее подключение или балансировщик одним полем `destination` — строкой или объектом `{ "tag": ..., "vlessRoute": ... }`. Поля `outboundTag` / `balancerTag` из вышестоящего проекта по-прежнему работают и внутри сводятся к `destination`; если любые два из трёх полей заданы одновременно с разными значениями, конфигурация отклоняется с ошибкой.
- **Цепочки правил**: когда правило срабатывает, его `ruleTag` записывается на этот трафик; правило без цели только ставит метку, после чего сопоставление продолжается со следующих правил. `requireRuleTag` сопоставляет только трафик с указанной меткой (`!tag` означает исключение); если `ruleTag` начинается с `+`, сработавший трафик помечается, и все последующие правила без `requireRuleTag` его пропускают. Правило без цели обязано задавать `ruleTag`.
- **Быстрые цели `vlessRoute`**: помимо записи списком портов, можно использовать массив, например `["53:direct", "443,1000-2000:proxy"]`: исходящее подключение выбирается напрямую по значению 7-го и 8-го байтов VLESS UUID, а при отсутствии совпадения сопоставление продолжается по цепочке правил. Такую запись нельзя сочетать с `destination` / `outboundTag` / `balancerTag`.
- **Общее пространство имён**: исходящие подключения и балансировщики используют одно пространство тегов; совпадение имён вызывает ошибку при запуске.
- **Вложенные балансировщики**: `selector` и `fallbackTag` балансировщика могут ссылаться на другие балансировщики; при запуске проверяется отсутствие циклов.
- **`dialerProxy` может указывать на балансировщик**: сначала выбирается конкретное исходящее подключение, затем через него выполняется пересылка.
- **Обратное сопоставление**: `geosite:!cn` означает «не относится к этой категории»; элементы списка `ip`, начинающиеся с `!`, сопоставляются обратно.
- **`domainRecover`**: для целей, заданных только IP-адресом, по порядку восстанавливает доменное имя (`srcip-resolver`, `sniffer`, `fallback-resolver`).

### Межсетевой экран

Верхнеуровневый модуль [`firewall`](/ru/config/firewall.md) независим от маршрутизации и выполняется после того, как маршрутизация выбрала исходящее подключение. Он использует синтаксис сопоставления правил маршрутизации; доступны действия `mark`, `allow`, `block`, `limit`, `speed`, `trigger`. Поддерживаются ограничение числа соединений, ограничение скорости, временная блокировка или ограничение скорости при превышении порога по числу соединений или полосе пропускания, а также блокировка по признакам трафика (`flow:*`).

### Сниффинг

- Верхнеуровневый [`sniffer`](/ru/config/sniffing.md) в пределах всего экземпляра выбирает, какие распознаватели протоколов включены (`protocols` / `excludeProtocols`) и какие дополнительные атрибуты вычисляются (например, `ja4`); результаты распознавания общие для маршрутизации и межсетевого экрана.

### Входящие подключения

Подробнее: [Входящие подключения](/ru/config/inbound.md).

- **Несколько адресов прослушивания**: `listen` можно задать массивом, чтобы одно входящее подключение слушало несколько адресов; можно также указать имя сетевого интерфейса — адреса этого интерфейса читаются при создании входящего подключения. Доступно начиная с v2026.11.25.
- **`is-dns-inbound`**: клиентские UDP-потоки выделенного DNS-входящего подключения не попадают в отслеживание соединений и не отображаются в списке соединений, истории доступа и flowExport. Доступно начиная с v2026.11.29.
- **`udpIdleTimeout`**: во входящем подключении можно задать тайм-аут простоя его клиентских UDP-сеансов; у исходящего подключения DNS есть собственный тайм-аут (по умолчанию 5 секунд), и сеанс завершается по тому из них, который наступит раньше (добавлено после v2026.11.29).
- **VLESS `plainVision`**: входящее подключение VLESS, получающее трафик по доверенному внутреннему каналу, может принимать XTLS Vision на открытых соединениях RAW. Это нужно конечному сервису, которому ретранслятор передаёт трафик после завершения VLESS Encryption с помощью [прозрачной прослойки](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md) (добавлено после v2026.11.29).
- **[Входящее подключение TUN](/ru/config/inbounds/tun.md)**: перенесено из `proxy/tun`, добавленного в upstream Xray-core уже после ответвления Acore (коммит upstream `0f127f9`); в Linux, macOS, Android и iOS создаёт или перехватывает виртуальный сетевой интерфейс третьего уровня. Через `acore.tun.fd` (`ACORE_TUN_FD`) можно принять файловый дескриптор TUN, переданный Android VpnService или iOS / macOS Network Extension, либо заранее открытое устройство TUN в Linux. Доступно начиная с v2026.11.21-mux.1.

### Транспорт

- **AXPath**: собственный многопутевой транспортный уровень Acore. Он разбивает одно логическое соединение на несколько параллельных TCP-субпотоков для приёма и передачи, а принимающая сторона восстанавливает исходный порядок. Включается параметром `"axpath": true` в `streamSettings`; субпотоки могут работать поверх RAW, WebSocket или HTTPUpgrade. Клиент может настроить несколько групп входа (`serverGroups`), оставить самые быстрые из них по времени рукопожатия, а при добавлении субпотоков устанавливать избыточные субпотоки и закрывать пути с низким качеством. Обе стороны должны быть Acore. Запись `"axpath": true` и группы входа доступны начиная с v2026.11.21-mux.1. См. [AXPath](/ru/config/transports/axpath.md).
- **Неподдерживаемые транспорты и записи**: транспорты `h2` / `h3` / `http` и транспорт `quic` вызывают ошибку — используйте XHTTP (stream-one, H2/H3); `"security": "xtls"` вызывает ошибку — используйте `xtls-rprx-vision` поверх TLS или REALITY; верхнеуровневый `transport` (глобальная настройка транспорта) вызывает ошибку — указывайте эти настройки в `streamSettings` каждого входящего и исходящего подключения.

### Исходящие подключения

- `sendThrough6`: задаёт исходный IPv6-адрес отдельно от `sendThrough`; поддерживаются IPv6-адрес или префикс, `srcip`, `interface`, `interface-prefix`, `interface-prefix-pd` (Linux).
- Freedom: пул заранее установленных соединений `testpre` (вместе с `redirect`); `preConKeep` задаёт интервал поддержания предварительных соединений.
- Blackhole: `response.type` поддерживает `http-<код состояния>`, для `301`/`302` можно указать адрес перенаправления; также есть ответы ICMP и UDP.

### Наблюдение и управление

- **Metrics**: [`metrics`](/ru/config/metrics.md) предоставляет HTTP-интерфейс (соединения, узлы, правила, журналы, кэш DNS, чтение и запись конфигурации с горячей перезагрузкой, состояние UI и др.) и службу gRPC. Настройки и состояние UI хранятся в `acore.ui.json` (при YAML-конфигурации — `acore.ui.yaml` / `acore.ui.yml`). См. [Панель UI](/ru/config/ui.md).
- **flowExport**: экспорт записей о потоках на уровне соединений по IPFIX (версия 10); к нему прилагается отдельный сборщик `acore-flowd` (каталог репозитория `tools/acore-flowd/`). См. [Экспорт потоков](/ru/config/flowexport.md) и [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md).
- **accessHistory**: встроенная в стандартную сборку локальная история доступа (SQLite). По умолчанию ничего не записывается; запись включается в отдельном файле конфигурации `access-history.json` (при YAML-развёртывании — `access-history.yaml`) и вступает в силу после перезапуска. Доступно начиная с v2026.11.24; просмотр по времени или по группам и фильтрация по исходящему подключению и правилу — начиная с v2026.11.25. См. [История доступа](/ru/config/accesshistory.md) и [проект истории доступа](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md).

### Конфигурация

- Поддерживаются JSON/JSONC/YAML/TOML; несколько `-c` и `-confdir` объединяются по определённым правилам; в `-confdir` нельзя смешивать фрагменты JSON и YAML.
- [`subscription`](/ru/config/subscription.md): при загрузке конфигурации получает исходящие подключения из внешних источников или подписывается на файлы данных `geoip.dat` / `geosite.dat` / `ja4.db` и др.
- Существует только один [`observatory`](/ru/config/observatory.md), и стратегии вроде `leastLoad` тоже используют его; отдельного `burstObservatory` из вышестоящего проекта нет.
- [`packetTTL`](/ru/config/packetttl.md): политика TTL / Hop Limit для пакетов, отправляемых исходящим подключением Freedom (`direct`) (`system`, `copy`, `fixed`).
- [`ebpfTproxy`](/ru/config/ebpftproxy.md): быстрый путь eBPF TC в Linux, срабатывающий до правил nftables TPROXY. Проект: [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md).
- Переменные среды используют префиксы `acore.*` / `ACORE_*`, см. [Переменные среды](/ru/config/features/env.md).
- При `ACORE_XRAY26_COMPAT=1` загрузчик JSON сначала переписывает JSON в стиле Xray 26, созданный v2rayN / v2rayNG, в форму, которую может выразить Acore. В текущем коде это действует только на входах, где JSON передаётся ядру потоком байтов (встраивающий вызов `core.StartInstance("json", …)`, мобильная привязка `go-main/mobile`, доступная начиная с v2026.11.21-mux.1, обновление подписок во время работы); при загрузке файлов через `acore run -c` / `-confdir` переписывания нет. Возможно, это дефект кода; о нём сообщено отдельно. См. [Переход с Xray-core](/ru/about/migrate.md#совместимость-с-конфигурациями-xray-26).

## Структура репозитория

| Путь | Содержимое |
| --- | --- |
| `go-main/` | Go-модуль `github.com/ImAubrey/acore`: исходный код ядра, тесты и ресурсы |
| `ui/` | `ui/web/` — фронтенд на React, `ui/dash/acore-dash/` — фронтенд панели |
| `tools/acore-flowd/` | Сборщик IPFIX |
| `plugins/` | Плагин OpenWrt LuCI `luci-app-acore-metrics`, а также `sendthrough-updater`, который обновляет `sendThrough` / `sendThrough6` исходящих подключений и запускает горячую перезагрузку |
| `docs/site/` | Этот сайт (VitePress) |
| `docs/design/` | Проектная и архитектурная документация |
| `docs/reference/` | `CONFIG_JSON.md`, `UPSTREAM_DIFF.md` |
| `docs/reports/` | Датированные записи о развёртывании, тестировании и диагностике |
| `docs/ops/` | Эксплуатационные заметки (nftables) |

## Проектная документация

Проектные документы в каталоге репозитория `docs/design/` (дата и статус каждого документа — в [docs/design/README.md](https://github.com/ImAubrey/acore/blob/main/docs/design/README.md)):

| Документ | Содержание |
| --- | --- |
| [AXPATH_ARCHITECTURE.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_ARCHITECTURE.md) | Текущая архитектура AXPath, конечный автомат, ограничения ресурсов и границы расширения |
| [AXPATH_V4_CREDIT.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V4_CREDIT.md) | Сетевой протокол AXPath v4: кредит приёма и финальное подтверждение DSN |
| [AXPATH_MPL2_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_MPL2_DESIGN.md) | Планирование и восстановление при агрегации нескольких потоков AXPath, проверка решения |
| [AXPATH_MPTCP_AGGREGATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_MPTCP_AGGREGATION.md) | Агрегация нисходящего трафика AXPath: что заимствовано из MPTCP и в чём отличия |
| [AXPATH_EARLY_DATA.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_EARLY_DATA.md) | Ранние данные и прогрев в AXPath |
| [AXPATH_V3_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/AXPATH_V3_DESIGN.md) | Упрощённый проект AXPath v3 (исторический) |
| [FEC_ADAPTIVE_DESIGN_2026-11-18.md](https://github.com/ImAubrey/acore/blob/main/docs/design/FEC_ADAPTIVE_DESIGN_2026-11-18.md) | Адаптивный FEC для AXPath (черновик, не реализован) |
| [ACCESS_HISTORY_DESIGN.md](https://github.com/ImAubrey/acore/blob/main/docs/design/ACCESS_HISTORY_DESIGN.md) | Локальная история доступа и запросы из acore-dash |
| [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md) | Экспорт потоков IPFIX и acore-flowd |
| [GEOIP_CLASSIFICATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/GEOIP_CLASSIFICATION.md) | Общий индекс классификации GeoIP |
| [GEOSITE_CLASSIFICATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/GEOSITE_CLASSIFICATION.md) | Общий индекс классификации GeoSite |
| [EBPF_TPROXY.md](https://github.com/ImAubrey/acore/blob/main/docs/design/EBPF_TPROXY.md) | Быстрый путь eBPF TProxy |
| [TCP_FIRST_LENGTH.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TCP_FIRST_LENGTH.md) | `tcp-first-length`: сопоставление по длине первого сегмента данных TCP в eBPF |
| [TRANSPARENT_SHIM.md](https://github.com/ImAubrey/acore/blob/main/docs/design/TRANSPARENT_SHIM.md) | Прозрачная прослойка: терминирование VLESS Encryption на ретрансляторе (библиотека) |
| [USER_ROUTING.md](https://github.com/ImAubrey/acore/blob/main/docs/design/USER_ROUTING.md) | Маршрутизация по пользователям входящих подключений (`userTag`) |
| [NON_TLS_THREAT_INTEGRATION.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NON_TLS_THREAT_INTEGRATION.md) | Оценка интеграции обнаружения угроз вне TLS (не реализовано) |
