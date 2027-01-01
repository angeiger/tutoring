# Abnahme der neuen Website

Ein Durchgang, erst am Laptop, dann am Handy. Punkt abhaken, wenn er stimmt. Stimmt etwas nicht: Nummer und kurz, was du siehst, in den Pull Request schreiben. Nichts davon ist schon live. Das passiert erst, wenn du den Pull Request mergst.

## Vorschau starten

1. **In der VM**, im Ordner `~/projekte/einfachchemie` auf dem Branch des Pull Requests:
   `php -S 127.0.0.1:4321 -t frontend`
   Das Fenster offen lassen, `Strg+C` beendet die Vorschau.
2. **Am Laptop**, in einem neuen Terminal: `ssh -L 4321:localhost:4321 codingvm`
   Dann im Browser `http://localhost:4321` öffnen.
3. **Fürs Handy** (Pixel per USB am Laptop, USB debugging eingeschaltet), in einem weiteren Terminal am Laptop:
   `adb reverse tcp:4321 tcp:4321`
   Dann in Chrome auf dem Handy dieselbe Adresse `http://localhost:4321` öffnen. Die SSH-Verbindung aus Schritt 2 muss offen bleiben.

In der Vorschau verschickt das Formular keine echte Mail. Sie landet in der VM in `backend/dev-mail.log`.

## Am Laptop

- [ ] **1. Startbild.** *Tun:* `http://localhost:4321/?stufe=c` öffnen, nicht scrollen. *Sehen:* links „Wir nehmen Chemie auseinander, bis sie einfach ist.“, rechts die Elektronenwolke, gelber Knopf „Kostenlose Probestunde anfragen“, daneben „Direkt zu den Kursen“. Die Schrift ist überall gut lesbar.
- [ ] **2. Das zerlegte Atom als Bilder.** *Tun:* langsam nach unten scrollen. *Sehen:* sieben Bilder in dieser Reihenfolge: Atom, Hülle, 2p, 2s, 1s, Kern, Benzol. Jedes passt zum Text daneben. Danach wird der Hintergrund hell, mit dem Logo und „Ein Fach: Chemie.“
- [ ] **3. Preise.** *Tun:* oben „Kurse und Preise“ anklicken. *Sehen:* 30 €, 25 €, 20 € als Stufen, Wochengruppe 30 €, Crashkurs 100 €, Osterkurs 160 €, Probestunde 0 €. Direkt unter „ab 20 € pro Stunde“ steht „pro Person, in Gruppen ab 3 Personen“.
- [ ] **4. Energiekurve.** *Tun:* weiter bis „Nachhilfe ist ein Katalysator.“ scrollen. *Sehen:* erst die hohe Kurve, dann die flachere. Beide beginnen gleich hoch und enden gleich hoch.
- [ ] **5. Ablauf, Eltern, Über mich.** *Tun:* die drei Abschnitte lesen. *Sehen:* alles über dich stimmt (Abschlüsse, Noten, Themen der Arbeiten, Promotion seit Dezember 2026), und das Foto gefällt dir.
- [ ] **6. Häufige Fragen.** *Tun:* jede Frage aufklappen. *Sehen:* die Antworten stimmen mit dem überein, was du wirklich anbietest, vor allem Absage und Hausbesuch.
- [ ] **7. Vier Themenseiten.** *Tun:* bei „Wofür brauchst du Chemie?“ nacheinander alle vier Links öffnen. *Sehen:* je ein durchgerechnetes Beispiel mit doppelt unterstrichenem Ergebnis (2/3 mol; 1 % und 99,99 %; 7,40; 5,97) und ein Diagramm. Zum Gegenlesen dient die Liste weiter unten.
- [ ] **8. Anfrage mit Fehler.** *Tun:* auf einer Themenseite ganz unten das leere Formular absenden. *Sehen:* eine klare Meldung an den Pflichtfeldern. „Ich bin …“ ist schon passend vorausgewählt.
- [ ] **9. Anfrage senden.** *Tun:* Name, erfundene E-Mail-Adresse (z. B. `test@example.org`) und eine Nachricht eintragen, absenden. *Sehen:* die Seite „Danke, deine Anfrage ist da.“ und deine Angaben in `backend/dev-mail.log`.
- [ ] **10. Rechtsseiten.** *Tun:* ganz unten Impressum, Datenschutz, Teilnahmebedingungen und „Vertrag widerrufen“ öffnen und lesen. *Sehen:* richtige Anschrift, kMeet als Videodienst, Zahlung und Absage so, wie du sie willst. Das sind Entwürfe, sie brauchen deine Freigabe vor dem Livegang.

