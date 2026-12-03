import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig, parseEntries, parseToken } from '../src/config.js';
import { TOKEN_A, TOKEN_B, TOKEN_V1 } from './helpers/fakeFreeDns.js';

test('a token, or either update URL, pasted whole', () => {
  assert.deepEqual(parseToken(TOKEN_A), { api: 'v2', token: TOKEN_A });
  assert.deepEqual(parseToken(` https://sync.afraid.org/u/${TOKEN_A}/ `), {
    api: 'v2',
    token: TOKEN_A,
  });
  assert.deepEqual(parseToken(`https://v6.sync.afraid.org/u/${TOKEN_A}/`), {
    api: 'v2',
    token: TOKEN_A,
  });
  assert.deepEqual(parseToken(`http://sync.afraid.org/u/${TOKEN_A}`), {
    api: 'v2',
    token: TOKEN_A,
  });
  assert.deepEqual(
    parseToken(`https://freedns.afraid.org/dynamic/update.php?${TOKEN_V1}&address=192.0.2.1`),
    { api: 'v1', token: TOKEN_V1 },
  );
  assert.deepEqual(parseToken(`https://freedns.afraid.org/dynamic/update.php?${TOKEN_V1}=`), {
    api: 'v1',
    token: `${TOKEN_V1}=`,
  });
  for (const wrong of [
    '',
    'short',
    `https://example.com/u/${TOKEN_A}/`,
    `https://sync.afraid.org/x/${TOKEN_A}/`,
    'https://freedns.afraid.org/dynamic/update.php?',
    `ftp://sync.afraid.org/u/${TOKEN_A}/`,
  ]) {
    assert.equal(parseToken(wrong), null, wrong);
  }
});

test('entries: separated by commas or spaces, named or not, duplicates dropped', () => {
  const { entries, malformed } = parseEntries(
    `Home.Mooo.com=${TOKEN_A}, ${TOKEN_B};${TOKEN_A}\nnot-a-token oops=${TOKEN_B}`,
    'ipv4',
  );
  assert.deepEqual(
    entries.map(({ id, name, api }) => [id, name, api]),
    [
      ['a-home.mooo.com', 'home.mooo.com', 'v2'],
      [`a-${entries[1].hash}`, null, 'v2'],
    ],
  );
  assert.match(entries[1].hash, /^[0-9a-f]{12}$/);
  assert.ok(!entries[1].id.includes(TOKEN_B), 'the id never shows the token');
  assert.equal(malformed, 2);
});

test('the configuration, with its defaults', () => {
  assert.deepEqual(normalizeConfig({}), {
    entries: [],
    malformed: 0,
    interval_ms: 300000,
    language: DEFAULT_CONFIG.language,
  });
  const config = normalizeConfig({
    tokens_ipv4: `home.mooo.com=${TOKEN_A}`,
    tokens_ipv6: `home.mooo.com=${TOKEN_B}`,
    interval: '3600',
    language: 'de',
  });
  assert.deepEqual(
    config.entries.map((entry) => [entry.id, entry.family]),
    [
      ['a-home.mooo.com', 'ipv4'],
      ['aaaa-home.mooo.com', 'ipv6'],
    ],
  );
  assert.equal(config.interval_ms, 3600000);
  assert.equal(normalizeConfig({ interval: '42', language: 'it' }).interval_ms, 300000);
  assert.equal(normalizeConfig({ language: 'it' }).language, 'fr');
  // The same name twice in a family: one device only.
  const twice = normalizeConfig({ tokens_ipv4: `a.mooo.com=${TOKEN_A} a.mooo.com=${TOKEN_B}` });
  assert.equal(twice.entries.length, 1);
  assert.equal(twice.malformed, 1);
});
