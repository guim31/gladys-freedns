// -----------------------------------------------------------------------------
// The integration end to end, against the fake Gladys of the SDK and the fake
// internet: FreeDNS is only called when a record must change.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import {
  ACTION_KEY,
  FORCE_COOLDOWN_MS,
  RETRY_FIRST_MS,
  SCENE_ACTION_KEY,
  TRIGGERS,
  retryDelay,
} from '../src/app.js';
import { WIDGET_ACTION, WIDGET_KEY } from '../src/widgets.js';
import {
  IPV4,
  IPV4_NEW,
  IPV6,
  TOKEN_A,
  TOKEN_V1,
  WRONG_TOKEN,
  createFakeInternet,
} from './helpers/fakeFreeDns.js';
import { BASE_CONFIG, createWorld } from './helpers/world.js';

const HOME = 'ext:test-integration:record:a-home.mooo.com';
const PUBLIC = 'ext:test-integration:public:home';
const events = (world, key) => world.fake.sceneEvents.filter((event) => event.key === key);

test('the first check sends each record once, with the detected address', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.deepEqual(
    world.internet.updates.map(({ address, host }) => [address, host]),
    [
      [IPV4, 'sync.afraid.org'],
      [IPV4, 'sync.afraid.org'],
    ],
  );
  assert.equal(world.fake.lastState(`${HOME}:ip`), IPV4);
  assert.equal(world.fake.lastState(`${HOME}:result`), 'Updated');
  assert.equal(world.fake.lastState(`${HOME}:last_update`), '2026-12-03 10:00');
  assert.equal(world.fake.lastState(`${PUBLIC}:ipv4`), IPV4);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  // The name FreeDNS answered names the record given without a name.
  const names = world.fake.discoveredDevices.map((device) => device.name);
  assert.deepEqual(names, [
    'home.mooo.com (FreeDNS)',
    'nas.mooo.com (FreeDNS)',
    'Public address (FreeDNS)',
  ]);
  assert.equal(events(world, TRIGGERS.RECORD_UPDATED).length, 2);
  assert.equal(world.timers.pending.at(-1).delay, 300000, 'next check after the interval');
});

test('an unchanged address calls no FreeDNS, one IP-echo service only', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const before = world.internet.updates.length;
  const sources = world.internet.sourceCalls;
  world.advance(300000);
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, before);
  assert.equal(world.internet.sourceCalls - sources, 1);
});

test('a restart with the stored state sends nothing to FreeDNS', async (t) => {
  const first = await createWorld();
  await first.app.stop();
  const world = await createWorld({ stored: first.store.data, internet: first.internet });
  t.after(() => world.app.stop());
  assert.equal(world.internet.updates.length, 2, 'only the two updates of the first run');
  assert.equal(world.fake.lastState(`${HOME}:result`), 'Updated');
});

test('a new public address: one trigger, one update per record', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.internet.ipv4 = IPV4_NEW;
  world.advance(300000);
  await world.timers.runAll();
  assert.deepEqual(
    world.internet.updates.slice(2).map((update) => update.address),
    [IPV4_NEW, IPV4_NEW],
  );
  assert.deepEqual(events(world, TRIGGERS.PUBLIC_IP_CHANGED), [
    { key: TRIGGERS.PUBLIC_IP_CHANGED, data: { family: 'ipv4', ip: IPV4_NEW, previous_ip: IPV4 } },
  ]);
  assert.equal(world.fake.lastState(`${HOME}:ip`), IPV4_NEW);
  assert.equal(world.fake.lastState(`${HOME}:last_update`), '2026-12-03 10:05');
});

test('one lying IP-echo service never moves a record', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.internet.liar = '192.0.2.66';
  for (let i = 0; i < 3; i += 1) {
    world.advance(300000);
    await world.timers.runAll();
  }
  assert.equal(world.internet.updates.length, 2);
  assert.equal(events(world, TRIGGERS.PUBLIC_IP_CHANGED).length, 0);
});

test('a refused token: one event, no retry until the address changes', async (t) => {
  const world = await createWorld({
    config: { tokens_ipv4: `bad.mooo.com=${WRONG_TOKEN}`, language: 'fr' },
  });
  t.after(() => world.app.stop());
  assert.equal(world.internet.updates.length, 1);
  assert.equal(
    world.fake.lastState('ext:test-integration:record:a-bad.mooo.com:result'),
    'Jeton refusé',
  );
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /jeton/);
  const [event] = events(world, TRIGGERS.UPDATE_FAILED);
  assert.deepEqual(event.data, {
    device: 'ext:test-integration:record:a-bad.mooo.com',
    name: 'bad.mooo.com',
    reason: 'token',
    error: "Couldn't find any matching DNS records via randomkey method!",
  });
  world.advance(3 * 3600 * 1000);
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, 1, 'not retried');
  world.internet.ipv4 = IPV4_NEW;
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, 2, 'retried on a new address');
  assert.equal(events(world, TRIGGERS.UPDATE_FAILED).length, 1, 'once per error');
});

