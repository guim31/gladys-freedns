// -----------------------------------------------------------------------------
// The integration: keeps FreeDNS (afraid.org) records pointed at the public
// address of the home.
//
// - A timer (the "Check of the public address" setting, 5 minutes by default)
//   reads the public IPv4 and/or IPv6 from IP-echo services (src/publicIp.js).
//   FreeDNS is only called when a record must change: an address different
//   from the last one FreeDNS accepted, a new token, a forced update, or the
//   retry of a failed update (2, 4, 8... minutes, one hour at most). A token
//   FreeDNS refuses is not retried before the address or the token changes: afraid.org asks for no useless requests.
// - What FreeDNS accepted is kept under /data, so a restart sends nothing.
// - Devices: one per record and one "Public address" (src/devices.js); the
//   states are published when they change, and every 12 hours.
// - "Update now" (action, widget button, scene action): every record, now,
//   at most once a minute.
// - Scene triggers: public address changed, record updated, update failed
//   (once per error until the record works again).
// -----------------------------------------------------------------------------

import { isIP } from 'node:net';
import { createLogger } from '@gladysassistant/integration-sdk';
import { familiesOf, normalizeConfig } from './config.js';
import { buildDevices, buildStates, recordIds, recordName } from './devices.js';
import { ERROR_KINDS, FreeDnsError, PERMANENT_KINDS, RESULTS, sendUpdate } from './freedns.js';
import { httpGet } from './http.js';
import { createFailureLog } from './log.js';
import { detectAddress } from './publicIp.js';
import { Store } from './store.js';
import { REPORT_TEXT, RESULT_TEXT, STATUS_TEXT, all } from './texts.js';
import { WIDGET_ACTION, WIDGET_KEY, buildWidgetContent } from './widgets.js';

const logger = createLogger({ name: 'freedns' });

/**
 * A failed user action: Gladys shows in red what a handler throws, in green
 * what it returns. The message is the multi-language object of the report.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const ACTION_KEY = 'update_now';
export const SCENE_ACTION_KEY = 'update_now';
export const TRIGGERS = {
  PUBLIC_IP_CHANGED: 'public_ip_changed',
  RECORD_UPDATED: 'record_updated',
  UPDATE_FAILED: 'update_failed',
};
export const FAILURE_REASONS = Object.values(ERROR_KINDS);

export const RETRY_FIRST_MS = 2 * 60 * 1000;
export const RETRY_MAX_MS = 60 * 60 * 1000;
export const FORCE_COOLDOWN_MS = 60 * 1000;
export const HEARTBEAT_MS = 12 * 60 * 60 * 1000;

const emptyState = () => ({ public: { ipv4: null, ipv6: null }, records: {}, last_check: null });

/** The persisted state, whatever the file holds. */
function restoreState(data) {
  const state = emptyState();
  if (data?.public && typeof data.public === 'object') {
    for (const family of ['ipv4', 'ipv6']) {
      state.public[family] = typeof data.public[family] === 'string' ? data.public[family] : null;
    }
  }
  if (data?.records && typeof data.records === 'object') {
    state.records = { ...data.records };
  }
  state.last_check = typeof data?.last_check === 'string' ? data.last_check : null;
  return state;
}

export const retryDelay = (failures) =>
  Math.min(RETRY_FIRST_MS * 2 ** Math.max(0, failures - 1), RETRY_MAX_MS);

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] replaced by the tests
 * @param {typeof httpGet} [options.request]
 * @param {{ load(): Promise<object>, save(data: object): Promise<void>, flush(): Promise<void> }} [options.store]
 * @param {() => Date} [options.now]
 * @param {typeof setTimeout} [options.setTimer]
 * @param {typeof clearTimeout} [options.clearTimer]
 */
