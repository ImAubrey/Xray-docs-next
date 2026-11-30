# HTTP

::: danger Удалено
В Acore транспорт HTTP (то есть транспорт HTTP/2, значение `network` — `http`) удалён, такая конфигурация вызывает ошибку; используйте [XHTTP](/ru/config/transports/xhttp.md) (stream-one, H2/H3).
:::

Если `"network"` равен `"http"`, `"h2"` или `"h3"`, при загрузке конфигурации возникает ошибка: `The feature HTTP transport (without header padding, etc.) has been removed and migrated to XHTTP stream-one H2 & H3.`. `httpSettings` больше не читается.

Режимы XHTTP и выбор версии HTTP описаны на странице [XHTTP](/ru/config/transports/xhttp.md). Предыстория перехода описана в обсуждении [XHTTP: Beyond REALITY](https://github.com/XTLS/Xray-core/discussions/4113) (обсуждение в upstream).