test('FreeDNS unreachable: retried with a growing delay, then recovers', async (t) => {
  const internet = createFakeInternet();
  internet.freednsDown = 'ECONNREFUSED';
  const world = await createWorld({ internet, config: { tokens_ipv4: TOKEN_A } });
  t.after(() => world.app.stop());
  assert.equal(world.internet.updates.length, 1);
  assert.equal(world.fake.connectionStatus.connected, false);
  world.advance(RETRY_FIRST_MS - 1000);
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, 1, 'not before the delay');
  world.advance(1000);
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, 2);
  assert.equal(retryDelay(2), 2 * RETRY_FIRST_MS);
  assert.equal(retryDelay(20), 3600 * 1000);
  internet.freednsDown = null;
  world.advance(retryDelay(2));
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, 3);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(events(world, TRIGGERS.UPDATE_FAILED).length, 1);
});

test('the v1 interface and the IPv6 records', async (t) => {
  const internet = createFakeInternet();
  internet.ipv6 = IPV6;
  const world = await createWorld({
    internet,
    config: {
      tokens_ipv4: `https://freedns.afraid.org/dynamic/update.php?${TOKEN_V1}`,
      tokens_ipv6: `home.mooo.com=https://v6.sync.afraid.org/u/${TOKEN_A}/`,
    },
  });
  t.after(() => world.app.stop());
  assert.deepEqual(
    internet.updates.map(({ api, host, address }) => [api, host, address]),
    [
      ['v1', 'freedns.afraid.org', IPV4],
      ['v2', 'v6.sync.afraid.org', IPV6],
    ],
  );
  assert.equal(world.fake.lastState('ext:test-integration:record:aaaa-home.mooo.com:ip'), IPV6);
  assert.equal(world.fake.lastState(`${PUBLIC}:ipv6`), IPV6);
  // A second check: v1 answers "has not changed" if asked, but is not asked.
  world.advance(300000);
  await world.timers.runAll();
  assert.equal(internet.updates.length, 2);
});

test('IPv6 unreachable from the container: said in the connection status', async (t) => {
  const world = await createWorld({
    config: { tokens_ipv6: `home.mooo.com=${TOKEN_A}`, language: 'en' },
  });
  t.after(() => world.app.stop());
  assert.equal(world.internet.updates.length, 0);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.en, /IPv6/);
  assert.equal(
    world.fake.lastState('ext:test-integration:record:aaaa-home.mooo.com:result'),
    'Waiting',
  );
});

test('the "Update now" action: green on success, red on failure, once a minute', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ok = await world.fake.action(ACTION_KEY, {});
  assert.equal(ok.success, true);
  assert.equal(ok.data.message.fr, 'FreeDNS : 2 enregistrement(s) sur 2 à jour.');
  assert.equal(world.internet.updates.length, 4, 'sent even unchanged');
  const busy = await world.fake.action(ACTION_KEY, {});
  assert.equal(busy.success, false);
  assert.match(busy.error.fr, /réessayez dans une minute/);
  world.advance(FORCE_COOLDOWN_MS);
  world.internet.freednsDown = 'ETIMEDOUT';
  const failed = await world.fake.action(ACTION_KEY, {});
  assert.equal(failed.success, false);
  assert.equal(
    failed.error.fr,
    'FreeDNS : 2 enregistrement(s) non mis à jour : FreeDNS injoignable.',
  );
});

test('the action without any token fails in red', async (t) => {
  const world = await createWorld({ config: {} });
  t.after(() => world.app.stop());
  const ack = await world.fake.action(ACTION_KEY, {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Aucun jeton/);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.deepEqual(world.fake.discoveredDevices, []);
});

test('the scene action returns its outputs, and fails when nothing was updated', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ack = await world.fake.sceneAction(SCENE_ACTION_KEY, {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, { updated: 2, failed: 0, ipv4: IPV4, ipv6: '' });
  world.advance(FORCE_COOLDOWN_MS);
  world.internet.freednsAnswer = { status: 503, text: '<html>Service Unavailable</html>' };
  const failed = await world.fake.sceneAction(SCENE_ACTION_KEY, {});
  assert.equal(failed.success, false);
  assert.match(failed.error.en, /FreeDNS error/);
});

test('the widget: valid content, rows per record, its button forces an update', async (t) => {
  const world = await createWorld({
    devices: [{ external_id: HOME, name: 'My box', features: [] }],
  });
  t.after(() => world.app.stop());
  const ack = await world.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'de' });
  const content = ack.data.content;
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((component) => component.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Öffentliche IPv4', IPV4],
      ['My box', IPV4],
      ['nas.mooo.com', IPV4],
    ],
  );
  const hidden = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { show_public_ip: false, show_update_button: false },
    language: 'en',
  });
  assert.ok(!hidden.data.content.components.some((component) => component.type === 'button'));
  assert.equal(hidden.data.content.components.find((c) => c.type === 'status').items.length, 2);
  const tap = await world.fake.widgetAction(WIDGET_KEY, WIDGET_ACTION, {}, { settings: {} });
  assert.equal(tap.success, true);
  assert.equal(world.internet.updates.length, 4);
});

