# Coding-Protokoll: einfachchemie.de

Stand 01.01.2027. Auftrag für Claude Code in der Coding-VM, Repo `angeiger/tutoring`, Arbeitsordner `~/projekte/einfachchemie`.

**Vorrang:** Dieses Protokoll geht vor `CLAUDE.md` und `docs/website-v1-brief.md`, wo es ihnen widerspricht. Die Widersprüche stehen in Kapitel 3. Alles andere dort gilt weiter.

**Das Repo ist öffentlich.** Auch dieses Protokoll, Commits, `PROGRESS.md` und Screenshots sind für jeden lesbar. Keine Passwörter, keine Privatadresse, keine privaten Notizen.

## 1. Ziel

Die Website ist oft der erste Eindruck von Andreas Geiger und seiner Arbeit. Sie soll in dieser Reihenfolge:

1. **beeindrucken:** Beim Scrollen zerlegt sich ein Kohlenstoffatom in seine Ebenen, jede wird kurz erklärt, am Ende wird daraus ein Benzolring und das Logo.
2. **Vertrauen schaffen:** Hier erklärt ein Chemiker, der sein Fach kann und verständlich spricht.
3. **zur Anfrage führen:** kostenlose Probestunde, für sich selbst oder für das eigene Kind.
4. **gefunden werden:** über Google, vor allem bei Chemie-Nachhilfe in Frankfurt, Chemie-Abitur in Hessen und Chemie als Nebenfach im Studium.

Zwei Lesergruppen: **Lernende** (Oberstufe, Studium) und **Eltern**. Eltern wollen schnell wissen: Wer ist das, was kostet es, wie läuft es ab?

**Zielkonflikt und Regel dazu:** Viel 3D macht Seiten langsam, und die meisten Besucher kommen mit dem Handy, oft über einen QR-Code. Deshalb gilt durchgehend: **Text, Preise und Anfrage funktionieren ohne 3D und ohne JavaScript. Die Effekte kommen obendrauf.** Wo beides kollidiert, gewinnt Lesbarkeit und Tempo.

Nicht bauen: Konten, Online-Zahlung, Kalenderbuchung, Newsletter, Blog, englische Fassung, Chat, Cookie-Banner, Ton, Ladebildschirm, eigener Mauszeiger, künstlich verändertes Scrollverhalten.

## 2. Angebot (gültig, ersetzt Kapitel 1 des alten Briefs, wo es abweicht)

**Zielgruppen, genau diese vier:**

| Gruppe | Angebot |
|---|---|
| Oberstufe und Chemie-Abitur (Grund- und Leistungskurs, Hessen) | Abitur-Osterkurs, Wochengruppe, Einzelstunden |
| Pharmazie | Wochengruppe, Klausur-Crashkurs, Einzelstunden |
| Medizin (Vorklinik) | Klausur-Crashkurs, Einzelstunden |
| Biologie | Klausur-Crashkurs Organische Chemie, Einzelstunden |

Studierende der Chemie, der Biochemie und des Lehramts Chemie werden nicht angesprochen und nicht erwähnt. Mittelstufe ebenfalls nicht.

**Formate. Gruppen stehen im Vordergrund, Einzelstunden sind der Zusatz:**

| Format | Gruppe | Preis pro Person |
|---|---|---|
| Kostenlose Probestunde, 90 Min., online | offen | 0 € |
| Einzelstunde, 60 Min. | 1 | 30 € |
| Zu zweit, 60 Min. | 2 | 25 € |
| Kleingruppe, 60 Min. | 3–8 | 20 € |
| Wochengruppe, 90 Min. (Kleingruppenpreis) | 3–8 | 30 € pro Termin |
| Klausur-Crashkurs, 2 Tage × 5 Std. | 6–10 | 100 € |
| Abitur-Osterkurs, 4 Tage × 3 Std. | 4–8 | 160 € |

**Darstellung als Staffel:** „Je mehr ihr seid, desto günstiger für jeden.“ Die Stufen 30 → 25 → 20 € als Blickfang, Crashkurs und Osterkurs daneben als Festpreise. Werbezeile: **„Professionelle Chemie-Nachhilfe ab 20 € pro Stunde“**, immer direkt darunter und gut lesbar: „pro Person, in Gruppen ab 3 Personen“. Nie ohne diesen Zusatz, auch nicht in Google-Titeln, Beschreibungen oder Vorschaubildern. Keine durchgestrichenen Preise und kein „statt 30 €“.

Preise werden in den ersten Monaten angepasst. Sie stehen deshalb nur in `kurse.yaml` und fließen von dort in Seiten, Werbezeile und JSON-LD.

Einmal bei den Preisen: „Kleinunternehmer gemäß § 19 UStG, daher keine Umsatzsteuer.“

**Orte:** online (per Link, ohne Konto) · in Frankfurt (Gruppen ab etwa 6 Personen) · Hausbesuche bei Einzelstunden (Umkreis und Fahrtkosten `TODO(Andreas)`).

