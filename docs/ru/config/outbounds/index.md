# Список исходящих протоколов Acore

Acore поддерживает следующие исходящие протоколы. Значение `protocol` не зависит от регистра; псевдонимы в одной строке полностью эквивалентны:

- [Blackhole](/ru/config/outbounds/blackhole.md): `blackhole`, псевдоним `block`
- [DNS](/ru/config/outbounds/dns.md): `dns`
- [Freedom (fragment, noises)](/ru/config/outbounds/freedom.md): `freedom`, псевдоним `direct`
- [HTTP](/ru/config/outbounds/http.md): `http`
- [Loopback](/ru/config/outbounds/loopback.md): `loopback`
- [Shadowsocks](/ru/config/outbounds/shadowsocks.md): `shadowsocks`
- [Socks](/ru/config/outbounds/socks.md): `socks`
- [Trojan](/ru/config/outbounds/trojan.md): `trojan`
- [VLESS (XTLS Vision Seed)](/ru/config/outbounds/vless.md): `vless`
- [VMess](/ru/config/outbounds/vmess.md): `vmess`
- [WireGuard](/ru/config/outbounds/wireguard.md): `wireguard`
- [Hysteria](/ru/config/outbounds/hysteria.md): `hysteria`, псевдонимы `hysteria2`, `hy2`

::: tip Запись с одним сервером
Для исходящих подключений HTTP, Socks, Shadowsocks, Trojan, VLESS и VMess рекомендуется плоская запись, используемая в этой документации (`address`, `port` и т. д. указываются прямо в `settings`). Старая запись с массивами `servers` / `vnext` по-прежнему разбирается, но может содержать только один сервер, а у этого сервера — не более одного пользователя (для VLESS и VMess — ровно одного). Если нужно несколько серверов, создайте несколько исходящих подключений и используйте балансировку нагрузки в маршрутизации.
:::