test('the widget without tokens says what to do', async (t) => {
  const world = await createWorld({ config: {} });
  t.after(() => world.app.stop());
  const ack = await world.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'en' });
  assert.deepEqual(validateWidgetContent(ack.data.content), []);
  assert.match(ack.data.content.components[0].text, /update token/);
});

test('a device added in Gladys gets every state again, and the widget a refresh', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = world.fake.discoveredDevices[0];
  const before = world.fake.states.length;
  const refreshes = world.fake.widgetRefreshes.length;
  await world.fake.deviceCreated(device);
  const sent = world.fake.states.slice(before).map((state) => state.device_feature_external_id);
  assert.ok(sent.includes(`${HOME}:ip`));
  assert.ok(sent.includes(`${HOME}:result`));
  assert.ok(sent.includes(`${HOME}:last_update`));
  assert.ok(world.fake.widgetRefreshes.length > refreshes);
});

test('a new configuration checks at once; a removed record is forgotten', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await world.fake.configUpdated({ tokens_ipv4: `home.mooo.com=${TOKEN_A}` });
  await world.timers.runAll();
  assert.deepEqual(Object.keys(world.store.data.records), ['a-home.mooo.com']);
  assert.equal(world.fake.discoveredDevices.length, 2);
  assert.equal(world.internet.updates.length, 2, 'the kept record is not sent again');
  // A new token for the same name: sent again, same device.
  await world.fake.configUpdated({ ...BASE_CONFIG, tokens_ipv4: `home.mooo.com=${TOKEN_V1}` });
  await world.timers.runAll();
  assert.equal(world.internet.updates.length, 3);
  assert.equal(world.internet.updates[2].api, 'v2');
});

test('FreeDNS answering the address in another form causes no repeated update', async (t) => {
  const internet = createFakeInternet();
  internet.ipv6 = IPV6;
  const original = internet.request;
  internet.request = async (url, options) => {
    const answer = await original(url, options);
    // The address written in full, as a server may print it.
    return {
      ...answer,
      text: answer.text.replace(IPV6, '2001:0db8:1234:0000:0000:0000:0000:0005'),
    };
  };
  const world = await createWorld({
    internet,
    config: { tokens_ipv6: `home.mooo.com=${TOKEN_A}` },
  });
  t.after(() => world.app.stop());
  for (let i = 0; i < 3; i += 1) {
    world.advance(300000);
    await world.timers.runAll();
  }
  assert.equal(internet.updates.length, 1);
  assert.equal(events(world, TRIGGERS.RECORD_UPDATED).length, 1);
});

test('a configuration saved during a check is applied right after it', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.advance(300000);
  let saved = null;
  world.internet.onRequest = () => {
    if (!saved) {
      saved = world.fake.configUpdated({
        ...BASE_CONFIG,
        tokens_ipv4: `${BASE_CONFIG.tokens_ipv4}, old.mooo.com=https://freedns.afraid.org/dynamic/update.php?${TOKEN_V1}`,
      });
    }
  };
  await world.timers.runAll();
  await saved;
  assert.ok(
    world.timers.pending.some((timer) => timer.delay === 0),
    'a check right away',
  );
  await world.timers.runAll();
  assert.equal(world.internet.updates.at(-1).api, 'v1');
});

test('an address that can no longer be read is said in the status', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.internet.ipv4 = null;
  world.advance(300000);
  await world.timers.runAll();
  assert.equal(world.fake.connectionStatus.connected, false);
  world.internet.ipv4 = IPV4;
  world.advance(300000);
  await world.timers.runAll();
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('a broken update URL is ignored, never a crash', async (t) => {
  const world = await createWorld({
    config: {
      tokens_ipv4: `https://freedns.afraid.org/dynamic/update.php?%E0%A4%A, https://v6.sync.afraid.org/u/${TOKEN_A}/`,
    },
  });
  t.after(() => world.app.stop());
  assert.equal(world.app.config.malformed, 2);
  assert.equal(world.fake.connectionStatus.connected, false);
});
