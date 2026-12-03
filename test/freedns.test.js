import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ERROR_KINDS,
  FreeDnsError,
  RESULTS,
  parseAnswer,
  sanitize,
  sendUpdate,
  updateUrl,
} from '../src/freedns.js';
import { NetworkError } from '../src/http.js';

const fixture = (name) =>
  readFileSync(new URL(`./fixtures/freedns/${name}.txt`, import.meta.url), 'utf8');

const failure = (status, text) => {
  try {
    parseAnswer(status, text);
  } catch (err) {
    assert.ok(err instanceof FreeDnsError);
    return [err.kind, err.answer];
  }
  assert.fail('no error');
};

test('the update URLs of both interfaces and both families', () => {
  const v2 = { api: 'v2', token: 'AbCd1234EfGh', family: 'ipv4' };
  assert.equal(
    updateUrl(v2, '203.0.113.5'),
    'https://sync.afraid.org/u/AbCd1234EfGh/?address=203.0.113.5',
  );
  assert.equal(updateUrl(v2, null), 'https://sync.afraid.org/u/AbCd1234EfGh/');
  assert.equal(
    updateUrl({ ...v2, family: 'ipv6' }, '2001:db8::1'),
    'https://v6.sync.afraid.org/u/AbCd1234EfGh/?address=2001%3Adb8%3A%3A1',
  );
  const v1 = { api: 'v1', token: 'dXNlcjpw=', family: 'ipv4' };
  assert.equal(
    updateUrl(v1, '203.0.113.5'),
    'https://freedns.afraid.org/dynamic/update.php?dXNlcjpw=&address=203.0.113.5',
  );
});

test('the success answers of both interfaces', () => {
  assert.deepEqual(parseAnswer(200, fixture('v2-updated')), {
    result: RESULTS.UPDATED,
    hostname: 'home.mooo.com',
    address: '203.0.113.5',
  });
  assert.deepEqual(parseAnswer(200, fixture('v2-unchanged')), {
    result: RESULTS.UNCHANGED,
    hostname: 'home.mooo.com',
    address: '203.0.113.5',
  });
  assert.deepEqual(parseAnswer(200, fixture('v1-updated')), {
    result: RESULTS.UPDATED,
    hostname: 'home.mooo.com',
    address: '203.0.113.5',
  });
  assert.deepEqual(parseAnswer(200, fixture('v1-unchanged')), {
    result: RESULTS.UNCHANGED,
    hostname: null,
    address: '203.0.113.5',
  });
});

test('the error answers captured on the real service', () => {
  assert.deepEqual(failure(200, fixture('v2-unknown-token')), [
    ERROR_KINDS.TOKEN,
    "Couldn't find any matching DNS records via randomkey method!",
  ]);
  assert.equal(failure(200, fixture('v1-unknown-token'))[0], ERROR_KINDS.TOKEN);
  assert.equal(failure(401, fixture('v2-no-token-401'))[0], ERROR_KINDS.TOKEN);
  assert.equal(failure(200, fixture('v1-invalid-url'))[0], ERROR_KINDS.INVALID);
  assert.equal(failure(200, 'ERROR: abuse detected, slow down')[0], ERROR_KINDS.REFUSED);
  assert.deepEqual(failure(502, ''), [ERROR_KINDS.SERVER, 'HTTP 502']);
  assert.equal(failure(200, '<html><body>Maintenance</body></html>')[0], ERROR_KINDS.SERVER);
  assert.equal(failure(500, 'Updated?')[0], ERROR_KINDS.SERVER);
});

test('an answer kept for the logs and the events: one line, no token', () => {
  assert.equal(sanitize('\n  ERROR: first line\nsecond'), 'ERROR: first line');
  assert.equal(sanitize('ERROR: token AbCdEfGhIjKlMnOpQrStUvWx refused'), 'ERROR: token … refused');
  assert.equal(sanitize('x'.repeat(500)).length, 1);
  assert.equal(sanitize('a b '.repeat(100)).length, 160);
});

test('sendUpdate: the network errors, and a token echoed back', async () => {
  const entry = { api: 'v2', token: 'shorttoken12', family: 'ipv4' };
  await assert.rejects(
    sendUpdate(entry, '203.0.113.5', {
      request: async () => {
        throw new NetworkError('ECONNREFUSED');
      },
    }),
    (err) => err.kind === ERROR_KINDS.UNREACHABLE && !err.message.includes(entry.token),
  );
  await assert.rejects(
    sendUpdate(entry, null, {
      request: async () => ({ status: 200, text: 'ERROR: shorttoken12 is not valid' }),
    }),
    (err) => err.kind === ERROR_KINDS.REFUSED && err.answer === 'ERROR: … is not valid',
  );
  const seen = [];
  const answer = await sendUpdate(entry, '203.0.113.5', {
    request: async (url, options) => {
      seen.push([url, options.timeout]);
      return { status: 200, text: fixture('v2-updated') };
    },
  });
  assert.equal(answer.result, RESULTS.UPDATED);
  assert.deepEqual(seen, [['https://sync.afraid.org/u/shorttoken12/?address=203.0.113.5', 15000]]);
});
