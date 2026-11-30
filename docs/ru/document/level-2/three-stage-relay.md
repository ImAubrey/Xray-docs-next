# Серверная архитектура из трёх отдельных компонентов

Acore разделяет сервер на **входной узел (Inbound), распределитель (Distributor) и выходной узел (Outbound)**. Входной узел принимает клиентские соединения. Распределитель выбирает выходной узел. На выходном узле локальный Acore аутентифицирует пользователя VLESS и подключается к цели. Все три компонента можно запустить на одной машине.

```text
Клиент
  │ VLESS TCP
  ▼
Входной узел ingress-native :17443
  │ WSS + mTLS
  ▼
Распределитель distributor :47400
  │ WSS + mTLS, в активном режиме соединение создаёт выходной узел
  ▼
landing → PROXY v2 → локальный VLESS Acore :10443 → исходящий Acore → цель
```

Название `redistributer` в некоторых инструкциях означает процесс `distributor`. Выходной acore-backend может использовать Redis для учёта числа устройств между узлами при подключении к панели.

## Согласуйте три конфигурации

Пример проверяет **открытый VLESS в режиме прямого пропуска с фиксированным выходным узлом 42** на loopback одной машины. Используется реализация MUX от 29 ноября 2026 года. Для проверки панель XBoard не требуется.

| Где запускать | Программа и файл | Соединение в примере |
| --- | --- | --- |
| Входной узел | `ingress-native` читает `ingress.json` | Слушает `127.0.0.1:17443` и пересылает клиентские байты распределителю |
| Распределитель | `distributor` читает `distributor.json` | Слушает `127.0.0.1:47400` и направляет `entry-9` на узел 42 |
| Выходной узел | `landing` читает `landing.json` | Подключается к распределителю и передаёт принятые потоки локальному сервису `vless-in` |
| Выходной узел | `acore` читает `landing-vless.json` | Слушает `127.0.0.1:10443`, аутентифицирует пользователя и подключается к цели |

При настройке сверьте следующие значения.

| Значение | Связанные поля |
| --- | --- |
| `dist-a` | `id` распределителя и `distributor_id` входного и выходного узлов |
| `edge-a` и `entry-9` | `id` входного узла совпадает с `ingress` привязки. `binding` совпадает с ключом в `bindings` распределителя |
| `42` | `id` выходного узла, `landing` в привязке и ключ в `landings` распределителя |
| `vless-in` | `transparency.service` в привязке совпадает с ключом в `services` выходного узла. Локальный Acore принимает соединение на адресе и порте сервиса |

При развёртывании на разных машинах задайте доступный внутренний адрес в `listen` распределителя. Укажите его в `distributor_address` входного узла и `address` активного выходного узла. Входной `listen` должен быть доступен клиентам. Процесс `landing` и его сервис VLESS Acore оставьте на одной машине с локальным прослушиванием через loopback.

## Подготовьте программы и сертификаты

Создайте каталог `relay-demo` и положите `ingress-native`, `distributor`, `landing` и `acore` из пакета поставки в `relay-demo/bin/`. Остальные команды выполняйте из `relay-demo`.

::: details Сборка из локальных исходников
При наличии исходников поместите `acore`, `acore-inbound` и `acore-forwarding` под общий родительский каталог. Используйте Go 1.26 и запустите команды в родительском каталоге.

```bash
mkdir -p relay-demo/bin
go -C acore-inbound/native build -trimpath -o ../../relay-demo/bin/ingress-native ./cmd/ingress-native
go -C acore-forwarding build -trimpath -o ../relay-demo/bin/ ./cmd/distributor ./cmd/landing
go -C acore/go-main build -trimpath -o ../../relay-demo/bin/acore ./main
cd relay-demo
```
:::

Внутренние соединения WSS используют mTLS для проверки сертификатов процессов и URI SAN. Bash и OpenSSL могут выпустить демонстрационные сертификаты в новом каталоге без `pki/`. При рабочем развёртывании храните закрытый ключ УЦ на машине подписания. Каждому процессу передавайте сертификат УЦ, его собственный сертификат и ключ.

