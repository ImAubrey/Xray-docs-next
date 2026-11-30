# QUIC

::: danger Удалено
В Acore транспорт QUIC удалён, такая конфигурация вызывает ошибку; используйте [XHTTP](/ru/config/transports/xhttp.md) (stream-one, H3).
:::

Если `"network": "quic"`, при загрузке конфигурации возникает ошибка: `The feature QUIC transport (without web service, etc.) has been removed and migrated to XHTTP stream-one H3.`. `quicSettings` больше не читается.

Чтобы использовать XHTTP поверх HTTP/3, укажите на обеих сторонах `tlsSettings.alpn` равным `["h3"]`, см. [XHTTP](/ru/config/transports/xhttp.md#версия-http). Если нужен QUIC-транспорт в стиле Hysteria 2, см. [Hysteria](/ru/config/transports/hysteria.md). Предыстория перехода описана в обсуждении [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113) (обсуждение в upstream).
