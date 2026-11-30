# Руководство по настройке статистики трафика

В этой статье описано, как включить статистику трафика в Acore, запрашивать статистику из командной строки с помощью `acore api` и сводить результаты скриптом. Подход тот же, что и в [руководстве по статистике трафика](https://guide.v2fly.org/advanced/traffic.html), но команды и формат вывода приведены для Acore.

## Включение статистики

Нужно настроить сразу три раздела:

1. [`stats`](/ru/config/stats): само наличие раздела включает статистику, параметры не нужны.
2. [`api`](/ru/config/api): включает `StatsService`, к которому обращается `acore api`.
3. [`policy`](/ru/config/policy): включает нужные счетчики. Статистика пользователей включается в `levels` по уровню пользователя, статистика входящих и исходящих подключений — в `system`.

```json
{
  "stats": {},
  "api": {
    "tag": "api",
    "listen": "127.0.0.1:10085",
    "services": ["StatsService"]
  },
  "policy": {
    "levels": {
      "0": {
        "statsUserUplink": true,
        "statsUserDownlink": true,
        "statsUserOnline": true
      }
    },
    "system": {
      "statsInboundUplink": true,
      "statsInboundDownlink": true,
      "statsOutboundUplink": true,
      "statsOutboundDownlink": true
    }
  }
}
```

::: tip
- `api.listen` заставляет API слушать указанный адрес напрямую, поэтому отдельное входящее подключение для API и правило маршрутизации не нужны. При такой записи собственные подключения API не попадают в статистику входящего трафика. Можно по-прежнему использовать вариант с входящим подключением dokodemo-door и правилом маршрутизации, см. [API](/ru/config/api).
- Трафик учитывается только для пользователей, у которых задан `email`; именно этот `email` используется в названии счетчика.
- `statsUserOnline` нужен для статистики онлайн-сессий и онлайн-IP; если нужна только статистика трафика, его можно не включать.
:::

Доступные счетчики (все значения в байтах):

| Название | Значение |
| --- | --- |
| `inbound>>>[tag]>>>traffic>>>uplink` / `downlink` | Восходящий (uplink) / нисходящий (downlink) трафик указанного входящего подключения |
| `outbound>>>[tag]>>>traffic>>>uplink` / `downlink` | Восходящий (uplink) / нисходящий (downlink) трафик указанного исходящего подключения |
| `user>>>[email]>>>traffic>>>uplink` / `downlink` | Восходящий (uplink) / нисходящий (downlink) трафик указанного пользователя |

## Просмотр статистики трафика

Просмотр статистики трафика — одна из функций командной строки `acore`. В `--server` (сокращенно `-s`) укажите адрес из `api.listen`; если параметр не задан, используется `127.0.0.1:8080`.

```bash
acore api statsquery --server=127.0.0.1:10085                   # Просмотр всех счетчиков
acore api statsquery --server=127.0.0.1:10085 -pattern "user>>>" # Только счетчики, в названии которых есть user>>>
acore api statsquery --server=127.0.0.1:10085 -reset             # Прочитать и обнулить
acore api stats --server=127.0.0.1:10085 -name "inbound>>>vless-in>>>traffic>>>downlink" # Запрос одного счетчика
acore help api statsquery                                         # Справка по команде
```

- `-pattern` отбирает счетчики по подстроке в названии; пустое значение означает все счетчики.
- `-reset` возвращает текущее значение и обнуляет счетчик — удобно для периодического сбора.
- `-t`/`-timeout` задает тайм-аут вызова в секундах, по умолчанию 3.
- Если запрошенного в `acore api stats` счетчика не существует, команда завершается с ошибкой `not found`.

Пример вывода:

```json
{
    "stat": [
        {
            "name": "inbound>>>vless-in>>>traffic>>>downlink",
            "value": 1176
        },
        {
            "name": "user>>>love@example.com>>>traffic>>>downlink",
            "value": 2040
        },
        {
            "name": "user>>>love@example.com>>>traffic>>>uplink",
            "value": 2520
        },
        {
            "name": "outbound>>>direct>>>traffic>>>downlink"
        },
        {
            "name": "inbound>>>vless-in>>>traffic>>>uplink",
            "value": 1691
        },
        {
            "name": "outbound>>>direct>>>traffic>>>uplink"
        }
    ]
}
```

`value` — число. У счетчиков с нулевым значением поле `value` не выводится (как у `outbound>>>direct` в примере выше); при обработке такие значения следует считать равными 0.

### Другие команды статистики

| Команда | Назначение | Требуется |
| --- | --- | --- |
| `acore api statssys` | Состояние процесса: время работы, число горутин, выделение памяти, GC и т. д. | `StatsService` |
| `acore api statsonline -email <email>` | Текущее число онлайн-сессий указанного пользователя | `statsUserOnline` |
| `acore api statsonlineiplist -email <email>` | Онлайн-IP указанного пользователя и время последнего обращения | `statsUserOnline` |
| `acore api statsgetallonlineusers` | Все пользователи, находящиеся сейчас в сети | `statsUserOnline` |

Этим командам также нужен параметр `--server`. Полный список подкоманд см. в разделе [Параметры командной строки](/ru/document/command) или в выводе `acore help api`.

## Обработка статистики трафика

Сохраните следующий скрипт в файл `traffic.sh` и предоставьте ему права на выполнение командой `chmod 755 traffic.sh`. Измените строки `_APISERVER` (адрес API) и `_ACORE` (путь к исполняемому файлу) под свою систему. Запустите `./traffic.sh` для просмотра статистики или `./traffic.sh reset`, чтобы просмотреть и обнулить счетчики.

```bash
#!/bin/bash

_APISERVER=127.0.0.1:10085
_ACORE=/usr/local/bin/acore

apidata () {
    local ARGS=
    if [[ $1 == "reset" ]]; then
      ARGS="-reset=true"
    fi
    $_ACORE api statsquery --server=$_APISERVER "${ARGS}" \
    | awk '{
        if (match($1, /"name":/)) {
            f=1; gsub(/^"|link"|,$/, "", $2);
            split($2, p,  ">>>");
            printf "%s:%s->%s\t", p[1],p[2],p[4];
        }
        else if (match($1, /"value":/) && f){
          f = 0;
          gsub(/"/, "", $2);
          printf "%.0f\n", $2;
        }
        else if (match($0, /}/) && f) { f = 0; print 0; }
    }'
}

print_sum() {
    local DATA="$1"
    local PREFIX="$2"
    local SORTED=$(echo "$DATA" | grep "^${PREFIX}" | sort -r)
    local SUM=$(echo "$SORTED" | awk '
        /->up/{us+=$2}
        /->down/{ds+=$2}
        END{
            printf "SUM->up:\t%.0f\nSUM->down:\t%.0f\nSUM->TOTAL:\t%.0f\n", us, ds, us+ds;
        }')
    echo -e "${SORTED}\n${SUM}" \
    | numfmt --field=2 --suffix=B --to=iec \
    | column -t
}

DATA=$(apidata $1)
echo "------------Inbound----------"
print_sum "$DATA" "inbound"
echo "-----------------------------"
echo "------------Outbound----------"
print_sum "$DATA" "outbound"
echo "-----------------------------"
echo
echo "-------------User------------"
print_sum "$DATA" "user"
echo "-----------------------------"
```

Строка `else if (match($0, /}/) && f)` в скрипте как раз обрабатывает упомянутый выше случай, когда при нулевом значении поле `value` не выводится.

## Чтение через HTTP-интерфейс Metrics

Если настроен раздел [Metrics](/ru/config/metrics), ту же статистику можно читать напрямую по HTTP, без вызова `acore api`:

```json
{
  "metrics": {
    "tag": "Metrics",
    "listen": "127.0.0.1:11111"
  }
}
```

```bash
curl -s http://127.0.0.1:11111/debug/vars
```

Помимо стандартных для Go полей `cmdline`, `memstats` и т. д., возвращаемый JSON содержит поле `stats`, в котором значения сгруппированы по типу, тегу (или email) и направлению (здесь счетчики с нулевым значением тоже выводятся), например:

```json
{
  "stats": {
    "inbound": {
      "vless-in": { "downlink": 1176, "uplink": 1691 }
    },
    "outbound": {
      "direct": { "downlink": 0, "uplink": 0 }
    },
    "user": {
      "love@example.com": { "downlink": 2040, "uplink": 2520 }
    }
  }
}
```

Эти данные также зависят от переключателей в `stats` и `policy`. Если задан `metrics.access_key`, запрос должен содержать заголовок `X-Access-Key` (или параметр запроса `access_key`). Metrics также предоставляет интерфейс `/connections` для просмотра трафика по отдельным соединениям и другие, подробнее см. [Metrics](/ru/config/metrics).