::: details Выпуск демонстрационных сертификатов
```bash
(
  set -euo pipefail
  umask 077
  mkdir pki

  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes \
    -days 7 -subj '/CN=Acore Relay Demo CA' \
    -addext 'basicConstraints=critical,CA:TRUE' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -keyout pki/ca.key -out pki/ca.crt

  issue_identity() {
    local role="$1"
    local id="$2"
    local file="pki/$role-$id"

    openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes \
      -subj "/CN=$role-$id" -keyout "$file.key" -out "$file.csr"
    openssl x509 -req -in "$file.csr" -days 7 \
      -CA pki/ca.crt -CAkey pki/ca.key -CAcreateserial \
      -extfile <(printf '%s\n' \
        'basicConstraints=critical,CA:FALSE' \
        'keyUsage=critical,digitalSignature' \
        'extendedKeyUsage=serverAuth,clientAuth' \
        "subjectAltName=URI:spiffe://starbridge/$role/$id") \
      -out "$file.crt"
  }

  issue_identity ingress edge-a
  issue_identity distributor dist-a
  issue_identity landing 42
)
```
:::

## Запишите четыре файла

### Входной узел

Сохраните как `ingress.json`. В режиме `passthrough: true` входной процесс передаёт исходные байты клиента через внутренний сеанс. UUID пользователя указывается во входящем подключении Acore на выходном узле.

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

### Распределитель

Сохраните как `distributor.json`. Привязка `entry-9` принимает потоки от входного узла `edge-a`, проверенного по сертификату, и отправляет их сервису `vless-in` узла `42`. Параметр `mux: "deny"` отклоняет клиентский Mux.Cool, чтобы проверять каждое соединение отдельно. Два внутренних канала продолжают повторно использовать свои сеансы MUX.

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

### Процесс пересылки на выходном узле

Сохраните как `landing.json`. В активном режиме выходной узел подключается к распределителю по `address` и принимает потоки в том же сеансе.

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

Для пассивного режима задайте `mode: "passive"` и локальный адрес прослушивания. На распределителе укажите доступный адрес выходного узла в `landings["42"].passive_address`.

### Локальный Acore на выходном узле

Сохраните как `landing-vless.json`. Адрес прослушивания должен совпадать с `services.vless-in.address`. Сочетайте `proxy_protocol: 2` на процессе `landing` с `acceptProxyProtocol: true` на входящем подключении Acore. Так Acore получает исходный адрес, наблюдаемый входным узлом.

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

Правила примера блокируют соединения с локальным портом сервиса и целями на loopback. При включении сниффинга задайте `routeOnly: true`, чтобы сохранить адрес назначения, проверенный распределителем.

## Проверьте конфигурации и отправьте запрос

Перед запуском проверьте все четыре файла. Первые три команды также проверяют внутренние сертификаты. Acore при успехе выводит `Configuration OK.`.

```bash
./bin/ingress-native -check -config ingress.json
./bin/distributor -check -mux-config distributor.json
./bin/landing -check -mux-config landing.json
./bin/acore run -test -c landing-vless.json
```

Запустите команды в указанном порядке в отдельных терминалах из каталога `relay-demo`.

```bash
./bin/acore run -c landing-vless.json
./bin/distributor -mux-config distributor.json
./bin/landing -mux-config landing.json
./bin/ingress-native -config ingress.json
```

На клиенте укажите `127.0.0.1:17443`, UUID из примера, TCP, `encryption=none` и `security=none`. Оставьте flow пустым и отключите клиентский Mux.

::: details Проверка через клиент Acore и curl
Сохраните конфигурацию как `client.json` и в ещё одном терминале запустите `./bin/acore run -c client.json`.

```json
{
  "inbounds": [
    {
      "listen": "127.0.0.1",
      "port": 17809,
      "protocol": "socks"
    }
  ],
  "outbounds": [
    {
      "protocol": "vless",
      "settings": {
        "address": "127.0.0.1",
        "port": 17443,
        "encryption": "none",
        "id": "00000000-0000-4001-8000-000000000001"
      },
      "streamSettings": {
        "network": "tcp",
        "security": "none"
      },
      "mux": {
        "enabled": false
      }
    }
  ]
}
```

Укажите URL тестового HTTP-сервиса с адресом вне loopback, доступного с выходного узла. Проверьте, что ответ приходит от этого сервиса.

```bash
curl -fsS --proxy socks5h://127.0.0.1:17809 http://192.0.2.10:18080/
```
:::

