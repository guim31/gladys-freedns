// -----------------------------------------------------------------------------
// The integration wired to the fake Gladys of the SDK and to the fake
// internet (IP-echo services and FreeDNS).
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';

// The dates are shown in the time zone of Gladys (TZ): the tests pin it.
process.env.TZ = 'UTC';
import { registerHandlers } from '../../src/app.js';
import {
  TOKEN_A,
  TOKEN_B,
  createFakeInternet,
  createManualTimers,
  createMemoryStore,
} from './fakeFreeDns.js';

export const BASE_CONFIG = {
  tokens_ipv4: `home.mooo.com=${TOKEN_A}, https://sync.afraid.org/u/${TOKEN_B}/`,
  language: 'en',
};

/**
 * @param {object} [options]
 * @param {boolean} [options.check] run the first check (the timer armed at connection)
 */
export async function createWorld({
  config = BASE_CONFIG,
  stored = {},
  internet = createFakeInternet(),
  connect = true,
  check = true,
  devices,
} = {}) {
  const gladys = createFakeGladys({ config, devices });
  const store = createMemoryStore(stored);
  const timers = createManualTimers();
  const clock = { time: new Date('2026-12-03T10:00:00Z') };
  const app = registerHandlers(gladys, {
    request: internet.request,
    store,
    now: () => new Date(clock.time),
    setTimer: timers.set,
    clearTimer: timers.clear,
  });
  if (connect) {
    await gladys.connect();
    if (check) {
      await timers.runAll();
    }
  }
  const advance = (ms) => {
    clock.time = new Date(clock.time.getTime() + ms);
  };
  return { gladys, fake: gladys.fake, internet, store, timers, clock, advance, app };
}