## Am Handy

- [ ] **11. Erster Eindruck.** *Tun:* `http://localhost:4321/?stufe=c` öffnen und einmal bis ganz unten scrollen. *Sehen:* nichts ragt seitlich heraus, kein Text liegt unlesbar auf einem Bild, das Scrollen läuft normal.
- [ ] **12. Menü und Knopf.** *Tun:* Menü oben rechts öffnen, „Über mich“ antippen. Danach „Probestunde“ in der Kopfzeile antippen. *Sehen:* du landest jeweils an der richtigen Stelle, die Überschrift ist nicht verdeckt.
- [ ] **13. Themenseite und Formular.** *Tun:* die Seite zu Pharmazie öffnen, Rechnung und Kurve ansehen, unten ins Formular tippen. *Sehen:* Brüche und Hochzahlen sind lesbar, nichts ist abgeschnitten, für die E-Mail erscheint die passende Tastatur.

## Nur Pull Request 2

Diese Punkte betreffen die bewegte Szene. Öffne dafür `http://localhost:4321` ohne Zusatz. Erst am Laptop, dann am Handy.

- [ ] **14. Cursor verschiebt die Wolke.** *Tun:* am Laptop die Maus langsam über die Wolke bewegen. *Sehen:* die Wolke folgt weich zum Cursor und schwingt kurz nach. Der Hinweis „Dein Cursor ist jetzt eine Ladung.“ verschwindet wieder.
- [ ] **15. Zerlegen.** *Tun:* langsam durch den Atomabschnitt scrollen. *Sehen:* Hülle, 2p, 2s, 1s und Kern lösen sich nacheinander, jede Ebene steht still, während du liest. Bei den 2p-Orbitalen erkennst du zwei helle Hanteln im rechten Winkel und eine blasse. Punkte und Flächen haben dieselbe Farbe, und beim Benzol sitzt die Punktwolke über dem Kohlenstoffgerüst.
- [ ] **16. Zurückscrollen.** *Tun:* vom Benzol wieder nach oben scrollen. *Sehen:* alles läuft genau rückwärts, ohne Sprung.
- [ ] **17. Skala.** *Tun:* am Rand nacheinander einige Marken anklicken. *Sehen:* die Seite springt zur richtigen Ebene, und die Marke der aktuellen Ebene ist hervorgehoben.
- [ ] **18. Übergang zu Papier.** *Tun:* über das Benzol hinaus scrollen. *Sehen:* der Ring wird flach und zum Logo, ohne sich zu verdrehen. Der Hintergrund wird hell, die Kopfzeile bleibt lesbar.
- [ ] **19. Flüssig auf beiden Geräten.** *Tun:* am Laptop und am Pixel 9a zügig durch die Szene scrollen, am Handy auch mit dem Finger über die Wolke streichen. *Sehen:* kein Ruckeln, das Scrollen hängt nie fest, das Handy wird nicht heiß. In der VM lässt sich das nicht messen, hier zählt nur dein Eindruck.
- [ ] **20. Ersatz ohne Szene.** *Tun:* `http://localhost:4321/?stufe=c` öffnen. *Sehen:* statt der Szene die sieben Bilder, alle Texte sind da.

## Fachliche Aussagen zum Gegenlesen

Alle Zahlen und Kurven sind unabhängig nachgerechnet. **[V]** heißt: bewusste Vereinfachung, in Klammern steht, was sie weglässt. Entscheide, ob du sie so vertreten willst.