**Bezahlen:** Überweisung auf Rechnung (Standard), PayPal oder bar bei Präsenzstunden. Einzel- und Gruppenstunden nach dem Termin, zahlbar innerhalb von 7 Tagen. Crashkurs und Osterkurs vorab, bis 7 Tage vor Beginn. Auf der Seite genügt: „Bezahlen kannst du per Überweisung, PayPal oder bar.“ Kein PayPal-Knopf, keine Einbindung, kein PayPal-Link; die Zahlungsdaten kommen mit der Bestätigung.

**Absagen:** einzelne Stunden kostenlos bis 24 Stunden vorher. Crashkurs und Osterkurs kostenlos bis 7 Tage vor Beginn, danach voller Preis, außer der Platz wird neu besetzt oder eine Ersatzperson kommt; der Nachweis eines geringeren Schadens bleibt möglich. Das gesetzliche Widerrufsrecht bleibt davon unberührt. **Mindestgröße:** Kleingruppe 3, Osterkurs 4, Crashkurs 6 Personen; kommt ein Kurs nicht zustande, volles Geld zurück.

**Online-Unterricht:** Videokonferenz über kMeet (Infomaniak, Server in der Schweiz), Beitritt per Link ohne Konto, gezeichnet wird live auf dem Grafiktablett. Auf der Seite ohne Produktnamen: „per Link im Browser, ohne Anmeldung. Ich zeichne live auf dem Grafiktablett.“

**Termine:** Der Chemie-Termin im hessischen Landesabitur ist Mittwoch, 21.04.2027 (Grund- und Leistungskurs). Die Osterferien gehen vom 22.03. bis 02.04.2027. Der Osterkurs liegt in diesen Ferien, genaue Tage `TODO(Andreas)`. Alle übrigen Termine: „Termine folgen – jetzt unverbindlich anfragen“.

**Über Andreas, nur diese Fakten:** Andreas Geiger, Chemiker. M.Sc. Biomedizinische Chemie (Universität Mainz, Note 1,1), B.Sc. Chemie (Goethe-Universität Frankfurt, Note 1,4), Abitur in Hessen mit Leistungskurs Chemie (ohne Note). Masterarbeit in der Antibiotikaforschung, Praktika zu Wirkstoffdesign mit KI und medizinischer Chemie, Bachelorarbeit zu lichtspaltbaren Schutzgruppen. Promoviert seit Dezember 2026 an der Goethe-Universität Frankfurt. **Keine Details, Strukturen oder Ergebnisse aus seinen Arbeiten oder der Promotion**, sie sind teils unveröffentlicht. Kein Uni-Logo, kein Eindruck, die Universität stehe hinter dem Angebot.

**Das hessische Abitur ist ein Verkaufsargument:** Auf der Startseite im Abschnitt „Über mich“ und prominent auf der Abiturseite: „Ich habe selbst in Hessen Abitur gemacht, mit Chemie als Leistungskurs.“

**Warum ich unterrichte** (Text so übernehmen):

> Chemie steckt in jedem Medikament, in jedem Akku und in jeder Mahlzeit. Wer sie versteht, versteht ein Stück mehr von der Welt. Deshalb finde ich: Chemie ist für alle da, nicht nur für die, denen sie leichtfällt.
>
> Mich begeistert dieses Fach seit der Schule, und ich erkläre es gern. Auch in meiner Promotion gehört Lehre dazu. Am meisten Spaß macht mir der Moment, in dem aus „Das verstehe ich nie“ ein „Ach so!“ wird.

**Foto:** `andreas-geiger-portraet.jpg` nach `site/src/assets/` legen. Im Abschnitt „Über mich“ und klein neben dem Anfrageformular. Rechteckig, ohne Maske, Filter oder Farbüberlagerung, Gesicht und Körper nie bearbeiten. Höchstens 400 px breit anzeigen, mehr gibt die Auflösung nicht her; austauschbar halten, ein besseres Bild folgt vielleicht. Alternativtext: „Andreas Geiger, Chemiker und Nachhilfelehrer“.

**Nie erfinden:** weitere Noten, Erfahrungsjahre, Schülerzahlen, Bewertungen, Erfolgsquoten, Zitate. Keine Garantien („bessere Note garantiert“). Es gibt noch keine Referenzen, also keinen Bereich dafür und keinen Platzhalter.

**Nur Live-Unterricht.** Keine Aufzeichnungen, keine Lernvideos, keinen Selbstlernbereich anbieten oder andeuten. Das könnte eine staatliche Zulassung nach dem Fernunterrichtsschutzgesetz nötig machen.

## 3. Was sich gegenüber den alten Regeln ändert

| Alte Regel (`CLAUDE.md`, Brief) | Neu |
|---|---|
| kein Framework, kein Bundler, kein npm | Astro als Generator für statisches HTML, three.js als einzige Bibliothek im Browser |
| eine CSS-Datei, handgeschriebenes HTML in `frontend/` | Quellcode in `site/`, **`frontend/` ist nur noch Build-Ergebnis** und wird nie von Hand geändert |
| „nur kleine Bewegung“, „nicht auffällig“ | große Scrollszene und Effekte nach Kapitel 5 |
| Hell- und Dunkelmodus | **ein** festes Farbschema: dunkel in der Szene, hell beim Lesen |
| One-Pager | Startseite plus vier Themenseiten (Kapitel 7) |
| Zielgruppen, Preise, Zahlung, Absage, Videodienst, Angaben zur Person | nach Kapitel 2 |

