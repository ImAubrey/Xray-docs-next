# Командные аргументы

::: tip
Acore использует команды и аргументы в стиле Go: `acore <команда> [аргументы]`. Аргументы можно записывать как `-name value`, `-name=value` или `--name=value`. Логический аргумент включается просто указанием флага (`-test`), а выключается записью вида `-json=false`.
:::

## Базовые команды

Команда `acore help` выводит список всех команд с кратким описанием:

```
Acore is a platform for building proxies.

Usage:

        acore <command> [arguments]

The commands are:

        run          Run Acore with config, the default command
        version      Show current version of Acore
        api          Call an API in an Acore process
        convert      Convert configs
        tls          TLS tools
        uuid         Generate UUIDv4 or UUIDv5 (VLESS)
        x25519       Generate key pair for X25519 key exchange (REALITY, VLESS Encryption)
        wg           Generate key pair for X25519 key exchange (WireGuard)
        mldsa65      Generate key pair for ML-DSA-65 post-quantum signature (REALITY)
        mlkem768     Generate key pair for ML-KEM-768 post-quantum key exchange (VLESS Encryption)
        vlessenc     Generate decryption/encryption json pair (VLESS Encryption)

Use "acore help <command>" for more information about a command.
```

`acore help <команда>` (например, `acore help run` или `acore help api adi`) показывает подробную справку по команде; для команд с подкомандами можно также писать `acore api help`.

Совместимые формы вызова:

- Запуск `acore` без аргументов эквивалентен `acore run`.
- Если первый аргумент начинается с `-`, он считается аргументом `acore run`: например, `acore -c config.json` эквивалентно `acore run -c config.json`.
- `acore -version` эквивалентно `acore version`, а `acore -h` — `acore help`.

## acore run

Запускает Acore с одним или несколькими файлами конфигурации. Это команда по умолчанию.

Использование:

```
acore run [-c config.json] [-confdir dir] [-format auto|json|yaml|toml|protobuf] [-test] [-dump] [-json-to-yaml] [-yaml-to-json] [-src file|dir] [-dst file|dir] [-yaml-flip n] [-yaml-no-alias] [-multi]
```

При запуске Acore сначала выводит информацию о версии, затем загружает конфигурацию. Если конфигурацию не удаётся загрузить или не удаётся создать экземпляр ядра, выводится `Failed to start: ...`, и процесс завершается с кодом `23` (именно этому случаю соответствует `RestartPreventExitStatus=23` в unit-файле systemd). При получении `SIGINT` или `SIGTERM` во время работы процесс завершается штатно.

### Описание параметров

`-config=` / `-c=`

Указывает файл конфигурации. Параметр можно повторять несколько раз; файлы объединяются в порядке указания (правила слияния см. в разделе [Настройка с помощью нескольких файлов](/ru/config/features/multiple.md)). Источником конфигурации может быть:

- путь к локальному файлу;
- `stdin:` — чтение из стандартного ввода;
- URL, начинающийся с `http://` или `https://`, — загрузка через HTTP GET (тайм-аут 30 секунд, ожидается ответ 200);
- `http+unix:///path/to/xxx.sock/путь` — HTTP-запрос через Unix-сокет; имя файла сокета должно оканчиваться на `.sock`.

При `-format=auto` (по умолчанию) Acore определяет формат по расширению:

- `*.json` / `*.jsonc` → JSON (оба допускают комментарии `//` и `/* */`)
- `*.yaml` / `*.yml` → YAML
- `*.toml` → TOML
- `*.pb` → Protobuf (допускается только один файл)
- `stdin:` → JSON

Если формат нельзя определить по расширению (например, для URL без расширения), его нужно указать через `-format`.

`-confdir=`

Указывает каталог с несколькими фрагментами конфигурации. Acore читает из этого каталога (без подкаталогов) файлы с расширениями `.json`, `.jsonc`, `.yaml`, `.yml`, `.toml`, объединяет их в порядке имён файлов и добавляет после файлов, указанных через `-c`.

- `acore.ui.json`, `acore.ui.yaml`, `acore.ui.yml` — это файлы состояния панели и metrics; как конфигурация они не загружаются.
- Если указан `-format=json|yaml|toml`, загружаются только файлы соответствующего формата.
- Если указанный каталог не существует, ошибки не возникает — он просто игнорируется.

