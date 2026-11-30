# [Глава 9] Приложение

## 1. Индекс основных команд Linux для начинающих

|  Номер   | Название команды    | Описание команды                                   |                            Глава                            |
| :------: | :------------------ | :------------------------------------------------- | :---------------------------------------------------------: |
| `cmd-01` | `apt update`        | Обновление списка пакетов                          |       [Глава об удалённом подключении](./ch03-ssh.md)       |
| `cmd-02` | `apt upgrade`       | Обновление пакетов системы                         |       [Глава об удалённом подключении](./ch03-ssh.md)       |
| `cmd-03` | `nano`              | Текстовый редактор                                 |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-04` | `systemctl restart` | Перезапуск сервиса                                 |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-05` | `adduser`           | Добавление пользователя                            |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-06` | `apt install`       | Установка пакета                                   |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-07` | `visudo`            | Редактор для настройки sudo                        |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-08` | `sudo`              | Выполнение команды от имени root                   |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-09` | `chmod`             | Изменение прав доступа к файлу/папке               |         [Глава о безопасности](./ch04-security.md)          |
| `cmd-10` | `mkdir`             | Создание папки                                     |         [Глава о создании сайта](./ch05-webpage.md)         |
| `cmd-11` | `systemctl reload`  | Перезагрузка конфигурации сервиса                  |         [Глава о создании сайта](./ch05-webpage.md)         |
| `cmd-12` | `wget`              | Загрузка файла/страницы из сети                    | [Глава об управлении сертификатами](./ch06-certificates.md) |
| `cmd-13` | `acme.sh`           | Управление сертификатами с помощью acme.sh         | [Глава об управлении сертификатами](./ch06-certificates.md) |
| `cmd-14` | `rm`                | Удаление файлов/папок                              |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-15` | `sha256sum`         | Вычисление контрольной суммы SHA-256 файла         |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-16` | `unzip`             | Распаковка zip-архива                              |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-17` | `install`           | Копирование файла с установкой прав, создание папок |      [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-18` | `crontab -e`        | Редактирование crontab текущего пользователя       |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-19` | `systemctl`         | Базовые команды управления сервисами systemd       |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-20` | `tail`              | Просмотр последних строк файла                     |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-21` | `journalctl`        | Просмотр журнала вывода сервисов `systemd`         |       [Глава о сервере Acore](./ch07-acore-server.md)       |
| `cmd-22` | `reboot`            | Перезагрузка Linux                                 |       [Глава о сервере Acore](./ch07-acore-server.md)       |

## 2. Индекс важных конфигурационных файлов Linux

|   Номер   | Расположение файла                      | Описание файла                           |                      Глава                      |
| :-------: | :-------------------------------------- | :--------------------------------------- | :---------------------------------------------: |
| `conf-01` | `/etc/ssh/sshd_config`                  | Конфигурация SSH сервера                 | [Глава об удалённом подключении](./ch03-ssh.md) |
| `conf-02` | `/etc/nginx/nginx.conf`                 | Конфигурация Nginx                       |   [Глава о создании сайта](./ch05-webpage.md)   |
| `conf-03` | `/etc/apt/sources.list`                 | Список репозиториев APT                  | [Глава о сервере Acore](./ch07-acore-server.md) |
| `conf-04` | `/etc/apt/sources.list.d/vpsadmin.list` | Список пользовательских репозиториев APT | [Глава о сервере Acore](./ch07-acore-server.md) |
| `conf-05` | `crontab -e`                            | Crontab текущего пользователя            | [Глава о сервере Acore](./ch07-acore-server.md) |
| `conf-06` | `/etc/sysctl.conf`                      | Настройки ядра Linux                     | [Глава о сервере Acore](./ch07-acore-server.md) |
| `conf-07` | `/etc/sysctl.d/vpsadmin.conf`           | Пользовательские настройки ядра Linux    | [Глава о сервере Acore](./ch07-acore-server.md) |

## 3. Индекс важных файлов Acore

|   Номер    | Расположение файла                              | Описание файла                         |                      Глава                      |
| :--------: | :---------------------------------------------- | :------------------------------------- | :---------------------------------------------: |
| `acore-01` | `/usr/local/bin/acore`                          | Программа Acore                        | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-02` | `/usr/local/etc/acore/config.json`              | Конфигурация Acore                     | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-03` | `/usr/local/share/acore/geoip.dat`              | Данные правил маршрутизации по IP      | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-04` | `/usr/local/share/acore/geosite.dat`            | Данные правил маршрутизации по доменам | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-05` | `/etc/systemd/system/acore.service`             | Файл сервиса `systemd` для Acore       | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-06` | `/home/vpsadmin/acore_cert/acore.crt`           | TLS-сертификат                         | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-07` | `/home/vpsadmin/acore_cert/acore.key`           | Закрытый ключ TLS                      | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-08` | `/home/vpsadmin/acore_cert/acore-cert-renew.sh` | Скрипт автоматической установки сертификата | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-09` | `/var/log/acore/access.log`                     | Журнал доступа Acore                   | [Глава о сервере Acore](./ch07-acore-server.md) |
| `acore-10` | `/var/log/acore/error.log`                      | Журнал ошибок Acore                    | [Глава о сервере Acore](./ch07-acore-server.md) |

## 4. Индекс основных команд Acore

| Команда                                                              | Описание команды                                              |                       Глава                       |
| :------------------------------------------------------------------- | :------------------------------------------------------------ | :-----------------------------------------------: |
| `acore version`                                                      | Показать номер версии Acore                                   |  [Глава о сервере Acore](./ch07-acore-server.md)  |
| `acore uuid`                                                         | Сгенерировать случайный UUID                                  |  [Глава о сервере Acore](./ch07-acore-server.md)  |
| `sudo -u nobody acore run -test -c /usr/local/etc/acore/config.json` | Проверить файл конфигурации от имени сервиса без реального запуска |  [Глава о сервере Acore](./ch07-acore-server.md)  |
| `acore run -c файл_конфигурации`                                     | Запустить Acore с указанным файлом конфигурации               | [Глава о клиентах Acore](./ch08-acore-clients.md) |
| `sudo systemctl start/stop/restart/status acore`                     | Запустить / остановить / перезапустить / проверить сервис Acore |  [Глава о сервере Acore](./ch07-acore-server.md)  |
| `sudo tail -n 20 /var/log/acore/error.log`                           | Показать последние 20 строк журнала ошибок Acore              |  [Глава о сервере Acore](./ch07-acore-server.md)  |
| `sudo journalctl -u acore -n 50 --no-pager`                          | Показать вывод сервиса Acore при запуске (поиск причин сбоя запуска) |  [Глава о сервере Acore](./ch07-acore-server.md)  |