**Unverändert gültig:** `main` ist live und wird nur von Andreas gemergt · keine externen Anfragen, keine Cookies, kein Tracking · strenge Content-Security-Policy (CSP) · Anfrageformular, Rechtstexte und Widerruf nach Kapitel 4.2–4.4 des alten Briefs · Website deutsch, per Du, Code und Commits englisch.

Passe `CLAUDE.md` in Paket 0 entsprechend an, damit es nur noch eine Wahrheit gibt.

## 4. Technik

```
site/                 Astro-Quellcode
  src/content/        Texte, Kurse, Preise als Daten (kurse.yaml, faq.yaml)
  src/scene/          3D: scene.ts, choreografie.ts, wolke.ts, qualitaet.ts
  src/pages/ components/ styles/
  public/             .htaccess, robots.txt, anfrage.php, widerruf.php, Icons
blender/              Python-Skripte und .blend, Ergebnis nach site/src/assets/3d/
frontend/             Build-Ergebnis, wird mit eingecheckt (Document Root)
backend/              PHP-Konfiguration, nicht öffentlich
```

- **Warum `frontend/` eingecheckt wird:** Plesk kopiert `main` unverändert auf den Server, dort läuft kein Build. Der Tarif kann PHP, aber kein Node.
- `scripts/build` baut und prüft; ein Commit, in dem `frontend/` nicht zum Quellcode passt, ist ein Fehler.
- **Versionen** (geprüft am 01.01.2027): Astro 7.5, three 0.188, Node ab 22.23. Exakt festschreiben, Lockfile einchecken.
- **Astro-Einstellungen**, damit die CSP ohne `unsafe-inline` hält (so getestet): `outDir: '../frontend'`, `build.inlineStylesheets: 'never'`, `build.format: 'directory'`, `trailingSlash: 'always'`, `vite.build.assetsInlineLimit: 0`, `@astrojs/sitemap`.
- **CSP** wie im alten Brief. Deshalb gilt: keine `style`-Attribute im HTML (Werte per CSS-Variable aus JavaScript setzen ist erlaubt), kein Draco, kein Meshopt, kein KTX2, denn deren Decoder brauchen WebAssembly. Modelle werden nur quantisiert (`gltf-transform quantize`, kein Decoder nötig) und per Apache komprimiert. Keine Texturen im Modell, Schattierung steckt in Vertexfarben.
- **Kein GSAP, kein Lenis.** Festhalten der Szene per `position: sticky`, Fortschritt aus der Scrollposition, Werte aus einer Tabelle in `choreografie.ts`. Einblendungen per CSS (`animation-timeline: view()`) mit `IntersectionObserver` als Ersatz. Das spart rund 45 KB und hält das Scrollen nativ.
- `.htaccess`: zusätzlich `www` → ohne `www` (301), MIME-Typ und Kompression für `.glb`, `/_astro/` ein Jahr unveränderlich cachen, HTML nicht.

### Die VM hat vermutlich keine Grafikkarte

In Paket 0 prüfen (`ls /dev/dri`, `blender --version`) und danach richten:

- **Blender:** im Hintergrund (`blender -b -P skript.py`), **Cycles auf der CPU** mit Entrauscher. EEVEE braucht Grafikhardware, also nicht einplanen. Standbilder klein testen (400 px, 16 Samples), nur die Endfassung voll rendern. Höchstens ein Render gleichzeitig.
- **Browser:** Chromium rendert 3D dort in Software. Damit prüfst du, ob die Szene **richtig aussieht**, nicht ob sie flüssig läuft. Melde nie eine gemessene Bildrate aus der VM als Ergebnis. Die Flüssigkeit prüft Andreas an echten Geräten, du hältst die Budgets in Kapitel 8 ein.

## 5. Gestaltung

### 5.1 Leitidee

**„Wir nehmen Chemie auseinander, bis sie einfach ist.“** Zerlegen, verstehen, zusammensetzen. Jeder Effekt muss etwas aus der Chemie zeigen. Was nur schmückt, fliegt raus.

Es gibt genau **drei große Momente**, dazwischen ist die Seite ruhig:

1. **Elektronenwolke** im Hero, sie reagiert auf den Cursor.
2. **Das zerlegte Atom** beim Scrollen.
3. **Die Energiekurve**, die sich beim Scrollen zeichnet („Nachhilfe ist ein Katalysator“).

### 5.2 Farben und Schrift

| Rolle | Wert | Kontrast |
|---|---|---|
| Dunkel (Szene) / Text darauf | `#0B1716` / `#F7F5F0`, zweitrangig `#A9BDB9` | 16,8 / 9,3 |
| Papier (Lesen) / Text darauf | `#F7F5F0` / `#1C2B2A`, zweitrangig `#4A5B59` | 13,5 / 6,6 |
| Petrol, Hauptakzent auf Papier | `#0F766E` | 5,0 |
| Orbitalphase + auf Dunkel | `#2DD4BF` | 9,8 |
| Orbitalphase −, Natriumgelb | `#FFB454`; als Text auf Papier `#9A5200` | 10,4 / 5,4 |

