---
layout: home

hero:
  name: Acore
  text: Сетевое прокси-ядро
  tagline: Производное от Xray-core, с расширенной маршрутизацией, межсетевым экраном, многопутевым транспортом и наблюдением за трафиком
  image:
    src: /logo.svg
    alt: Acore
  actions:
    - theme: brand
      text: Первые шаги
      link: /ru/document/
    - theme: alt
      text: Руководство по конфигурации
      link: /ru/config/
    - theme: alt
      text: Переход с Xray-core
      link: /ru/about/migrate.md

features:
  - title: Прокси-протоколы
    details: Входящие — VLESS, VMess, Trojan, Shadowsocks, SOCKS / mixed, HTTP, Tunnel, TUN, WireGuard, Hysteria; среди исходящих также есть Freedom, Blackhole, Loopback и DNS. VLESS поддерживает XTLS Vision и REALITY.
    link: /ru/config/inbounds/
    linkText: Входящие протоколы
  - title: Транспорт и AXPath
    details: RAW, XHTTP, WebSocket, gRPC, HTTPUpgrade, mKCP, Hysteria. Собственный транспорт Acore — AXPath — распределяет одно логическое соединение по нескольким параллельным TCP-подпотокам.
    link: /ru/config/transports/axpath.md
    linkText: AXPath
  - title: Единая цель маршрутизации
    details: Правило одним полем destination указывает на исходящее подключение или балансировщик; поддерживаются цепочки правил ruleTag, быстрые цели vlessRoute и вложенные балансировщики, а при запуске проверяются совпадения имён и циклы.
    link: /ru/config/routing.md
    linkText: Маршрутизация
  - title: Межсетевой экран
    details: Независимый от маршрутизации модуль firewall после выбора исходящего подключения выполняет контроль допуска, ограничение числа соединений и скорости, а также блокировку по признакам трафика.
    link: /ru/config/firewall.md
    linkText: Firewall
  - title: Наблюдение и управление
    details: Metrics предоставляет интерфейсы HTTP и gRPC для просмотра соединений, узлов, правил и журналов, а также для изменения конфигурации; поддерживаются экспорт потоков IPFIX и локальная история доступа.
    link: /ru/config/metrics.md
    linkText: Metrics
  - title: Конфигурация и совместимость
    details: JSON / JSONC / YAML / TOML, объединение нескольких -c и -confdir; подписка на внешние исходящие подключения и файлы данных; при встраивающем вызове можно преобразовывать конфигурации Xray 26, созданные v2rayN / v2rayNG.
    link: /ru/config/
    linkText: Конфигурационный файл
---

## Что такое Acore

Acore — сетевое прокси-ядро, производное от [XTLS/Xray-core](https://github.com/XTLS/Xray-core) (MPL-2.0) v25.12.8, а точнее — от следующего за ним коммита upstream main `a54e1f2`. Внутренний номер совместимой версии, используемый в рукопожатии REALITY, по-прежнему 25.12.8; начиная с v2026.11.29 `acore version` показывает дату выпуска (см. [Ограничение версии](/ru/config/version.md)). Acore — не официальный проект XTLS. VLESS, VMess, Trojan, Shadowsocks и другие протоколы совместимы с вышестоящим Xray-core на уровне сетевого протокола. Поверх этого Acore добавляет единые цели маршрутизации, межсетевой экран, глобальный сниффинг, многопутевой транспорт AXPath, интерфейсы Metrics, экспорт потоков IPFIX и другие функции. Подробнее — в разделе [Об Acore](/ru/about/acore.md).

## С чего начать

- Установка: [Загрузка и установка](/ru/document/install.md); скачайте `Acore-<платформа>.zip` со страницы [GitHub Releases](https://github.com/ImAubrey/acore/releases)
- Конфигурация: [Конфигурационный файл](/ru/config/), [Переменные среды](/ru/config/features/env.md)
- Переход с вышестоящего проекта: [Переход с Xray-core](/ru/about/migrate.md)
- Руководство для новичков: [Простые разговоры о сложном](/ru/document/level-0/)
- Разработка и сборка: [Руководство по разработке](/ru/development/)
- Релизы: [Выпуски](/ru/about/news.md)
- Обратная связь: [GitHub Issues](https://github.com/ImAubrey/acore/issues)

## Лицензия

- Код: [Mozilla Public License 2.0](https://github.com/ImAubrey/acore/blob/main/docs/LICENSE). Файлы, производные от Xray-core, сохраняют исходные условия MPL-2.0.
- Документация: CC-BY-SA 4.0. Этот сайт создан на основе документации Xray сообщества Project X.
