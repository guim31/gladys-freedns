// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys: device and feature names, the result
// of a record, the connection status, the reports of the "Update now" action.
// Four languages, the four of the Gladys interface; German says "du", Spanish
// "usted". test/i18n.test.js checks every table.
// -----------------------------------------------------------------------------

import { LANGUAGES } from './config.js';
import { ERROR_KINDS, RESULTS } from './freedns.js';

export const LANGUAGE_FALLBACK = 'en';

export const pick = (text, language) => text[language] ?? text[LANGUAGE_FALLBACK];

/** A multi-language object built by a function of the language. */
export const all = (render) => Object.fromEntries(LANGUAGES.map((lang) => [lang, render(lang)]));

// Feature names (frozen at creation in Gladys) and device names.
export const NAMES = {
  publicDevice: {
    en: 'Public address (FreeDNS)',
    fr: 'Adresse publique (FreeDNS)',
    de: 'Öffentliche Adresse (FreeDNS)',
    es: 'Dirección pública (FreeDNS)',
  },
  publicIpv4: {
    en: 'Public IPv4',
    fr: 'IPv4 publique',
    de: 'Öffentliche IPv4',
    es: 'IPv4 pública',
  },
  publicIpv6: {
    en: 'Public IPv6',
    fr: 'IPv6 publique',
    de: 'Öffentliche IPv6',
    es: 'IPv6 pública',
  },
  ip: {
    en: 'Last address sent',
    fr: 'Dernière adresse envoyée',
    de: 'Zuletzt gesendete Adresse',
    es: 'Última dirección enviada',
  },
  result: {
    en: 'Last result',
    fr: 'Dernier résultat',
    de: 'Letztes Ergebnis',
    es: 'Último resultado',
  },
  lastUpdate: {
    en: 'Last update',
    fr: 'Dernière mise à jour',
    de: 'Letzte Aktualisierung',
    es: 'Última actualización',
  },
};

// The result of a record, as the "Last result" feature and the widget show it.
export const RESULT_TEXT = {
  [RESULTS.UPDATED]: {
    en: 'Updated',
    fr: 'Mis à jour',
    de: 'Aktualisiert',
    es: 'Actualizado',
  },
  [RESULTS.UNCHANGED]: {
    en: 'Up to date',
    fr: 'À jour',
    de: 'Aktuell',
    es: 'Al día',
  },
  pending: {
    en: 'Waiting',
    fr: 'En attente',
    de: 'Wartet',
    es: 'En espera',
  },
  [ERROR_KINDS.TOKEN]: {
    en: 'Token refused',
    fr: 'Jeton refusé',
    de: 'Token abgelehnt',
    es: 'Token rechazado',
  },
  [ERROR_KINDS.INVALID]: {
    en: 'Invalid update URL',
    fr: 'Adresse de mise à jour invalide',
    de: 'Ungültige Update-URL',
    es: 'URL de actualización no válida',
  },
  [ERROR_KINDS.REFUSED]: {
    en: 'Refused by FreeDNS',
    fr: 'Refusé par FreeDNS',
    de: 'Von FreeDNS abgelehnt',
    es: 'Rechazado por FreeDNS',
  },
  [ERROR_KINDS.SERVER]: {
    en: 'FreeDNS error',
    fr: 'Erreur de FreeDNS',
    de: 'FreeDNS-Fehler',
    es: 'Error de FreeDNS',
  },
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'FreeDNS unreachable',
    fr: 'FreeDNS injoignable',
    de: 'FreeDNS nicht erreichbar',
    es: 'FreeDNS inaccesible',
  },
};

