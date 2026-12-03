// -----------------------------------------------------------------------------
// The FreeDNS (afraid.org) dynamic update interfaces.
//
//   v2  https://sync.afraid.org/u/<token>/?address=<ip>
//   v1  https://freedns.afraid.org/dynamic/update.php?<token>&address=<ip>
//
// AAAA records go through the `v6.` hosts. Every answer is HTTP 200 plain
// text, success or not: the words decide. Answers seen on the real service
// (test/fixtures/freedns/README.md):
//
//   v2 ok         Updated 1 host(s) [home.mooo.com] to 203.0.113.5 in 0.3 seconds
//   v2 no change  No IP change detected for home.mooo.com with IP 203.0.113.5, skipping update
//   v2 bad token  Couldn't find any matching DNS records via randomkey method!
//   v1 ok         Updated home.mooo.com to 203.0.113.5 in 0.5 seconds
//   v1 no change  ERROR: Address 203.0.113.5 has not changed.
//   v1 bad token  ERROR: Unable to locate this record (changed password recently? ...)
//   v1 bad URL    ERROR: Invalid update URL (2)
// -----------------------------------------------------------------------------

import { NetworkError, httpGet } from './http.js';

export const RESULTS = {
  UPDATED: 'updated',
  UNCHANGED: 'unchanged',
};

// Why an update failed. `token` and `invalid` wait for a change (a new
// address, a new configuration, a forced update): retrying cannot help.
export const ERROR_KINDS = {
  TOKEN: 'token',
  INVALID: 'invalid',
  REFUSED: 'refused',
  SERVER: 'server',
  UNREACHABLE: 'unreachable',
};
export const PERMANENT_KINDS = [ERROR_KINDS.TOKEN, ERROR_KINDS.INVALID];

export const UPDATE_TIMEOUT_MS = 15000;

export class FreeDnsError extends Error {
  constructor(kind, answer = '') {
    super(`FreeDNS update failed (${kind})${answer ? `: ${answer}` : ''}`);
    this.name = 'FreeDnsError';
    this.kind = kind;
    this.answer = answer;
  }
}

/**
 * The update URL of a record.
 * @param {{ api: 'v1'|'v2', token: string, family: 'ipv4'|'ipv6' }} entry
 * @param {string|null} address the address to set; null lets FreeDNS take the caller's
 */
export function updateUrl(entry, address) {
  const v6 = entry.family === 'ipv6' ? 'v6.' : '';
  const query = address ? `address=${encodeURIComponent(address)}` : '';
  if (entry.api === 'v1') {
    return `https://${v6}freedns.afraid.org/dynamic/update.php?${entry.token}${query ? `&${query}` : ''}`;
  }
  return `https://${v6}sync.afraid.org/u/${encodeURIComponent(entry.token)}/${query ? `?${query}` : ''}`;
}

const ADDRESS = /^[0-9a-fA-F:.]{2,45}$/;
const address = (value) => (value && ADDRESS.test(value) ? value.replace(/\.$/, '') : null);

/** The first line of an answer, without anything that looks like a token. */
export const sanitize = (text) =>
  String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean)
    ?.replace(/[A-Za-z0-9+/=_-]{20,}/g, '…')
    .slice(0, 160) ?? '';

/**
 * Reads an answer of either interface. The success formats are matched
 * loosely (the words, then the host and address when present), as ddclient
 * and Home Assistant do.
 * @param {number} status HTTP status
 * @param {string} text body
 * @returns {{ result: string, hostname: string|null, address: string|null }}
 * @throws {FreeDnsError}
 */
export function parseAnswer(status, text) {
  const body = String(text ?? '').trim();
  if (status === 200 && /^Updated\b/i.test(body)) {
    return {
      result: RESULTS.UPDATED,
      hostname: (/\[([^\]\s,]+)/.exec(body) ?? /^Updated (\S+) to /i.exec(body))?.[1] ?? null,
      address: address(/ to (\S+)/i.exec(body)?.[1]),
    };
  }
  if (status === 200 && /No IP change detected|has not changed/i.test(body)) {
    return {
      result: RESULTS.UNCHANGED,
      hostname: /detected for (\S+) with/i.exec(body)?.[1] ?? null,
      address: address(/(?:with IP|Address) ([0-9a-fA-F:.]+)/i.exec(body)?.[1]),
    };
  }
  const answer = sanitize(body);
  if (
    /couldn't find any matching dns records/i.test(body) ||
    /unable to locate this record/i.test(body) ||
    status === 401
  ) {
    throw new FreeDnsError(ERROR_KINDS.TOKEN, answer);
  }
  if (/invalid update url/i.test(body)) {
    throw new FreeDnsError(ERROR_KINDS.INVALID, answer);
  }
  if (status >= 500 || status === 429 || !/^ERROR/i.test(body)) {
    // An unexpected page (a proxy, maintenance, rate limiting): worth a retry.
    throw new FreeDnsError(ERROR_KINDS.SERVER, answer || `HTTP ${status}`);
  }
  // Any other "ERROR: ..." (an address refused, an abuse block): retried later.
  throw new FreeDnsError(ERROR_KINDS.REFUSED, answer);
}

/**
 * Sends one update.
 * @param {object} entry a configuration entry (src/config.js)
 * @param {string|null} address
 * @param {{ request?: typeof httpGet }} [options]
 */
export async function sendUpdate(entry, address, { request = httpGet } = {}) {
  let response;
  try {
    response = await request(updateUrl(entry, address), { timeout: UPDATE_TIMEOUT_MS });
  } catch (err) {
    if (err instanceof NetworkError) {
      throw new FreeDnsError(ERROR_KINDS.UNREACHABLE, err.code);
    }
    throw err;
  }
  // An answer never shows the token, even if FreeDNS echoed it.
  return parseAnswer(response.status, String(response.text ?? '').replaceAll(entry.token, '…'));
}
