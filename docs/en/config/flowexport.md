# Flow Export (flowExport)

`flowExport` sends Acore's per-connection observation data over UDP to a collector as **IPFIX (version 10, sometimes called NetFlow v10)** messages. The messages use standard IPFIX headers, templates and data sets; Acore-specific fields such as domains, routing, firewall and loss counters use enterprise fields identified by `enterpriseNumber` (PEN). It is not a NetFlow v5 / v9 exporter.

The matching collector is `acore-flowd` in the repository (`tools/acore-flowd`, release package `acore-flowd-*.zip`). It decodes Acore's enterprise fields, writes the data to ClickHouse or SQLite, and provides an HTTP API and a built-in Flow Observatory page.

## FlowExportObject

`FlowExportObject` corresponds to the top-level `flowExport` item in the configuration file.

```json
{
  "flowExport": {
    "collector": "127.0.0.1:4739",
    "observationDomainId": 1,
    "enterpriseNumber": 12345,
    "activeInterval": "10s",
    "templateRefresh": "30s",
    "queueSize": 16384,
    "maxDatagramSize": 1200,
    "includeUser": false
  }
}
```

> `collector`: string

**Required.** The collector address. It must be an IP literal in `IP:port` form (IPv6 is written as `[::1]:4739`); domain names are not supported.

> `observationDomainId`: number

**Required**, non-zero. The IPFIX observation domain ID. The collector distinguishes templates and data by "exporter address + observation domain".

> `enterpriseNumber`: number

**Required**, non-zero. The Private Enterprise Number (PEN) the deployer has registered with IANA, used to identify Acore's enterprise fields. The collector's `-enterprise-number` must be the same; fields with a different enterprise number are ignored by the collector. `32473` is reserved for documentation and testing; do not use it in production.

> `activeInterval`: string

The export period for active connections. Default `"10s"`. Must be a whole number of seconds and at least 1 second.

> `templateRefresh`: string

The template resend period. Default `"30s"`. Must be a whole number of seconds and at least 1 second. After a collector restart, decoding can only resume once the templates are resent.

> `queueSize`: number

The export queue length. Default `16384`, range 128–65536. When the queue is full, records are dropped and counted; forwarding is never blocked.

> `maxDatagramSize`: number

The maximum size of a single UDP datagram in bytes. Default `1200`, range 512–1400, and must be a multiple of 4.

> `includeUser`: true | false

Whether to include the user (email) in flow records. Default `false`.

## What Is Exported

- **Active flows**: Periodic snapshots of live connections; the byte counts are the increments since the previous export.
- **Ended flows**: The last increment when a connection ends, with the termination reason and the forwarding status.
- **Rule events**: Firewall rule matches and actions.
- **Statistics**: The exporter's own counters, including the bytes, messages and records exported, as well as queue drops, encoding errors, send errors and so on.

Flow templates are distinguished by source/destination address family and by active/ended state. They contain standard fields such as the flow ID, protocol, source and destination addresses and ports, start/observation/end times, termination reason, forwarding status and bidirectional byte increments, plus variable-length fields such as the application name, the optional user, the destination domain, the inbound/outbound tags and the routing rule tag.

Records are per connection: multiplexed HTTP/2 or HTTP/3 requests within the same connection appear as a single connection flow.

For inbounds that set [`is-dns-inbound`](/en/config/inbound.md) (since v2026.11.29), client UDP flows do not enter connection tracking and are not exported.

## Notes

- Export traffic has no TLS / DTLS, authentication or encryption, and no delivery guarantee. Only let UDP/4739 travel over trusted networks, and restrict the sources on the collector with `-allow-exporter` and the host firewall.
- `flowExport` only takes effect at startup and is not covered by hot reload; after changing it, restart the core (or use Metrics `/core/restart`).
- `flowExport` and [Access History](/en/config/accesshistory.md) are independent and can be enabled separately or together: cluster nodes usually enable only `flowExport` and let a central collector keep the history.

## Collector

Common parameters of `acore-flowd`:

| Parameter | Default | Description |
| --- | --- | --- |
| `-ipfix-listen` | `0.0.0.0:4739` | IPFIX UDP listen address |
| `-api-listen` | `127.0.0.1:8080` | HTTP API listen address |
| `-allow-exporter` | `127.0.0.0/8,::1/128` | Allowed exporter IPs / CIDRs, comma-separated |
| `-enterprise-number` | Required | The PEN, same as the exporter's `enterpriseNumber` |

For storage backends, API authentication and the full list of parameters, see [`tools/acore-flowd/README.md`](https://github.com/ImAubrey/acore/blob/main/tools/acore-flowd/README.md); for the design notes, see [NETFLOW.md](https://github.com/ImAubrey/acore/blob/main/docs/design/NETFLOW.md).

In the dashboard ([acore-dash](/en/config/ui.md)), you can reverse-proxy a same-origin path (such as `/flowd`) to the collector's HTTP API and enter that path under **Collector connection** on the history page; the collector authenticates with its own bearer token.
