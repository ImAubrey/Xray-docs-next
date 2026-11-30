# Продвинутая документация

**В этом разделе собран опыт продвинутого использования Acore. Если вы уже знакомы с основами работы с Acore, материалы этого раздела помогут использовать его возможности полнее.**

[Серверная архитектура из трёх отдельных компонентов](./three-stage-relay.md)

Отдельная настройка входного узла, распределителя и выходного узла, проверка соединения и описание пути в коде.

[Введение в прозрачное проксирование](/ru/document/level-2/transparent_proxy/transparent_proxy) от <img src="https://avatars2.githubusercontent.com/u/57820613?s=32" width="32" height="32" alt="a"/> [@kirin](https://github.com/kirin10000)

Вводная статья о прозрачном проксировании и необязательном быстром пути eBPF TProxy в Acore.

[Руководство по настройке прозрачного проксирования (TProxy) ](/ru/document/level-2/tproxy) от <img src="https://avatars2.githubusercontent.com/u/41363844?s=32" width="32" height="32" alt="a"/> [@BioniCosmos](https://github.com/BioniCosmos)

Полное руководство по настройке прозрачного проксирования (TProxy) на основе Acore.

[Руководство по настройке прозрачного проксирования TProxy (ipv4 и ipv6)](/ru/document/level-2/tproxy_ipv4_and_ipv6) от <img src="https://avatars.githubusercontent.com/u/110686480?s=32" width="32" height="32" alt="a"/> [@SQLimit](https://github.com/SQLimit)

Руководство по настройке прозрачного проксирования TProxy (ipv4 и ipv6) на основе Acore.

[Создание TLS-туннеля с помощью Nginx или Haproxy для скрытия отпечатков](/ru/document/level-2/nginx_or_haproxy_tls_tunnel) от <img src="https://avatars.githubusercontent.com/u/110686480?s=32" width="32" height="32" alt="a"/> [@SQLimit](https://github.com/SQLimit)

Создание TLS-туннеля с помощью Nginx или Haproxy на стороне клиента и сервера для скрытия отпечатков.

[[Прозрачное проксирование] Исключение трафика Acore с помощью GID](/ru/document/level-2/iptables_gid) от <img src="https://avatars2.githubusercontent.com/u/57820613?s=32" width="32" height="32" alt="a"/> [@kirin](https://github.com/kirin10000)

Способ исключить собственный трафик Acore по идентификатору группы (GID) при прозрачном проксировании на iptables/nftables.

[Направление определенного трафика через определенный выходной узел с помощью Acore для реализации "разделения" глобальной маршрутизации](/ru/document/level-2/redirect) от <img src="https://avatars.githubusercontent.com/u/28607089?s=32" width="32" height="32" alt="a"/> [@Zzz3m](https://github.com/Zzz3m)

Реализация "разделения" трафика на основе fwmark, sendThrough или sockopt.interface.

[Повышение безопасности проксирования с помощью Cloudflare Warp](/ru/document/level-2/warp) от <img src="https://avatars.githubusercontent.com/u/1588741?s=32" width="32" height="32" alt="a"/> [@yuhan6665](https://github.com/yuhan6665)

Использование исходящего подключения WireGuard: разделение трафика на сервере и цепочка прокси на клиенте.

[Статистика трафика Acore](/ru/document/level-2/traffic_stats) от <img src="https://avatars.githubusercontent.com/u/1588741?s=32" width="32" height="32" alt="a"/> [@yuhan6665](https://github.com/yuhan6665)

Запрос статистики трафика через `acore api`, скрипты для обработки результатов и использование HTTP-интерфейса Metrics.