| Симптом | Что проверять сначала |
| --- | --- |
| Входной узел не слушает порт | Убедитесь, что IP из `listen` принадлежит машине и порт свободен |
| Входной или выходной узел не устанавливает внутренний сеанс | Проверьте адрес распределителя, УЦ, URI SAN сертификатов и идентификаторы |
| Внутренние сеансы установлены, а клиент не работает | Сверьте привязку, имя сервиса, прослушивание Acore на `10443` и настройки PROXY с обеих сторон |
| Недоступна отдельная цель | Проверьте доступность с выходного узла и правила исходящего подключения для loopback и порта |

## Подключите XBoard

Сначала проверьте фиксированный выходной узел, затем настройте получение конфигураций из панели.

1. Зарегистрируйте распределитель `dist-a`, включите MUX и назначьте выходной узел `42`.
2. Зарегистрируйте входной узел `edge-a` с распределителем `dist-a`. Сопоставьте публичный адрес с адресом локального прослушивания. Для пользователей подписки выберите прямой пропуск трафика.
3. Укажите имя сервиса, порт loopback и версию PROXY на выходном узле. Локальный acore-backend получает пользователей через UniProxy и учитывает их трафик.
4. Запустите `relayctl` для каждой роли. Оставьте сертификаты и параметры машины в шаблоне. Рабочий файл создаётся из проверенного снимка. Используйте отдельные файлы для каждой роли и при запуске на одной машине.

Поместите программу синхронизации `relayctl` в `bin/`. Ниже показана разовая синхронизация входного узла. Укажите URL панели и свои пути. Подготовьте файл токена и локальный шаблон. Для непрерывной синхронизации уберите `-once`.

```bash
./bin/relayctl -panel https://panel.example.test -runtime mux -role ingress -id edge-a \
  -token-file ingress.token -base ingress.base.json -output ingress.json \
  -native-check ./bin/ingress-native -once
```

Для распределителя используйте `-role distributor -id dist-a`, для выходного узла — `-role landing -id 42`. У каждой роли свои файлы токена, шаблона и результата. Флаг `-native-check` используется на входном узле.

Для выбора группы по маршруту VLESS, домену или IP укажите `policy_file` на распределителе. Прозрачные потоки сохраняют адрес назначения для разрешения и подключения на выходном узле. В группе используйте `dns.mode: "landing"`. Для контроля доступа по `vless_routes` задайте разрешённых пользователей и значения маршрутов.

Пример на loopback использует открытый VLESS. Для публичного развёртывания можно завершать VLESS Encryption на распределителе. Чтобы обрабатывать исходный клиентский TLS, REALITY или AXPath на выходном узле, используйте прежний режим L4 с отдельным каналом на соединение.

## Путь одного соединения в коде

### Входной узел открывает логический поток

В `native/passthrough.go` метод `passthroughListener.forward` читает адрес клиента и вызывает `Edge.Open` с привязкой, адресом и флагом `raw`. Модуль пересылки в `streammux/pool.go` выбирает доступный внутренний сеанс. Логический поток передаёт байты в обе стороны.

### Распределитель проверяет привязку и выбирает узел

В `muxrelay/distributor.go` функция `forward` читает метаданные и сверяет идентификатор входного узла, подтверждённый через mTLS, с привязкой. Она вызывает `forwardTransparent` из `muxrelay/transparent.go`. При `mux: "deny"` пример проверяет заголовок VLESS перед открытием потока к узлу 42. Сообщение `Dial` передаёт имя сервиса и адрес клиента. Распределитель пересылает прочитанные байты в исходном порядке.

### Выходной узел передаёт соединение в Acore

Метод `landing.dial` в `muxrelay/landing.go` читает `Dial`. Метод `dialService` в `muxrelay/landing_service.go` находит адрес loopback в `services`, пишет заголовок PROXY v2 и передаёт байты VLESS. Входящее подключение в `go-main/proxy/vless/inbound/inbound.go` аутентифицирует пользователя и передаёт соединение локальному Dispatcher. В примере к цели подключается исходящий `freedom`.

Синхронизация панели находится в `cmd/relayctl/mux.go`. Она объединяет и проверяет локальные шаблоны и снимки, затем атомарно заменяет рабочие файлы. Пользовательский трафик проходит по трём описанным шагам.
