// -----------------------------------------------------------------------------
// A fake internet for the tests: the IP-echo services and FreeDNS, behind the
// `request(url, options)` the integration is given. FreeDNS answers with the
// texts of test/fixtures/freedns (README.md there says which ones were
// captured on the real service).
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { NetworkError } from '../../src/http.js';
import { SOURCES } from '../../src/publicIp.js';

const fixture = (name) =>
  readFileSync(new URL(`../fixtures/freedns/${name}.txt`, import.meta.url), 'utf8');

export const TOKEN_A = 'AbCdEfGhIjKlMnOpQrStUvWx';
export const TOKEN_B = 'ZyXwVuTsRqPoNmLkJiHgFeDc';
export const TOKEN_V1 = 'dXNlcjpkMmQ5OGUyNzYxZjk5ZDBkNGQ1ZGM0NmE1NjBiNjhmYTk3NDdkYjBm';
export const WRONG_TOKEN = 'AAAAAAAAAAAAAAAAAAAAAAAA';
export const IPV4 = '203.0.113.5';
export const IPV4_NEW = '198.51.100.7';
export const IPV6 = '2001:db8:1234::5';

export function createFakeInternet() {
  const fake = {
    ipv4: IPV4,
    ipv6: null, // the usual Docker bridge: no IPv6
    liar: null, // one IP-echo service answering this instead
    freednsDown: null, // a NetworkError code
    freednsAnswer: null, // { status, text } forced for every update
    // The records FreeDNS knows, per token: { hostname, ip }.
    records: {
      [TOKEN_A]: { hostname: 'home.mooo.com', ip: null },
      [TOKEN_B]: { hostname: 'nas.mooo.com', ip: null },
      [TOKEN_V1]: { hostname: 'old.mooo.com', ip: null },
    },
    sourceCalls: 0,
    updates: [], // { api, token, address, host }
    onRequest: null, // called with each URL, before answering
    async request(url) {
      fake.onRequest?.(url);
      const parsed = new URL(url);
      for (const family of ['ipv4', 'ipv6']) {
        const index = SOURCES[family].findIndex((source) => source.url === url);
        if (index >= 0) {
          fake.sourceCalls += 1;
          const value = index === 0 && fake.liar ? fake.liar : fake[family];
          if (!value) {
            throw new NetworkError('ENETUNREACH');
          }
          return { status: 200, text: `${value}\n` };
        }
      }
      let api;
      let token;
      if (/sync\.afraid\.org$/.test(parsed.hostname)) {
        api = 'v2';
        token = decodeURIComponent(/^\/u\/([^/]*)\/?$/.exec(parsed.pathname)?.[1] ?? '');
      } else if (/freedns\.afraid\.org$/.test(parsed.hostname)) {
        api = 'v1';
        token = parsed.search.slice(1).split('&')[0];
      } else {
        throw new Error(`unexpected request to ${parsed.hostname}`);
      }
      const address =
        parsed.searchParams.get('address') ??
        (parsed.hostname.startsWith('v6.') ? fake.ipv6 : fake.ipv4);
      fake.updates.push({ api, token, address, host: parsed.hostname });
      if (fake.freednsDown) {
        throw new NetworkError(fake.freednsDown);
      }
      if (fake.freednsAnswer) {
        return fake.freednsAnswer;
      }
      const record = fake.records[token];
      if (!token && api === 'v2') {
        return { status: 401, text: fixture('v2-no-token-401') };
      }
      if (!record) {
        return {
          status: 200,
          text: fixture(api === 'v2' ? 'v2-unknown-token' : 'v1-unknown-token'),
        };
      }
      const rewrite = (text) =>
        text.replaceAll('home.mooo.com', record.hostname).replaceAll('203.0.113.5', address);
      if (record.ip === address) {
        return {
          status: 200,
          text: rewrite(fixture(api === 'v2' ? 'v2-unchanged' : 'v1-unchanged')),
        };
      }
      record.ip = address;
      return { status: 200, text: rewrite(fixture(api === 'v2' ? 'v2-updated' : 'v1-updated')) };
    },
  };
  return fake;
}

export function createMemoryStore(initial = {}) {
  return {
    data: structuredClone(initial),
    saves: 0,
    async load() {
      return structuredClone(this.data);
    },
    save(data) {
      this.data = structuredClone(data);
      this.saves += 1;
      return Promise.resolve();
    },
    flush() {
      return Promise.resolve();
    },
  };
}

/** Timers run by hand: `timers.pending` lists them, `timers.runAll()` fires them. */
export function createManualTimers() {
  const timers = {
    pending: [],
    set(callback, delay) {
      const timer = { callback, delay };
      timers.pending.push(timer);
      return timer;
    },
    clear(timer) {
      timers.pending = timers.pending.filter((entry) => entry !== timer);
    },
    /** Fires every pending timer once; resolves once the callbacks settled. */
    async runAll() {
      const due = timers.pending;
      timers.pending = [];
      await Promise.all(due.map((timer) => timer.callback()));
    },
  };
  return timers;
}
