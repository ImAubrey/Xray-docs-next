# Sniffing (определение трафика)

На этой странице описаны только три вещи:

- когда выполняется sniffing
- по каким ветвям он выполняется
- как результаты sniffing влияют на маршрутизацию и адрес назначения

Распознавание протоколов настраивается централизованно объектом верхнего уровня `sniffer` и действует на соединения **всех входящих подключений** независимо от
`sniffing.enabled` во входящем подключении. Объект `sniffing` входящего подключения управляет только переопределением назначения (`destOverride`, `routeOnly` и т. п.);
запуском распознавания протоколов он больше не управляет.

Если глобальный sniffing включён и выбраны протоколы, требующие чтения полезной нагрузки, каждое новое соединение перед маршрутизацией ожидает первый пакет (см.
[Тайм-аут и повторные попытки](#sniffing-timeout)). Для протоколов, где первыми данные отправляет сервер (например, MySQL, SMTP), ожидание поэтому длится весь бюджет;
если распознавание протоколов не нужно, установите `"enabled": false` или сократите `protocols`.

## SnifferObject

`SnifferObject` соответствует элементу верхнего уровня `sniffer` в файле конфигурации.

```jsonc
{
  "sniffer": {
    "enabled": true,
    "protocols": ["tls", "http", "quic", "bittorrent"],
    "excludeProtocols": ["quic"],
    "attributes": ["ja4"],
    "excludeAttributes": []
  }
}
```

> `enabled`: true | false

Включает глобальное распознавание протоколов. Если `sniffer` или `enabled` отсутствует, распознавание включено. `false` отключает все детекторы (включая распознавание по метаданным FakeDNS);
правила маршрутизации и firewall только используют результаты распознавания и не могут снова включить детекторы.

> `protocols`: \[string\]

Включённые детекторы протоколов. Если поле отсутствует, включены все зарегистрированные протоколы; если поле задано, включаются только перечисленные протоколы; `[]` означает, что протоколы не включены.

> `excludeProtocols`: \[string\]

Применяется последним и имеет приоритет над `protocols`: удаляет протоколы из выбранного набора.

> `attributes` / `excludeAttributes`: \[string\]

Вычисление дополнительных атрибутов; правила для отсутствующего поля, пустого массива и исключений такие же, как у `protocols` / `excludeProtocols`. Сейчас доступен только атрибут `ja4`
(JA4-отпечаток ClientHello TLS / QUIC); по умолчанию он включён.

Имена не чувствительны к регистру. Неизвестные имена и повторы внутри одного массива приводят к ошибке загрузки конфигурации. Если `sniffer` задан в нескольких конфигурационных файлах, загруженный позже целиком заменяет загруженный раньше.

Допустимые имена протоколов: `bittorrent`, `dns`, `dot`, `dtls`, `ech`, `fakedns`,
`gquic`, `http`, `ikev2`, `libp2p`, `mmtls`, `mqtt`, `mtproto`, `ntp`,
`postgres`, `quic`, `rdp`, `redis`, `socks`, `ssh`, `stun`, `tls`,
`wireguard`, `zerotier`. Выходные значения `http1/http2` и `socks4/socks5` управляются
соответствующими группами протоколов `http` и `socks`.

`ech` не является детектором и сохранён только для старых конфигураций: sniffing ECH отключён. Это имя можно указать в `protocols` или `excludeProtocols`, и конфигурация загрузится, но при компиляции оно всегда удаляется,
не включает никакого разбора и больше не выдаёт `attrs.ech` / `tls_outer_sni`, см. [`ech`](#ech).

### Пустой протокол (`unknown`) и отображение соединений

[`protocol: ["unknown"]`](/ru/config/routing.md#protocol-unknown) в правилах — это зарезервированное условие «протокол пуст в момент проверки»,
а не настраиваемый детектор sniffing. Оно не запускает sniffing, не добавляет чтений или ожидания и не записывает
`unknown` в поле протокола; условие может выполняться и тогда, когда sniffing отключён, соответствующий протокол не включён, истёк тайм-аут или данных недостаточно.
Нельзя указывать `unknown` / `!unknown` в `sniffer.protocols` или `sniffer.excludeProtocols`.

HTTP/SSE, gRPC управления соединениями и интерфейс используют одну и ту же семантику протокола: если текущий протокол пуст, отображаемое поле
`metadata.type` равно `unknown`; если непуст, сохраняется исходное значение протокола, включая результаты `flow:*`.
Это сопоставление используется только для отображения: `unknown` не записывается в поле протокола, чтения не добавляются, последующее распознавание потоков не затрагивается.
Имя протокола входящего подключения находится в отдельном поле `metadata.inboundName` (столбец `Inbound Type` в интерфейсе);
имена входящих подключений вроде `dokodemo-door`, `socks` больше не подставляются вместо нераспознанного протокола.

Подробности соединения и статистика протоколов используют общий формат меток, например `TCP · unknown`.
Если в группе все соединения неизвестны, отображается `unknown`; если известные и неизвестные смешаны — `mixed`; при этом каждое соединение сохраняет собственную классификацию.
Если соединение распознано позже, отображается новый протокол: метка отражает текущее состояние, а не состояние на момент принятия решения о маршруте.

## 1. Цепочка выполнения

Sniffing выполняется до маршрутизации. Основной путь:

- Вход: `app/dispatcher/default_dispatch.go`
- Компиляция глобальной конфигурации: `app/dispatcher/sniffer_config.go` (`sniffer` при запуске компилируется в один общий план распознавания)
- Публикация результата и переопределение назначения: `app/dispatcher/default_dispatch_sniff.go`
- Кэширование чтения: `app/dispatcher/default_cached_reader.go`, `app/dispatcher/sniffer_reader.go`
- Сборка sniffer: `app/dispatcher/sniffer.go`
- Цикл sniffing: `app/dispatcher/default_sniffing.go`

Ветви для каждого соединения: если глобально не выбран ни один детектор, sniffing пропускается и выполняется только `domainRecover`; в остальных случаях выполняется обычный sniffing по схеме ниже, затем `domainRecover`, затем выбор маршрута.
Если выбран только `fakedns`, проверяются только метаданные FakeDNS без чтения полезной нагрузки (`metadataOnly` на схеме).

<a id="sniffing-decision-flow"></a>

### Схема принятия решения (для любого входящего трафика)

```mermaid
flowchart LR
  A["sniffer(ctx,cReader,metadataOnly,network)"] --> B["NewSniffer(ctx)"]
  B --> M0{"M-01 FakeDNS metadata hit?"}
  M0 -- yes --> RM0["result: fakedns (metadata)"]
  M0 -- no --> C{"metadataOnly"}
  RM0 --> C
  C -- yes --> M1["return metadata result / error"]
  C -- no --> D["read payload and call Sniffer.Sniff (parallel probes)"]
  D --> N{"network"}

  FERRT["return ErrNoClue / unknown content / NeedMoreData"]
  FERRU["return ErrNoClue / unknown content / NeedMoreData"]

  subgraph TCPB["TCP Branch (MMTLS/Redis/MTProto/libp2p fast gates + parallel probes; id only)"]
    direction TB
    TG["TCP packet + MMTLS/tlsGate precheck"]
    TG --> TM0{"T-00 MMTLS f1 04 record prefix and structure valid?"}
    TM0 -- yes --> RTM0["result: mmtls"]
    TG --> T0{"T-00a non-TLS and RESP '*' prefix?"}
    T0 -- yes --> RT0["result: redis (validated first command)"]
    TG --> T1{"T-01 tls(tlsOnly) and tlsGate hit?"}
    TG --> T2{"T-02 http1/http2 hit?"}
    TG --> T6{"T-06 dns(tcp,opt) active and hit?"}
    TG --> T3{"T-03 socks4 hit?"}
    TG --> T4{"T-04 socks5 hit?"}
    TG --> T5{"T-05 ssh hit?"}
    TG --> T8{"T-08 mtproto(opt) active and hit?"}
    TG --> T9{"T-09 rdp hit?"}
    TG --> T10{"T-10 mqtt hit?"}
    TG --> T11{"T-11 postgres family hit?"}
    TG --> T13{"T-13 bittorrent hit?"}
    TG --> T14{"T-14 stun/turn(tcp) hit?"}

    T1 -- yes --> RT1["result: tls"]
    T2 -- yes --> RT2["result: http1/http2"]
    T3 -- yes --> RT3["result: socks4"]
    T4 -- yes --> RT4["result: socks5"]
    T5 -- yes --> RT5["result: ssh"]
    T6 -- yes --> RT6["result: dns(tcp)"]
    T8 -- yes --> RT8["result: mtproto"]
    T9 -- yes --> RT9["result: rdp"]
    T10 -- yes --> RT10["result: mqtt"]
    T11 -- yes --> RT11["result: postgres*"]
    T13 -- yes --> RT13["result: bittorrent(tcp)"]
    T14 -- yes --> RT14["result: stun/turn(tcp)"]
    TG --> TFAIL["no TCP sniffer hit / NeedMoreData -> FERRT"]
  end

  subgraph UDPB["UDP Branch (gQUIC fast gate + parallel probes; id only)"]
    direction TB
    U0{"U-00 gquic enabled and first datagram CHLO/checksum valid?"}
    U0 -- yes --> RU0["result: gquic"]
    U0 -- no --> UG
    UG["UDP packet"]
    U1{"U-01 dns(udp,opt) active and hit?"}
    U7{"U-07 quic hit?"}
    U2{"U-02 zerotier hit?"}
    U3{"U-03 wireguard hit?"}
    U4{"U-04 ntp hit?"}
    U5{"U-05 ikev2 hit?"}
    U6{"U-06 dtls hit?"}
    U8{"U-08 stun/turn(udp) hit?"}
    U9{"U-09 utp hit?"}
    U10{"U-10 Mainline DHT hit?"}

    UG --> U1
    UG --> U7
    UG --> U2
    UG --> U3
    UG --> U4
    UG --> U5
    UG --> U6
    UG --> U8
    UG --> U9
    UG --> U10

    U1 -- yes --> RU1["result: dns(udp)"]
    U2 -- yes --> RU2["result: zerotier"]
    U3 -- yes --> RU3["result: wireguard"]
    U4 -- yes --> RU4["result: ntp"]
    U5 -- yes --> RU5["result: ikev2"]
    U6 -- yes --> RU6["result: dtls"]
    U7 -- yes --> RU7["result: quic"]
    U8 -- yes --> RU8["result: stun/turn(udp)"]
    U9 -- yes --> RU9["result: bittorrent"]
    U10 -- yes --> RU10["result: bittorrent"]
    UG --> UFAIL["no UDP sniffer hit / NeedMoreData -> FERRU"]
  end

  N -- TCP --> TG
  N -- UDP --> U0
  TFAIL --> FERRT
  UFAIL --> FERRU

  RT1 --> PSTART["Post-processing (parallel conditional branches)"]
  RTM0 --> PSTART
  RT0 --> PSTART
  RT2 --> PSTART
  RT6 --> PSTART
  RU1 --> PSTART
  RU0 --> PSTART
  RU7 --> PSTART

  PSTART --> PALPN{"ALPN branch: ALPN provider and non-empty value?"}
  PALPN -- yes --> PAW["write attrs.alpn"]
  PALPN -- no --> PAWN["ALPN branch done"]

  PSTART --> PHTTP{"HTTP attrs branch: http1 and attrs writable?"}
  PHTTP -- yes --> PHTTPW["write :method/:path/headers"]
  PHTTP -- no --> PHTTPN["HTTP attrs branch done"]

  PSTART --> PTLS{"TLS attrs branch: protocol is tls?"}
  PTLS -- yes --> PTLSW["write attrs.tls_sni + attrs.tls_version"]
  PTLS -- no --> PTLSN["TLS attrs branch done"]

  PSTART --> PJA4{"JA4 branch: protocol in tls/quic and JA4 non-empty?"}
  PJA4 -- yes --> PJA4W["write attrs.ja4"]
  PJA4 -- no --> PJA4N["JA4 branch done"]
  PJA4W --> PJTAG{"JA4 label branch: global ja4 attribute enabled and LookupJA4Tag hit?"}
  PJTAG -- yes --> PJTAGW["write attrs.ja4_tag (label)"]
  PJTAG -- no --> PJTAGN["JA4 label branch done"]

  PSTART --> PDOM{"Domain branch: domain non-empty and sniffing.enabled and shouldOverride?"}
  PDOM -- yes --> PDOMW["write Target/RouteTarget (routeOnly-aware) and end"]
  PDOM -- no --> PDOMN["Domain branch done (no override)"]

```

Пояснения: `opt` означает, что детектор можно выбрать в массиве протоколов верхнего уровня. Ветви постобработки — независимые параллельные условия, а не последовательная цепочка зависимостей. ALPN извлекается из результатов, которые предоставляют этот атрибут. Sniffing ECH отключён: разбор TLS рассматривает расширение `0xfe0d` как обычное (оно по-прежнему учитывается в JA4), отдельной ветви ECH больше нет. `T-xx/U-xx` — только номера для сопоставления.

## 2. Условия включения (сводка)

| Сценарий | Чем управляется | Пояснение |
| --- | --- | --- |
| Глобальный sniffing протоколов | `sniffer.enabled` | По умолчанию включён; после отключения правила не могут снова его включить |
| Отдельный детектор протокола | `protocols` / `excludeProtocols` | Компилируется при запуске экземпляра; во время соединения правила routing/firewall не просматриваются |
| DNS, MTProto и другие выбираемые элементы | Соответствующее глобальное имя протокола | Включаются по тем же правилам, что и остальные |
| `ech` | Только совместимость имени | Sniffing отключён; запись в массиве не включает никакого разбора |
| Вычисление JA4 | `attributes` / `excludeAttributes` | По умолчанию включено, `ja4` можно явно исключить; не зависит от того, ссылаются ли правила на `attrs.ja4` |
| Переопределение адреса назначения | `sniffing` входящего подключения | Управляет только тем, заменять ли назначение доменом из sniffing, но не детекторами; `metadataOnly` входящего подключения больше не влияет на распознавание |

## 3. Ветви и список sniffer

| Ветвь | Зарегистрированные протоколы |
| --- | --- |
| TCP, обычная | `http` `socks4` `socks5` `ssh` `dns` `rdp` `mqtt` `postgres` `bittorrent` `stun` |
| TCP, быстрая проверка | `mmtls` (фиксированный префикс record, проверка длины и структуры типов) `redis` (только не TLS, префикс RESP `*`, первая команда прошла проверку) `mtproto` (фиксированный маркер транспорта) `libp2p` (преамбула multistream-select) |
| TCP, только TLS | `tls` `dot` (срабатывает по ALPN `dot`/`dns` или порту 853) |
| UDP | `dns` `zerotier` `wireguard` `ntp` `ikev2` `dtls` `quic` (включая `libp2p` поверх QUIC) `stun` `bittorrent` (uTP / Mainline DHT) |
| UDP, быстрая проверка | `gquic` (полный CHLO в одной датаграмме, таблица тегов и проверка FNV) |
| Метаданные | `fakedns` (если доступен) |

`dns` (TCP/UDP) и `mtproto` (TCP) тоже выбираются напрямую глобальным массивом и больше не добавляются динамически правилами маршрутизации.

### 3.1 Граница между Protocol Sniffer и Firewall Flow

Все protocol sniffer из списка на этой странице работают до маршрутизации и принимают решение только по заранее прочитанным
payload/metadata текущего соединения. Признаки, для распознавания которых нужно учитывать трафик в обоих направлениях, временные характеристики соединения или несколько
соединений от одного источника, относятся к Firewall Flow и не регистрируются как protocol sniffer.

Например, открытое рукопожатие BitTorrent sniffer `bittorrent` может определить до маршрутизации; у зашифрованного рукопожатия MSE/PE
нет стабильной сигнатуры, для него нужны поведенческие признаки трафика, поэтому firewall публикует
`flow:bittorrent-mse`. Эта метка сопоставляется через поле `protocol` правила firewall, но
`flow:` — отдельное пространство имён: протокол sniffing соединения при этом не переписывается в `bittorrent`.

Firewall Flow наблюдает фактическую передачу после того, как маршрутизация выбрала исходящее подключение, поэтому может пометить, ограничить по скорости или закрыть
текущее соединение, но не может задним числом изменить результат маршрутизации этого соединения. То, что за время обнаружения успевает пройти небольшой объём данных, —
ожидаемое поведение; одиночный изолированный зашифрованный первый сегмент только в одном направлении считается лишь кандидатом и сам по себе метку не создаёт.

`flow:bittorrent-mse` наблюдает только TCP с портом назначения `>=1024`; встроенный диапазон кандидатов — `96..607 B` в одном направлении,
для проверки значения DH и случайности сохраняются только первые `96 B`, порог энтропии Шеннона —
`5.75 bits/byte`; предварительно исключаются TLS, HTTP, MMTLS и тривиальные/выходящие за границы значения DH. В одиночном соединении первым направлением
должно быть исходящее (upload); если условия выполнены в обоих направлениях, подтверждение происходит при следующей смене направления или закрытии. Между соединениями накапливаются только
закрытые кандидаты с передачей только в одну сторону (upload-only), download-only не учитываются; для одной пары `inbound + user`
(без user — `inbound + sourceIP`) подтверждение требует не менее `3` разных IP назначения в пределах `10s`.
Эти первые `3` односторонних свидетельства попадают в статистику только после close.

Состояние подтверждения источника хранится `2min`. После повышения последующее соединение срабатывает сразу, как только получены первые `96 B` исходящих данных
и пройдена проверка DH/энтропии, без ожидания padding, смены направления или close, чтобы firewall мог как можно раньше
блокировать последующие односторонние неудачные соединения. Эти пороги — встроенная политика обнаружения, а не правила routing, и возможности
распределения по исходящим подключениям они не дают. Перезагрузка конфигурации firewall очищает состояние агрегации/повышения; observer, созданные старой конфигурацией,
не вызывают правила новой конфигурации.

Используется только в `firewall.rules`, например:

```json
{
  "firewall": {
    "rules": [
      {
        "network": "tcp",
        "protocol": ["flow:bittorrent-mse"],
        "action": "block",
        "ruleTag": "bittorrent-mse-block"
      }
    ]
  }
}
```

<a id="sniffing-timeout"></a>

## 4. Тайм-аут и повторные попытки

| Параметр | Текущее поведение |
| --- | --- |
| Базовый бюджет | 200ms с начала sniffing |
| TCP: первые байты похожи на рукопожатие TLS (`16 03`) | Общий бюджет увеличивается до 2s |
| UDP: датаграмма похожа на QUIC Initial, а ClientHello ещё не собран полностью | Общий бюджет увеличивается до 500ms |
| UDP: остальные датаграммы без совпадения | Сразу завершается, следующие датаграммы не ожидаются |
| Первое чтение пустое | Разрешено ещё одно чтение |
| TCP `ErrNoClue` / `ErrProtoNeedMoreData` | Чтение продолжается в пределах бюджета; повторная проверка выполняется только при поступлении новых байтов |
| `NeedMoreDataLen` | Проверка выполняется после чтения не менее N байт |
| Предел выборки | 32767 байт; при превышении sniffing завершается как нераспознанный |
| Срок контекста наступает раньше | Действует срок контекста |

Если бюджет исчерпан или соединение завершилось, а протокол не распознан, поле протокола остаётся пустым (в правилах его можно сопоставить через [`unknown`](/ru/config/routing.md#protocol-unknown)); уже прочитанные данные без изменений передаются исходящему подключению.

## 5. Результат и влияние на маршрутизацию

### `SniffResult`

- `Protocol()`: используется в `routing.rules.protocol`
- `Domain()`: используется для `destOverride` / `routeOnly`

<a id="sniffing-attrs-section"></a>

### attrs (доступны маршрутизации)

| attr | Источник | Назначение |
| --- | --- | --- |
| `alpn` | Результаты HTTP/TLS/DoT/QUIC, содержащие ALPN | Сопоставление `alpn:*` в `routing.rules.protocol` |
| `tls_sni` | Sniffing TLS | Замечен ли открытый SNI (`1`/`0`); открытый SNI — лишь наблюдаемое значение и не гарантирует реальное назначение |
| `tls_version` | Sniffing TLS | Сопоставление по версии TLS |
| `ech`, `tls_outer_sni` | Отключено | После отключения sniffing ECH больше не записываются, см. [`ech`](#ech) |
| `ja4` | Sniffing TLS/QUIC + выбор в глобальном `attributes` | Сопоставление по JA4-отпечатку |
| `ja4_tag` | Поиск метки в `ja4.db` | Метка отпечатка для отображения и сопоставления `attrs` |
| `:method` `:path` + заголовки | Sniffing HTTP (только HTTP/1.x) или запросы HTTP-входящего подключения, отличные от CONNECT | Сопоставление `routing.rules.attrs`; имена заголовков в нижнем регистре |

Определение поля `attrs` см. в [`routing.rules.attrs`](/ru/config/routing.md#routing-attrs-field).

### Ключевые выходные поля протоколов (TLS / HTTP / QUIC)

| Протокол | Выход `SniffResult` | Выход attrs | Примечание |
| --- | --- | --- | --- |
| `tls` | `protocol=tls`<br>`domain=SNI (может быть пустым)`<br>`ALPN (может быть пустым)`<br>`TLSVersion (может быть пустым)`<br>`JA4 (может быть пустым)` | `alpn`, `tls_sni`, `tls_version`, `ja4`, `ja4_tag (label, по условию)` | `ja4` выбирается глобальными атрибутами; для `ja4_tag` нужно совпадение `LookupJA4Tag` |
| `http1` | `protocol=http1`<br>`domain=Host`<br>`ALPN=http/1.1` | `alpn`, `:method`, `:path`, HTTP-заголовки | `:method/:path/headers` записываются только если `content.Attributes` изначально пуст |
| `http2` | `protocol=http2`<br>`domain=пусто`<br>`ALPN=h2` | `alpn` | Распознаётся только preface HTTP/2 |
| `quic` | `protocol=quic`<br>`domain=SNI (может быть пустым)`<br>`ALPN (может быть пустым)`<br>`JA4 (может быть пустым)` | `alpn`, `ja4`, `ja4_tag (label, по условию)` | Поддерживаются QUIC v1/v2; если Initial проверен, а ClientHello собран не полностью, сохраняется `quic` |
| `gquic` | `protocol=gquic`<br>`domain=SNI (может быть пустым)` | Атрибутов TLS/ALPN/JA4 нет | Старый Google QUIC Q034–Q043; полный клиентский CHLO; автоматически не объединяется с `quic` |
| `mmtls` | `protocol=mmtls`<br>`domain=пусто` | - | Распознаёт record TCP Longlink `15/16/17/19 f1 04`; содержимое не расшифровывается, Shortlink внутри тела HTTP не распознаётся |
| `redis` | `protocol=redis`<br>`domain=пусто` | - | Первая команда открытого RESP; Redis поверх TLS и «голые» inline-команды не распознаются |
| `libp2p` | `protocol=libp2p`<br>`domain=пусто` (при входе через QUIC сохраняется SNI) | При входе через QUIC сохраняются `alpn`, `ja4` | TCP multistream, QUIC с ALPN=`libp2p` или STUN, у которого USERNAME содержит `libp2p+webrtc` |

Условия записи `ja4_tag(label)` (путь в коде: `maybeSetJA4TagFromDB` в `app/dispatcher/default_sniffing.go`): уже есть атрибут `ja4`, в глобальном `attributes` выбран `ja4` и метка найдена в `ja4.db` (сначала ищутся метки, на которые ссылаются правила, затем метка выбирается автоматически из базы). Если `attrs.ja4` правила срабатывает по метке, сработавшая метка тоже записывается.

<a id="sniffing-alpn-section"></a>

### Сопоставление ALPN

- Запись: `protocol: ["alpn:h2"]`
- Инверсия: `!alpn:h2`
- Определение поля: [`routing.rules.protocol`](/ru/config/routing.md#protocol-string); также можно использовать краткую запись через поле `alpn` правила (`"alpn": ["h2"]`)
- Пример для iroh: `protocol: ["alpn:iroh-qad/0"]`. Правило сопоставляет ALPN, уже извлечённый из ClientHello QUIC/TLS; QUIC short-header без захваченного Initial не может надёжно предоставить ALPN.

### `destOverride` / `routeOnly`

Полный список полей объекта `sniffing` входящего подключения см. в разделе [Входящие подключения / SniffingObject](/ru/config/inbound.md#sniffingobject); здесь описана только его связь с глобальным распознаванием:

1. Переопределение назначения разрешено только при `sniffing.enabled=true` во входящем подключении; само распознавание протоколов от этого переключателя не зависит.  
2. Назначение заменяется доменом из sniffing, только если имя протокола результата и один из элементов `destOverride` являются префиксами друг друга (например, `http` и `http1`); домены из `domainsExcluded` не подставляются (каждый элемент сравнивается полностью без учёта регистра, а элементы, начинающиеся с `regexp:`, — как регулярные выражения).  
3. При `routeOnly=true` записывается только `RouteTarget`; фактическое назначение соединения `Target` не меняется.  
4. Sniffing DNS влияет только на `RouteTarget` и не меняет фактическое назначение подключения напрямую.  
5. Исключение для FakeDNS: если домен получен от FakeDNS или исходное назначение — фиктивный IP FakeDNS, `Target` заменяется даже при `routeOnly=true` (к фиктивному IP подключиться напрямую нельзя). Если `destOverride` содержит `fakedns` и исходное назначение находится в пуле фиктивных IP, домен, найденный другими детекторами, используется даже при отсутствии записи в FakeDNS (кроме BitTorrent).  
6. Поле `metadataOnly` входящего подключения по-прежнему можно указывать, но на распознавание оно больше не влияет; чтобы проверять только метаданные FakeDNS, задайте глобально `"protocols": ["fakedns"]`.  

После того как sniffing переопределил назначение, `routing.domainRecover` по-прежнему восстанавливает домен маршрутизации для исходного IP-назначения в своём порядке, см. [Маршрутизация / domainRecover](/ru/config/routing.md#routingobject).

## 6. Поддерживаемые протоколы (сводный список)

Протоколы перечислены по номерам из кода и один к одному соответствуют узлам схемы выше. Номера служат только для ориентации и не означают порядок выполнения (фактически проверки выполняются параллельно).

| <span style="white-space: nowrap; display: inline-block; min-width: 7em;">Номер</span> | Протокол | Сеть | Выдаёт домен | Выдаёт ALPN | Ключевые выходные поля | Дополнительное условие включения |
| --- | --- | --- | --- | --- | --- | --- |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>M-01</code></span> | `fakedns` | metadata | ✅ | ❌ | `domain` | Доступен движок FakeDNS |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01</code></span> | `tls` | TCP (tlsOnly) | ✅ (при наличии SNI) | ✅ | `domain` `alpn` `tls_sni` `tls_version` `ja4` `ja4_tag` | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-00</code></span> | `mmtls` | TCP | ❌ | ❌ | - | Фиксированный префикс record `15/16/17/19 f1 04`, длина и структура типов; выбирается глобальным `mmtls` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-00a</code></span> | `redis` | TCP | ❌ | ❌ | - | Первая команда RESP без TLS; выбирается глобальным `redis` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-01a</code></span> | `dot` | TCP (tlsOnly) | ❌ | ✅ | `alpn` `tls_version` `ja4` `ja4_tag` | ALPN=`dot/dns` или порт 853 |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-02</code></span> | `http1` / `http2` | TCP | `http1` ✅ / `http2` ❌ | ✅ | `alpn`; для `http1` также `domain` `:method` `:path` `headers` | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-03</code></span> | `socks4` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-04</code></span> | `socks5` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-05</code></span> | `ssh` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-06</code></span> | `dns` (TCP) | TCP | ✅ | ❌ | `domain` | Выбирается глобальным `dns` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-07</code></span> | Признак расширения ECH | - | - | - | - | **Отключено**, никаких полей не выдаёт, см. [`ech`](#ech) |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-08</code></span> | `mtproto` | TCP | ❌ | ❌ | - | Выбирается глобальным `mtproto` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-09</code></span> | `rdp` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-10</code></span> | `mqtt` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-11</code></span> | `postgres*` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-13</code></span> | `bittorrent` | TCP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>T-14</code></span> | `stun` / `turn` / `libp2p` (TCP) | TCP | ❌ | ❌ | - | `libp2p`, если STUN `USERNAME` содержит `libp2p+webrtc` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-01</code></span> | `dns` (UDP) | UDP | ✅ | ❌ | `domain` | Выбирается глобальным `dns` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-00</code></span> | `gquic` | UDP, быстрая проверка | ✅ (безопасный SNI) | ❌ | `domain` | Выбирается глобальным `gquic`; полная первая датаграмма |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-02</code></span> | `zerotier` | UDP | ❌ | ❌ | - | Выбирается глобальным `zerotier` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-03</code></span> | `wireguard` | UDP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-04</code></span> | `ntp` | UDP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-05</code></span> | `ikev2` | UDP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-06</code></span> | `dtls` | UDP | ❌ | ❌ | - | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-07</code></span> | `quic` | UDP | ✅ (при наличии SNI) | ✅ | `domain` `alpn` `ja4` `ja4_tag` | Нет |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-08</code></span> | `stun` / `turn` / `libp2p` (UDP) | UDP | ❌ | ❌ | - | `libp2p`, если STUN `USERNAME` содержит `libp2p+webrtc` |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-09</code></span> | `bittorrent` (uTP) | UDP | ❌ | ❌ | - | Проверка фиксированного заголовка uTP и временной метки |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>U-10</code></span> | `bittorrent` (Mainline DHT) | UDP | ❌ | ❌ | - | Строгий разбор полного bencode BEP 5; поддерживаются запросы, ответы и стандартные ошибки |
| <span style="white-space: nowrap; display: inline-block; min-width: 7em;"><code>R-EX</code></span> | Протокол полезной нагрузки + домен FakeDNS | Объединение результатов | ✅ (из FakeDNS) | Зависит от протокола полезной нагрузки | Значение протокола — протокол полезной нагрузки, источник домена — `fakedns` | Возвращается, когда одновременно сработали метаданные FakeDNS и распознавание полезной нагрузки; `fakedns+others` не выдаётся |

## 7. Шаблоны конфигурации (по протоколам)

### 7.1 Предварительные условия (входящее подключение)

Для правил протоколов ниже достаточно, чтобы в глобальном `sniffer` был включён соответствующий протокол (по умолчанию включены все). `sniffing` во входящем подключении настраивается только тогда, когда нужно заменять назначение доменом из sniffing или маршрутизировать по домену, например:

```json
{
  "inbounds": [
    {
      "port": 10808,
      "protocol": "socks",
      "settings": {},
      "sniffing": {
        "enabled": true,
        "destOverride": ["http", "tls", "quic", "dns"],
        "routeOnly": true
      }
    }
  ]
}
```

### 7.2 Шаблоны протоколов (одно правило на протокол)

Все фрагменты ниже — шаблоны отдельных правил внутри `routing.rules`.

#### `http1`

- Назначение: сопоставление трафика HTTP/1
- Правило:

```json
{
  "protocol": ["http1"],
  "destination": "http1-out"
}
```

#### `http2`

- Назначение: сопоставление трафика HTTP/2
- Правило:

```json
{
  "protocol": ["http2"],
  "destination": "http2-out"
}
```

#### `tls`

- Назначение: сопоставление трафика TLS (можно сочетать с `attrs.tls_sni/tls_version/ja4`)
- Правило:

```json
{
  "protocol": ["tls"],
  "destination": "tls-out"
}
```

#### `dot`

- Назначение: сопоставление DNS over TLS (DoT)
- Пояснение: `dot` используется только для выбора маршрута по протоколу, не выдаёт `domain` и не используется для `destOverride`
- Правило:

```json
{
  "protocol": ["dot"],
  "destination": "dot-out"
}
```

#### `ech`

- Состояние: **sniffing ECH отключён**. Наличие расширения `0xfe0d` и корректная внешняя структура не доказывают использование настоящего ECH (GREASE удовлетворяет тем же условиям), поэтому по ним больше не выполняется классификация, не переписывается SNI и не создаются метки.
- `ech` в глобальном `sniffer.protocols` / `excludeProtocols` по-прежнему загружается, но при компиляции всегда удаляется; запись одного только `ech` не включает другие детекторы и не вызывает чтение данных.
- Sniffer больше не записывает `attrs.ech` и `tls_outer_sni`. `ech:present` (старая запись `ech`) в правилах сохранён для совместимости со старыми конфигурациями, но положительное условие не сработает по результату sniffing; `!ech:present` / `!ech` практически всегда выполняется, и его нельзя понимать как «доказано отсутствие ECH».
- Разбор TLS рассматривает это расширение как обычное: границы расширения по-прежнему проверяются, оно учитывается в JA4-отпечатке, пересылаемые байты не меняются; открытый SNI, ALPN и версия TLS выдаются как обычно и обрабатываются по обычным правилам замены домена для TLS / QUIC.
- Не влияет на собственную настройку ECH транспорта TLS (`streamSettings.tlsSettings`). Отключение sniffing не означает отключения ECH в сети.

#### `quic`

- Назначение: сопоставление трафика IETF QUIC; старый `gquic` автоматически не включается
- Правило:

```json
{
  "protocol": ["quic"],
  "destination": "quic-out"
}
```

#### `gquic`

- Вход: `common/protocol/gquic/sniff.go` → `SniffGQUIC`; имя классификации `gquic`, независимое от `quic`.
- При отсутствии глобального `sniffer.protocols` включён по умолчанию; в уже заданный явный массив нужно добавить `gquic`. `excludeProtocols:["gquic"]` отключает только его; `enabled:false` отключает весь sniffing. Правила маршрутизации не могут снова его включить.
- Поддерживается старый Google QUIC Q034–Q043: требуются бит версии и полный CID, проверяются поле номера пакета, STREAM-1 с offset=0, полный CHLO, строго возрастающие теги без повторов, неубывающие смещения значений в пределах границ, тег VER и 96-битная контрольная сумма FNV всей датаграммы. Начиная с Q037 в контрольную сумму входит суффикс `Client`, начиная с Q039 поля транспорта стали big-endian, а таблица тегов Crypto по-прежнему little-endian.
- Безопасный SNI приводится к нижнему регистру, конечная точка удаляется; он передаётся в существующий порядок `routing.domainRecover`, приоритет DNS-связей не меняется. Двоичные данные, управляющие символы, некорректные имена хостов и IP-литералы в домен не записываются; при прохождении проверок структуры и контрольной суммы может выдаваться только `gquic`. Версия TLS, ALPN и JA4 не формируются.
- Читается только **первая UDP-датаграмма**; даже если за одно пакетное чтение получено несколько пакетов, для проверки они не объединяются. Полный CHLO должен находиться в одном STREAM frame; до и после него допускаются PADDING/PING. Фрагментация между frame/датаграммами, ACK и другие frame, Q033 и более старые версии, смешанный формат Q044+ в эту реализацию не входят.
- 4096 B на датаграмму и 128 тегов CHLO — бюджет ресурсов реализации, а не ограничение спецификации протокола. Если быстрая проверка не сработала или проверка не пройдена, продолжается обычная UDP-ветвь; для каждого протокола не добавляются горутины, копии payload, таймеры или состояние Flow, и для неполных датаграмм gQUIC дополнительное чтение не запрашивается.
- Работает для обычного TProxy, eBPF и других входов, сохраняющих UDP-датаграммы, **eBPF не требуется**. Соединения, уже перешедшие в зашифрованную фазу или мигрировавшие так, что CHLO не виден, не срабатывают по заголовку `0c/18`, порту или длине; корреляция поведения в обоих направлениях или по нескольким пакетам к этому protocol sniffer не относится, `flow:gquic` не добавлялся.
- FNV — общедоступный алгоритм контрольной суммы, а не криптографическая аутентификация. `gquic` также не доказывает конкретное приложение, HTTP/3 или поставщика.

Пример правила маршрутизации для старого gQUIC (замените `gquic-out` на фактический тег исходящего подключения):

```json
{
  "protocol": ["gquic"],
  "destination": "gquic-out"
}
```

Чтобы сопоставлять оба вида QUIC, явно укажите `"protocol": ["quic", "gquic"]`.
Область действия старых правил `protocol:["quic"]` и `excludeProtocols:["quic"]` не расширяется.

Описание формата: [разбор ClientHello в Chromium](https://docs.google.com/document/d/1GV2j-PGl7YGFqmWbYvzu7-UNVIpFdbprtmN9tt6USG8/preview), [формат тегов QUIC Crypto](https://docs.google.com/document/d/1g5nIXAIkN_Y-7XJW5K45IblHd_L2f5LTaDUDwvZ5L6g/preview), [исторический NullEncrypter Chromium](https://github.com/chromium/chromium/blob/58.0.3029.110/net/quic/core/crypto/null_encrypter.cc).

#### `dns`

- Назначение: сопоставление результатов sniffing DNS (нужен глобально включённый детектор `dns`)
- Точка проверки: `common/protocol/dns/sniff.go`. Распознаются только обычные клиентские QUERY: `QR=0`, `OPCODE=0`, `QDCOUNT=1`, допускаются RD/AD/CD; ответы, запросы без Question, UPDATE/NOTIFY, mDNS с несколькими Question и т. п. этим детектором не распознаются. Отсутствие совпадения не означает, что сообщение заблокировано firewall.
- Сначала проверяется заголовок, затем полный QNAME, QTYPE/QCLASS, число записей, границы ресурсных записей и длины опций EDNS; сообщение DNS должно быть потреблено ровно целиком — одного успешно декодированного первого Question недостаточно. В Authority допускается только одна SOA для IXFR.
- UDP проверяется по целой датаграмме без дополнения следующей датаграммой; для TCP проверяется первое сообщение с 2-байтовым префиксом длины, поддерживаются фрагментация и несколько сообщений подряд. `ErrProtoNeedMoreData` возвращается только для неполного TCP-сообщения, у которого текущий заголовок ещё может быть корректным; новый таймер не создаётся.
- Поддерживаются EDNS(0)/OPT, DO, Cookie, ECS, Padding и неизвестные опции с корректной длиной; отклоняются повторный OPT, указатели сжатия за пределами или зацикленные, неверный RDLENGTH и лишние байты в конце. Развёрнутое сжатое имя ограничено 255 байтами; 128 переходов по указателям — бюджет ресурсов детектора, а не ограничение стандарта DNS.
- Имя запроса проходит однократную проверку ASCII и приведение к нижнему регистру; имена для маршрутизации вида `_service._tcp`, Punycode и т. п. сохраняются. Корректный запрос корня или DNS с двоичными метками всё равно может быть помечен `dns`, но `Domain` будет пустым: управляющие символы, экранированные метки и мусор не записываются как домен маршрутизации.
- Обычные запросы, OPT и распространённые дополнительные записи проверяются без выделения объектов до публикации результата; для других известных сложных RDATA используется существующий DNS-парсер. Выполняется только структурное распознавание: подписи DNSSEC и TSIG MAC не проверяются, DNS Cookie не аутентифицируется.
- Не зависит от порта назначения 53 и не ограничен режимом eBPF; семантика глобального переключателя, порядка resolver и того, что DNS влияет только на `RouteTarget`, не меняется.
- Правило:

```json
{
  "protocol": ["dns"],
  "destination": "dns-out"
}
```

#### `fakedns`

- Назначение: сопоставление соединений, у которых для фиктивного IP назначения в FakeDNS найден домен, а детекторы полезной нагрузки не сработали.
- Если фиктивный IP найден и полезная нагрузка тоже распознана, значение протокола — протокол полезной нагрузки (например, `tls`), а домен берётся из записи FakeDNS; в этом случае `protocol: ["fakedns"]` не срабатывает.
- Требуется, чтобы в глобальном `sniffer` был выбран `fakedns` (выбран по умолчанию), и нужна настройка [FakeDNS](/ru/config/fakedns.md). `fakedns+others` — только совместимая запись в `destOverride` входящего подключения (равнозначна `fakedns`); как значение протокола она не встречается.
- Правило:

```json
{
  "protocol": ["fakedns"],
  "destination": "fakedns-out"
}
```

#### `socks4` / `socks5`

- Назначение: сопоставление трафика рукопожатия SOCKS
- Правило:

```json
{
  "protocol": ["socks4", "socks5"],
  "destination": "socks-out"
}
```

#### `ssh`

- Назначение: сопоставление трафика SSH
- Правило:

```json
{
  "protocol": ["ssh"],
  "destination": "ssh-out"
}
```

#### `mtproto`

- Назначение: сопоставление MTProto
- Правило:

```json
{
  "protocol": ["mtproto"],
  "destination": "mtproto-out"
}
```

#### `rdp`

- Назначение: сопоставление RDP
- Правило:

```json
{
  "protocol": ["rdp"],
  "destination": "rdp-out"
}
```

#### `mqtt`

- Назначение: сопоставление MQTT
- Правило:

```json
{
  "protocol": ["mqtt"],
  "destination": "mqtt-out"
}
```

#### `postgres` / `postgres+ssl` / `postgres+gssenc` / `postgres+cancel`

- Назначение: сопоставление семейства Postgres
- Правило (все варианты):

```json
{
  "protocol": ["postgres"],
  "destination": "pg-out"
}
```

- Правило (только SSL):

```json
{
  "protocol": ["postgres+ssl"],
  "destination": "pg-ssl-out"
}
```

#### `redis`

- Назначение: сопоставление открытых клиентских запросов Redis RESP
- Ограничения распознавания: первый запрос должен быть RESP Array, а команда в первом Bulk String — распространённой командой Redis; порт 6379 не используется как признак.
- Правило:

```json
{
  "network": "tcp",
  "protocol": ["redis"],
  "destination": "redis-out"
}
```

#### `mmtls`

- Назначение: сопоставление record TCP Longlink MMTLS WeChat
- Ограничения распознавания: проверяются только признаки и структура уровня record, прикладное содержимое не расшифровывается; Shortlink, упакованный в тело HTTP, в этой ветви не распознаётся.
- Правило:

```json
{
  "network": "tcp",
  "protocol": ["mmtls"],
  "destination": "mmtls-out"
}
```

#### `libp2p`

- Назначение: сопоставление TCP multistream, QUIC с ALPN `libp2p` или STUN для libp2p WebRTC.
- Правило:

```json
{
  "protocol": ["libp2p"],
  "destination": "libp2p-out"
}
```

#### `bittorrent`

- Назначение: сопоставление открытого рукопожатия BitTorrent по TCP, uTP и UDP Mainline DHT (BEP 5).
- Для запросов DHT строго проверяются ID транзакции, тип сообщения, 20-байтовый ID узла,
  а также обязательные для каждого метода поля `target` / `info_hash` / `token` / `port`; одного лишь наличия строки `get_peers` недостаточно.
- Правило:

```json
{
  "protocol": ["bittorrent"],
  "destination": "bt-out"
}
```

#### `stun` / `turn`

- Назначение: сопоставление STUN/TURN
- Правило:

```json
{
  "protocol": ["stun", "turn"],
  "destination": "stun-turn-out"
}
```

#### `zerotier`

- Назначение: сопоставление ZeroTier
- Правило:

```json
{
  "protocol": ["zerotier"],
  "destination": "zerotier-out"
}
```

#### `wireguard`

- Назначение: сопоставление WireGuard
- Правило:

```json
{
  "protocol": ["wireguard"],
  "destination": "wireguard-out"
}
```

#### `ntp`

- Назначение: сопоставление NTP
- Правило:

```json
{
  "protocol": ["ntp"],
  "destination": "ntp-out"
}
```

#### `ikev2`

- Назначение: сопоставление IKEv2
- Правило:

```json
{
  "protocol": ["ikev2"],
  "destination": "ikev2-out"
}
```

#### `dtls`

- Назначение: сопоставление DTLS
- Правило:

```json
{
  "protocol": ["dtls"],
  "destination": "dtls-out"
}
```

### 7.3 Шаблоны attrs (часто используемые для TLS)

#### Сопоставление по метке JA4

Правила сопоставления `routing.rules.attrs.ja4`:

1. Значение — стандартный JA4-отпечаток: точное сопоставление отпечатка.  
2. Значение — не отпечаток: сопоставление по метке `ja4.db` (совпадение с любым отпечатком этой метки).  
3. Сопоставление меток не чувствительно к регистру (внутри метки приводятся к нижнему регистру).

Указывайте саму метку. Старые записи `ja4:xxx` / `ext-ja4:xxx` больше не разбираются: вся строка ищется как имя метки.

```json
{
  "attrs": {
    "ja4": "threat:malware"
  },
  "destination": "block"
}
```

Или сопоставление по более детальной метке:

```json
{
  "attrs": {
    "ja4": "ua:family:chromium-597"
  },
  "destination": "proxy"
}
```

#### Версия TLS + наличие SNI

```json
{
  "attrs": {
    "tls_version": "^1\\.3$",
    "tls_sni": "^1$"
  },
  "destination": "direct"
}
```

## 8. Устранение неполадок (самое частое)

1. DNS не работает: убедитесь, что глобальный `protocols` содержит `dns` и он не исключён через `excludeProtocols`.
2. JA4 не работает: убедитесь, что глобальный `attributes` не исключает `ja4` и детектор TLS/QUIC включён; для сопоставления по метке в каталоге ресурсов также нужен `ja4.db`.
   Также проверьте, что не используются старые записи `ja4:xxx` / `ext-ja4:xxx` (старая запись целиком ищется как имя метки; сейчас указывается сама метка, например `threat:malware`).  
3. Низкая доля распознавания: сначала проверьте, не попадает ли трафик не в ту сетевую ветвь (TCP/UDP), затем — не слишком ли короткий первый пакет, из-за чего истекает тайм-аут.
