# Список транспортных слоёв

Транспортный слой выбирается параметром `streamSettings.network` и определяет, как между двумя сторонами Acore передаются данные прокси-протокола. Обе стороны должны использовать одинаковый транспорт и согласованные параметры. Полная структура `streamSettings` описана в [StreamSettingsObject](/ru/config/transport.md#streamsettingsobject).

Значение `network` не зависит от регистра; если оно не указано, используется `raw`.

| `network` | Псевдонимы | Параметры | Описание |
| --- | --- | --- | --- |
| [`raw`](/ru/config/transports/raw.md) | `tcp` | `rawSettings` (псевдоним `tcpSettings`) | Прямое TCP-соединение, опционально с маскировкой под HTTP-заголовки |
| [`xhttp`](/ru/config/transports/xhttp.md) | `splithttp` | `xhttpSettings` (псевдоним `splithttpSettings`) | Транспорт на основе запросов HTTP/1.1, HTTP/2 и HTTP/3 |
| [`kcp`](/ru/config/transports/mkcp.md) | `mkcp` | `kcpSettings` | mKCP поверх UDP |
| [`grpc`](/ru/config/transports/grpc.md) | | `grpcSettings` | gRPC поверх HTTP/2 |
| [`ws`](/ru/config/transports/websocket.md) | `websocket` | `wsSettings` | WebSocket |
| [`httpupgrade`](/ru/config/transports/httpupgrade.md) | | `httpupgradeSettings` | Прямая передача после рукопожатия HTTP/1.1 Upgrade |
| [`hysteria`](/ru/config/transports/hysteria.md) | `hysteria2`, `hy2` | `hysteriaSettings` | QUIC-основа Hysteria 2 |

## Многопутевой слой AXPath

[AXPath](/ru/config/transports/axpath.md) — многопутевой слой, который есть только в Acore. Он не используется как самостоятельное значение `network`: в `streamSettings` задайте `"axpath": true`, а `network` установите в `raw`, `ws` или `httpupgrade` — каждый субпоток устанавливается через выбранный транспорт. Клиент также может настроить несколько групп входа и при добавлении субпотоков устанавливать избыточные субпотоки и исключать входы с низким качеством. Запись `"axpath": true` и группы входа доступны начиная с v2026.11.21-mux.1; старая запись `"network": "axpath"` (псевдонимы `ax-path`, `ax_path`) по-прежнему читается.

## Поддержка уровней безопасности

- `security: "tls"` можно использовать со всеми перечисленными транспортами. Для `hysteria` TLS обязателен.
- `security: "reality"` можно использовать только с `raw`, `xhttp`, `grpc` (а также со старой записью `"network": "axpath"`); другие сочетания вызывают ошибку.

## Предупреждения об устаревании и удалённые транспорты

- `grpc`, `ws` и `httpupgrade` по-прежнему работают, но при загрузке конфигурации выводится предупреждение об устаревании с рекомендацией перейти на XHTTP (gRPC соответствует XHTTP stream-up H2, WebSocket и HTTPUpgrade — XHTTP поверх H2/H3).
- `h2`, `h3`, `http` (транспорт [HTTP/2](/ru/config/transports/h2.md)) и [`quic`](/ru/config/transports/quic.md) удалены: такая конфигурация вызывает ошибку, используйте XHTTP (stream-one, H2/H3).