- Petrol und Natriumgelb sind die zwei **Vorzeichen der Wellenfunktion**. Diese Bedeutung bleibt in der ganzen Szene gleich. Der Hauptknopf ist auf Dunkel gelb mit dunkler Schrift, auf Papier petrol mit heller Schrift.
- Der Übergang von Dunkel zu Papier passiert **einmal**, nach der Szene. Kein ständiges Wechseln.
- **Überschriften:** Bricolage Grotesque. **Fließtext:** Atkinson Hyperlegible Next. Beide unter SIL Open Font License, Dateien selbst ausliefern, Lizenztexte beilegen, nur die lateinische Teilmenge laden, höchstens zwei Schriftdateien vorab.
- **Chemische Zeichen:** Beiden Schriften fehlen ⇌, σ und hochgestelltes +/−, Atkinson auch → und tiefgestellte Ziffern. Also `<sub>`/`<sup>` statt Unicode-Ziffern, Reaktionspfeile als eigene kleine SVG mit Textalternative.
- Fließtext ab 17 px, höchstens 68 Zeichen pro Zeile, Zahlen in Preisen gleich breit.

**Vermeiden, weil es beliebig aussieht:** Verlaufstext, Milchglaskarten überall, Reagenzglas-Icons, Neonviolett, Kartenraster mit Icon-Überschrift-Satz, Emojis, schwebende Deko-Moleküle, falsche Strukturformeln.

### 5.3 Moment 1: Elektronenwolke (Hero)

- Rund um den Atomkern schweben Tausende Punkte, zufällig verteilt nach der echten Aufenthaltswahrscheinlichkeit |ψ|². Sie zittern leicht, die Wolke dreht sich sehr langsam.
- **Der Cursor ist eine positive Ladung.** Die Wolke verschiebt sich weich zu ihm hin, genau das ist Polarisierung. Maximal 15 % des Radius, mit Nachschwingen (etwa 0,6 s), nie ruckartig. Ein kleiner Hinweis, der nach der ersten Bewegung verschwindet: „Dein Cursor ist jetzt eine Ladung.“
- **Auf dem Handy** übernimmt der Finger diese Rolle, ohne das Scrollen zu blockieren, sonst eine langsame Eigenbewegung. Keine Abfrage von Lagesensoren.
- Umsetzung: ein `Points`-Objekt, Verschiebung im Vertex-Shader über eine einzige Uniform. Keine Berechnung pro Punkt in JavaScript.
- Dahinter ein sehr dunkler, langsam wandernder Farbschimmer in Petrol, als CSS-Verlauf. Kein Text liegt ohne Abdunklung auf der Wolke.

### 5.4 Moment 2: Das zerlegte Atom

Der Abschnitt ist 700 svh hoch (Handy 560 svh), die Bühne bleibt `sticky` mit 100 svh. Die Wolke aus dem Hero **ist** das Atom, es gibt keinen Schnitt.

| Fortschritt | Bild | Text (Überschrift · Erklärung · kommt vor in) |
|---|---|---|
| 0,00–0,10 | Atom ganz, Kamera fährt heran | **Das ist Kohlenstoff.** · Das wichtigste Atom der organischen Chemie. Wir nehmen es auseinander. |
| 0,10–0,24 | Hülle öffnet sich in zwei Hälften | **Die Hülle** · Wie weit die Elektronen reichen, bestimmt die Größe des Atoms. Daraus liest du Trends im ganzen Periodensystem ab. · *Atomradius, Ionisierungsenergie, Elektronegativität* |
| 0,24–0,38 | drei p-Orbitale gleiten heraus, eins gedimmt | **Die 2p-Orbitale** · Hier sitzen zwei der vier Außenelektronen. Überlappen zwei p-Orbitale seitlich, entsteht eine π-Bindung, der zweite Teil jeder Doppelbindung. · *Alkene, Aromaten, Mechanismen* |
| 0,38–0,52 | 2s-Kugel löst sich, aufgeschnitten | **Das 2s-Orbital** · Mischt man es mit den p-Orbitalen, ergeben sich sp³, sp² und sp. So erklärst du, warum Methan ein Tetraeder ist und Ethen flach. · *Hybridisierung, Molekülgeometrie* |
| 0,52–0,64 | kleine, dichte 1s-Kugel | **Die innere Schale** · Zwei Elektronen dicht am Kern. Sie binden nicht, schirmen aber ab: Die Außenelektronen spüren nur rund die Hälfte der Kernladung. · *Abschirmung, Periodensystem* |
| 0,64–0,76 | Kern, 6 Protonen und 6 Neutronen | **Der Kern** · Sechs Protonen machen Kohlenstoff zu Kohlenstoff. Die Zahl der Neutronen entscheidet über das Isotop. Maßstäblich wäre der Kern hier unsichtbar. · *Isotope, Massenspektrometrie, NMR* |
| 0,76–0,90 | alles fährt zusammen, fünf weitere Atome kommen dazu, Ring schließt sich, π-Wolke ober- und unterhalb leuchtet auf | **Und jetzt zusammen.** · Sechs Kohlenstoffatome, ein Ring, sechs Elektronen, die allen gehören: Benzol. Wer die Teile verstanden hat, versteht das Ganze. |
| 0,90–1,00 | Ring wird flach und zum Logo, Hintergrund wird Papier | **Ein Fach: Chemie.** · Knopf „Kostenlose Probestunde anfragen“ |

