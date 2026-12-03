# FreeDNS for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) integration that keeps your
[FreeDNS](https://freedns.afraid.org) (afraid.org) dynamic DNS records pointed
at the public address of your home. FreeDNS only: No-IP, OVHcloud DynHost,
DuckDNS and Cloudflare have their own integrations in the store.

> **Developed without the hardware: feedback welcome.** It was developed
> without a FreeDNS account: the error answers were captured on the real
> service, the success ones come from public sources (ddclient, Home
> Assistant). Please report how it works for you in the
> [issues](https://github.com/guim31/gladys-freedns/issues).

## What it does

- Reads the public IPv4 and/or IPv6 of the home every 5 minutes (setting) from
  three IP-echo services (ipify, icanhazip, ident.me); a new address must be
  seen by two of them.
- Calls FreeDNS **only when a record must change**: a new address, a new token,
  a forced update, or the retry of a failed update (2, 4, 8… minutes, one hour
  at most). A refused token waits for a change. What FreeDNS accepted is kept
  under `/data`, so a restart sends nothing.
- Both update interfaces: version 2 (`https://sync.afraid.org/u/<token>/`) and
  version 1 (`https://freedns.afraid.org/dynamic/update.php?<token>`), A and
  AAAA records (`v6.` hosts).
- Devices: one per record (last address sent, last result, last update) and a
  "Public address" device.
- **Update now** action, scene triggers (public address changed, record
  updated, update failed), a scene action and a dashboard widget.

Requires Gladys Assistant 5.1.0 or later.

## Installation

In Gladys, open **Integrations → Install from GitHub** and enter
`https://github.com/guim31/gladys-freedns`. Then paste the update URL of each
record (Dynamic DNS page of FreeDNS) in the configuration, and add the devices
from the **Discovery** tab. The user documentation is in [`docs/`](./docs)
(English, French, German, Spanish).

## Limits

- IPv6 needs a Gladys container that reaches the internet over IPv6 (the
  default Docker bridge does not).
- Behind a carrier-grade NAT, no dynamic DNS can reach the home.
- A record changed by hand on afraid.org is only corrected at the next address
  change or by **Update now**.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and a fake internet
(`test/helpers/fakeFreeDns.js`); the FreeDNS answers are in
[`test/fixtures/freedns`](./test/fixtures/freedns).

## Credits

- Built on the official
  [integration template](https://github.com/GladysAssistant/integration-template-js)
  and [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
- The public address detection follows
  [LM1LC3N7/gladys-public-ip](https://github.com/LM1LC3N7/gladys-public-ip); the
  behaviour (send on change only) follows
  [William-De71/gladys-no-ip](https://github.com/William-De71/gladys-no-ip).
- Answer formats cross-checked with the
  [Home Assistant `freedns` integration](https://github.com/home-assistant/core/tree/dev/homeassistant/components/freedns)
  (Apache-2.0) and [ddclient](https://github.com/ddclient/ddclient).
- The FreeDNS logo on the cover belongs to afraid.org.

Not affiliated with afraid.org / FreeDNS.

## License

[Apache-2.0](./LICENSE)
