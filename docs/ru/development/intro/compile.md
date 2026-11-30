# Документация по сборке

## Подготовка

Acore написан на языке [Golang](https://go.dev/). Требуемая версия Go задаётся директивой `go` в файле `go-main/go.mod` (сейчас `go 1.26.0`); версия Go, фактически использованная для каждого релиза, указана в примечаниях к соответствующему релизу.

::: tip СОВЕТ
Установка Golang: [go.dev/doc/install](https://go.dev/doc/install)
:::

> Если вы используете Windows, **обязательно** используйте PowerShell.

## Получение исходного кода Acore

```bash
git clone https://github.com/ImAubrey/acore.git
cd acore/go-main && go mod download
```

> Можно также воспользоваться официальным инструментом GitHub: `gh repo clone ImAubrey/acore`

Go-модуль находится в каталоге репозитория `go-main/`, путь модуля — `github.com/ImAubrey/acore`. В корне репозитория есть также каталоги `ui/`, `tools/`, `plugins/`, `docs/` и другие; они не входят в этот Go-модуль.

Примечание: в сетевых средах, где нет доступа к Google, зависимости не могут быть получены обычным способом, поэтому необходимо сначала установить `GOPROXY`:

```bash
go env -w GOPROXY=https://goproxy.io,direct
```

## Сборка бинарного файла

:::warning
Команды в этом разделе необходимо выполнять в каталоге `go-main/`.
:::

### Windows (Powershell):

```powershell
$env:CGO_ENABLED=0
go build -o acore.exe -trimpath -buildvcs=false -ldflags "-s -w -buildid=" ./main
```

### macOS, Linux:

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

Выполнение этих команд создаст в текущем каталоге исполняемый файл `acore` (в Windows — `acore.exe`). Версию можно посмотреть командой `./acore version`.

::: tip
Если вам нужно собрать программу с поддержкой отладки, то есть такую, к которой можно подключиться с помощью dlv, удалите опции `-s -w` из ldflags.

- `-w` отключает генерацию отладочной информации DWARF. Если эта опция используется, отладка с помощью gdb будет невозможна.
- `-s` отключает таблицу символов.

Отлаживать обычно удобнее в VS Code или другой IDE.
:::

### Необязательные теги сборки

- `acore_no_access_history`: не включать в сборку модуль записи локальной истории доступа и драйвер SQLite (конфигурация `accessHistory` будет недоступна).

```bash
CGO_ENABLED=0 go build -tags acore_no_access_history -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

## Кросс-компиляция:

В качестве примера рассмотрим компиляцию в среде Windows (Powershell) для сервера Linux:

```powershell
$env:CGO_ENABLED=0
$env:GOOS="linux"
$env:GOARCH="amd64"

go build -o acore -trimpath -buildvcs=false -ldflags "-s -w -buildid=" ./main
```

В Linux или macOS переменные среды можно задать прямо перед командой:

```bash
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

После загрузки на сервер не забудьте выполнить команду `chmod +x acore` в терминале сервера.

- Для 32-битного ARM используйте `GOARCH=arm` вместе с `GOARM=5`, `6` или `7`, чтобы выбрать версию набора команд.
- Для 32-битных устройств MIPS без аппаратной поддержки чисел с плавающей запятой добавьте `GOMIPS=softfloat`.

::: tip
Выполните команду `go tool dist list`, чтобы просмотреть все поддерживаемые системы и архитектуры.
:::

### Android

В релизных сборках цели Android собираются с включённым CGO; в качестве компилятора C используется clang из Android NDK r28b (уровень API 24):

```bash
export NDK=/path/to/android-ndk-r28b
CGO_ENABLED=1 GOOS=android GOARCH=arm64 \
  CC="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android24-clang" \
  go build -o acore -trimpath -buildvcs=false -ldflags="-s -w -buildid=" ./main
```

Для `GOARCH=amd64` замените компилятор на `x86_64-linux-android24-clang`.

## Сборка релизов

Шаги релизной сборки описаны в файле репозитория `.github/workflows/release.yml` (запускается при публикации релиза). Некоторые версии собраны локально кросс-компиляцией с теми же параметрами, что и в этом workflow; подробности — в примечаниях к соответствующему релизу. Кратко:

- **Матрица платформ**:
  - Windows: amd64, 386, arm64
  - Linux: amd64, 386, arm (GOARM 5/6/7), arm64, riscv64, loong64, mips, mipsle, mips64, mips64le, ppc64, ppc64le, s390x
  - macOS: amd64, arm64
  - FreeBSD: amd64, 386, arm64, arm (GOARM 7)
  - OpenBSD: amd64, 386, arm64, arm (GOARM 7)
  - Android: arm64, amd64 (с включённым CGO, см. выше)
- **Имена пакетов**: `Acore-<платформа>.zip`; имена платформ берутся из `.github/build/friendly-filenames.json` (например, `linux-64`, `linux-arm64-v8a`, `windows-64`, `macos-arm64-v8a`, `android-arm64-v8a`, `freebsd-64`), для Android amd64 — `android-amd64`.
- **Содержимое архива**: `acore` (в Windows — `acore.exe`, а также `acore_no_window.vbs` и `acore_no_window.ps1` для запуска без окна), `geoip.dat` и `geosite.dat` из Loyalsoldier/v2ray-rules-dat, а также `docs/README.md` и `docs/LICENSE` из репозитория. В пакетах для 32-битных `mips` / `mipsle` дополнительно есть версия с программной плавающей запятой `acore_softfloat`.
- **Файлы контрольных сумм**: к каждому zip прилагается `.dgst` с дайджестами MD5, SHA1, SHA256 и SHA512. К последним релизам также прилагается `SHA256SUMS` со списком SHA256 всех вложений.
- **Windows 7**: `.github/workflows/release-win7.yml` собирает пакеты `win7-64` и `win7-32` с помощью пропатченного набора инструментов из вышестоящего [XTLS/go-win7](https://github.com/XTLS/go-win7). В текущих релизах этих двух пакетов нет.

Архивы сборщика `acore-flowd` и панели `acore-dash` собираются отдельно, не в `release.yml`.

## Воспроизводимая сборка:

Используйте следующие команды для сборки (`<short commit ID>` замените сокращённым хешем соответствующего коммита; релизные сборки используют вывод `git describe --always --dirty`):

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -gcflags="all=-l=4" -ldflags="-X github.com/ImAubrey/acore/core.build=<short commit ID> -s -w -buildid=" -v ./main
```

Для архитектур MIPS/MIPSLE следует использовать:

```bash
CGO_ENABLED=0 go build -o acore -trimpath -buildvcs=false -gcflags="-l=4" -ldflags="-X github.com/ImAubrey/acore/core.build=<short commit ID> -s -w -buildid=" -v ./main
```

Значение, записанное через `-X github.com/ImAubrey/acore/core.build=...`, отображается в выводе `acore version`; если оно не задано, выводится `Custom`.

::: warning
Сначала убедитесь, что используемая вами версия Golang совпадает с той, которой собирался релиз, и сверьтесь с примечаниями к соответствующему релизу: например, в примечаниях к v2026.11.13 указано, что он собран go1.26.2 и что из-за проблемы компоновщика этой версии Go флаг `-gcflags="all=-l=4"` был опущен.
:::

## Компиляция версии для Windows 7

Замените инструментарий Golang на версию из вышестоящего [go-win7](https://github.com/XTLS/go-win7), а затем выполните компиляцию, следуя шагам выше.

## Сборка других компонентов

- **acore-flowd** (сборщик IPFIX): это отдельный Go-модуль; в каталоге `tools/acore-flowd/` выполните `go build -o acore-flowd ./cmd/acore-flowd`. Он использует драйвер SQLite на чистом Go, поэтому для кросс-компиляции CGO не нужен. Подробнее — в `tools/acore-flowd/README.md`.
- **Сайт документации**: см. файл репозитория `docs/site/README.md`.
