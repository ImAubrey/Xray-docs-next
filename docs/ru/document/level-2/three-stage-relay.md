# Настройка трёхступенчатого реле

**Inbound → Distributor → Outbound** соответствует процессам `ingress-native`, `distributor` и `landing`. На выходном узле локальное входящее подключение Acore аутентифицирует пользователя, а выбранное исходящее подключение Acore соединяется с целью.

```text
Клиент VLESS → ingress-native ── WSS / mTLS ── distributor
                                             │
                                             │ WSS / mTLS
                                             ▼
         Назначение ← исходящий Acore ← входящий VLESS Acore ← landing
```

Название `redistributer` в некоторых инструкциях означает процесс `distributor`. При подключении панели выходной acore-backend может использовать Redis для учёта числа устройств между узлами.

| Ступень | Программа | Задача |
| --- | --- | --- |
| Inbound | `ingress-native` | Принимает клиентские соединения и передаёт байты и наблюдаемый адрес клиента по постоянным сеансам MUX |
| Distributor | `distributor -mux-config` | Проверяет идентификатор входного процесса и привязку, выбирает фиксированный выходной узел или применяет политику |
| Outbound | `landing -mux-config` и Acore | Подключается к локальному сервису по имени и может записать заголовок PROXY. Acore аутентифицирует пользователя и соединяется с целью |

## Подготовка локального примера

Пример использует **прозрачную передачу открытого VLESS, фиксированный выходной узел и активный MUX** на одной машине. Он основан на реализации MUX от 29 ноября 2026 года. При наличии исходников поместите каталоги `acore`, `acore-inbound` и `acore-forwarding` в общий родительский каталог и соберите программы с Go 1.26. Готовые бинарные файлы можно положить в `relay-demo/bin`. Остальные команды запускайте из `relay-demo`.

```bash
mkdir -p relay-demo/bin
go -C acore-inbound/native build -trimpath -o ../../relay-demo/bin/ingress-native ./cmd/ingress-native
go -C acore-forwarding build -trimpath -o ../relay-demo/bin/ ./cmd/distributor ./cmd/landing
go -C acore/go-main build -trimpath -o ../../relay-demo/bin/acore ./main
cd relay-demo
bash ../acore-forwarding/examples/loopback/issue-certificates.sh
```

Скрипт выпускает демонстрационный УЦ и отдельные сертификаты процессов. При рабочем развёртывании храните закрытый ключ УЦ на машине подписания. Каждому процессу нужны сертификат УЦ, собственный сертификат и ключ. URI SAN должен совпадать с ролью и идентификатором. В примере это `spiffe://starbridge/ingress/edge-a`, `spiffe://starbridge/distributor/dist-a` и `spiffe://starbridge/landing/42`.

### Конфигурация Inbound

Сохраните как `ingress.json`. Поле `binding` соответствует ключу в `bindings` Distributor. В режиме `passthrough` входной процесс переносит TCP-байты клиента через логический поток `raw`. Пользователи настраиваются во входящем подключении VLESS Acore на выходном узле. Для разных машин задайте в `distributor_address` доступный с входной машины адрес Distributor.

```json
{
  "id": "edge-a",
  "listen": "127.0.0.1:17443",
  "binding": "entry-9",
  "distributor_id": "dist-a",
  "distributor_address": "127.0.0.1:47400",
  "carrier": "wss",
  "tls": {
    "ca": "pki/ca.crt",
    "cert": "pki/ingress-edge-a.crt",
    "key": "pki/ingress-edge-a.key"
  },
  "passthrough": true
}
```

### Конфигурация Distributor

Сохраните как `distributor.json`. Поле `ingress` должно совпадать с `id` входного процесса, `landing` должно присутствовать в `landings`, а `service` — в `services` выходного узла. В примере `mux: "deny"` включает отдельную проверку клиентских запросов. Внутренние каналы продолжают использовать сеансы MUX. Отключите клиентский Mux.Cool.

```json
{
  "id": "dist-a",
  "listen": "127.0.0.1:47400",
  "tls": {
    "ca": "pki/ca.crt",
    "cert": "pki/distributor-dist-a.crt",
    "key": "pki/distributor-dist-a.key"
  },
  "bindings": {
    "entry-9": {
      "ingress": "edge-a",
      "landing": "42",
      "transparency": {
        "protocol": "vless",
        "decryption": "none",
        "service": "vless-in",
        "mux": "deny"
      }
    }
  },
  "landings": {
    "42": {}
  }
}
```

### Конфигурация Outbound

Сохраните как `landing.json`. В режиме `active` выходной узел подключается к Distributor по `address`. В пассивном режиме задайте `mode: "passive"` и локальный адрес прослушивания на выходном узле, а для соответствующего элемента `landings` укажите `passive_address` на Distributor.

```json
{
  "id": "42",
  "distributor_id": "dist-a",
  "mode": "active",
  "address": "127.0.0.1:47400",
  "tls": {
    "ca": "pki/ca.crt",
    "cert": "pki/landing-42.crt",
    "key": "pki/landing-42.key"
  },
  "services": {
    "vless-in": {
      "address": "127.0.0.1:10443",
      "proxy_protocol": 2
    }
  }
}
```

На той же машине сохраните `landing-vless.json`. Входящее подключение VLESS Acore слушает loopback и использует `acceptProxyProtocol` для заголовка PROXY v2. Правила блокируют соединения с портом сервиса и адресами loopback. При использовании сниффинга установите `routeOnly: true`, чтобы сохранить адрес назначения из запроса, по которому принимал решение Distributor.

