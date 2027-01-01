# Entscheidungen

Was beim Bauen entschieden wurde, mit je einer Begründung. Oben steht, was Andreas noch klären muss.

## Offen, mit Standard gebaut

| Punkt | Standard auf der Seite | Ändern in | Blockiert Livegang |
|---|---|---|---|
| Rechtstexte geprüft | Entwürfe nach altem Brief und Protokoll | `site/src/pages/*.astro` der Rechtsseiten, Freigabe in `angaben.yaml` | **ja** |
| Zahlung, Absage, Mindestgröße | wie Protokoll Kapitel 2 | `angaben.yaml`, `kurse.yaml` | **ja** |
| kMeet getestet | kMeet steht in der Datenschutzerklärung | `angaben.yaml` | **ja** |
| Umkreis und Fahrtkosten Hausbesuch | „im Raum Frankfurt, Fahrtkosten nach Absprache“ | `angaben.yaml` → `hausbesuch` | nein |
| Genaue Tage des Osterkurses | nur der Zeitraum der Osterferien | `kurse.yaml` → `osterkurs.termin` | nein |
| Telefonnummer im Impressum | weggelassen, zweiter Kontaktweg ist das Formular | Impressum | nein |

## Rechtliches, das nur du klären kannst

Ich bin kein Anwalt. Diese Punkte sind beim Schreiben der Entwürfe aufgefallen.

| Punkt | Warum |
|---|---|
| Telefonnummer | Die amtliche Muster-Widerrufsbelehrung und Art. 246a § 1 EGBGB sehen eine vor. Fehlt sie, kann strittig sein, ob die Widerrufsfrist zu laufen beginnt. |
| Wirtschafts-Identifikationsnummer | Gehört ins Impressum, sobald du eine hast. |
| Verträge zur Auftragsverarbeitung | Mit netcup (Hosting, Mail) und Infomaniak (kMeet) abschließen. Den Serverstandort Nürnberg bitte bei netcup nachsehen. |
| Impressumsservice | Prüfen, ob Post an diese Adresse schnell bei dir ankommt, auch Widerrufe per Brief. |
| Deine Bestätigungsmail bei einer Buchung | Sie braucht Widerrufsbelehrung, Muster-Formular und Teilnahmebedingungen. Beginnt der Unterricht vor Ablauf von 14 Tagen, auch den ausdrücklichen Wunsch danach. |
| Absage und voller Kurspreis | Ob die Regel bei Absagen unter 7 Tagen und die Zahlungsfrist bei später Buchung so halten, sollte jemand vom Fach ansehen. |
| Protokolldateien des Servers | In Plesk nachsehen, wie lange sie aufbewahrt werden, und mit der Datenschutzerklärung abgleichen. |

## Vor dem Livegang auf dem Server testen

- Echter Mailversand beider Formulare. In der VM landet die Mail nur in `backend/dev-mail.log`.
- Besucher-IP hinter dem Plesk-Proxy: sechs Anfragen vom Laptop schicken (die sechste wird abgelehnt), danach eine über Mobilfunk. Wird auch die abgelehnt, sieht PHP nur die Adresse des Proxys und alle Besucher teilen sich das Limit.
- Kopfzeilen von `/` und einer Datei unter `/_astro/` ansehen: Liefert nginx sie selbst aus, fehlt die Content-Security-Policy.
- PHP-Version und `open_basedir` in Plesk. Getestet ist mit PHP 8.5, nicht mit 8.1.

## Vorschläge zu Sätzen aus deinem Protokoll

Diese Sätze stehen wortgleich aus dem Protokoll auf der Seite. Die Fachprüfung hält sie für vertretbar, aber missverständlich. Du entscheidest.

| Auf der Seite | Warum | Vorschlag |
|---|---|---|
| „Sie binden nicht, schirmen aber ab: Die Außenelektronen spüren nur rund die Hälfte der Kernladung.“ | Zwei 1s-Elektronen schirmen höchstens 2 von 6 Ladungen ab. Den Rest machen die Außenelektronen untereinander. | „Sie binden nicht, schirmen aber die Kernladung ab. Weil sich auch die Außenelektronen gegenseitig abschirmen, spürt jedes von ihnen nur rund die Hälfte.“ |
| „sechs Elektronen, die allen gehören: Benzol“ | Benzol hat insgesamt 42 Elektronen. | „sechs π-Elektronen, die allen gehören: Benzol“ |
| „Dein Cursor ist jetzt eine Ladung.“ | Nur eine positive Ladung zieht die Wolke an. | „Dein Cursor ist jetzt eine positive Ladung.“ |

