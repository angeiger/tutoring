# Stand

„Lies PROGRESS.md und mach weiter“ genügt nach einer Unterbrechung. Auftrag: `docs/START-PROMPT.md`, Regeln: `docs/WEBSITE-PROTOKOLL.md`, `CLAUDE.md`. Andreas hat angewiesen: Koordinator mit bis zu 5 Subagenten, ohne Zwischenstände durcharbeiten, nie `main`, nie mergen.

## Erledigt
- Paket 0: Umgebung, Branch `website-v2`, Regeln angeglichen, Astro-Gerüst, `scripts/build`, Livesperre
- Paket 1: Startseite, vier Themenseiten, Rechtsseiten, Anfrage und Widerruf mit PHP, JSON-LD, Icons, Vorschaubild
- Fachprüfung: nichts falsch, Korrekturen eingearbeitet, `docs/ABNAHME.md` geschrieben
- Paket 3: Energiekurve mit zwei Wegen

## Läuft gerade
- Paket 2: Blender rendert die sieben Standbilder je quer und hochkant (`blender/`, `site/src/assets/3d/`)
- `scripts/pruefen` (Gate) wird fertiggestellt

## Nächster Schritt
1. Standbilder übernehmen, `scripts/build`, `scripts/pruefen` ganz, Lighthouse auf ruhigem Rechner
2. Gate A, Pull Request 1 als Draft von `website-v2`
3. Branch `website-v2-3d`: Live-Szene (`site/src/scene`, `components/Reise.astro`, `scripts/reise.ts`, `styles/reise.css`), in `index.astro` ersetzt `<Reise />` dann `<Hero /><Atom />`
4. Unabhängiges Review, Gate B, Pull Request 2 mit Basis `website-v2`

## Bekannte Probleme
- Bildrate der Szene ist in der VM nicht messbar (keine Grafikkarte)