### Startseite

1. Kohlenstoff ist das wichtigste Atom der organischen Chemie.
2. Wie weit die Elektronen reichen, bestimmt die Größe des Atoms. **[V]** (Ein Atom hat keinen scharfen Rand. Gezeigt ist eine Kugel mit dem Van-der-Waals-Radius 1,70 Å.)
3. Daraus liest man Trends im Periodensystem ab: Atomradius, Ionisierungsenergie, Elektronegativität. **[V]** (Die Kernladung gehört genauso dazu.)
4. In den 2p-Orbitalen sitzen zwei der vier Außenelektronen. **[V]** (Freies Atom im Grundzustand, nicht im Molekül.)
5. Zwei seitlich überlappende p-Orbitale ergeben eine π-Bindung, den zweiten Teil jeder Doppelbindung.
6. 2s und 2p gemischt ergeben sp³, sp² und sp. Damit erklärt man das Tetraeder bei Methan und das flache Ethen. **[V]** (Hybridisierung beschreibt die Geometrie, sie ist nicht deren Ursache.)
7. Die zwei 1s-Elektronen binden nicht und schirmen den Kern ab. Die Außenelektronen spüren nur rund die Hälfte der Kernladung (Z_eff 3,22 und 3,14 von 6). **[V]** (Die Außenelektronen schirmen sich auch gegenseitig ab, die 1s-Elektronen allein reichen dafür nicht.)
8. Sechs Protonen machen Kohlenstoff zu Kohlenstoff, die Zahl der Neutronen bestimmt das Isotop.
9. Maßstäblich wäre der Kern unsichtbar. (Atom etwa 60.000-mal so groß wie der Kern.)
10. Benzol: sechs Kohlenstoffatome, ein Ring, sechs Elektronen, die allen gehören. **[V]** (Gemeint sind die π-Elektronen. Die Wasserstoffatome nennt der Text nicht, das Bild zeigt sie.)
11. Orbitalbilder: wasserstoffähnliche Funktionen mit effektiver Kernladung, Flächen mit 90 % der Dichte. **[V]** (Einelektronen-Näherung.) Die π-Wolke zeigt 75 % der Dichte, damit der Ring erkennbar bleibt. **[V]**
12. Petrol und Gelb stehen für die Vorzeichen der Wellenfunktion. Die Protonen im Kern sind in einem gedämpften Gelb gehalten, dort hat die Farbe nichts mit dem Vorzeichen zu tun. **[V]**
13. Bild 2p: drei Hanteln im rechten Winkel, zwei einfach besetzt, die dritte leer und deshalb blass.
14. Bild 2s: im Inneren wechselt das Vorzeichen, Knotenfläche bei 0,33 Å.
15. Bild Benzol: regelmäßiges Sechseck, C–C 1,39 Å, C–H 1,09 Å, π-System ober- und unterhalb der Ebene, oben und unten mit verschiedenem Vorzeichen.
16. Kästchen bei den Preisen: ein Pfeil je Person, bei zwei ein Paar, ab drei einzeln besetzt, „Bei acht ist die Schale voll.“ **[V]** (Hundsche Regel in vier gleichwertigen Kästchen. Im freien Atom liegt 2s tiefer als 2p und wird zuerst gefüllt.)
17. Ein Katalysator ändert Start und Ziel nicht, er senkt die Aktivierungsenergie. Die Kurve zeigt einen anderen Weg mit einer Zwischenstufe. **[V]** (Bildlich auf Nachhilfe übertragen. Genau genommen öffnet er einen anderen Weg mit kleinerer Aktivierungsenergie.)

### Chemie-Abitur Hessen

