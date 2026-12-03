// -----------------------------------------------------------------------------
// A small GET over the global fetch: a timeout, a bounded body, and one error
// type for "nothing usable came back" (network down, DNS, timeout). The URL
// is never part of an error message: a FreeDNS update URL carries the token.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const USER_AGENT = `gladys-freedns/${version} (+https://github.com/guim31/gladys-freedns)`;
export const MAX_BODY = 4096;

export class NetworkError extends Error {
  constructor(code) {
    super(`network error (${code})`);
    this.name = 'NetworkError';
    this.code = code;
  }
}

/**
 * @param {string} url
 * @param {{ timeout?: number }} [options]
 * @returns {Promise<{ status: number, text: string }>}
 */
export async function httpGet(url, { timeout = 10000 } = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/plain' },
      signal: AbortSignal.timeout(timeout),
    });
  } catch (err) {
    const code =
      err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.code ?? 'unreachable');
    throw new NetworkError(String(code));
  }
  let text;
  try {
    text = await response.text();
  } catch {
    throw new NetworkError('body');
  }
  return { status: response.status, text: text.slice(0, MAX_BODY) };
}