**Regie:**

- Die Ebenen fahren auf **einer** Achse auseinander, am Desktop leicht schräg, am Handy senkrecht. Die aktive Ebene ist hell, scharf und vorn, die übrigen bleiben gedimmt sichtbar, damit man immer weiß, wo man ist.
- Am Desktop Text links, Objekt rechts. Am Handy Objekt in den oberen 55 %, Text darunter auf festem Dunkel.
- Jede Ebene steht mindestens die Hälfte ihres Bereichs still, damit man lesen kann. Zurückscrollen läuft exakt rückwärts. Werte werden zwischen Scrollposition und Bild weich nachgeführt (etwa 0,15 s), mehr nicht.
- Eine feine Skala am Rand zeigt die Ebenen und ist anklickbar.
- Am Anfang steht immer sichtbar **„Direkt zu den Kursen“**. Die Kopfzeile mit dem Knopf „Probestunde“ bleibt während der Szene erreichbar.
- Alle Texte stehen als normales HTML mit `h2`/`h3` und `p` in der richtigen Reihenfolge, nie im Canvas. Die Leinwand hat `aria-hidden="true"`.

**Fachlich korrekt (Andreas ist Chemiker und prüft das):**

- Orbitale **berechnen, nicht nach Gefühl modellieren**. Wasserstoffähnliche Funktionen mit effektiver Kernladung für Kohlenstoff: 1s 5,673 · 2s 3,217 · 2p 3,136. Fläche, die 90 % der Dichte umschließt, per Marching Cubes.
- **Kontrollwerte** (nachgerechnet): 90-%-Radius 1s 0,25 Å, 2s 1,50 Å, Knotenfläche des 2s bei 0,33 Å. 2p: |ψ| = 0,0527 a₀^(−3/2), die Keulen reichen entlang der Achse bis 1,52 Å. Abweichung höchstens 3 %, als Test im Blender-Skript.
- 2p: Keulen mit verschiedenem Vorzeichen, Knotenebene frei. Zwei p-Orbitale mit je einem Elektron, das dritte leer und deshalb gedimmt.
- Benzol: regelmäßiges Sechseck, C–C 1,39 Å, C–H 1,09 Å, alle Bindungen gleich lang, π-System als Ring ober- und unterhalb der Ebene, kein Wechsel von Einfach- und Doppelbindungen.
- Keine Elektronen auf Kreisbahnen, nirgends. Unauffällige Fußzeile in der Szene: „Modell. Der Kern ist stark vergrößert dargestellt.“

### 5.5 Moment 3: Die Energiekurve

Abschnitt „Warum Nachhilfe?“ auf Papier. Ein Energiediagramm zeichnet sich beim Scrollen als SVG: erst ein hoher Berg von „Keine Ahnung“ zu „Verstanden“, dann eine zweite, flachere Kurve. Text: **„Nachhilfe ist ein Katalysator.“** „Sie ändert nichts am Stoff. Sie senkt die Aktivierungsenergie.“ Start und Ziel beider Kurven liegen exakt gleich hoch, so wie es sich für einen Katalysator gehört.

### 5.6 Kleine Bewegungen

Kurskarten: beim Überfahren hebt sich die Kante leicht, mehr nicht. Ablauf: vier Schritte, verbunden durch einen Reaktionspfeil, der mitläuft. Formular: nach dem Absenden auf der Dankesseite schließt sich das Sechseck. Dauer 150–400 ms. Überschriften und Preise erscheinen sofort und werden nicht eingeblendet.

### 5.7 Drei Stufen, automatisch gewählt

| Stufe | Wann | Was |
|---|---|---|
| **A** voll | Desktop mit Grafikkarte | 24.000 Punkte, Pixelverhältnis bis 2 |
| **B** leicht | Handy, Tablet, schwächere Laptops | 8.000 Punkte, Pixelverhältnis bis 1,5, einfachere Materialien |
| **C** Standbilder | kein WebGL 2, Software-Rendering (`SwiftShader`, `llvmpipe`), „Bewegung reduzieren“, Datensparmodus, kein JavaScript | sieben in Blender gerenderte Bilder, je eins pro Ebene, ganz normal untereinander, ohne Festhalten |

- Stufe C ist die **Ausgangslage im HTML**, A und B ersetzen sie. So ist die Seite immer vollständig.
- Läuft die Szene in den ersten 90 Bildern langsamer als 30 Bilder pro Sekunde, eine Stufe herunterschalten. Bei Verlust des WebGL-Kontexts auf C.
- Außerhalb des Sichtbereichs und in inaktiven Tabs wird nicht gerendert.
- Für Tests: `?stufe=a|b|c` erzwingt eine Stufe.

## 6. Blender