18. Prüfung am Mittwoch, 21.04.2027, Osterferien 22.03. bis 02.04.2027.
19. 300 Minuten im Leistungskurs, 255 im Grundkurs, Auswahlzeit eingeschlossen. Vier Vorschläge, drei bearbeiten, eigene Regel im Leistungskurs an Schulen für Erwachsene. (Mit dem Erlass 2027 abgeglichen.)
20. Hilfsmittel: Taschenrechner und beigelegte Formelsammlung, ab 2027 keine andere. Ein Endergebnis allein genügt nicht. (Abgeglichen. Erlaubt sind außerdem Wörterbuch und Operatorenliste, die der Text nicht nennt.)
21. Beim Estergleichgewicht darf man Stoffmengen einsetzen, weil sich das Volumen kürzt, bei N₂ + 3 H₂ ⇌ 2 NH₃ nicht.
22. Ein Katalysator beschleunigt Hin- und Rückreaktion um denselben Faktor und verschiebt das Gleichgewicht nicht.
23. pH gleich minus Logarithmus der Säurekonzentration gilt nur bei vollständiger Protolyse. **[V]** (Gemeint sind einprotonige Säuren, nicht extrem verdünnt.)
24. Salzsäure 0,1 mol/L: pH 1,0. Essigsäure 0,1 mol/L: pH 2,9, gut 1 % protolysiert. **[V]** (Konzentrationen statt Aktivitäten.)
25. Ester aus je 1 mol Essigsäure und Ethanol, K_C = 4: je 2/3 mol Ester und Wasser, je 1/3 mol Säure und Alkohol bleiben übrig.
26. K_C hat hier keine Einheit, Volumen und mol kürzen sich.
27. Die Wurzel ziehen klappt nur bei gleichen Startmengen. Sonst braucht man eine quadratische Gleichung, und die gehört zum Leistungskurs.
28. Mit 3 mol Ethanol werden 90 % der Säure umgesetzt statt 67 %, 100 % erreicht man nie. Das ist Le Chatelier in Zahlen.
29. Themen Q1 bis Q4 und die Zusätze im Leistungskurs. (Auswahl, mit dem Erlass 2027 abgeglichen.)

### Pharmazie

30. Der pKₛ gehört zum Stoff, der pH zur Lösung. Liegt der pH über dem pKₛ, überwiegt die deprotonierte Form.
31. Eine Carbonsäure ist protoniert neutral, ein Amin protoniert geladen (R–NH₃⁺).
32. 1 mol Schwefelsäure verbraucht 2 mol Natronlauge. Wer c · V gleichsetzt, findet doppelt so viel Säure, wie da ist.
33. Strukturformel: Acetylsalicylat-Anion, Carboxylat und Acetoxygruppe in ortho-Stellung. **[V]** (Eine mesomere Grenzformel, die negative Ladung sitzt an einem Sauerstoff.)
34. Acetylsalicylsäure, pKₛ 3,5: rund 1 % ionisiert bei pH 1,5 und 99,99 % bei pH 7,4. **[V]** (Henderson-Hasselbalch mit Konzentrationen.)
35. Bei pH = pKₛ ist die Hälfte ionisiert, eine Einheit darüber 91 %, zwei Einheiten darüber 99 %.
36. Die Kurve hat für jede einprotonige Säure dieselbe Form, der pKₛ verschiebt sie nur.
37. Ungeladene Moleküle kommen leichter durch Membranen, geladene lösen sich besser in Wasser. **[V]** (Faustregel.)
38. Trotz der Rechnung wird der größere Teil im Dünndarm aufgenommen, weil dessen Oberfläche viel größer ist. **[V]** (Auch die Magenentleerung spielt mit.)

### Medizin

