// -----------------------------------------------------------------------------
// Integration configuration (the `config_schema` of the manifest), normalized
// so the rest of the code never deals with `undefined`, stray spaces or an
// update URL pasted whole.
//
// One entry per FreeDNS record: an update token of the v2 interface, or the
// whole update URL of either interface, optionally preceded by the name of the
// record and "=" ("home.mooo.com=AbCd..."). The name keeps the device (and its
// history) when the token is regenerated; without it, the device is keyed on a
// hash of the token.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

export const LANGUAGES = ['en', 'fr', 'de', 'es'];
export const FAMILIES = ['ipv4', 'ipv6'];

// How often the public address is read, in seconds (select of the manifest).
export const INTERVALS = [60, 300, 900, 1800, 3600];

// More records in one configuration is a mistake, not a household.
export const MAX_ENTRIES = 20;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js).
export const DEFAULT_CONFIG = {
  tokens_ipv4: '',
  tokens_ipv6: '',
  interval: '300',
  language: 'fr',
};

// A v2 token ("randomized update token"): letters and digits.
const V2_TOKEN = /^[A-Za-z0-9]{8,128}$/;
// A v1 token: the query string of update.php, base64 of the account hash.
const V1_TOKEN = /^[A-Za-z0-9+/_=-]{8,256}$/;
const HOSTNAME =
  /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * One token or update URL, without the name.
 * @param {string} text
 * @returns {{ api: 'v1'|'v2', token: string }|null}
 */
export function parseToken(text) {
  const value = trimmed(text);
  if (V2_TOKEN.test(value)) {
    return { api: 'v2', token: value };
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (/^(?:v6\.)?sync\.afraid\.org$/.test(host)) {
    const match = /^\/u\/([A-Za-z0-9]{8,128})\/?$/.exec(url.pathname);
    return match ? { api: 'v2', token: match[1] } : null;
  }
  if (/^(?:v6\.)?freedns\.afraid\.org$/.test(host) && url.pathname === '/dynamic/update.php') {
    // The token is the query string itself, before any "&address=".
    let token;
    try {
      token = decodeURIComponent(url.search.slice(1).split('&')[0]);
    } catch {
      return null; // a broken %-escape: malformed, never a crash
    }
    return V1_TOKEN.test(token) ? { api: 'v1', token } : null;
  }
  return null;
}

/** A short stable hash of a token: device ids and logs never show the token. */
export const tokenHash = (token) => createHash('sha256').update(token).digest('hex').slice(0, 12);

/**
 * The entries of one token field: separated by commas, semicolons, spaces or
 * new lines. Duplicates (same token) are dropped; the order is kept.
 * @param {unknown} value
 * @param {'ipv4'|'ipv6'} family
 * @returns {{ entries: object[], malformed: number }}
 */
export function parseEntries(value, family) {
  const parts = trimmed(value)
    .split(/[\s,;]+/)
    .filter(Boolean);
  const entries = [];
  const seen = new Set();
  let malformed = 0;
  for (const part of parts) {
    const named = /^([^=/:]+)=(.+)$/.exec(part);
    const name = named && HOSTNAME.test(named[1].toLowerCase()) ? named[1].toLowerCase() : null;
    const text = name ? named[2] : part;
    const parsed = parseToken(text);
    // A `v6.` URL (an AAAA record) pasted in the IPv4 field is a mistake.
    if (!parsed || (family === 'ipv4' && /^https?:\/\/v6\./i.test(text))) {
      malformed += 1;
      continue;
    }
    const hash = tokenHash(parsed.token);
    if (seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    entries.push({
      ...parsed,
      family,
      name,
      hash,
      // Stable for life: the record name when given, else the token hash.
      id: `${family === 'ipv6' ? 'aaaa' : 'a'}-${name ?? hash}`,
    });
  }
  return { entries, malformed };
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const config = raw ?? {};
  const ipv4 = parseEntries(config.tokens_ipv4, 'ipv4');
  const ipv6 = parseEntries(config.tokens_ipv6, 'ipv6');
  // Same name in one family twice: the second is a mistake (one device each).
  const ids = new Set();
  const entries = [];
  let duplicates = 0;
  for (const entry of [...ipv4.entries, ...ipv6.entries]) {
    if (ids.has(entry.id)) {
      duplicates += 1;
      continue;
    }
    ids.add(entry.id);
    entries.push(entry);
  }
  const interval = Number(config.interval);
  return {
    entries: entries.slice(0, MAX_ENTRIES),
    // Entries beyond the limit are ignored too, and said so.
    malformed:
      ipv4.malformed + ipv6.malformed + duplicates + Math.max(0, entries.length - MAX_ENTRIES),
    interval_ms: (INTERVALS.includes(interval) ? interval : Number(DEFAULT_CONFIG.interval)) * 1000,
    language: LANGUAGES.includes(config.language) ? config.language : DEFAULT_CONFIG.language,
  };
}

/** The families with at least one record. */
export const familiesOf = (config) =>
  FAMILIES.filter((family) => config.entries.some((entry) => entry.family === family));
