# Nach dem Start: was du selbst erledigst

Kurze Schritte, Menünamen auf Englisch. Wo ich einen Menünamen nicht sicher bestätigen konnte, steht „Menüname kann abweichen“. Dann such einfach den ähnlichsten Eintrag.

## 1. Vor dem Merge

### 1.1 Die drei Freigaben setzen

`scripts/build --live` bricht ab, solange eine Freigabe auf `false` steht. Nur du setzt sie.

1. Öffne auf GitHub die Datei `site/src/content/angaben.yaml` (im Branch `website-v2`, nicht in `main`).
2. Klicke oben rechts auf das Stift-Symbol („Edit this file“).
3. Such den Block `freigaben:`. Ändere bei jedem Punkt, den du wirklich geprüft hast, `erledigt: false` in `erledigt: true`:
   - `rechtstexte_geprueft`: Impressum, Datenschutz, Teilnahmebedingungen, Widerruf gelesen.
   - `zahlung_absage_mindestgroesse`: Zahlung, Absage, Mindestgröße bestätigt.
   - `kmeet_getestet`: kMeet mit einem echten Termin getestet.
4. Klicke auf **Commit changes…**, wähle **Commit directly to the website-v2 branch**, dann **Commit changes**.

Oder sag Claude Code: „Setze Freigabe X auf true.“ Es setzt nur die, die du nennst.

**Geklappt, wenn:** in der Datei steht bei allen drei `erledigt: true`. Claude Code kann dann `scripts/build --live` ohne Abbruch laufen lassen.

### 1.2 Pull Request freigeben und mergen

1. Öffne den Pull Request. Ganz unten im Bereich „Conversation“ steht **Ready for review**. Klick darauf.
2. Warte, bis die Prüfungen (falls vorhanden) grün sind.
3. Klicke **Merge pull request**, dann **Confirm merge**.

**Geklappt, wenn:** oben steht „Merged“ (lila). Plesk holt `main` automatisch, das dauert ein bis zwei Minuten.

### 1.3 PHP-Version in Plesk prüfen (mindestens 8.1)

1. Melde dich im netcup Customer Control Panel (CCP) an. Gehe zu **Products**, klicke auf die Lupe beim Webhosting, dann im Bereich „Log in to other panels“ auf **WCP Auto-Login**.
2. Wähle die Domain `einfachchemie.de`. Unter **Dashboard** > **Dev Tools** klicke **PHP**.
3. Neben **PHP support** siehst du die Version. Wähle 8.1 oder neuer, klicke **Apply**.

**Geklappt, wenn:** die Version 8.1 oder höher anzeigt. (Menüname kann abweichen: netcup nennt das Panel „WCP“; dass es Plesk ist, konnte ich nicht bestätigen. Laut netcup brauchen PHP-Versionen ab 7.3 den Proxy-Modus unter **Hosting & DNS** > **Apache & nginx**.)

### 1.4 Log-Aufbewahrung nachsehen

In Plesk zur Domain gehen und den Bereich **Logs** bzw. **Log Rotation** suchen. Notiere, wie lange Zugriffs- und Fehlerprotokolle gespeichert bleiben. Die Datenschutzerklärung sollte dazu passen. Menüname kann abweichen: Ich konnte in der Plesk-Dokumentation weder den Menüpfad noch die Einstellung bestätigen. Wenn du sie nicht findest, frag den netcup-Support.

**Geklappt, wenn:** du eine Zahl in Tagen hast und sie zur Datenschutzerklärung passt. Sonst sag Claude Code Bescheid.

### 1.5 Auftragsverarbeitungsvertrag (AVV)

**netcup:** Im CCP **Master Data**, Tab **Order Processing**, dann **Create AV Contract** bzw. **Generate DPA**. Angaben zu gespeicherten Daten und Betroffenen ausfüllen, Vertrag lesen, bestätigen. (Menüname kann abweichen: Die netcup-Hilfeseite nennt beide Schaltflächen.)

**Infomaniak (kMeet):** Im Infomaniak Manager den Bereich für die DPA-Verwaltung öffnen (Einstellungen der Organisation, GDPR-Bereich) und **Generate** klicken. Du lädst ein PDF herunter. Ob eine weitere Unterschrift nötig ist, konnte ich nicht bestätigen; bewahre das PDF auf. Menüname kann abweichen.

**Geklappt, wenn:** du bei beiden ein fertiges PDF hast, das du privat ablegst. **Nicht ins Repo legen, das Repo ist öffentlich.**

## 2. Direkt nach dem Merge