::: warning
Если в `confdir` одновременно есть файлы JSON (`*.json`/`*.jsonc`) и YAML (`*.yaml`/`*.yml`), Acore сразу завершится с ошибкой.
:::

`-format=`

Формат файлов конфигурации: `auto` (по умолчанию), `json`, `yaml`, `toml`, `protobuf`. При значении, отличном от `auto`, все файлы `-c/-config` разбираются в указанном формате.

`-test`

Только проверяет конфигурацию: загружает её и создаёт экземпляр ядра, но не запускает сервисы. При успехе выводит `Configuration OK.` и завершается с кодом `0`, при ошибке — с кодом `23`.

`-dump`

Выводит объединённую конфигурацию (JSON) и завершается, не запуская сервисы. Перед выводом выполняется та же постобработка, что и при обычном запуске: например, подписки, которым не нужно управление во время работы (`subscription-inbound` пуст, у подписки не задан `interval`/`cron` и не включён `observatory`), загружаются и разворачиваются при загрузке конфигурации. Блок `subscription`, оставшийся пустым после разворачивания, в вывод не попадает; подписки, требующие управления во время работы, в выводе сохраняются. Подробнее см. раздел [Подписка](/ru/config/subscription.md). `-dump` определяет формат по расширению и обрабатывает только файлы `.json`/`.jsonc`/`.yaml`/`.yml`/`.toml`; protobuf и `stdin:` не поддерживаются.

```bash
acore run -dump -confdir /usr/local/etc/acore/
```

`-json-to-yaml` / `-yaml-to-json`

Преобразует конфигурацию в YAML / JSON, записывает результат в файл и завершается, не запуская сервисы. Эти флаги нельзя использовать вместе, и для обоих обязательно указывать `-src` и `-dst`; при преобразовании читается только `-src`, а `-c` и `-confdir` игнорируются. Результат — конфигурация после слияния и постобработки; `subscription` обрабатывается так же, как при `-dump`. Входные форматы: JSON, YAML, TOML; protobuf не поддерживается.

`-src=`

Источник для преобразования: файл, каталог или `stdin:`. Если указан каталог, файлы конфигурации в нём читаются в порядке имён и объединяются (по тем же правилам, что и `-confdir`).

`-dst=`

Куда записать результат преобразования:

- существующий файл или путь, оканчивающийся на `.json`, `.yaml`, `.yml`, — запись прямо в этот файл;
- в остальных случаях путь считается каталогом (при отсутствии создаётся автоматически): если `-src` — каталог, результат записывается в `<dst>/config.yaml` (или `config.json`); если `-src` — файл, результат записывается в `<dst>/<имя исходного файла>.yaml` (или `.json`), например `server.json` → `server.yaml`;
- если `-src` равен `stdin:`, указывайте в `-dst` путь к файлу.

`-multi`

Если `-src` — каталог, каждый файл в нём преобразуется отдельно и записывается в одноимённый файл в каталоге `-dst` (с расширением целевого формата), а не объединяется в один файл. В этом случае `-dst` должен быть каталогом. Если `-src` — файл, флаг ни на что не влияет.

`-yaml-flip=`

Уровень вложенности для flow style в выводе YAML. Значение по умолчанию `0` означает, что везде используется block style (без записей вида `{}` и `[]`); при значении `N` (N > 0) отображения и последовательности на глубине `N` и больше выводятся в flow style. Действует только на вывод YAML.

`-yaml-no-alias`

При выводе YAML раскрывает якоря и псевдонимы (`&`, `*`) в обычные значения — для инструментов, которые не поддерживают псевдонимы YAML.

::: tip Канонические имена полей
Если при преобразовании в YAML явно указан `-format`, Acore заменяет совместимые имена полей каноническими: в правилах маршрутизации `outboundTag`/`balancerTag` → `destination`, `domains` → `domain`, `source` → `sourceIP`; в настройках наблюдения `testURL`/`probeURL` → `testUrl`, `probeInterval` → `interval`, `failed-interval` → `failedInterval`.
:::

Примеры преобразования:

```bash
# Указать входной и выходной файлы
acore run -json-to-yaml -src config.json -dst config.yaml

# Вывод в каталог (запишет out/config.yaml)
acore run -json-to-yaml -src config.json -dst ./out

# Источник — каталог (после слияния запишет out/config.yaml)
acore run -json-to-yaml -src ./confs -dst ./out

# Источник — каталог, каждый файл преобразуется отдельно в out/
acore run -json-to-yaml -multi -src ./confs -dst ./out

# Чтение из STDIN (нужно явно указать stdin:)
cat config.json | acore run -json-to-yaml -src stdin: -dst config.yaml

# Обратное преобразование YAML в JSON
acore run -yaml-to-json -src config.yaml -dst config.json
```

::: tip Порядок поиска конфигурации
Acore определяет, какую конфигурацию загрузить, в следующем порядке:

1. Файлы, указанные через `-c/-config`, плюс файлы из каталога `-confdir`. Если `-confdir` не указан (или каталог не существует), вместо него используется каталог из переменной окружения `acore.location.confdir` (`ACORE_LOCATION_CONFDIR`). Если в итоге найден хотя бы один файл, загружаются только эти файлы.
2. Иначе в рабочем каталоге по очереди ищутся `config.json`, `config.jsonc`, `config.toml`, `config.yaml`, `config.yml`; используется первый найденный.
3. Иначе используется `config.json` в каталоге из переменной окружения `acore.location.config` (`ACORE_LOCATION_CONFIG`); если переменная не задана — в каталоге исполняемого файла.
4. Если ничего не найдено, конфигурация читается из STDIN (эквивалентно `-c stdin:`, разбирается как JSON).

Переменные окружения вышестоящего проекта `xray.location.*` / `XRAY_*` не читаются. Другие переменные окружения см. в разделе [Переменные среды](/ru/config/features/env.md).
:::

## acore version

Выводит версию Acore, версию Go, операционную систему, архитектуру и другую информацию.

Использование:

```
acore version
```

Пример вывода:

```
Acore 2026.11.29 (Acore, Penetrates Everything.) <build> (<версия Go> <os>/<arch>)
A unified platform for anti-censorship.
```

- Номер версии: начиная с v2026.11.29 это дата выпуска `YYYY.MM.DD`, то есть дата из тега выпуска (`vYYYY.MM.DD`). Выпуски v2026.11.25 и более ранние, а также программы, самостоятельно собранные из более старых исходников без этого изменения, показывают номер базовой версии upstream Xray-core `25.12.8`, от которой произошёл Acore. Поля `min`/`max` объекта [`version`](/ru/config/version.md) верхнего уровня конфигурации сравниваются с показанным здесь номером версии.
- `<build>` — хеш коммита, встроенный при сборке: для пакетов из Releases он формируется командой `git describe --always --dirty`; при самостоятельной сборке без этого параметра отображается `Custom`.

## acore api

Вызывает gRPC API работающего экземпляра Acore. Предварительно нужно включить [API](/ru/config/api.md) в конфигурации и перечислить в `api.services` сервисы, которые нужны используемой подкоманде.

Использование:

```
acore api <подкоманда> [аргументы]
```

Все подкоманды поддерживают следующие параметры:

- `-s`, `-server <адрес:порт>` — адрес сервиса API, по умолчанию `127.0.0.1:8080`.
- `-t`, `-timeout <секунды>` — тайм-аут вызова, по умолчанию `3`.

::: warning
`acore api` подключается к сервису API по gRPC без шифрования и без аутентификации. API должен слушать только локальный loopback-адрес или доверенную внутреннюю сеть.
:::

Подкоманды, читающие файлы конфигурации (`adi`, `ado`, `adu`, `adrules`, `rmi`, `rmo`), принимают путь к локальному файлу, `stdin:` или URL `http(s)://`. Файл должен быть в формате JSON (со структурой полной конфигурации; из него читаются только `inbounds`, `outbounds` или `routing`). Если файл не указан, `adi`, `ado`, `adrules`, `rmi` и `rmo` читают данные из стандартного ввода.