Alles als Python-Skript, wiederholbar aus dem Repo, keine Handarbeit in der Oberfläche.

1. `orbitale.py`: Funktionen berechnen, Flächen erzeugen, Kontrollwerte testen, glätten, Dreiecke reduzieren.
2. `atom.py`: Hülle als zwei Hälften, 2p (drei Paare), 2s aufgeschnitten, 1s, Kern aus 12 Kugeln, Benzolring mit π-Wolken. Jede Ebene ein eigenes, sauber benanntes Objekt mit Ursprung im Atomzentrum.
3. Umgebungsverdeckung in Vertexfarben backen (Cycles), als `.glb` exportieren, mit `gltf-transform` quantisieren.
4. `bilder.py`: sieben Standbilder für Stufe C, quer und hochkant, dazu Vorschaubild für geteilte Links (1200×630). Ausgabe über Astro als AVIF und WebP in mehreren Breiten.

**Look:** Studioaufnahme eines kostbaren Glasobjekts. Dunkler Raum, großes weiches Licht von links oben, schmales Kantenlicht in Natriumgelb von hinten. Hülle aus dünnem, leicht gewölbtem Glas, Orbitale wie gefärbtes, satiniertes Glas, Kern matt und dicht. In der Live-Szene wird Glas über einen Fresnel-Shader nachgeahmt; `transmission` ist verboten, das ist auf Handys zu teuer. Bilder und Live-Szene müssen klar als dasselbe Objekt erkennbar sein.

Eigene Modelle, keine heruntergeladenen Assets.

## 7. Inhalt und Auffindbarkeit

### 7.1 Seiten

| Seite | Titel (Google) | Hauptsuche |
|---|---|---|
| `/` | Chemie-Nachhilfe in Frankfurt & online – Einfach Chemie | Chemie Nachhilfe Frankfurt, Chemie Nachhilfe online |
| `/chemie-abitur-hessen/` | Chemie-Abitur Hessen 2027: Vorbereitung & Osterkurs | Chemie Abitur Hessen, Abiturvorbereitung Chemie |
| `/chemie-nachhilfe-pharmazie/` | Chemie-Nachhilfe für Pharmazie in Frankfurt & online | Chemie Nachhilfe Pharmazie |
| `/chemie-nachhilfe-medizin/` | Chemie für Mediziner: Crashkurs für die Vorklinik | Chemie für Mediziner, Vorklinik |
| `/chemie-nachhilfe-biologie/` | Organische Chemie für Biologie: Crashkurs | Organische Chemie Biologie Studium |
| Rechtsseiten, `danke`, `404` | | `danke` und `404` mit `noindex` |

Suchvolumen wurde nicht gemessen, die Zuordnung ist begründete Annahme. Nach dem Start entscheidet die Google Search Console.

**Startseite, Reihenfolge:** Hero → Atom → Kurse und Preise → Katalysator → Ablauf in vier Schritten → Für Eltern (fünf Sätze: wer, wo, was es kostet, Vertrag unter 18, Kontakt) → Über mich → Häufige Fragen → Anfrage.

**Hero-Überschrift, ein `h1`:** klein „Chemie-Nachhilfe in Frankfurt und online“, groß „Wir nehmen Chemie auseinander, bis sie einfach ist.“ Darunter ein Satz: „Kleine Gruppen und Einzelstunden für Oberstufe, Abitur, Pharmazie, Medizin und Biologie.“ Knopf: „Kostenlose Probestunde anfragen“.

### 7.2 Themenseiten

Jede Seite muss für sich nützlich sein, sonst wertet Google sie als Dublette ab. Je Seite: für wen, typische Stolpersteine, Themenliste, passendes Angebot mit Preis, drei eigene Fragen, Anfrage mit vorausgewählter Gruppe. Richtwert 400–800 Wörter, **keine Textbausteine, die auf mehreren Seiten stehen**.

Dazu je **ein durchgerechnetes Beispiel**. Es zeigt besser als jede Behauptung, wie Andreas erklärt:

| Seite | Beispiel | Ergebnis zur Kontrolle |
|---|---|---|
| Abitur | Estergleichgewicht, K = 4, je 1 mol Säure und Alkohol | je 2/3 mol Ester und Wasser |
| Pharmazie | Ionisierung von Acetylsalicylsäure, pKₛ 3,5, bei pH 1,5 und 7,4 | rund 1 % und 99,99 % |
| Medizin | Blutpuffer, pH = 6,1 + lg(24 / (0,03 · 40)) | 7,40 |
| Biologie | isoelektrischer Punkt von Glycin, pKₛ 2,34 und 9,60 | 5,97 |

Abiturthemen stehen im alten Brief (Q1–Q4). Behaupte nichts über konkrete Module, Lehrende oder Klausuren einer Universität ohne offizielle Quelle; im Zweifel weglassen. **Keine** Seiten pro Stadtteil oder Nachbarstadt.

### 7.3 Ton

Du, kurze Sätze, konkret. Erst das Problem, dann die Hilfe. Statt „individuell und kompetent“ lieber „Du schickst mir vorher die Aufgabe, an der du hängst“. Der Elternabschnitt siezt nicht, sondern umgeht die Anrede.

