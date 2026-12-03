# FreeDNS

This integration keeps your **FreeDNS** ([freedns.afraid.org](https://freedns.afraid.org))
names pointed at the public address of your home. It only handles FreeDNS:
for No-IP, OVHcloud DynHost, DuckDNS or Cloudflare, use their own integrations
from the store.

> Developed without the hardware: feedback welcome. It was developed without a
> FreeDNS account: the error answers come from the real service, the success
> ones from public sources (ddclient, Home Assistant). Tell us how it works for you on
> [GitHub](https://github.com/guim31/gladys-freedns/issues).

## What you get

- One device per FreeDNS record, with the last address FreeDNS accepted, the
  last result (up to date, updated, or the error) and the date of the last
  update.
- A **Public address (FreeDNS)** device with the public IPv4 and/or IPv6 of
  your home.
- An **Update now** button, three scene triggers, a scene action and a
  dashboard widget.

## Before you start

1. Sign in on [freedns.afraid.org](https://freedns.afraid.org) and open
   **Dynamic DNS**.
2. For each record (A for IPv4, AAAA for IPv6), copy its update URL: the
   version 2 link (`https://sync.afraid.org/u/…/`, the "randomized update
   token") or the version 1 "Direct URL"
   (`https://freedns.afraid.org/dynamic/update.php?…`).

The token is a secret: whoever has it can move your name.

## Configuration

- **Update tokens (IPv4, A records)**: one entry per record, separated by
  commas. An entry is the whole update URL, or only the version 2 token. Write
  the name first to keep the device and its history if you regenerate the
  token: `home.mooo.com=https://sync.afraid.org/u/…/`. Without a name, the
  device is keyed on the token.
- **Update tokens (IPv6, AAAA records)**: the same, for the AAAA records.
- **Check of the public address**: how often the public address is read,
  every 5 minutes by default.
- **Language of the integration texts**: the language of the feature names
  (set when you add a device) and of the results.

Save, then add the devices from the **Discovery** tab.

## Devices

| Device                   | Features                                     |
| ------------------------ | -------------------------------------------- |
| `<name> (FreeDNS)`       | Last address sent, Last result, Last update  |
| Public address (FreeDNS) | Public IPv4 and/or Public IPv6 (as followed) |

The texts are republished every 12 hours, even unchanged, so Gladys never shows
them as old.

## Actions

**Update now** (Configuration tab): reads the public address and sends every
record to FreeDNS, even unchanged. The result shows in green, or in red with
the reason. At most once a minute.

## Scenes

- **FreeDNS: public address changed** (trigger): the public address of the
  home changed. Variables: address type (`ipv4`, `ipv6`), new and previous
  address.
- **FreeDNS: record updated** (trigger): FreeDNS pointed a record at a new
  address. Optionally pick the record.
- **FreeDNS: update failed** (trigger): a record could not be updated, once
  per error (not at every retry). Filter on the reason: token refused, invalid
  update URL, refused by FreeDNS, FreeDNS error, FreeDNS unreachable.
- **FreeDNS: update now** (action): sends every record; returns the number of
  records up to date and in error, and the public addresses. It fails when no
  record could be updated.

## Dashboard

The **FreeDNS** widget shows the public address, one row per record (its
address when FreeDNS is up to date, the error otherwise) and the time of the
last check. Its **Update now** button forces an update. Two settings hide the
public address and the button.

## How often FreeDNS is called

afraid.org asks for no useless requests. The public address is read from
three IP-echo services (ipify, icanhazip, ident.me): one request per check, and
a new address must be seen by two of them. FreeDNS itself is only called when
a record must change, for a new token, or by **Update now**. A failed update
is retried after 2, 4, 8… minutes (one hour at most); a refused token waits
until the address or the configuration changes. What FreeDNS accepted is
kept, so a restart sends nothing.

## Limits

- IPv6 needs a Gladys container that reaches the internet over IPv6, which the
  default Docker network does not: the status of the integration says so.
- Behind a carrier-grade NAT (CGNAT), the address seen from the internet is
  not your box's: no DNS name can reach your home this way.
- The address of a record changed by hand on afraid.org is not seen until the
  public address changes or you press **Update now**.

## Troubleshooting

- "Token refused": copy the update URL again from the Dynamic DNS page; a
  record deleted and created again gets a new token.
- "The public address cannot be read": Gladys has no internet access, or the
  three services are blocked.
- Set `LOG_LEVEL=debug` to see each check in the logs. Tokens never appear in
  the logs.

## Credits and feedback

Not affiliated with afraid.org. Report a problem or an idea on
[GitHub](https://github.com/guim31/gladys-freedns/issues).