// The connection status of the Configuration screen, and the failures of the
// actions (src/app.js).
export const STATUS_TEXT = {
  noToken: {
    en: 'No update token: copy one from the Dynamic DNS page of freedns.afraid.org.',
    fr: 'Aucun jeton de mise à jour : copiez-en un depuis la page Dynamic DNS de freedns.afraid.org.',
    de: 'Kein Update-Token: Kopiere einen von der Seite Dynamic DNS auf freedns.afraid.org.',
    es: 'Ningún token de actualización: copie uno desde la página Dynamic DNS de freedns.afraid.org.',
  },
  malformed: {
    en: 'An entry is neither a token nor a FreeDNS update URL: check the configuration.',
    fr: "Une entrée n'est ni un jeton ni une adresse de mise à jour FreeDNS : vérifiez la configuration.",
    de: 'Ein Eintrag ist weder ein Token noch eine FreeDNS-Update-URL: Prüfe die Konfiguration.',
    es: 'Una entrada no es ni un token ni una URL de actualización de FreeDNS: revise la configuración.',
  },
  token: {
    en: 'FreeDNS refuses a token: copy it again from the Dynamic DNS page.',
    fr: 'FreeDNS refuse un jeton : recopiez-le depuis la page Dynamic DNS.',
    de: 'FreeDNS lehnt einen Token ab: Kopiere ihn erneut von der Seite Dynamic DNS.',
    es: 'FreeDNS rechaza un token: cópielo de nuevo desde la página Dynamic DNS.',
  },
  failing: {
    en: 'A FreeDNS update failed: it will be retried, see the logs.',
    fr: 'Une mise à jour FreeDNS a échoué : elle sera retentée, voir les logs.',
    de: 'Ein FreeDNS-Update ist fehlgeschlagen: Es wird wiederholt, sieh in den Protokollen nach.',
    es: 'Una actualización de FreeDNS ha fallado: se reintentará, consulte los registros.',
  },
  noAddress: {
    en: 'The public address cannot be read: check the internet connection of Gladys.',
    fr: "L'adresse publique ne peut pas être lue : vérifiez la connexion internet de Gladys.",
    de: 'Die öffentliche Adresse kann nicht gelesen werden: Prüfe die Internetverbindung von Gladys.',
    es: 'No se puede leer la dirección pública: compruebe la conexión a internet de Gladys.',
  },
  noIpv6: {
    en: 'The public IPv6 address cannot be read: the Gladys container may not reach the internet over IPv6.',
    fr: "L'adresse IPv6 publique ne peut pas être lue : le conteneur de Gladys ne sort peut-être pas en IPv6.",
    de: 'Die öffentliche IPv6-Adresse kann nicht gelesen werden: Der Gladys-Container erreicht das Internet vielleicht nicht über IPv6.',
    es: 'No se puede leer la dirección IPv6 pública: puede que el contenedor de Gladys no salga a internet por IPv6.',
  },
};

// The "Update now" report (action, widget toast, scene action error).
export const REPORT_TEXT = {
  en: {
    done: (ok, total) => `FreeDNS: ${ok} of ${total} record(s) up to date.`,
    failed: (failed, reason) => `FreeDNS: ${failed} record(s) not updated: ${reason}.`,
    busy: 'FreeDNS: an update was just sent, try again in a minute.',
  },
  fr: {
    done: (ok, total) => `FreeDNS : ${ok} enregistrement(s) sur ${total} à jour.`,
    failed: (failed, reason) => `FreeDNS : ${failed} enregistrement(s) non mis à jour : ${reason}.`,
    busy: 'FreeDNS : une mise à jour vient de partir, réessayez dans une minute.',
  },
  de: {
    done: (ok, total) => `FreeDNS: ${ok} von ${total} Eintrag/Einträgen aktuell.`,
    failed: (failed, reason) =>
      `FreeDNS: ${failed} Eintrag/Einträge nicht aktualisiert: ${reason}.`,
    busy: 'FreeDNS: Gerade wurde ein Update gesendet, versuche es in einer Minute erneut.',
  },
  es: {
    done: (ok, total) => `FreeDNS: ${ok} de ${total} registro(s) al día.`,
    failed: (failed, reason) => `FreeDNS: ${failed} registro(s) sin actualizar: ${reason}.`,
    busy: 'FreeDNS: se acaba de enviar una actualización, inténtelo dentro de un minuto.',
  },
};

/** "2026-12-03 14:05", in the time zone of Gladys (TZ). */
export function formatDate(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}
