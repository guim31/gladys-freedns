# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The update tokens (or update URLs) are stored by Gladys in the configuration
of the integration, as secrets; whoever holds one can point the record
elsewhere. The integration never logs them: devices are keyed on the record
name or on a hash of the token, and FreeDNS answers are stripped of anything
that looks like a token. It writes only `/data/freedns-state.json`: the
public addresses last seen and, per record, the last address FreeDNS accepted,
the host name it answered and the last error.

Network: outgoing HTTPS only, to `sync.afraid.org` / `freedns.afraid.org`
(and their `v6.` hosts) and to the IP-echo services `api.ipify.org`,
`icanhazip.com` and `ident.me` (and their IPv6 hosts). It listens on no port.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and FreeDNS and the IP-echo services.
