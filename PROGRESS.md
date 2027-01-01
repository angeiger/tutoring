# Stand

„Lies PROGRESS.md und mach weiter“ genügt nach einer Unterbrechung. Auftrag: `docs/START-PROMPT.md`, Regeln: `docs/WEBSITE-PROTOKOLL.md`, `CLAUDE.md`. Andreas hat angewiesen: Koordinator mit bis zu 5 Subagenten, ohne Zwischenstände durcharbeiten, nie `main`, nie mergen.

## Erledigt
- Paket 0: Umgebung, Branch `website-v2`, Regeln angeglichen, Astro-Gerüst, `scripts/build`, Livesperre
- Paket 1: Startseite, vier Themenseiten, Rechtsseiten, Anfrage und Widerruf mit PHP, JSON-LD, Icons, Vorschaubild
- Paket 2: Orbitale berechnet und geprüft, `atom.glb`, sieben Standbilder quer und hoch
- Paket 3: Energiekurve mit zwei Wegen, Feinschliff
- Fachprüfung und zwei unabhängige Reviews (Serverteil, Live-Szene), alle Befunde eingearbeitet oder in `docs/ENTSCHEIDUNGEN.md`
- **Gate A bestanden** (1.1.2027): `scripts/pruefen` ohne Fehler, Lighthouse mobil 100/100/100/100 auf den fünf Inhaltsseiten, `scripts/test-formular.mjs` 725 Prüfungen. Pull Request 1 (Draft) von `website-v2` nach `main`

- Pakete 4 und 5: Live-Szene mit Stufen A, B und C auf Branch `website-v2-3d`
- **Gate B bestanden** (1.1.2027): `scripts/pruefen` ohne Fehler, `scripts/test-szene.mjs` 34 Prüfungen, acht Zustände in Stufe A und B bei 360, 768 und 1440 px angesehen. Pull Request 2 (Draft) von `website-v2-3d` nach `website-v2`

## Nächster Schritt
Andreas testet beide Pull Requests mit `docs/ABNAHME.md` und klärt die offenen Punkte in `docs/ENTSCHEIDUNGEN.md`. Danach Rückmeldungen einarbeiten.

Zum Livegang: erst Pull Request 2 in `website-v2` mergen, dann Pull Request 1 in `main`. Vorher müssen die drei Freigaben in `site/src/content/angaben.yaml` gesetzt und `scripts/build --live` gelaufen sein. Das Mergen macht Andreas.

## Bekannte Probleme
- Bildrate der Szene ist in der VM nicht messbar (keine Grafikkarte). Lighthouse misst deshalb die Startseite mit Standbildern, nicht mit laufender Szene
- Nicht hier prüfbar: echter Mailversand, PHP-Version und `open_basedir` bei netcup, Safari, Firefox, echte Geräte