Die ersten beiden stehen in `site/src/content/atom.yaml`, der dritte in `site/src/components/Reise.astro`.

## Arbeitsweise

- **Bis zu 5 Subagenten statt zwei.** Ausdrückliche Anweisung von Andreas vom 01.01.2027, geht dem Protokoll vor.
- **Keine Zwischenstände.** Andreas will die fertige Seite sehen, deshalb entfällt das Zeigen von drei Screenshots nach Paket 2.

## Umgebung

- **Blender 5.3.1 vom Hersteller** statt Ubuntu-Paket: Dem Ubuntu-Paket fehlt der Entrauscher für Cycles.
- **Node 24 LTS unter `~/.local/opt`**, systemweites Node bleibt unangetastet: Astro 7.5 verlangt mindestens 22.23.4, installiert war 22.22.1.
- **Keine Grafikkarte nutzbar** (kein Render-Gerät in `/dev/dri`): Die Flüssigkeit der Szene ist in der VM nicht messbar.

## Technik

- **Formular zählt Sendungen pro Anschluss** mit einem Hashwert der IP-Adresse und täglich wechselndem Zufallswert, Werte, die älter als eine Stunde sind, werden beim nächsten Aufruf eines Formulars gelöscht. Grenzen pro Stunde: 5 Anfragen und 10 Widerrufe je Anschluss. Kein Captcha, kein fremder Dienst. Steht so in der Datenschutzerklärung.
- **Bestätigungen zum Widerruf sind begrenzt** auf 3 je Empfänger und 30 insgesamt pro Stunde, damit niemand darüber fremde Postfächer flutet. Der Widerruf selbst kommt auch darüber hinaus bei dir an, die Seite sagt dann, dass keine Bestätigungsmail kam.
- **Unsichtbares Feld `website` gegen Programme:** Es trägt `autocomplete="off"`, mit Passwortmanagern ist es nicht getestet. Füllt einer es trotzdem aus, geht eine echte Anfrage still verloren. Beim Widerruf erscheint stattdessen eine Fehlermeldung.
- **`scripts/build` baut erst nach `.build/neu`** und ersetzt `frontend/` nur nach bestandener Prüfung: Ein Fehler lässt nie eine halbe Seite zurück.
- **Livesperre in `angaben.yaml`:** Nur Andreas setzt dort `erledigt: true`.

## Gestaltung und Chemie

- **π-Wolke mit 65 % der Dichte**, alle anderen Orbitale mit 90 %: Bei 90 % verschmilzt der Ring zu einer geschlossenen Linse, die Mitte wäre nicht mehr zu sehen.
- **Länge der 2p-Keulen:** Die Rechnung ergibt 1,54 Å, das Protokoll nennt 1,52 Å. Das liegt innerhalb der erlaubten 3 %, gezeigt wird der berechnete Wert. Die Keulen sind dicker als im Lehrbuch, weil dort meist schlanker gezeichnet wird.
- **Gelb steht für zwei Dinge:** für das negative Vorzeichen der Orbitale und, etwas dunkler, für die Protonen im Kern. Türkis und Gelb kommen aus dem Protokoll, der Kern ist immer einzeln zu sehen.
- **Helligkeit im 2s-Schnitt:** folgt der Dichte, innen und außen aber getrennt skaliert. In Wirklichkeit ist sie innen viel höher.
- **Protonen in gedämpftem Gelb** (`#D4944C`): unterscheidbar von der hellen Farbe der negativen Orbitalphase.
- **Hero-Bilder stammen aus der Live-Szene**, nicht aus Blender: So blendet das Standbild ohne Sprung in die bewegte Wolke über.
- **Hülle als Kugel mit 1,70 Å** (Van-der-Waals-Radius von Kohlenstoff): etabliertes Maß für die Atomgröße und umschließt alle gezeigten Orbitale.
- **Preisstaffel in Kästchenschreibweise:** 1 Person = ein Elektron, 2 = ein Paar, ab 3 einzeln besetzt nach der Hundschen Regel, bei 8 ist die Schale voll. Passt genau zur Gruppengröße 3–8.