```json
{
  "inbounds": [
    {
      "tag": "vless-in",
      "listen": "127.0.0.1",
      "port": 10443,
      "protocol": "vless",
      "settings": {
        "clients": [{"id": "00000000-0000-4001-8000-000000000001"}],
        "decryption": "none"
      },
      "streamSettings": {
        "network": "tcp",
        "sockopt": {"acceptProxyProtocol": true}
      }
    }
  ],
  "outbounds": [
    {"tag": "direct", "protocol": "freedom"},
    {"tag": "block", "protocol": "blackhole"}
  ],
  "routing": {
    "rules": [
      {"port": "10443", "outboundTag": "block"},
      {"ip": ["127.0.0.0/8", "::1/128", "0.0.0.0/8", "::/128"], "outboundTag": "block"}
    ]
  }
}
```

### Проверка и запуск

```bash
./bin/ingress-native -check -config ingress.json
./bin/distributor -check -mux-config distributor.json
./bin/landing -check -mux-config landing.json
./bin/acore run -test -c landing-vless.json
```

Запустите четыре команды в разных терминалах из одного демонстрационного каталога в указанном порядке.

```bash
./bin/acore run -c landing-vless.json
./bin/distributor -mux-config distributor.json
./bin/landing -mux-config landing.json
./bin/ingress-native -config ingress.json
```

На клиенте укажите `127.0.0.1:17443`, UUID из примера, TCP, `encryption=none` и `security=none`. Оставьте flow пустым и отключите клиентский Mux. Проверьте ответ HTTP-сервиса, доступного с выходного узла по адресу вне loopback. Если Inbound не слушает, проверьте адрес и порт. Если у Landing нет сеанса, проверьте адрес Distributor, идентификаторы сертификатов и УЦ. Если сеансы установлены, а VLESS не работает, проверьте имя сервиса, входящее подключение VLESS и параметры PROXY с обеих сторон.

## XBoard и распределение по политике

- Зарегистрируйте Distributor `dist-a` в режиме MUX и назначьте ему выходной узел. Зарегистрируйте Inbound `edge-a`, выберите его Distributor и сопоставьте публичный адрес с адресом прослушивания. Для пользователей подписки выберите прямой пропуск трафика. На выходном узле задайте имя сервиса, порт на loopback и версию PROXY. Локальный acore-backend получает пользователей и учитывает их трафик через UniProxy.
- Запускайте `relayctl -runtime mux` с нужной ролью `-role ingress`, `-role distributor` или `-role landing`. Укажите `-panel`, `-id`, `-token-file`, `-base` и `-output`. На входной машине передайте путь к `ingress-native` в `-native-check`. Локальные TLS-материалы остаются в шаблонах `examples/panel/`. Снимки содержат привязки, выходные узлы и сервисы.
- Для выбора группы по значению маршрута VLESS, домену или IP задайте `policy_file` на Distributor. Прозрачная передача сохраняет адрес назначения, а Acore на выходном узле разрешает имя и устанавливает соединение. Для группы задайте `dns.mode: "landing"`. Чтобы использовать `vless_routes` для контроля доступа, укажите разрешённых пользователей и значения маршрутов на Distributor. Пример находится в `examples/transparent/distributor-policy.json` исходников пересылки.

Локальный пример использует открытый VLESS. Для публичного развёртывания можно применять VLESS Encryption с завершением шифрования на Distributor. Для обработки клиентского TLS, REALITY или AXPath на выходном узле используйте прежний режим L4 с отдельным каналом на соединение. Он поддерживает отдельные привязки UDP. См. `README.md` и `examples/loopback/` в исходниках пересылки.

## Как связаны компоненты в коде

| Участок | Поведение кода | Файлы |
| --- | --- | --- |
| Inbound → Distributor | `passthroughListener.forward` берёт адрес клиента и вызывает `Edge.Open` с привязкой, адресом и флагом `raw`. Пул повторно использует несущий сеанс, а поток передаёт байты в обе стороны. | `acore-inbound/native/passthrough.go`, `acore-forwarding/streammux/pool.go` |
| Решение Distributor | `forward` сверяет подтверждённый через mTLS идентификатор Inbound с привязкой. `forwardTransparent` при необходимости читает запрос VLESS, выбирает узел и отправляет `Dial{Service, Source}`. Прочитанные байты воспроизводятся при пересылке. Для фиксированной привязки без политики и ограничений пользователя или клиентского Mux возможна прямая пересылка. | `acore-forwarding/muxrelay/distributor.go`, `acore-forwarding/muxrelay/transparent.go` |
| Outbound → назначение | `landing.dial` читает `Dial`. `dialService` выбирает локальный сервис и при необходимости пишет заголовок PROXY. Acore аутентифицирует пользователя VLESS и передаёт соединение локальному диспетчеру для выбора исходящего подключения. | `acore-forwarding/muxrelay/landing.go`, `acore-forwarding/muxrelay/landing_service.go`, `go-main/proxy/vless/inbound/inbound.go` |
| Синхронизация | `relayctl` объединяет снимки HTTP с локальными шаблонами, проверяет результат и атомарно заменяет файлы конфигурации. Inbound и Distributor загружают свои конфигурации. | `acore-forwarding/cmd/relayctl/mux.go` |