39. CO₂ + H₂O ⇌ HCO₃⁻ + H⁺, das wichtigste Puffersystem im Blut. Links greift die Lunge ein, rechts die Niere. **[V]** (Kohlensäure als Zwischenstufe ist weggelassen.)
40. 24 mmol/L Hydrogencarbonat, 40 mmHg CO₂, Löslichkeit 0,03 mmol/(L·mmHg), also 1,2 mmol/L CO₂, Verhältnis 20, pH 7,40.
41. Scheinbarer pKₛ des Systems bei 37 °C: 6,1. (Bezogen auf gelöstes CO₂. In Tabellen steht für 25 °C etwa 6,4.)
42. Normalbereich im arteriellen Blut: pH 7,35 bis 7,45.
43. Halbieren sich Hydrogencarbonat und CO₂ beide, bleibt der pH bei 7,40. So kann die Atmung eine Stoffwechselstörung teilweise ausgleichen. (Der Text sagt dazu, dass die Pufferkapazität von den Mengen abhängt.)
44. 12 mmol/L starke Säure: pH 7,10, wenn CO₂ abgeatmet wird, pH 6,06, wenn es drinbleibt. **[V]** (Nur der Hydrogencarbonat-Puffer. Das steht so auch auf der Seite.)
45. Ein Puffer wirkt am besten nahe seinem pKₛ. Blut liegt 1,3 Einheiten darüber, das Abatmen gleicht den Nachteil aus.
46. Fällt der pH von 7,4 auf 7,1, verdoppelt sich die Konzentration der Protonen.
47. Setzt man 40 mmHg direkt als Konzentration ein, kommt fälschlich pH 5,88 heraus.
48. Ethanol → Acetaldehyd → Essigsäure: Oxidationszahl −1, +1, +3, je Schritt zwei Elektronen, im Körper meist auf NAD⁺.
49. lg 2 ≈ 0,30, lg 3 ≈ 0,48, lg 20 ≈ 1,30.

### Biologie

50. Strukturformel: Glycin als Zwitterion, in Wasser zwei Ladungen, nach außen neutral. **[V]** (Gilt um den isoelektrischen Punkt, nicht bei jedem pH.)
51. Der Elektronenpfeil beginnt am freien Elektronenpaar oder an der Bindung, nie am H⁺.
52. OH⁻ am Halogenalkan: als Base führt es zur Eliminierung, als Nucleophil zur Substitution.
53. In der Carbonylgruppe ist das Kohlenstoffatom positiv polarisiert, dort greift das Nucleophil an.
54. 19 der 20 Standardaminosäuren sind chiral. Proteine enthalten die L-Form, fast alle sind S, nur L-Cystein ist R (Schwefel ändert die Rangfolge).
55. Glycin, pKₛ 2,34 und 9,60: drei Formen mit +1, 0, −1, isoelektrischer Punkt 5,97.
56. Am isoelektrischen Punkt sind Kation und Anion gleich konzentriert, 99,95 % liegen als Zwitterion vor.
57. Im elektrischen Feld wandert Glycin dann im Mittel nicht, das nutzt die isoelektrische Fokussierung bei Proteinen.
58. Mit einem pKₛ in der Seitenkette nimmt man die zwei Werte links und rechts der neutralen Form.
59. Zwischen pH 4 und 8 ist die mittlere Ladung fast null (höchstens ±0,025), an den pKₛ-Werten ±0,5.
60. Peptidbindungen sind stabil, weil das freie Elektronenpaar am Stickstoff delokalisiert ist und der Carbonylkohlenstoff dadurch schlechter angreifbar wird. **[V]** (Das erklärt, warum die Spaltung langsam ist. Energetisch läuft sie in Wasser freiwillig ab.)
61. Die meisten Mechanismen bestehen aus wenigen wiederkehrenden Schritten: Angriff, Abgang, Protonenwanderung. **[V]** (Polare Mechanismen, keine Radikale oder Pericyclen.)

## Eigene Sätze über deine Arbeitsweise, bitte bestätigen

Diese Sätze stehen nicht im Protokoll. Sie versprechen etwas in deinem Namen. Streiche oder ändere, was du nicht so machst.

**Startseite**

