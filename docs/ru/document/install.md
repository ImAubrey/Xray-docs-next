# Загрузка и установка

Получить Acore можно тремя способами: скачать готовую сборку из [GitHub Releases](https://github.com/ImAubrey/acore/releases), использовать Docker-образ `ghcr.io/imaubrey/acore` или собрать из исходного кода.

::: warning
У Acore нет официального скрипта установки в одну команду, и он не публикуется в менеджерах пакетов apt, Homebrew, AUR, Scoop и т. п. Скрипты установки, пакеты и Docker-образы для Xray, которые можно найти в интернете, устанавливают вышестоящий Xray-core, а не Acore.
:::

## Поддерживаемые платформы

В Releases доступны готовые сборки для следующих систем и архитектур:

- Windows: x86 (32-бит), amd64, arm64
- macOS: amd64 (Intel), arm64 (Apple Silicon)
- Linux: x86, amd64, arm (v5 / v6 / v7), arm64, loong64, mips / mipsle (вместе с вариантом softfloat), mips64 / mips64le, ppc64 / ppc64le, riscv64, s390x
- FreeBSD: x86, amd64, arm v7, arm64
- OpenBSD: x86, amd64, arm v7, arm64
- Android: arm64, amd64

Acore собирается на Go (версия указана в `go-main/go.mod`, сейчас это go 1.26), поэтому минимальные требования к версии операционной системы совпадают с требованиями используемой версии Go — см. [Minimum Requirements](https://go.dev/wiki/MinimumRequirements) в документации Go.

::: tip Windows 7
Текущие версии Go больше не поддерживают Windows 7, поэтому обычные сборки для Windows на Windows 7 не запускаются. В репозитории есть процесс сборки `Acore-win7-64.zip` и `Acore-win7-32.zip` с пропатченным набором инструментов Go (`.github/workflows/release-win7.yml`), но в опубликованных сейчас релизах этих двух пакетов нет.
:::

## Загрузка Acore

Каждая версия называется по дате: тег имеет вид `vYYYY.MM.DD`, название релиза — «Acore vYYYY.MM.DD». Готовые сборки распространяются в виде ZIP-архивов с именами `Acore-<платформа>.zip`; рядом с каждым лежит одноимённый файл контрольных сумм `.dgst`:

| Система | Архитектура | Имя файла |
| :--- | :--- | :--- |
| Linux | amd64 | `Acore-linux-64.zip` |
| Linux | x86 | `Acore-linux-32.zip` |
| Linux | arm64 | `Acore-linux-arm64-v8a.zip` |
| Linux | arm v7 / v6 / v5 | `Acore-linux-arm32-v7a.zip` / `Acore-linux-arm32-v6.zip` / `Acore-linux-arm32-v5.zip` |
| Linux | mips / mipsle | `Acore-linux-mips32.zip` / `Acore-linux-mips32le.zip` |
| Linux | mips64 / mips64le | `Acore-linux-mips64.zip` / `Acore-linux-mips64le.zip` |
| Linux | ppc64 / ppc64le | `Acore-linux-ppc64.zip` / `Acore-linux-ppc64le.zip` |
| Linux | riscv64 / loong64 / s390x | `Acore-linux-riscv64.zip` / `Acore-linux-loong64.zip` / `Acore-linux-s390x.zip` |
| Windows | amd64 / x86 / arm64 | `Acore-windows-64.zip` / `Acore-windows-32.zip` / `Acore-windows-arm64-v8a.zip` |
| macOS | amd64 / arm64 | `Acore-macos-64.zip` / `Acore-macos-arm64-v8a.zip` |
| FreeBSD | amd64 / x86 / arm64 / arm v7 | `Acore-freebsd-64.zip` / `Acore-freebsd-32.zip` / `Acore-freebsd-arm64-v8a.zip` / `Acore-freebsd-arm32-v7a.zip` |
| OpenBSD | amd64 / x86 / arm64 / arm v7 | `Acore-openbsd-64.zip` / `Acore-openbsd-32.zip` / `Acore-openbsd-arm64-v8a.zip` / `Acore-openbsd-arm32-v7a.zip` |
| Android | arm64 / amd64 | `Acore-android-arm64-v8a.zip` / `Acore-android-amd64.zip` |

Точный набор файлов смотрите на странице Release конкретной версии.

Содержимое архива:

- `acore` (в Windows — `acore.exe`): основная программа
- `geoip.dat`, `geosite.dat`: данные классификации IP-адресов и доменов для маршрутизации и DNS, взяты из [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat)
- `README.md`, `LICENSE`: описание и лицензия (MPL-2.0)
- `CONFIG.md`: описание загрузки и слияния конфигурации (входит в публикуемые сейчас пакеты)
- в пакетах для Windows дополнительно есть `acore_no_window.vbs` и `acore_no_window.ps1` — для запуска с `-config config.json` без окна консоли
- в пакетах `linux-mips32` и `linux-mips32le` дополнительно есть `acore_softfloat` — для устройств без аппаратного блока операций с плавающей точкой

Кроме того, в Release есть `acore-flowd-<система>-<архитектура>.zip` (коллектор NetFlow/IPFIX, например `acore-flowd-linux-amd64.zip`) и `acore-dash.zip` (фронтенд панели). Это необязательные компоненты, для работы самого Acore они не нужны.

## Проверка установочного пакета

Для каждого `Acore-<платформа>.zip` есть файл `Acore-<платформа>.zip.dgst`, в котором по порядку записаны дайджесты архива MD5, SHA1, SHA-256 и SHA-512; каждая строка имеет вид `SHA2-256= <дайджест>`. После загрузки сверьте SHA-256:

```bash
f=Acore-linux-64.zip
sha256sum "$f"                       # в macOS: shasum -a 256 "$f"
grep -E '^SHA(2-)?256=' "$f.dgst"   # оба дайджеста должны полностью совпадать
```

Можно также поручить сравнение самой `sha256sum`:

```bash
f=Acore-linux-64.zip
echo "$(grep -E '^SHA(2-)?256=' "$f.dgst" | awk '{print $2}')  $f" | sha256sum -c -
# вывод Acore-linux-64.zip: OK означает, что проверка пройдена
```

К текущим релизам также прилагается файл `SHA256SUMS` со списком SHA-256 всех остальных файлов версии (всех `.zip` и `.dgst`). Скачав его в тот же каталог, что и архивы, можно проверить все загруженные файлы за один раз:

```bash
sha256sum -c --ignore-missing SHA256SUMS
```

В Windows выполните в PowerShell `Get-FileHash .\Acore-windows-64.zip -Algorithm SHA256` и сравните результат со строкой SHA-256 из `.dgst` (PowerShell выводит заглавные буквы, поэтому сравнивайте без учёта регистра).

Для дополнительной уверенности можно самостоятельно собрать программу из соответствующего коммита, как описано в разделе [Сборка из исходного кода](#сборка-из-исходного-кода).

## Установка на Linux

Ниже в качестве примера используется `linux-64`; для других архитектур замените имя файла. Расположение файлов после установки:

| Путь | Содержимое |
| :--- | :--- |
| `/usr/local/bin/acore` | Основная программа |
| `/usr/local/etc/acore/config.json` | Файл конфигурации (можно также положить несколько фрагментов конфигурации в `/usr/local/etc/acore/` и загружать их через `-confdir`) |
| `/usr/local/share/acore/geoip.dat`, `geosite.dat` | Файлы данных маршрутизации |
| `/var/log/acore/access.log`, `error.log` | Журналы (эти пути нужно указать в разделе `log` конфигурации) |

### Ручная установка

1. Скачайте архив и файл контрольных сумм и проверьте их, как описано в разделе [Проверка установочного пакета](#проверка-установочного-пакета):

   ```bash
   curl -LO https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip
   curl -LO https://github.com/ImAubrey/acore/releases/latest/download/Acore-linux-64.zip.dgst
   ```

   `latest` указывает на последнюю стабильную версию. Чтобы скачать конкретную версию, замените `latest/download` на `download/vYYYY.MM.DD`.

2. Распакуйте и установите:

   ```bash
   unzip Acore-linux-64.zip -d acore-pkg
   cd acore-pkg
   sudo install -m 755 acore /usr/local/bin/acore
   sudo install -d /usr/local/share/acore /usr/local/etc/acore
   sudo install -m 644 geoip.dat geosite.dat /usr/local/share/acore/
   sudo install -d -o nobody -g nogroup /var/log/acore
   ```

   ::: tip
   В некоторых дистрибутивах (например, семейства RHEL и Fedora) нет группы `nogroup`; в последней строке замените `nogroup` на `nobody`.
   :::

   В системах, отличных от Windows, Acore ищет `geoip.dat` и `geosite.dat` в следующем порядке: каталог из переменной окружения `ACORE_LOCATION_ASSET` (если она не задана — каталог программы) → `/usr/local/share/acore/` → `/usr/share/acore/` → `/opt/share/acore/`. Поэтому при размещении в `/usr/local/share/acore/` дополнительная настройка не нужна.

3. Запишите конфигурацию в `/usr/local/etc/acore/config.json` (см. [Настройка и запуск](./config.md)) и проверьте её:

   ```bash
   acore run -test -c /usr/local/etc/acore/config.json
   ```

   Вывод `Configuration OK.` означает, что конфигурация загружается.

### Служба systemd

Создайте файл `/etc/systemd/system/acore.service`:

```ini
[Unit]
Description=Acore Service
Documentation=https://github.com/ImAubrey/acore
After=network.target nss-lookup.target

[Service]
User=nobody
CapabilityBoundingSet=CAP_NET_ADMIN CAP_NET_BIND_SERVICE
AmbientCapabilities=CAP_NET_ADMIN CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ExecStart=/usr/local/bin/acore run -c /usr/local/etc/acore/config.json
Restart=on-failure
RestartPreventExitStatus=23
LimitNPROC=10000
LimitNOFILE=1000000

[Install]
WantedBy=multi-user.target
```

Затем включите и запустите службу:

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now acore
systemctl status acore       # состояние службы
journalctl -u acore -e       # вывод при запуске
```

Пояснения:

- Служба работает от имени пользователя `nobody`. `CAP_NET_BIND_SERVICE` позволяет ей слушать порты ниже 1024, а `CAP_NET_ADMIN` нужен функциям, которым требуется это право, например TProxy и `tun`. Сертификаты, конфигурация и другие файлы должны быть доступны пользователю `nobody` для чтения.
- Если конфигурацию не удаётся загрузить, `acore run` завершается с кодом 23, и благодаря `RestartPreventExitStatus=23` systemd не перезапускает службу снова и снова. Исправьте конфигурацию и выполните `systemctl restart acore`.
- Если вы используете несколько фрагментов конфигурации, замените `ExecStart` на `/usr/local/bin/acore run -confdir /usr/local/etc/acore/`.

### Обновление

Замените двоичный файл и перезапустите службу:

```bash
sudo install -m 755 acore /usr/local/bin/acore
sudo systemctl restart acore
acore version
```

### Обновление geodata

Скачайте новые `geoip.dat` и `geosite.dat` из раздела Releases проекта [Loyalsoldier/v2ray-rules-dat](https://github.com/Loyalsoldier/v2ray-rules-dat/releases), замените одноимённые файлы в `/usr/local/share/acore/` и выполните `sudo systemctl restart acore`.

### Удаление

```bash
sudo systemctl disable --now acore
sudo rm /etc/systemd/system/acore.service /usr/local/bin/acore
sudo rm -r /usr/local/share/acore /usr/local/etc/acore /var/log/acore
sudo systemctl daemon-reload
```

## Установка на Windows

1. Скачайте ZIP-архив для своей архитектуры (например, `Acore-windows-64.zip`), проверьте его и распакуйте — вы получите `acore.exe`, `geoip.dat` и `geosite.dat`.
2. Положите в тот же каталог файл `config.json`.
3. Запустите в этом каталоге `acore.exe` или [запустите его из командной строки с параметрами](./command.md), например `acore.exe run -c config.json`.

В Windows Acore ищет `geoip.dat` и `geosite.dat` только в каталоге программы (или в каталоге из переменной окружения `ACORE_LOCATION_ASSET`), поэтому держите их рядом с `acore.exe`. Для запуска в фоновом режиме можно использовать `acore_no_window.vbs` или `acore_no_window.ps1` из архива (они запускают Acore в текущем каталоге с `-config config.json`).

## Установка на macOS

1. Скачайте `Acore-macos-arm64-v8a.zip` (Apple Silicon) или `Acore-macos-64.zip` (Intel), проверьте архив и распакуйте его — вы получите исполняемый файл `acore`.
2. Положите `config.json` в тот же каталог и выполните `./acore run -c config.json`; параметры описаны в разделе [Командные аргументы](./command.md).

Файлы `geoip.dat` и `geosite.dat` достаточно положить в один каталог с `acore`; можно также поместить их в `/usr/local/share/acore/`.

::: tip
У файлов, скачанных через браузер, может быть атрибут карантина, из-за которого macOS блокирует запуск. Снять его можно командой `xattr -d com.apple.quarantine ./acore`.
:::

## Установка с помощью Docker

Образ Acore — `ghcr.io/imaubrey/acore`. Он собирается и публикуется вместе с релизами в GitHub Actions через `.github/workflows/docker.yml` репозитория. Какие теги доступны, смотрите на ghcr.io; если загрузить образ не удаётся, можно [собрать его самостоятельно](#самостоятельная-сборка-образа), как описано ниже. Правила сборки образа:

- Теги: номер версии без начальной `v` (например, `vYYYY.MM.DD` соответствует `YYYY.MM.DD`); для стабильных версий также обновляется `latest`.
- Архитектуры: `linux/amd64`, `linux/arm64/v8`, `linux/arm/v7`, `linux/arm/v6`, `linux/386`, `linux/ppc64le`, `linux/s390x`, `linux/riscv64`, `linux/loong64`.
- Базовый образ — `gcr.io/distroless/static:nonroot`: в нём нет оболочки (shell), процесс выполняется от непривилегированного пользователя (UID/GID 65532).
- Точка входа — `/usr/local/bin/acore`, аргументы по умолчанию — `-confdir /usr/local/etc/acore/`, то есть загружаются все фрагменты конфигурации из каталога конфигурации.

Пример запуска:

```bash
docker run -d --name acore --restart=on-failure \
  -v /srv/acore/config:/usr/local/etc/acore \
  -v /srv/acore/log:/var/log/acore \
  -p 443:443 \
  ghcr.io/imaubrey/acore:latest
```

Смонтированный каталог конфигурации должен быть доступен для чтения пользователю с UID 65532, а каталог журналов — для записи. Часовой пояс в контейнере по умолчанию — `Etc/UTC`; изменить его можно, например, через `-e TZ=Asia/Shanghai`.

### Файловая структура образа Docker

- `/usr/local/bin/acore`: основная программа Acore (владелец root:root, права 755)
- `/usr/local/etc/acore/`: каталог конфигурации (точка монтирования тома; права на каталог 755, на файлы 644). В образ встроены следующие фрагменты конфигурации, которые объединяются в порядке имён файлов:
  - `00_log.json`: журнал ошибок пишется в `/var/log/acore/error.log`, `loglevel` — `warning`, журнал доступа не ведётся
  - `01_api.json`, `02_dns.json`, `03_routing.json`, `04_policy.json`, `05_inbounds.json`, `06_outbounds.json`, `07_transport.json`, `08_stats.json`, `09_reverse.json`: файлы-заглушки, содержащие пустой объект `{}`
- `/usr/local/share/acore/`: каталог файлов ресурсов с файлами `geoip.dat` и `geosite.dat` от Loyalsoldier, загруженными во время сборки (права те же, что и выше)
- `/var/log/acore/`: каталог журналов (точка монтирования тома; владелец каталога root:root, права 755), содержит `access.log` и `error.log` (владелец 65532:65532, права 600)

::: warning
`07_transport.json` — всего лишь пустая заглушка. В Acore удалён `transport` верхнего уровня (глобальная конфигурация транспорта), и непустое содержимое в этом файле приведёт к ошибке запуска. Параметры транспорта указывайте в `streamSettings` каждого входящего и исходящего подключения.
:::

### Самостоятельная сборка образа

Соберите образ в корне репозитория с помощью `.github/docker/Dockerfile` (нужен BuildKit; во время сборки geodata загружается из Loyalsoldier/v2ray-rules-dat):

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore
docker build -f .github/docker/Dockerfile -t acore:local .
```

Для архитектур `linux/386`, `linux/arm/v6`, `linux/riscv64` и `linux/loong64` нет подходящего базового образа distroless, поэтому `docker.yml` собирает их с помощью `.github/docker/Dockerfile.usa`. Ни один из этих двух Dockerfile не встраивает хеш коммита при сборке, поэтому `acore version` в образе показывает `Custom`.

## Сборка из исходного кода

Нужен Go (версия указана в `go-main/go.mod`). Файлов geodata в исходном коде нет, их нужно отдельно скачать из Loyalsoldier/v2ray-rules-dat.

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore/go-main
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

- Встраивание хеша коммита (отображается в `acore version`): добавьте в `-ldflags` параметр `-X github.com/ImAubrey/acore/core.build=$(git describe --always --dirty)`. Без него отображается `Custom`.
- Кросс-компиляция: задайте `GOOS`, `GOARCH` (а также `GOARM`, `GOMIPS` и т. п.), например `GOOS=linux GOARCH=arm64`. Для Windows задайте имя выходного файла `acore.exe`.
- Для собственных сборок, которым не нужна локальная история доступа (SQLite), можно добавить `-tags acore_no_access_history`.

Подробнее о сборке см. [Сборка Acore](/ru/development/intro/compile.md).

## Графические клиенты

Официального графического клиента у Acore нет. Протоколы VLESS, VMess, Trojan и Shadowsocks серверной части Acore (включая REALITY, XTLS Vision и стандартные транспорты XHTTP, WebSocket, gRPC и др.) совместимы на уровне сетевого протокола с вышестоящим Xray-core, поэтому для подключения можно использовать распространённые клиенты на основе Xray-core, например [v2rayN](https://github.com/2dust/v2rayN) и [v2rayNG](https://github.com/2dust/v2rayNG).

Для собственных возможностей Acore, таких как AXPath, Acore должен работать и на клиенте, и на сервере.

## Генератор UUID

UUID можно сгенерировать командой `acore uuid`; подробнее см. [Командные аргументы](./command.md#acore-uuid).