| Подкоманда | Назначение | Аргументы | Нужный сервис |
| :--- | :--- | :--- | :--- |
| `restartlogger` | Перезапустить модуль журналирования | — | `LoggerService` |
| `stats` | Получить значение одного счётчика статистики | `-name <имя счётчика>`, `-reset` — обнулить после чтения | `StatsService` |
| `statsquery` | Найти счётчики по шаблону имени | `-pattern <шаблон>`, `-reset` — обнулить после чтения | `StatsService` |
| `statssys` | Получить статистику среды выполнения (время работы, число горутин, память, GC и т. д.) | — | `StatsService` |
| `statsonline` | Получить текущее число онлайн-сессий пользователя | `-email <пользователь>` | `StatsService` |
| `statsonlineiplist` | Получить онлайн-IP пользователя и время последнего обращения с каждого | `-email <пользователь>` | `StatsService` |
| `statsgetallonlineusers` | Перечислить всех пользователей онлайн | — | `StatsService` |
| `bi` | Показать цель переопределения балансировщика и выбранный им сейчас исходящий | `<balancer tag>`, `-json` — вывод в JSON | `RoutingService` |
| `bo` | Переопределить выбор балансировщика, закрепив за ним указанный исходящий | `-b`/`-balancer <balancer tag>` `<тег исходящего>`; `-r`/`-remove` — отменить переопределение | `RoutingService` |
| `adrules` | Добавить правила маршрутизации | `<файл конфигурации>...`; `-append` — добавить после существующих правил; по умолчанию заменяет все существующие правила маршрутизации и балансировщики | `RoutingService` |
| `rmrules` | Удалить правила маршрутизации по `ruleTag` | `<ruleTag>...` | `RoutingService` |
| `sib` | Блокировка по IP источника: добавляет правило маршрутизации с сопоставлением по `source` | `-outbound <тег исходящего>`, `-inbound <тег входящего>`, `-ruletag <тег правила>` (по умолчанию `sourceIpBlock`), `-reset` — сначала удалить старое правило с тем же тегом; `<IP>...` (обязательно в командной строке, из стандартного ввода не читается) | `RoutingService` |
| `adi` | Добавить входящие | `<файл конфигурации>...` | `HandlerService` |
| `ado` | Добавить исходящие | `<файл конфигурации>...` | `HandlerService` |
| `rmi` | Удалить входящие | `<файл конфигурации\|тег входящего>...` | `HandlerService` |
| `rmo` | Удалить исходящие | `<файл конфигурации\|тег исходящего>...` | `HandlerService` |
| `lsi` | Перечислить входящие | `-isOnlyTags=true` — вернуть только теги | `HandlerService` |
| `lso` | Перечислить исходящие | — | `HandlerService` |
| `adu` | Добавить пользователей во входящие | `<файл конфигурации>...`: для каждого входящего из файла (по его `tag`) добавляются пользователи, у которых указан `email` | `HandlerService` |
| `rmu` | Удалить пользователей из входящего | `-tag <тег входящего>` `<email>...` | `HandlerService` |
| `inbounduser` | Получить пользователей входящего | `-tag <тег входящего>`, `-email <пользователь>` (если не указан, возвращаются все пользователи) | `HandlerService` |
| `inboundusercount` | Получить число пользователей входящего | `-tag <тег входящего>` | `HandlerService` |
| `connections` | Перечислить активные соединения, отслеживаемые Acore | `-per-connection` — выводить каждое соединение отдельно, без объединения по пятёрке параметров | `ConnectionService` |

- Если аргумент `rmi` или `rmo` удаётся прочитать как файл, удаляются все перечисленные в файле теги; иначе сам аргумент считается тегом.
- `adu` поддерживает входящие VMess, VLESS, Trojan и Shadowsocks (включая многопользовательский Shadowsocks 2022); пользователи без `email` пропускаются.
- `connections` — подкоманда, добавленная в Acore.

Примеры:

```bash
acore api stats -s 127.0.0.1:10085 -name "inbound>>>socks-in>>>traffic>>>downlink"
acore api statsquery -s 127.0.0.1:10085 -pattern "user>>>"
acore api adi -s 127.0.0.1:10085 new-inbound.json
acore api rmi -s 127.0.0.1:10085 "tag name"
acore api bo -s 127.0.0.1:10085 -b my-balancer proxy-hk
acore api connections -s 127.0.0.1:10085
```