- [ ] „Wir zerlegen sie in Schritte, die du einzeln schaffst.“
- [ ] „Wir üben, zu erkennen, was eine Aufgabe von dir will.“ und „Wir sortieren den Stoff und rechnen typische Aufgaben.“
- [ ] „Wir treffen uns online oder vor Ort und arbeiten an deinen Aufgaben.“
- [ ] „Schreib mir, wo du stehst und was dir schwerfällt. Dann fangen wir dort an.“
- [ ] „So kannst du jederzeit nachfragen.“
- [ ] „Für den Online-Unterricht brauchst du einen Laptop oder ein Tablet, am besten mit Headset.“
- [ ] „Deine Anfrage lese ich selbst.“ und für Eltern: „Fragen beantwortet Andreas Geiger persönlich“

**Chemie-Abitur Hessen**

- [ ] „Ich kenne also deine Seite des Tisches.“
- [ ] „Wir rechnen und erklären in kleiner Gruppe, live und an abiturnahen Aufgaben.“
- [ ] „Wenn du jetzt anfragst, schreibe ich dir, sobald es Termine gibt.“
- [ ] „Vier Tage reichen zum Wiederholen und Üben, nicht um zwei Schuljahre nachzuholen.“ Dazu der Rat, sonst früher mit Wochengruppe oder Einzelstunden zu beginnen.

**Pharmazie**

- [ ] „Wir bringen Ordnung hinein und begründen beim Rechnen jeden Schritt.“
- [ ] „Du schickst mir vorher die Aufgabe, an der du hängst, und wir gehen sie in der Gruppe durch.“
- [ ] „Deshalb steht bei uns die Reaktionsgleichung vor jeder Rechnung.“
- [ ] „Ein fester Termin pro Woche.“
- [ ] „Ich verspreche dir kein Insiderwissen. Mein Angebot ist unabhängig von jeder Universität. Bring Skript und Übungsblätter mit, dann arbeiten wir an dem, was bei dir wirklich drankommt.“
- [ ] „Stoffmenge, Konzentration und Reaktionsgleichung holen wir zuerst nach“
- [ ] „In der kostenlosen Probestunde siehst du, wie ich erkläre. Danach entscheidest du, ob es weitergeht.“
- [ ] Die Themenliste unter „Was wir üben können“

**Medizin**

- [ ] „In zwei Tagen gehen wir durch, was du dafür brauchst, mit Beispielen aus dem Körper.“
- [ ] „Deshalb fragen wir bei jedem Thema zuerst: Was passiert da im Körper?“
- [ ] „Wir setzen Schwerpunkte nach deinem Lernstoff, nicht nach einer festen Liste.“ Dazu die Themenliste des Crashkurses.
- [ ] „Ich empfehle dir vorher ein paar Einzelstunden zu Stoffmenge, Bindung und Reaktionsgleichungen.“ (bei wenig Chemie in der Schule)
- [ ] „Schreib mir das Datum und die Themen. Ich antworte dir, was bis dahin sinnvoll ist.“

**Biologie**

- [ ] „Im Crashkurs lernst du, die Elektronen zu verfolgen, dann erklärt sich vieles von selbst.“
- [ ] „Vorwissen aus dem Leistungskurs setze ich nicht voraus. Strukturformeln lesen üben wir am Anfang gemeinsam.“
- [ ] „Ich zeichne jeden Mechanismus live, und du fragst jederzeit nach.“
- [ ] „Solche Fragen verbinden Organik und Biochemie, und genau dafür nehmen wir uns Zeit.“
- [ ] „Dafür sind die Einzelstunden da, auch regelmäßig.“ (laufende Begleitung statt Wochengruppe)
- [ ] „Schreib sie in die Anfrage, dann bereite ich mich darauf vor.“
- [ ] Die Themenliste unter „Was im Crashkurs drankommt“

**Dankesseite und Teilnahmebedingungen**

- [ ] „Ich lese sie selbst und melde mich per E-Mail bei dir.“
- [ ] „Falle ich aus, zum Beispiel weil ich krank bin, schlage ich dir einen Ersatztermin vor. Passt er dir nicht, bekommst du den Preis für die ausgefallene Zeit vollständig zurück.“
- [ ] „Die Fahrtkosten nenne ich dir, bevor du zusagst.“
- [ ] „An Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle nehme ich nicht teil“