### 7.4 Technik für Google

- Der vollständige Text steht im ausgelieferten HTML. Prüfung: Seite ohne JavaScript laden, alles muss da sein.
- **`noindex` der Platzhalterseite entfernen**, auf der Live-Seite auch den Header `X-Robots-Tag` prüfen.
- Je Seite eigener Titel, Beschreibung (bis 155 Zeichen), Canonical ohne `www`, Vorschaubild, `lang="de"`. `robots.txt` verweist auf `sitemap-index.xml`.
- Strukturierte Daten als JSON-LD: `WebSite`, `Organization` (Name, URL, Logo, E-Mail, `areaServed` Frankfurt am Main, `founder` als `Person` mit Abschlüssen), `Service` mit `Offer` je Kurs, `BreadcrumbList` auf Themenseiten. Alles muss auch sichtbar auf der Seite stehen.
- **Kein `LocalBusiness`** mit der Impressum-Adresse, dort ist kein Unterrichtsort. Keine Bewertungen auszeichnen. `FAQPage` weglassen, Google zeigt dafür seit Mai 2026 keine erweiterten Ergebnisse mehr.
- Themenseiten und Startseite verlinken sich gegenseitig mit sprechendem Linktext.

## 8. Budgets und Abnahmewerte

| Was | Grenze |
|---|---|
| Erstes Laden ohne 3D (HTML, CSS, JS, Schriften, Hero-Bild) | 350 KB komprimiert, davon JS höchstens 25 KB |
| 3D-Paket JS (three und Szene), nachgeladen | 190 KB komprimiert (three allein ca. 130–160) |
| Modell `.glb` | 900 KB komprimiert, 120.000 Dreiecke |
| Zeichenaufrufe | 40 pro Bild |
| Lighthouse mobil, Stufe C, alle fünf Inhaltsseiten | Leistung ≥ 95, Barrierefreiheit 100, Best Practices ≥ 95, SEO 100 |
| Largest Contentful Paint · Cumulative Layout Shift (Labor) | ≤ 2,0 s · ≤ 0,05 |
| Geräte von Andreas (Pixel 9a, Laptop mit Ryzen 7 5700U) | wirkt flüssig, Ziel 60, mindestens 30 Bilder pro Sekunde |

- Das größte Element beim Laden ist Überschrift oder Hero-Bild, nie die Leinwand. 3D lädt erst nach dem `load`-Ereignis im Leerlauf und blendet weich über.
- Barrierefreiheit: WCAG 2.2 AA, Tastatur komplett, sichtbarer Fokus, Sprunglink, Touch-Ziele ab 44 px, Zoom bis 200 %.

## 9. Offene Punkte von Andreas

**Geklärt: Adresse für Impressum und Datenschutzerklärung.** Genau so übernehmen, sie ist zur Veröffentlichung bestimmt:

```
Andreas Geiger
c/o Impressumservice Dein-Impressum
Stettiner Str. 41
35410 Hungen
```

Nur dort verwenden: nicht als Unterrichtsort, nicht in den strukturierten Daten, nicht auf Rechnungsvorlagen.

**Datenschutzerklärung, Abweichung vom alten Brief:** Die beiden Jitsi-Varianten entfallen. Stattdessen kMeet der Infomaniak Network SA, Genf; Schweiz, Angemessenheitsbeschluss der EU-Kommission. Dazu ein kurzer Abschnitt zur Zahlungsabwicklung (Bank, PayPal). Angaben zu Infomaniak vor dem Schreiben auf deren Website prüfen.

**Noch offen:** Nicht darauf warten. Mit dem Standard bauen, in `docs/ENTSCHEIDUNGEN.md` sammeln, an **einer** Stelle im Code änderbar halten. `TODO(Andreas)` darf nie sichtbar auf der Seite stehen.

| Punkt | Standard bis zur Antwort | Blockiert Livegang |
|---|---|---|
| Rechtstexte geprüft | Entwürfe nach altem Brief | **ja** |
| Zahlung, Absage, Mindestgröße (Vorschlag in Kapitel 2) bestätigt | wie Kapitel 2 | **ja** |
| kMeet getestet und bestätigt | kMeet in der Datenschutzerklärung | **ja** |
| Umkreis und Fahrtkosten Hausbesuch | „im Raum Frankfurt, Fahrtkosten nach Absprache“ | nein |
| Telefonnummer im Impressum | weglassen, zweiter Kontaktweg ist das Formular | nein |

**Sperre vor dem Livegang:** `scripts/build --live` bricht mit einer klaren Liste ab, solange ein blockierender Punkt offen ist. Bis dahin bleibt der Pull Request ein Entwurf (Draft), damit ihn niemand versehentlich merged. Die Gates laufen ohne `--live`.

**Anfrageformular, Änderungen zum alten Brief:** „Ich bin …“: Schüler:in Oberstufe · Pharmazie · Medizin · Biologie · Elternteil · Sonstiges. „Interesse“ zusätzlich Einzelstunde. „Bevorzugt“: online · in Frankfurt · Hausbesuch · egal. Bei Hausbesuch optional Postleitzahl, keine Straße. Pflicht sind nur Name, E-Mail und „Ich bin …“.