export function registerHandlers(gladys, options = {}) {
  const {
    request = httpGet,
    store = new Store(),
    now = () => new Date(),
    setTimer = setTimeout,
    clearTimer = clearTimeout,
  } = options;

  let config = normalizeConfig({});
  let state = emptyState();
  const loaded = store.load().then((data) => {
    state = restoreState(data);
  });
  let configured = false; // a configuration was applied at least once
  let timer = null;
  let running = null;
  let stopped = false;
  let rotation = 0; // start index of the IP-echo services, spread the load
  let lastForce = 0;
  let lastStatus = null;
  let lastDevices = null;
  const unconfirmed = new Set(); // families whose address the last check could not confirm

  const statusLog = createFailureLog(logger, { recovered: 'Connection status published again' });
  const publishLog = createFailureLog(logger, { recovered: 'States published again' });
  const eventLog = createFailureLog(logger, { recovered: 'Scene events published again' });
  const publicLogs = {
    ipv4: createFailureLog(logger, { recovered: 'The public IPv4 address can be read again' }),
    ipv6: createFailureLog(logger, { recovered: 'The public IPv6 address can be read again' }),
  };
  const recordLogs = new Map();
  const recordLog = (entry) => {
    if (!recordLogs.has(entry.id)) {
      recordLogs.set(
        entry.id,
        createFailureLog(logger, {
          recovered: `${label(entry)}: FreeDNS accepts the update again`,
        }),
      );
    }
    return recordLogs.get(entry.id);
  };
  // Never the token: the record name, else the first characters of its hash.
  const label = (entry) => `Record ${recordName(entry, state.records[entry.id])}`;

  // --- Gladys side effects, never fatal --------------------------------------

  async function publishStatus() {
    let message = null;
    const records = config.entries.map((entry) => state.records[entry.id] ?? {});
    const unknown = familiesOf(config).filter(
      (family) => !state.public[family] || unconfirmed.has(family),
    );
    if (config.entries.length === 0) {
      message = STATUS_TEXT.noToken;
    } else if (config.malformed > 0) {
      message = STATUS_TEXT.malformed;
    } else if (records.some((record) => PERMANENT_KINDS.includes(record.error))) {
      message = STATUS_TEXT.token;
    } else if (state.last_check && unknown.length > 0) {
      message = unknown.includes('ipv4') ? STATUS_TEXT.noAddress : STATUS_TEXT.noIpv6;
    } else if (records.some((record) => record.error)) {
      message = STATUS_TEXT.failing;
    }
    const key = JSON.stringify(message);
    if (key === lastStatus || !gladys.connected) {
      return;
    }
    try {
      await (message
        ? gladys.setConnectionStatus(false, message)
        : gladys.setConnectionStatus(true));
      lastStatus = key;
      statusLog.ok();
    } catch (err) {
      statusLog.fail(`Cannot publish the connection status: ${err.message}`);
    }
  }

  async function publishDevices() {
    if (!gladys.connected) {
      return;
    }
    const devices = buildDevices(gladys, config, state);
    const key = JSON.stringify(devices);
    if (key === lastDevices) {
      return;
    }
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDevices = key;
    } catch (err) {
      logger.error(`Cannot publish the discovered devices: ${err.message}`);
    }
  }

  async function publishStates() {
    if (!gladys.connected) {
      return;
    }
    try {
      await gladys.publishChangedStates(buildStates(gladys, config, state), {
        heartbeat: HEARTBEAT_MS,
      });
      publishLog.ok();
    } catch (err) {
      publishLog.fail(`Cannot publish the states: ${err.message}`);
    }
  }

  async function fire(key, data) {
    if (!gladys.connected) {
      return;
    }
    try {
      await gladys.publishSceneEvent(key, data);
      eventLog.ok();
    } catch (err) {
      eventLog.fail(`Cannot publish the scene event ${key}: ${err.message}`);
    }
  }

  function refreshWidget() {
    if (gladys.connected) {
      gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async function publishAll() {
    await publishDevices();
    await publishStates();
    await publishStatus();
  }

  // --- The check -------------------------------------------------------------

  /** Whether a record must be sent to FreeDNS now. */
  function isDue(entry, record, address, at) {
    if (!address) {
      return false; // nothing to send: the public address is not known yet
    }
    if (record.token_hash !== entry.hash) {
      return true; // a new record, or a new token
    }
    if (!record.error) {
      return record.ip !== address;
    }
    if (record.error_address !== address) {
      return true; // the address moved since the failure
    }
    if (PERMANENT_KINDS.includes(record.error)) {
      return false; // the token is refused: wait for a change
    }
    return at.getTime() >= (record.retry_at ?? 0);
  }

  async function syncRecord(entry, address, force, at, report) {
    const record = state.records[entry.id] ?? {};
    state.records[entry.id] = record;
    if (!force && !isDue(entry, record, address, at)) {
      if (record.error) {
        report.failed.push(record.error);
      } else if (record.ip) {
        report.ok += 1;
      }
      return;
    }
    const log = recordLog(entry);
    const device = recordIds(gladys, entry).device;
    try {
      const answer = await sendUpdate(entry, address, { request });
      // The address sent, as detected (compared at the next check); FreeDNS's
      // own only when none was sent (forced update without a known address).
      const ip = address ?? (answer.address && isIP(answer.address) ? answer.address : null);
      const changed = answer.result === RESULTS.UPDATED;
      Object.assign(record, {
        ip,
        result: answer.result,
        synced_at: at.toISOString(),
        hostname: answer.hostname ?? record.hostname ?? null,
        token_hash: entry.hash,
        error: null,
        error_text: null,
        error_address: null,
        failures: 0,
        retry_at: null,
        notified: null,
      });
      log.ok();
      report.ok += 1;
      logger.debug(`${label(entry)}: FreeDNS answered ${answer.result} (${ip})`);
      if (changed) {
        logger.info(`${label(entry)}: FreeDNS updated`);
        await fire(TRIGGERS.RECORD_UPDATED, {
          device,
          name: recordName(entry, record),
          family: entry.family,
          ip: ip ?? '',
        });
      }
    } catch (err) {
      const kind = err instanceof FreeDnsError ? err.kind : ERROR_KINDS.SERVER;
      const answer = err instanceof FreeDnsError ? err.answer : '';
      const failures = (record.token_hash === entry.hash ? (record.failures ?? 0) : 0) + 1;
      Object.assign(record, {
        token_hash: entry.hash,
        error: kind,
        error_text: answer,
        error_address: address,
        failures,
        retry_at: PERMANENT_KINDS.includes(kind) ? null : at.getTime() + retryDelay(failures),
      });
      log.fail(`${label(entry)}: ${err.message}`);
      report.failed.push(kind);
      if (record.notified !== kind) {
        record.notified = kind;
        await fire(TRIGGERS.UPDATE_FAILED, {
          device,
          name: recordName(entry, record),
          reason: kind,
          error: answer,
        });
      }
    }
  }

  async function check(force) {
    await loaded;
    const cfg = config; // a configuration saved meanwhile waits for the next check
    const at = now();
    const report = { ok: 0, failed: [], total: cfg.entries.length };
    for (const family of familiesOf(cfg)) {
      const previous = state.public[family];
      const detected = await detectAddress({ family, current: previous, start: rotation, request });
      rotation += 1;
      if (detected.confirmed) {
        unconfirmed.delete(family);
        publicLogs[family].ok();
      } else {
        unconfirmed.add(family);
        publicLogs[family].fail(
          `Cannot read the public ${family} address (${
            detected.reachable ? 'the services disagree' : 'no service answered'
          })`,
        );
      }
      if (detected.confirmed && detected.address !== previous) {
        state.public[family] = detected.address;
        if (previous) {
          logger.info(`The public ${family} address changed`);
          await fire(TRIGGERS.PUBLIC_IP_CHANGED, {
            family,
            ip: detected.address,
            previous_ip: previous,
          });
        } else {
          logger.info(`Public ${family} address found`);
        }
      }
      const address = state.public[family];
      for (const entry of cfg.entries.filter((item) => item.family === family)) {
        await syncRecord(entry, address, force, at, report);
      }
    }
    state.last_check = at.toISOString();
    await store.save(state);
    await publishAll();
    refreshWidget();
    return report;
  }

  function run(force = false) {
    // One check at a time: a second one waits for the first.
    const next = (running ?? Promise.resolve()).then(() => check(force));
    const tracked = next
      .catch(() => {})
      .finally(() => {
        if (running === tracked) {
          running = null;
        }
      });
    running = tracked;
    return next;
  }

  function schedule(delay) {
    if (timer) {
      clearTimer(timer);
    }
    timer = null;
    if (stopped) {
      return;
    }
    timer = setTimer(async () => {
      timer = null;
      try {
        await run();
      } catch (err) {
        logger.error(`Check failed: ${err.message}`);
      }
      // Unless a configuration saved meanwhile already asked for a check.
      if (timer === null) {
        schedule(config.interval_ms);
      }
    }, delay);
  }

  async function applyConfig(raw) {
    await loaded;
    const previous = JSON.stringify(config);
    config = normalizeConfig(raw);
    const ids = new Set(config.entries.map((entry) => entry.id));
    for (const id of Object.keys(state.records)) {
      if (!ids.has(id)) {
        delete state.records[id];
      }
    }
    if (!configured || JSON.stringify(config) !== previous) {
      const families = familiesOf(config).join(' and ') || 'no family';
      logger.info(
        `${config.entries.length} FreeDNS record(s) configured (${families})` +
          (config.malformed ? `, ${config.malformed} entry(ies) ignored` : ''),
      );
    }
    configured = true;
    await publishAll();
    schedule(0);
  }

  /** "Update now": every record, at most once a minute. */
  async function forceUpdate() {
    await loaded;
    if (config.entries.length === 0) {
      throw new ActionFailure(STATUS_TEXT.noToken);
    }
    const at = now().getTime();
    if (at - lastForce < FORCE_COOLDOWN_MS) {
      throw new ActionFailure(all((lang) => REPORT_TEXT[lang].busy));
    }
    lastForce = at;
    logger.info('Update requested');
    return run(true);
  }

  function reportText(report) {
    if (report.failed.length > 0) {
      const reason = report.failed[0];
      return {
        ok: false,
        text: all((lang) =>
          REPORT_TEXT[lang].failed(report.failed.length, RESULT_TEXT[reason][lang]),
        ),
      };
    }
    return { ok: true, text: all((lang) => REPORT_TEXT[lang].done(report.ok, report.total)) };
  }

  async function updateAction() {
    const { ok, text } = reportText(await forceUpdate());
    if (!ok) {
      throw new ActionFailure(text);
    }
    return text;
  }

  // --- Handlers --------------------------------------------------------------

  gladys.on('connected', async () => {
    if (!configured) {
      await applyConfig(gladys.config);
      return;
    }
    lastStatus = null;
    lastDevices = null;
    await publishAll();
  });

  gladys.onConfigUpdated((raw) => applyConfig(raw));

  gladys.onDeviceCreated(async () => {
    await publishStates();
    refreshWidget();
  });
  gladys.onDeviceUpdated(async () => refreshWidget());
  gladys.onDeviceDeleted(async () => refreshWidget());

  gladys.onAction(ACTION_KEY, () => updateAction());

  gladys.onSceneAction(SCENE_ACTION_KEY, async () => {
    const report = await forceUpdate();
    if (report.ok === 0) {
      throw new ActionFailure(reportText(report).text);
    }
    return {
      updated: report.ok,
      failed: report.failed.length,
      ipv4: state.public.ipv4 ?? '',
      ipv6: state.public.ipv6 ?? '',
    };
  });

  gladys.onWidgetGet(WIDGET_KEY, async ({ settings, language }) => {
    await loaded;
    return buildWidgetContent(gladys, config, state, { settings, language });
  });

  gladys.onWidgetAction(WIDGET_KEY, async (actionKey) => {
    if (actionKey !== WIDGET_ACTION) {
      throw new Error(`Unknown widget action ${actionKey}`);
    }
    return updateAction();
  });

  return {
    /** Runs one check now (tests). */
    check: () => run(),
    get state() {
      return state;
    },
    get config() {
      return config;
    },
    async stop() {
      stopped = true;
      if (timer) {
        clearTimer(timer);
        timer = null;
      }
      await running?.catch(() => {});
      await store.flush();
    },
  };
}
