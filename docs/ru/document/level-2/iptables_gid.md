# Прозрачное проксирование: Исключение трафика Acore с помощью GID

В существующих популярных руководствах по прозрачному проксированию с использованием iptables (**[Новое руководство по V2Ray простым языком — Прозрачное проксирование](https://guide.v2fly.org/app/transparent_proxy.html)**, **[Новое руководство по V2Ray простым языком — Прозрачное проксирование (TPROXY)](https://guide.v2fly.org/app/tproxy.html)**, **[Руководство по настройке прозрачного проксирования (TProxy)](/ru/document/level-2/tproxy)**) исключение трафика Acore осуществляется с помощью меток. Исходящий трафик Acore помечается, а затем с помощью правил iptables трафик с соответствующей меткой направляется напрямую, чтобы исключить трафик Acore и предотвратить зацикливание.

У такого подхода есть несколько недостатков:

1. **[Необъяснимый трафик попадает в цепочку PREROUTING](https://github.com/v2ray/v2ray-core/issues/2621)**

2. Android использует собственный механизм меток, поэтому данный метод не применим к Android

Предлагаемый в данном руководстве подход не требует использования меток, теоретически обеспечивая более высокую производительность и избегая описанных выше проблем.

## Идея

Tproxy трафик может приниматься только пользователями с правами root (uid==0) или другими пользователями с CAP_NET_ADMIN (Acore должен установить `IP_TRANSPARENT` на сокет прозрачного входящего подключения).

Правила iptables позволяют разделять трафик на основе UID (идентификатор пользователя) и GID (идентификатор группы).

Запустим Acore с отдельным GID (и с правами root или CAP_NET_ADMIN) и настроим правила iptables так, чтобы трафик с этим GID не проксировался — так трафик Acore будет исключен. Ниже описаны два способа: в системах с systemd — указать `Group=` в unit-файле службы (рекомендуется); в системах без systemd, таких как OpenWrt и Android, — запускать от имени пользователя с uid==0 и gid!=0.

## Настройка

### 1. Предварительная подготовка

**Android**

1. На устройстве должны быть получены root-права.
2. Установите **[busybox](https://play.google.com/store/apps/details?id=stericson.busybox)**.
3. Наличие терминала для выполнения команд, например, adb shell, Termux и т.д.

**Другие Linux системы**

Необходимо наличие sudo, модуля tproxy для iptables и модуля extra.

Обычно все это уже установлено в системе, для OpenWRT выполните:

```bash
opkg install sudo iptables-mod-tproxy iptables-mod-extra
```

Linux-сборки Acore скомпилированы статически (`CGO_ENABLED=0`) и не зависят от libopenssl, однако для проверки TLS-сертификатов нужны системные корневые сертификаты. Если в OpenWRT их нет, установите:

```bash
opkg install ca-certificates
```

### 2. Добавление пользователя (пропустите для Android)

Android не поддерживает файл /etc/passwd для управления пользователями, пропустите этот шаг и перейдите к следующему.

**Системы с systemd (рекомендуется)**

Достаточно создать группу, пользователь с UID 0 не нужен:

```bash
sudo groupadd -g 23333 acore_tproxy
```

Затем добавьте drop-in к `acore.service` из раздела [Загрузка и установка](/ru/document/install), чтобы Acore запускался с этой группой. Этот unit-файл запускает службу от имени `User=nobody` и выдает ей `CAP_NET_ADMIN` через `AmbientCapabilities`, поэтому она может принимать tproxy трафик:

```bash
sudo mkdir -p /etc/systemd/system/acore.service.d
printf '[Service]\nGroup=acore_tproxy\n' | sudo tee /etc/systemd/system/acore.service.d/tproxy-gid.conf
sudo systemctl daemon-reload
sudo systemctl restart acore
```

После этого процесс Acore будет работать с GID 23333; проверить можно командой `ps -o pid,user,group,cmd -C acore`. Учтите, что конфигурационный файл, сертификаты и каталог журналов должны быть доступны пользователю `nobody` для чтения (каталог журналов — и для записи).

**Системы без systemd (например, OpenWRT)**

```bash
grep -qw acore_tproxy /etc/passwd || echo "acore_tproxy:x:0:23333:::" >> /etc/passwd
```

Где acore_tproxy - имя пользователя, 0 - UID, 23333 - GID. Имя пользователя и GID можно задать произвольно, UID должен быть равен 0.
Проверьте, успешно ли добавлен пользователь, выполнив:

```bash
sudo -u acore_tproxy id
```

В результате должен отобразиться UID 0 и GID 23333.

### 3. Настройка запуска Acore и правил iptables

Внесите изменения в существующие популярные руководства по прозрачному проксированию с использованием iptables (**[Новое руководство по V2Ray простым языком — Прозрачное проксирование](https://guide.v2fly.org/app/transparent_proxy.html)**, **[Новое руководство по V2Ray простым языком — Прозрачное проксирование (TPROXY)](https://guide.v2fly.org/app/tproxy.html)**, **[Руководство по настройке прозрачного проксирования (TProxy)](/ru/document/level-2/tproxy)**):

1. Измените конфигурационный файл JSON, удалив все, что связано с метками.

2. Измените правила iptables, удалив все, что связано с метками, и добавьте опцию "-m owner ! --gid-owner 23333" в цепочку OUTPUT перед применением правила ACORE_SELF.

Например:

```bash
iptables -t mangle -A OUTPUT -j ACORE_SELF
```

Замените на:

```bash
iptables -t mangle -A OUTPUT -m owner ! --gid-owner 23333 -j ACORE_SELF
```

3. Измените способ запуска Acore, чтобы он работал с GID 23333, см. [здесь](#_3-настроика-максимального-количества-открытых-фаилов-и-запуск-клиента-acore).

## Ниже приведен пример полной настройки глобального проксирования с использованием TPROXY

### 1. Выполните [предварительную подготовку](#_1-предварительная-подготовка) и [добавление пользователя](#_2-добавление-пользователя-пропустите-для-android).

### 2. Подготовьте конфигурационный файл Acore.

Настройте dokodemo-door (произвольную дверь) Acore на прослушивание порта 12345, включите followRedirect и tproxy, sniffing не требуется:

```json
{
  "inbounds": [
    {
      "port": 12345,
      "protocol": "dokodemo-door",
      "settings": {
        "network": "tcp,udp",
        "followRedirect": true
      },
      "streamSettings": {
        "sockopt": {
          "tproxy": "tproxy"
        }
      }
    }
  ],
  "outbounds": [
    {
      // Конфигурация вашего сервера
    }
  ]
}
```

### 3. Настройка максимального количества открытых файлов и запуск клиента Acore

О проблеме "too many open files" см.: **[Проблема too many open files](https://guide.v2fly.org/app/tproxy.html#解决-too-many-open-files-问题)**

**Системы с systemd**

При запуске через `acore.service` из раздела [Загрузка и установка](/ru/document/install) максимальное количество открытых файлов уже задано строкой `LimitNOFILE=1000000` в unit-файле; достаточно добавить drop-in `Group=acore_tproxy` из предыдущего шага, выполнять команды ниже не нужно. Сервер использует тот же unit-файл, поэтому на нем тоже ничего менять не требуется.

**Android**

```bash
ulimit -SHn 1000000
setuidgid 0:23333 "команда запуска Acore"&
```

**Другие Linux системы**

```bash
ulimit -SHn 1000000
sudo -u acore_tproxy "команда запуска Acore"&
```

Например:

```bash
ulimit -SHn 1000000
sudo -u acore_tproxy acore run -c /usr/local/etc/acore/config.json &
```

_Первая команда:_

Изменяет максимальное количество открытых файлов, действует только в текущем терминале, необходимо выполнять перед каждым запуском Acore. Эта команда устанавливает максимальное количество открытых файлов для клиента.

_Вторая команда:_

Запускает клиент Acore от имени пользователя с UID 0 и GID, отличным от 0. Символ & в конце команды означает запуск в фоновом режиме.

**Проверка настройки максимального количества открытых файлов**

```bash
cat /proc/<PID Acore>/limits
```

Найдите строку "Max open files", значение должно соответствовать установленному вами. PID процесса Acore можно узнать, выполнив команду `ps`, `ps -aux`, `ps -a` или `pidof acore`.

Проверьте как сервер, так и клиент.

### 4. Настройка правил iptables

**Проксирование IPv4**

```bash
ip rule add fwmark 1 table 100
ip route add local 0.0.0.0/0 dev lo table 100

# Проксирование устройств локальной сети
iptables -t mangle -N ACORE
#  "Сегмент IPv4-сети шлюза" можно получить, выполнив команду "ip address | grep -w inet | awk '{print $2}'", как правило, их несколько
iptables -t mangle -A ACORE -d Сегмент IPv4-сети шлюза 1 -j RETURN
iptables -t mangle -A ACORE -d Сегмент IPv4-сети шлюза 2 -j RETURN
...

# Прямое подключение для многоадресных адресов/адресов класса E/широковещательных адресов
iptables -t mangle -A ACORE -d 224.0.0.0/3 -j RETURN

# Если шлюз является основным маршрутизатором, добавьте эту строку, см. раздел «Другие замечания по прозрачному проксированию с помощью iptables» в статье «Введение в прозрачное проксирование» на этом сайте
# "Диапазон LAN-адресов IPv4 шлюза" можно получить, выполнив команду "ip address | grep -w "inet" | awk '{print $2}'", это будет один из адресов
iptables -t mangle -A ACORE ! -s Диапазон LAN-адресов IPv4 шлюза -j RETURN

# Пометить TCP-трафик меткой 1 и перенаправить на порт 12345
# Метка должна совпадать с fwmark 1 в ip rule выше, чтобы трафик по политике маршрутизации попал на dokodemo-door Acore на этом хосте
iptables -t mangle -A ACORE -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
iptables -t mangle -A ACORE -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
# Применить правило
iptables -t mangle -A PREROUTING -j ACORE

# Проксирование хоста шлюза
iptables -t mangle -N ACORE_MASK
iptables -t mangle -A ACORE_MASK -m owner --gid-owner 23333 -j RETURN
iptables -t mangle -A ACORE_MASK -d Сегмент IPv4-сети шлюза 1 -j RETURN
iptables -t mangle -A ACORE_MASK -d Сегмент IPv4-сети шлюза 2 -j RETURN
...
iptables -t mangle -A ACORE_MASK -d 224.0.0.0/3 -j RETURN
iptables -t mangle -A ACORE_MASK -j MARK --set-mark 1
iptables -t mangle -A OUTPUT -p tcp -j ACORE_MASK
iptables -t mangle -A OUTPUT -p udp -j ACORE_MASK
```

**Проксирование IPv6 (необязательно)**

```bash
ip -6 rule add fwmark 1 table 106
ip -6 route add local ::/0 dev lo table 106

# Проксирование устройств локальной сети
ip6tables -t mangle -N ACORE6
#  "Сегмент IPv6-сети шлюза" можно получить, выполнив команду "ip address | grep -w inet6 | awk '{print $2}'".
ip6tables -t mangle -A ACORE6 -d Сегмент IPv6-сети шлюза 1 -j RETURN
ip6tables -t mangle -A ACORE6 -d Сегмент IPv6-сети шлюза 2 -j RETURN
...

# Если шлюз является основным маршрутизатором, добавьте эту строку, см. раздел «Другие замечания по прозрачному проксированию с помощью iptables» в статье «Введение в прозрачное проксирование» на этом сайте
# "Диапазон LAN-адресов IPv6 шлюза" можно получить, выполнив команду "ip address | grep -w "inet6" | awk '{print $2}'", это будет один из адресов
ip6tables -t mangle -A ACORE6 ! -s Диапазон LAN-адресов IPv6 шлюза -j RETURN

ip6tables -t mangle -A ACORE6 -p udp -j TPROXY --on-port 12345 --tproxy-mark 1
ip6tables -t mangle -A ACORE6 -p tcp -j TPROXY --on-port 12345 --tproxy-mark 1
ip6tables -t mangle -A PREROUTING -j ACORE6

# Проксирование хоста шлюза
ip6tables -t mangle -N ACORE6_MASK
ip6tables -t mangle -A ACORE6_MASK -m owner --gid-owner 23333 -j RETURN
ip6tables -t mangle -A ACORE6_MASK -d Сегмент IPv6-сети шлюза 1 -j RETURN
ip6tables -t mangle -A ACORE6_MASK -d Сегмент IPv6-сети шлюза 2 -j RETURN
...
ip6tables -t mangle -A ACORE6_MASK -j MARK --set-mark 1
ip6tables -t mangle -A OUTPUT -p tcp -j ACORE6_MASK
ip6tables -t mangle -A OUTPUT -p udp -j ACORE6_MASK
```