1. **Fehler 500?** Öffne `https://einfachchemie.de/` am Handy und am Laptop sowie `/impressum/`. Siehst du „500 Internal Server Error“, ist oft `site/public/.htaccess` die Ursache (ein Modul ist auf dem Server nicht erlaubt). Schnelle Hilfe: Im gemergten Pull Request auf **Revert** klicken. GitHub öffnet einen neuen Pull Request, der den Merge zurücknimmt; diesen mergst du. Dann meldest du Claude Code den Fehler.
2. **Suchmaschinen-Sperren prüfen.** Normale Seiten dürfen kein `noindex` haben: Rechtsklick auf die Startseite, **View page source**, mit Strg+F nach `noindex` suchen. Es darf nichts gefunden werden. Auf `/formular-fehler/` muss es dagegen vorkommen. Den Header `X-Robots-Tag` siehst du in den DevTools (F12) unter **Network**, Seite anklicken, **Headers**. Auf der Startseite darf er nicht stehen.
3. **Echte Testanfrage** über das Formular, mit deiner eigenen Adresse. Dann **Testwiderruf** über die Widerrufsseite.
4. **Spam-Ordner** deines Postfachs `kontakt@einfachchemie.de` ansehen.

**Geklappt, wenn:** beide Mails im Posteingang sind (nicht im Spam) und die Dankeseite erschien. Landet eine Mail im Spam, „Kein Spam“ markieren und Claude Code Bescheid geben.

## 3. Google Search Console

1. Öffne search.google.com/search-console, melde dich an. Im Property-Menü **Add property**, dann **Domain**, `einfachchemie.de` eintragen (ohne https://, ohne www).
2. Google zeigt einen TXT-Wert, der mit `google-site-verification=` beginnt. Kopiere ihn.
3. Im netcup CCP: **Domains**, Lupe bei der Domain, Tab **DNS**. Neuer Eintrag: Host `@`, Type `TXT`, Wert in **Destination**. **Save DNS records**.
4. Nach ein paar Minuten in der Search Console auf **Verify**.
5. Linke Leiste **Sitemaps**: `https://einfachchemie.de/sitemap-index.xml` eintragen, **Submit**. (Menüname kann abweichen: Die Hilfeseite dazu konnte ich nicht lesen.)
6. Oben in die Suchleiste `https://einfachchemie.de/` eintragen. Bei „URL is not on Google“: **Request indexing**.

**Geklappt, wenn:** „Ownership verified“ erscheint, die Sitemap „Success“ zeigt und „Indexing requested“ bestätigt wird. Den TXT-Eintrag nie löschen.

## 4. Google-Unternehmensprofil

1. Auf business.google.com ein Profil anlegen, Kategorie passend zu Nachhilfe.
2. Wähle, dass du Kunden **besuchst bzw. online bedienst**, und gib ein Einzugsgebiet an (Raum Frankfurt).
3. Adresse **ausblenden**: **Edit profile** > **Location** > **Service area**, Adresse entfernen. (Die genaue Stelle zum Ausblenden konnte ich nicht bestätigen; Menüname kann abweichen.)
4. **Die Adresse des Impressum-Dienstes nicht eintragen.** Google erlaubt keine virtuellen Büros ohne eigenes Personal vor Ort.

**Geklappt, wenn:** das Profil nur das Einzugsgebiet zeigt, keine Straße. Änderungen brauchen bis zu 48 Stunden.

## 5. Links und Aushänge mit `?src=`

Hänge an jeden Link eine Kennung an: `https://einfachchemie.de/?src=kennung`. Das Formular speichert sie in der Anfrage, so siehst du, woher jemand kam.

**Regeln:** nur a–z, 0–9 und Bindestrich, höchstens 40 Zeichen, keine Umlaute, keine Leerzeichen. Sonst wird die Kennung verworfen (die Anfrage geht trotzdem durch).

Beispiele:
- `https://einfachchemie.de/?src=aushang-uni-mensa` (QR-Code auf dem Aushang)
- `https://einfachchemie.de/?src=fachschaft-pharmazie`
- `https://einfachchemie.de/?src=linkedin`

Erstelle daraus QR-Codes mit einem Generator, der lokal arbeitet, und teste jeden mit dem Handy.

**Geklappt, wenn:** die Testanfrage über so einen Link in der Mail das Feld `src` mit deiner Kennung zeigt.

## 6. Bewertungen

Bitte nach den ersten Kursen um eine Google-Bewertung, am besten mit dem Link oder QR-Code aus dem Profil. **Biete nichts dafür an**, auch keinen Rabatt. Google verbietet das ausdrücklich. Ob ein Geschenk unabhängig vom Inhalt erlaubt wäre, konnte ich nicht bestätigen: lass es.

## 7. Nach vier bis sechs Wochen

In der Search Console im Bericht **Performance** (Menüname kann abweichen) die Suchanfragen ansehen. Sag Claude Code, welche Anfragen kommen. Titel und Texte werden danach geschärft.

## Preise und Texte ändern

Preise und Formate stehen nur in `site/src/content/kurse.yaml`. Ändere sie dort (oder sag Claude Code, was sich ändert), dann läuft `scripts/build`. Der Build schreibt `frontend/` neu. **Nie `frontend/` von Hand ändern**, die nächste Generierung überschreibt es. Änderungen gehen über einen Branch und einen Pull Request, den du mergst.
