# Stand

„Lies PROGRESS.md und mach weiter“ genügt nach einer Unterbrechung. Auftrag: `docs/START-PROMPT.md`, Regeln: `docs/WEBSITE-PROTOKOLL.md`, `CLAUDE.md`. Andreas hat angewiesen: Koordinator mit bis zu 5 Subagenten, ohne Zwischenstände durcharbeiten, nie `main`, nie mergen.

## Erledigt
- Paket 0: Umgebung, Branch `website-v2`, Regeln angeglichen, Astro-Gerüst, `scripts/build`, Livesperre
- Paket 1: Startseite, vier Themenseiten, Rechtsseiten, Anfrage und Widerruf mit PHP, JSON-LD, Icons, Vorschaubild
- Fachprüfung: nichts falsch, Korrekturen eingearbeitet, `docs/ABNAHME.md` geschrieben
- Paket 3: Energiekurve mit zwei Wegen

- `scripts/pruefen` (Gate): 12 Prüfungen, erkennt alle 54 absichtlich eingebauten Fehler
- Zwei unabhängige Reviews: Live-Szene (17 Befunde, alle eingearbeitet, `scripts/test-szene.mjs` mit 34 Prüfungen grün) und Serverteil (Befunde siehe unten)

## Läuft gerade
- Paket 2: Blender rendert die Standbilder (`blender/bauen.sh bilder <namen>`), fertig ist, was in `site/src/assets/3d/` liegt: je Ebene `-quer.png` und `-hoch.png`, dazu `og-hintergrund.png`
- Serverteil: Review-Befunde 1–6, 8, 9, 13–16 werden eingearbeitet, Test `scripts/test-formular.mjs`

## Nächster Schritt
1. Serverteil prüfen und committen, Standbilder ansehen und committen, `node scripts/icons.mjs` neu (nimmt `og-hintergrund.png`)
2. `scripts/build`, `scripts/pruefen` ganz, Lighthouse auf ruhigem Rechner, `docs/ABNAHME.md` gegenlesen
3. Gate A, `website-v2` pushen, Pull Request 1 als Draft nach `main`
4. Branch `website-v2-3d` von `website-v2`: die noch uncommitteten Dateien der Live-Szene (`site/src/scene`, `components/Reise.astro`, `scripts/reise.ts`, `styles/reise.css`, `scripts/test-szene.mjs`) committen, in `index.astro` ersetzt `<Reise />` dann `<Hero /><Atom />`
5. Gate B mit `scripts/pruefen` und `scripts/test-szene.mjs`, acht Zustände in A und B bei drei Größen ansehen, Pull Request 2 mit Basis `website-v2`

## Bekannte Probleme
- Bildrate der Szene ist in der VM nicht messbar (keine Grafikkarte)