## 10. Arbeitsweise

**Zwei Veröffentlichungen.** Eine neue Domain braucht Wochen, bis Google sie ordentlich einordnet, und das Chemie-Abitur ist am 21.04.2027. Deshalb geht die vollständige Seite mit Standbildern zuerst live, die Live-Szene folgt.

| # | Paket | fertig, wenn |
|---|---|---|
| 0 | Umgebung prüfen, Branch `website-v2`, Regeln in `CLAUDE.md` angleichen, Astro-Gerüst, `scripts/build`, `PROGRESS.md` | leere Seite baut nach `frontend/`, CSP ohne Verstoß |
| 1 | Farben, Schriften, Grundbausteine, alle Seiten mit echten Texten, Formular, Rechtsseiten, `.htaccess`, Suchmaschinen-Technik | alles lesbar und bedienbar ohne JavaScript |
| 2 | Blender: Orbitale, Modell, sieben Standbilder, Vorschaubild; Atomabschnitt in Stufe C | Kontrollwerte getroffen |
| 3 | Energiekurve, kleine Bewegungen, Feinschliff → **Gate A, Pull Request 1** | Kapitel 8 ohne 3D erfüllt |
| 4 | Live-Szene: Wolke, Cursor, Zerlegung, Zusammenbau, Übergang zu Papier | alle acht Bilder der Tabelle stimmen |
| 5 | Stufenwahl, Handyfassung, Speicher und Akku, ein Review → **Gate B, Pull Request 2** | Kapitel 8 ganz erfüllt |

- **Keine Rückfragen zwischendurch.** Entscheidungen mit einer Zeile Begründung in `docs/ENTSCHEIDUNGEN.md`. Anhalten nur bei Zugangsdaten, Kosten oder Datenverlust.
- Nach Paket 2 drei Screenshots zeigen (Hero, eine Ebene, Kurse), dann ohne zu warten weiterarbeiten.
- **Selbstkritik am Bild, nicht am Code:** An jedem Gate Screenshots bei 360×740, 768×1024, 1440×900 ansehen, bei der Szene zusätzlich an den acht Fortschrittswerten in der Mitte jedes Bereichs, in Stufe A und B. Frage jeweils: Würde das auf einer Auszeichnungsseite für Webdesign bestehen? Ist der Text über dem Objekt lesbar? Mindestens zwei Überarbeitungsrunden für Hero und Szene.
- Subagenten sparsam, höchstens zwei gleichzeitig. Hero, Szene und Texte macht der Koordinator selbst.
- Nach jedem Paket committen, Branch pushen, `PROGRESS.md` aktualisieren, damit „Lies PROGRESS.md und mach weiter“ genügt. Nie `main`, nie mit Force.

**Gate A und B prüfen automatisch:** Build sauber und `frontend/` aktuell · keine CSP-Meldung und kein Konsolenfehler auf allen Seiten · keine Anfrage an fremde Server · interne Links und Anker · HTML-Validierung · axe ohne Befund · Lighthouse-Grenzen · Seite ohne JavaScript vollständig · Formular: gültig, jeder Fehlerfall, Honeypot, zu schnell, Header-Einschleusung · JSON-LD gültig · Suche nach `TODO(` im Build ergibt nichts.

**Vorschau auf echten Geräten ohne Veröffentlichung:** In der VM `php -S 127.0.0.1:4321 -t frontend`. Am Laptop `ssh -L 4321:localhost:4321 codingvm`, dann `http://localhost:4321`. Fürs Handy per USB zusätzlich `adb reverse tcp:4321 tcp:4321`, dann dieselbe Adresse in Chrome auf dem Handy. Diese Anleitung kommt in den Pull Request.

**Pull Request** enthält: Was gebaut wurde, Screenshots, offene Punkte aus Kapitel 9, `docs/ABNAHME.md` mit höchstens 20 Prüfpunkten in der Reihenfolge eines Durchgangs, darunter eine eigene Liste **aller fachlichen Aussagen** zum Gegenlesen.

## 11. Was Andreas nach dem Livegang selbst macht

In `docs/NACH-DEM-START.md` als Anleitung schreiben, Menünamen auf Englisch:

1. Live-Seite auf Fehler 500 prüfen, echte Testanfrage und Testwiderruf senden.
2. Google Search Console: Domain per DNS-Eintrag bestätigen, Sitemap einreichen, Startseite zur Indexierung anmelden.
3. Google-Unternehmensprofil: möglich, weil es Präsenzunterricht gibt. Als Betrieb mit Einzugsgebiet und **ausgeblendeter** Adresse. Die Adresse des Impressum-Dienstes dort nicht verwenden, virtuelle Büros sind nicht erlaubt.
4. Links von echten Stellen sammeln: Fachschaften, LinkedIn, Aushänge mit QR-Code (`?src=`-Kennung).
5. Nach den ersten Kursen um Google-Bewertungen bitten, ohne Gegenleistung.
6. Nach vier bis sechs Wochen in der Search Console nachsehen, welche Suchanfragen kommen, und Titel und Texte danach schärfen.
