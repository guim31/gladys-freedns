# FreeDNS

Diese Integration hält deine **FreeDNS**-Namen ([freedns.afraid.org](https://freedns.afraid.org))
auf der öffentlichen Adresse deines Zuhauses. Unterstützt wird nur FreeDNS: Für
No-IP, OVHcloud DynHost, DuckDNS oder Cloudflare nutze deren eigene
Integrationen aus dem Store.

> Ohne die Hardware entwickelt: Rückmeldungen willkommen. Die Integration wurde ohne
> FreeDNS-Konto entwickelt: Die Fehlerantworten stammen vom echten Dienst, die
> Erfolgsantworten aus öffentlichen Quellen (ddclient, Home Assistant). Sag uns
> auf [GitHub](https://github.com/guim31/gladys-freedns/issues), wie sie bei
> dir funktioniert.

## Was du bekommst

- Ein Gerät pro FreeDNS-Eintrag, mit der letzten von FreeDNS akzeptierten
  Adresse, dem letzten Ergebnis (aktuell, aktualisiert oder der Fehler) und dem
  Datum der letzten Aktualisierung.
- Ein Gerät **Öffentliche Adresse (FreeDNS)** mit der öffentlichen IPv4
  und/oder IPv6 deines Zuhauses.
- Eine Schaltfläche **Jetzt aktualisieren**, drei Szenen-Auslöser, eine
  Szenenaktion und ein Dashboard-Widget.

## Bevor du beginnst

1. Melde dich auf [freedns.afraid.org](https://freedns.afraid.org) an und
   öffne **Dynamic DNS**.
2. Kopiere für jeden Eintrag (A für IPv4, AAAA für IPv6) seine Update-URL: den
   Link der Version 2 (`https://sync.afraid.org/u/…/`, das „randomized update
   token“) oder die „Direct URL“ der Version 1
   (`https://freedns.afraid.org/dynamic/update.php?…`).

Der Token ist geheim: Wer ihn hat, kann deinen Namen umleiten.

## Konfiguration

- **Update-Tokens (IPv4, A-Einträge)**: ein Eintrag pro DNS-Eintrag, durch
  Kommas getrennt. Ein Eintrag ist die ganze Update-URL oder nur der Token der
  Version 2. Schreib den Namen davor, um das Gerät und seinen Verlauf zu
  behalten, wenn du den Token neu erzeugst:
  `home.mooo.com=https://sync.afraid.org/u/…/`. Ohne Namen hängt das Gerät am
  Token.
- **Update-Tokens (IPv6, AAAA-Einträge)**: dasselbe für die AAAA-Einträge.
- **Prüfung der öffentlichen Adresse**: wie oft die öffentliche Adresse
  gelesen wird, standardmäßig alle 5 Minuten.
- **Sprache der Texte der Integration**: Sprache der Funktionsnamen (beim
  Hinzufügen eines Geräts festgelegt) und der Ergebnisse.

Speichere und füge die Geräte dann im Tab **Entdecken** hinzu.

## Geräte

| Gerät                         | Funktionen                                                               |
| ----------------------------- | ------------------------------------------------------------------------ |
| `<Name> (FreeDNS)`            | Zuletzt gesendete Adresse, Letztes Ergebnis, Letzte Aktualisierung       |
| Öffentliche Adresse (FreeDNS) | Öffentliche IPv4 und/oder Öffentliche IPv6 (je nach verfolgten Familien) |

Die Texte werden alle 12 Stunden erneut veröffentlicht, auch unverändert,
damit Gladys sie nie als veraltet anzeigt.

## Aktionen

**Jetzt aktualisieren** (Tab Konfiguration): liest die öffentliche Adresse und
sendet jeden Eintrag an FreeDNS, auch unverändert. Das Ergebnis erscheint in
Grün, oder in Rot mit dem Grund. Höchstens einmal pro Minute.

## Szenen

- **FreeDNS: öffentliche Adresse geändert** (Auslöser): Die öffentliche Adresse
  deines Zuhauses hat sich geändert. Variablen: Adresstyp (`ipv4`, `ipv6`),
  neue und vorherige Adresse.
- **FreeDNS: Eintrag aktualisiert** (Auslöser): FreeDNS hat einen Eintrag auf
  eine neue Adresse gesetzt. Optional kannst du den Eintrag wählen.
- **FreeDNS: Aktualisierung fehlgeschlagen** (Auslöser): Ein Eintrag konnte
  nicht aktualisiert werden, einmal pro Fehler (nicht bei jedem Versuch).
  Filter nach Grund: Token abgelehnt, ungültige Update-URL, von FreeDNS
  abgelehnt, FreeDNS-Fehler, FreeDNS nicht erreichbar.
- **FreeDNS: jetzt aktualisieren** (Aktion): sendet jeden Eintrag; gibt die
  Zahl der aktuellen und fehlerhaften Einträge sowie die öffentlichen Adressen
  zurück. Die Aktion schlägt fehl, wenn kein Eintrag aktualisiert werden konnte.

## Dashboard

Das Widget **FreeDNS** zeigt die öffentliche Adresse, eine Zeile pro Eintrag
(seine Adresse, wenn FreeDNS aktuell ist, sonst den Fehler) und die Uhrzeit der
letzten Prüfung. Seine Schaltfläche **Jetzt aktualisieren** erzwingt eine
Aktualisierung. Zwei Einstellungen blenden die öffentliche Adresse und die
Schaltfläche aus.

## Wie oft FreeDNS aufgerufen wird

afraid.org bittet um keine unnötigen Anfragen. Die öffentliche Adresse wird bei
drei IP-Echo-Diensten gelesen (ipify, icanhazip, ident.me): eine Anfrage pro
Prüfung, und eine neue Adresse muss von zweien gesehen werden. FreeDNS selbst
wird nur aufgerufen, wenn sich ein Eintrag ändern muss, für einen neuen Token
oder über **Jetzt aktualisieren**. Eine fehlgeschlagene Aktualisierung wird
nach 2, 4, 8 … Minuten wiederholt (höchstens jede Stunde); ein abgelehnter
Token wartet, bis sich die Adresse oder die Konfiguration ändert. Was FreeDNS
akzeptiert hat, wird gespeichert: Ein Neustart sendet nichts.

## Grenzen

- IPv6 braucht einen Gladys-Container, der das Internet über IPv6 erreicht, was
  das Standard-Docker-Netz nicht tut: Der Status der Integration sagt es dir.
- Hinter einem Provider-NAT (CGNAT) ist die aus dem Internet gesehene Adresse
  nicht die deines Routers: Kein DNS-Name kann dein Zuhause so erreichen.
- Eine auf afraid.org von Hand geänderte Adresse wird erst bemerkt, wenn sich
  die öffentliche Adresse ändert oder du **Jetzt aktualisieren** drückst.

## Fehlerbehebung

- „Token abgelehnt“: Kopiere die Update-URL erneut von der Seite Dynamic DNS;
  ein gelöschter und neu angelegter Eintrag bekommt einen neuen Token.
- „Die öffentliche Adresse kann nicht gelesen werden“: Gladys hat keinen
  Internetzugang, oder die drei Dienste sind blockiert.
- Setze `LOG_LEVEL=debug`, um jede Prüfung in den Protokollen zu sehen. Tokens
  erscheinen nie in den Protokollen.

## Danksagung und Rückmeldungen

Nicht mit afraid.org verbunden. Melde ein Problem oder eine Idee auf
[GitHub](https://github.com/guim31/gladys-freedns/issues).
