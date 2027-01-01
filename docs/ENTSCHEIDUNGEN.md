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

- **`scripts/build` baut erst nach `.build/neu`** und ersetzt `frontend/` nur nach bestandener Prüfung: Ein Fehler lässt nie eine halbe Seite zurück.
- **Livesperre in `angaben.yaml`:** Nur Andreas setzt dort `erledigt: true`.

## Gestaltung und Chemie

- **Hülle als Kugel mit 1,70 Å** (Van-der-Waals-Radius von Kohlenstoff): etabliertes Maß für die Atomgröße und umschließt alle gezeigten Orbitale.
- **Preisstaffel in Kästchenschreibweise:** 1 Person = ein Elektron, 2 = ein Paar, ab 3 einzeln besetzt nach der Hundschen Regel, bei 8 ist die Schale voll. Passt genau zur Gruppengröße 3–8.