## acore convert

Преобразует файлы конфигурации в protobuf или typedMessage в JSON.

Использование:

```
acore convert <command> [arguments]

The commands are:

        pb           Convert multiple json configs to protobuf
        json         Convert typedMessage to json
```

### acore convert pb

```
acore convert pb [-outpbfile file] [-debug] [-type] [json file] [json file] ...
```

Объединяет одну или несколько конфигураций (JSON, YAML, TOML — формат определяется по расширению), собирает их и записывает в файл protobuf.

- `-o`, `-outpbfile <файл>` — выходной файл protobuf. Имя файла не должно оканчиваться на расширение файла конфигурации (`.json`, `.yaml`, `.toml` и т. п.).
- `-d`, `-debug` — вывести результат сборки в виде JSON и завершиться (файл не записывается). Используется только для отладки; не применяйте этот вывод как конфигурацию.
- `-t`, `-type` — добавить в отладочный вывод информацию о типах.

Если `-outpbfile` не указан, обязательно нужно указать `-debug`.

```bash
# Объединить три конфигурации в mix.pb
acore convert pb -outpbfile mix.pb c1.json c2.json c3.json

# Просмотреть содержимое mix.pb с помощью -debug
acore convert pb -debug mix.pb

# Запустить Acore с mix.pb (конфигурацию protobuf можно использовать только отдельно)
acore run -c mix.pb

# Подробная справка
acore help convert pb
```

### acore convert json

```
acore convert json [-type] [stdin:] [typedMessage file]
```

Преобразует typedMessage (`{"type": "...", "value": "<base64>"}`) в JSON. `-t`, `-type` добавляет в вывод информацию о типах.

```bash
tmsg='{
  "type": "acore.proxy.shadowsocks.Account",
  "value": "CgMxMTEQBg=="
}'

echo ${tmsg} | acore convert json stdin:
```

Вывод:

```json
{
  "cipherType": "AES_256_GCM",
  "password": "111"
}
```

## acore tls

Инструменты для работы с TLS.

Использование:

```
acore tls <command> [arguments]

The commands are:

        cert          Generate TLS certificates
        ping          Ping the domain with TLS handshake
        certChainHash Calculate TLS certificates hash.
        ech           Generate TLS-ECH certificates
```

### acore tls cert

```
acore tls cert [--ca] [--domain=example.com] [--expire=240h]
```

Генерирует самоподписанный сертификат TLS и закрытый ключ.

- `-domain <домен>` — домен, включаемый в сертификат; можно указать несколько раз.
- `-name <имя>` — Common Name сертификата, по умолчанию `Acore Inc`.
- `-org <имя>` — название организации в сертификате, по умолчанию `Acore Inc`.
- `-ca` — сгенерировать сертификат CA.
- `-json` — вывести в стандартный вывод в виде JSON (два массива строк `certificate` и `key`, которые можно сразу вставить в конфигурацию); включено по умолчанию, отключается через `-json=false`.
- `-file <префикс>` — сохранить сертификат и закрытый ключ в файлы `<префикс>.crt` и `<префикс>.key`.
- `-expire <длительность>` — срок действия, по умолчанию `2160h` (90 дней).

```bash
acore tls cert -domain example.com -file /usr/local/etc/acore/self -json=false
```

### acore tls ping

```
acore tls ping [-ip <ip>] <domain>
```

Выполняет два TLS-рукопожатия с целевым узлом (одно без SNI и без проверки сертификата, другое с SNI и с проверкой сертификата) и выводит согласованную версию TLS, информацию об использовании постквантового обмена ключами (X25519MLKEM768), общую длину цепочки сертификатов и число сертификатов, а также алгоритм подписи, алгоритм открытого ключа и домены листового сертификата.

- `<domain>` может содержать порт, например `example.com:8443`; порт по умолчанию — `443`.
- `-ip <IP>` — подключиться напрямую к этому IP без разрешения домена.

### acore tls certChainHash

```
acore tls certChainHash --cert <cert.pem>
```

