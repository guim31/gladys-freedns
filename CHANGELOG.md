# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-03

### Added

- FreeDNS (afraid.org) records kept pointed at the public address of the home:
  version 1 and 2 update interfaces, A (IPv4) and AAAA (IPv6) records, tokens
  or whole update URLs, optionally named.
- The public address is read every 5 minutes by default (1 minute to 1 hour)
  and must be seen by two IP-echo services; FreeDNS is only called when a
  record must change, and a failed update is retried with a growing delay.
- One device per record (last address sent, last result, last update) and a
  "Public address" device.
- "Update now" action, scene triggers "public address changed", "record
  updated" and "update failed", scene action "update now", and a dashboard
  widget with an "Update now" button.
- Texts in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-freedns/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-freedns/releases/tag/v1.0.0
