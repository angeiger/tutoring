# Einfach Chemie – project rules for coding agents

This repository is the website **einfachchemie.de**, a chemistry tutoring business run by Andreas Geiger. The website is in **German**; code, comments, commit messages and PR descriptions are in **English**.

`docs/WEBSITE-PROTOKOLL.md` is the source of truth for offer, prices, design, texts and budgets. `docs/website-v1-brief.md` still applies for the enquiry form, legal pages and withdrawal function (chapters 4.2–4.4) where the protocol does not say otherwise. Decisions made on the way are in `docs/ENTSCHEIDUNGEN.md`, the current state is in `PROGRESS.md`.

## How deployment works (read first)

- Hosting: netcup Webhosting 1000 NUE (Plesk, Apache, PHP, no Node). HTTPS with HTTP→HTTPS redirect is active.
- Plesk **pulls `main` from GitHub automatically** and copies the repository as-is into `/einfachchemie.de/httpdocs`. There is **no build step on the server**.
- Document root is **`frontend/`**. It is **build output only**: never edit it by hand, always run `scripts/build` and commit the result together with the source change.
- `backend/` sits outside the document root and holds PHP configuration and helpers.
- **`main` is production.** Never push to `main`, never merge, never force-push. Work on a branch, open a pull request, Andreas merges.

## Layout

```
site/       Astro source (src/content = prices, FAQ, editable details; src/scene = 3D; public = .htaccess, PHP, icons)
blender/    Python scripts that compute the orbitals and render the stills → site/src/assets/3d/
frontend/   build output, committed
backend/    PHP configuration, not public
scripts/    build and checks
```

## Commands

- `scripts/build` – build into `frontend/` and check it. `--probe NAME` builds into `.build/NAME`, `--aktuell` fails if `frontend/` is stale, `--live` refuses while a release blocker is open.
- `scripts/pruefen` – the automatic gate (CSP, links, HTML, axe, Lighthouse, forms, no-JS).
- `node scripts/test-szene.mjs` – behaviour of the live scene (pinning, scale, resize, fallbacks). `?stufe=a|b|c` fixes the stage in the browser.
- Preview: `php -S 127.0.0.1:4321 -t frontend`.
- Needs Node ≥ 22.23.4; the scripts find a suitable one in `~/.local/opt/node-v*` themselves.

## Hard rules

- The repository is **public**. Never commit passwords, API keys, private notes, personal data of enquirers or Andreas's home address. The only postal address allowed is the Impressum service address in `site/src/content/angaben.yaml`; it is used in the Impressum and the privacy policy and nowhere else.
- **No external requests, no cookies, no tracking.** Fonts, scripts, styles and images come from our own domain. That is why the site needs no cookie banner.
- Strict Content-Security-Policy without `unsafe-inline`: no `style` attributes, no inline styles or scripts. Setting CSS variables from JavaScript is fine. No Draco, Meshopt or KTX2 (their decoders need WebAssembly).
- Astro generates static HTML; three.js is the only browser library. No GSAP, no Lenis, no scroll hijacking.
- **Text, prices and the enquiry form work without JavaScript and without 3D.** Effects come on top.
- Only original texts and graphics, no downloaded 3D assets. Bundled fonts need their OFL file in the repo.
- Do not invent facts about Andreas, no reviews, no success rates, no guarantees. Only live teaching: never offer or hint at recordings or self-study content. No details from his theses or PhD.
- Students of Chemie, Biochemie and Lehramt Chemie are neither addressed nor mentioned.
- Prices live only in `site/src/content/kurse.yaml`. The claim „ab 20 € pro Stunde“ never appears without „pro Person, in Gruppen ab 3 Personen“.
- `TODO(Andreas)` must never be visible on the site. Open points belong in `docs/ENTSCHEIDUNGEN.md` with a working default.
- Chemistry must be correct; Andreas checks it. No electrons on circular orbits, no alternating double bonds in benzene drawings of the scene.

## Conventions

- Mobile first. Check 360×740, 768×1024 and 1440×900.
- WCAG 2.2 AA: semantic HTML, one `h1` per page, labelled fields, visible focus, skip link, targets ≥ 44 px, `prefers-reduced-motion` respected.
- One fixed colour scheme: dark in the scene, paper for reading. Use the variables in `site/src/styles/basis.css`.
- German copy: **du**, short sentences, concrete, no marketing hype, correct typography („…“, –, non-breaking spaces before units).
- Chemical formulas via `<Formel>`, arrows via `<Pfeil>`; the fonts have no ⇌, σ or superscript signs.
- Small, logical commits.

## Contact and identity facts

- Business name: **Einfach Chemie** (wordplay „Ein Fach: Chemie“ is welcome). E-mail: **kontakt@einfachchemie.de**.
