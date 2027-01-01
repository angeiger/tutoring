# Stand

„Lies PROGRESS.md und mach weiter“ genügt nach einer Unterbrechung. Auftrag: `docs/START-PROMPT.md`, Regeln: `docs/WEBSITE-PROTOKOLL.md`, `CLAUDE.md`. Andreas hat angewiesen: Koordinator mit bis zu 5 Subagenten, ohne Zwischenstände durcharbeiten, nie `main`, nie mergen.

## Erledigt
- Paket 0: Umgebung, Branch `website-v2`, Regeln angeglichen, Astro-Gerüst, `scripts/build`, Livesperre
- Paket 1: Startseite, vier Themenseiten, Rechtsseiten, Anfrage und Widerruf mit PHP, JSON-LD, Icons, Vorschaubild
- Paket 2: Orbitale berechnet und geprüft, `atom.glb`, sieben Standbilder quer und hoch
- Paket 3: Energiekurve mit zwei Wegen, Feinschliff
- Fachprüfung und zwei unabhängige Reviews (Serverteil, Live-Szene), alle Befunde eingearbeitet oder in `docs/ENTSCHEIDUNGEN.md`
- **Gate A bestanden** (1.1.2027): `scripts/pruefen` ohne Fehler, Lighthouse mobil 100/100/100/100 auf den fünf Inhaltsseiten, `scripts/test-formular.mjs` 725 Prüfungen. Pull Request 1 (Draft) von `website-v2` nach `main`

## Nächster Schritt
1. Branch `website-v2-3d` von `website-v2`: Dateien der Live-Szene (`site/src/scene`, `components/Reise.astro`, `scripts/reise.ts`, `styles/reise.css`, `scripts/test-szene.mjs`) committen, in `index.astro` ersetzt `<Reise />` dann `<Hero /><Atom />`
2. Gate B mit `scripts/pruefen` und `scripts/test-szene.mjs`, acht Zustände in A und B bei drei Größen ansehen
3. Pull Request 2 mit Basis `website-v2`, dann Abschlussmeldung an Andreas

## Bekannte Probleme
- Bildrate der Szene ist in der VM nicht messbar (keine Grafikkarte)
- Nicht hier prüfbar: echter Mailversand, PHP-Version und `open_basedir` bei netcup, Safari, Firefox, echte Geräte
