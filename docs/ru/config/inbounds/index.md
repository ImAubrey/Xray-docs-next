# Список входящих протоколов Acore

Acore поддерживает следующие входящие протоколы. Значение `protocol` не зависит от регистра; псевдонимы в одной строке полностью эквивалентны:

- [Tunnel](/ru/config/inbounds/tunnel.md): `tunnel`, псевдоним `dokodemo-door`
- [HTTP](/ru/config/inbounds/http.md): `http`
- [Shadowsocks](/ru/config/inbounds/shadowsocks.md): `shadowsocks`
- [Socks](/ru/config/inbounds/socks.md): `socks`, псевдоним `mixed` (один порт одновременно принимает SOCKS4/4a/5 и HTTP-прокси)
- [Trojan](/ru/config/inbounds/trojan.md): `trojan`
- [VLESS (XTLS Vision Seed)](/ru/config/inbounds/vless.md): `vless`
- [VMess](/ru/config/inbounds/vmess.md): `vmess`
- [WireGuard](/ru/config/inbounds/wireguard.md): `wireguard`
- [Hysteria](/ru/config/inbounds/hysteria.md): `hysteria`, псевдонимы `hysteria2`, `hy2`
- [TUN](/ru/config/inbounds/tun.md): `tun`

::: tip Идентификатор пользователя (userTag)
В `clients` у VLESS, VMess, Trojan и Shadowsocks, в `accounts` у SOCKS и HTTP, а также в `peers` у WireGuard можно указать `userTag`. Условие `user` в правилах маршрутизации сопоставляется именно с ним (см. [Маршрутизация](/ru/config/routing.md#ruleobject)). Старое поле `email` по-прежнему принимается как совместимый псевдоним `userTag` (кроме WireGuard); если указаны оба, после удаления начальных и конечных пробелов они должны совпадать.

Если `userTag` не задан, Acore, узнав `tag` входящего подключения, генерирует стабильный идентификатор по умолчанию (если у входящего подключения нет `tag`, используется префикс `inbound`). Он не содержит пароля, UUID или полного открытого ключа:

- VLESS, VMess, Trojan, Shadowsocks: `<tag входящего>:client:<отпечаток>`
- SOCKS, HTTP: `<tag входящего>:account:<имя пользователя>`
- WireGuard: `<tag входящего>:peer:<отпечаток открытого ключа>`

Отпечаток вычисляется из учётных данных, поэтому смена пароля или UUID меняет идентификатор по умолчанию; если для маршрутизации нужен постоянный идентификатор, указывайте `userTag` явно. После удаления начальных и конечных пробелов `userTag` может иметь длину не более 256 байт, должен быть корректной строкой UTF-8 и не может содержать управляющих символов. [Входящее подключение Hysteria](/ru/config/inbounds/hysteria.md) не поддерживает `userTag` и не имеет идентификатора по умолчанию; идентификатор пользователя задаётся только через `email`. Описание архитектуры: [USER_ROUTING.md](https://github.com/ImAubrey/acore/blob/main/docs/design/USER_ROUTING.md).
:::