Вычисляет хеш цепочки сертификатов PEM (SHA-256 каждого сертификата с последовательным объединением, вывод в Base64) для поля TLS `pinnedPeerCertificateChainSha256`. Значение `-cert` по умолчанию — `fullchain.pem`.

### acore tls ech

```
acore tls ech [--serverName (string)] [--pem] [-i "ECHServerKeys (base64.StdEncoding)"]
```

Генерирует конфигурацию TLS ECH (Encrypted Client Hello). Выводятся два значения в Base64: `ECH config list` (используется в клиентском `echConfigList`) и `ECH server keys` (используется в серверном `echServerKeys`).

- `-serverName <имя>` — публичное имя в конфигурации ECH, по умолчанию `cloudflare-ech.com`.
- `-pem` — выводить в формате PEM (два блока: `ECH CONFIGS` и `ECH KEYS`).
- `-i <ECHServerKeys>` — заново получить ECH config list из существующих серверных ключей.

## acore uuid

Генерирует UUID.

Использование:

```
acore uuid [-i "example"]
```

- Без аргументов — генерирует случайный UUIDv4.
- `-i <строка>` — отображает строку длиной от 1 до 30 байт в фиксированный UUIDv5 (одинаковый ввод всегда даёт одинаковый результат). Если в `id` для VLESS или VMess указана такая короткая строка, Acore преобразует её в UUID по тому же алгоритму.

## acore x25519

Генерирует пару ключей X25519 для REALITY и VLESS Encryption.

Использование:

```
acore x25519 [-i "private key (base64.RawURLEncoding)"] [--std-encoding]
```

- Без аргументов — генерирует случайный закрытый ключ.
- `-i <закрытый ключ>` — вычислить открытый ключ по существующему закрытому.
- `--std-encoding` — использовать для ввода и вывода стандартный Base64 (по умолчанию — URL-безопасный Base64 без дополнения). Для конфигурации REALITY нужна кодировка по умолчанию.

Выводятся три строки:

- `PrivateKey` — закрытый ключ, указывается в серверном `privateKey` REALITY.
- `Password` — открытый ключ, указывается в клиентском `password` REALITY (старое имя поля `publicKey` по-прежнему поддерживается).
- `Hash32` — хеш BLAKE3-256 открытого ключа.

## acore wg

Генерирует пару ключей Curve25519 для WireGuard; ввод и вывод — в стандартном Base64.

Использование:

```
acore wg [-i "private key (base64.StdEncoding)"]
```

Значение `PrivateKey` из вывода указывается в `secretKey` WireGuard, а `Password` (открытый ключ) — в `publicKey` в `peers` на другой стороне.

## acore mldsa65

Генерирует пару ключей постквантовой подписи ML-DSA-65 для REALITY.

Использование:

```
acore mldsa65 [-i "seed (base64.RawURLEncoding)"]
```

- `-i <seed>` — вычислить ключи из существующего 32-байтного seed (URL-безопасный Base64 без дополнения); без этого параметра seed генерируется случайно.
- Значение `Seed` из вывода указывается в серверном `mldsa65Seed` REALITY, а `Verify` — в клиентском `mldsa65Verify`.

## acore mlkem768

Генерирует пару ключей постквантового обмена ключами ML-KEM-768 для VLESS Encryption.

Использование:

```
acore mlkem768 [-i "seed (base64.RawURLEncoding)"]
```

- `-i <seed>` — вычислить ключи из существующего 64-байтного seed (URL-безопасный Base64 без дополнения); без этого параметра seed генерируется случайно.
- Выводятся `Seed` (закрытый ключ сервера), `Client` (открытый ключ для клиента) и `Hash32` (хеш BLAKE3-256 значения `Client`).

## acore vlessenc

Генерирует значения `decryption` (для сервера) и `encryption` (для клиента), которые можно сразу использовать в VLESS Encryption, вида `mlkem768x25519plus.native.600s.<ключ>` и `mlkem768x25519plus.native.0rtt.<ключ>`. В выводе есть два набора — с аутентификацией X25519 и с аутентификацией ML-KEM-768; достаточно использовать один из них, но сервер и клиент должны применять один и тот же способ аутентификации. Обмен временными ключами сам по себе остаётся постквантово-стойким независимо от способа аутентификации.

Использование:

```
acore vlessenc
```
