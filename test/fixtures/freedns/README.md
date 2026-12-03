# FreeDNS answers

Every answer of the FreeDNS update interfaces is plain text (HTTP 200, except
a missing token on version 2: HTTP 401).

Captured on the real service on 2026-12-03, with made-up tokens:

| File                   | Request                                                                |
| ---------------------- | ---------------------------------------------------------------------- |
| `v2-unknown-token.txt` | `https://sync.afraid.org/u/<24 x "A">/` (with and without `?address=`) |
| `v2-no-token-401.txt`  | `https://sync.afraid.org/u/` (HTTP 401)                                |
| `v1-unknown-token.txt` | `https://freedns.afraid.org/dynamic/update.php?<base64>`               |
| `v1-invalid-url.txt`   | `https://freedns.afraid.org/dynamic/update.php?QUFB&address=192.0.2.1` |

Not captured (no FreeDNS account): the success answers `v2-updated.txt`,
`v2-unchanged.txt`, `v1-updated.txt` and `v1-unchanged.txt`, written from the
formats parsed by ddclient and the Home Assistant `freedns` integration, with
the host name `home.mooo.com` and the documentation address `203.0.113.5`.
The parser (`src/freedns.js`) matches them loosely for that reason.
