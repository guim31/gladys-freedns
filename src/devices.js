// -----------------------------------------------------------------------------
// The devices offered on the Discovery screen:
//
// - one per FreeDNS record of the configuration, "<name> (FreeDNS)", with
//   three read-only texts: `ip` (the last address FreeDNS accepted), `result`
//   (up to date, updated, or the last error) and `last_update` (when FreeDNS
//   last accepted or confirmed it, in the time zone of Gladys);
// - one "Public address (FreeDNS)" device with the public IPv4 and/or IPv6 of
//   the home, for the families that have a record.
//
// External ids: `record:<a|aaaa>-<name or token hash>` and `public:home`,
// stable for life. `should_poll` stays false: the integration reads the public
// address on its own timer (CLAUDE.md, "Polling").
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { familiesOf } from './config.js';
import { NAMES, RESULT_TEXT, formatDate, pick } from './texts.js';

export const DEVICE_TYPES = { RECORD: 'record', PUBLIC: 'public' };
export const PUBLIC_ID = 'home';
export const FEATURES = {
  IP: 'ip',
  RESULT: 'result',
  LAST_UPDATE: 'last_update',
  IPV4: 'ipv4',
  IPV6: 'ipv6',
};

const text = (name, externalId) => ({
  name,
  external_id: externalId,
  category: DEVICE_FEATURE_CATEGORIES.TEXT,
  type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
  read_only: true,
  has_feedback: false,
  keep_history: true,
  min: 0,
  max: 0,
});

export const recordIds = (gladys, entry) => gladys.externalIds(DEVICE_TYPES.RECORD, entry.id);
export const publicIds = (gladys) => gladys.externalIds(DEVICE_TYPES.PUBLIC, PUBLIC_ID);

/** The default name of a record: its name, else the host FreeDNS reported. */
export function recordName(entry, record) {
  const base = entry.name ?? record?.hostname ?? `FreeDNS ${entry.hash.slice(0, 6)}`;
  return entry.family === 'ipv6' ? `${base} IPv6` : base;
}

/** The result code of a record: an error kind, a result, or pending. */
export const resultOf = (record) => record?.error ?? record?.result ?? 'pending';

/**
 * @param {object} gladys
 * @param {object} config normalized (src/config.js)
 * @param {object} state persisted state (src/app.js)
 */
export function buildDevices(gladys, config, state) {
  const { language } = config;
  const devices = config.entries.map((entry) => {
    const ids = recordIds(gladys, entry);
    return {
      name: `${recordName(entry, state.records[entry.id])} (FreeDNS)`,
      external_id: ids.device,
      model: entry.family === 'ipv6' ? 'FreeDNS AAAA' : 'FreeDNS A',
      should_poll: false,
      features: [
        text(pick(NAMES.ip, language), ids.feature(FEATURES.IP)),
        text(pick(NAMES.result, language), ids.feature(FEATURES.RESULT)),
        text(pick(NAMES.lastUpdate, language), ids.feature(FEATURES.LAST_UPDATE)),
      ],
    };
  });
  const families = familiesOf(config);
  if (families.length > 0) {
    const ids = publicIds(gladys);
    devices.push({
      name: pick(NAMES.publicDevice, language),
      external_id: ids.device,
      model: 'FreeDNS',
      should_poll: false,
      features: families.map((family) =>
        text(
          pick(family === 'ipv6' ? NAMES.publicIpv6 : NAMES.publicIpv4, language),
          ids.feature(family),
        ),
      ),
    });
  }
  return devices;
}

/** The states of every device; a value not known yet is left out. */
export function buildStates(gladys, config, state) {
  const { language } = config;
  const states = [];
  const add = (id, value) => {
    if (value) {
      states.push({ device_feature_external_id: id, text: String(value) });
    }
  };
  for (const entry of config.entries) {
    const ids = recordIds(gladys, entry);
    const record = state.records[entry.id];
    add(ids.feature(FEATURES.IP), record?.ip);
    add(ids.feature(FEATURES.RESULT), pick(RESULT_TEXT[resultOf(record)], language));
    add(
      ids.feature(FEATURES.LAST_UPDATE),
      record?.synced_at ? formatDate(new Date(record.synced_at)) : null,
    );
  }
  const ids = publicIds(gladys);
  for (const family of familiesOf(config)) {
    add(ids.feature(family), state.public[family]);
  }
  return states;
}
