# Anleitungen mit Starlight und Playwright

Eine Datei in `docs/processes/` beschreibt den Ablauf, den Text der Anleitung und die erwarteten Ergebnisse. Das [Beispiel für Auslagen](processes/auslagenabrechnung-anlegen.yaml) erstellt eine echte Abrechnung in einer temporären Installation. Das Video beginnt nach der Anmeldung.

## Handbuch bearbeiten

Das Handbuch begleitet Einreicher, Prüfer, Buchhaltung und Administration. Die ursprünglichen Kapitel zu Reisekosten, Auslagen, Hosting und Produktionsbetrieb stammen aus [abrechnung-doc](https://github.com/david-loe/abrechnung-doc/tree/cdcc2e64897e18e1547bb55bc15471c6fbf3788e). Pflege die Kapitel direkt in `docs/src/content/docs/` und die Navigation in `docs/astro.config.mjs`. Die Installationsanleitung bindet `deploy-compose.yml` aus demselben Checkout ein. Der Unterordner `anleitungen/` bleibt für automatisch erzeugte Seiten reserviert.

## Lokal starten

Du brauchst Node.js ab Version 26, npm, Bash, OpenSSL, Docker und Docker Compose mit Unterstützung für `!reset` und `start_interval`. Führe die Befehle im Repository-Stamm aus.

```bash
npm --prefix docs ci
npm --prefix docs run validate
npm --prefix docs test
npm --prefix docs run generate
npm --prefix docs run build
npm --prefix docs run check:site
npm --prefix docs run dev
```

Öffne die vom Entwicklungsserver ausgegebene Adresse mit dem Pfad `/abrechnung/`. Nach einer Änderung am Ablauf zuerst `generate` erneut ausführen. Für Änderungen an den Astro-Komponenten reicht der Entwicklungsserver. Swagger wird in der Release-Pipeline nach dem Starlight-Build ergänzt.

`generate` baut die beiden Produktionsimages und prüft alle Abläufe zuerst mit Firefox. Anschließend zeichnet Chromium die Videos auf. Jeder Browser erhält eine frische Compose-Umgebung aus der Produktionskonfiguration. Die Dienste teilen sich eine interne Verbindung über Loopback. Die Umgebung verwendet eine temporäre Konfiguration, eigene Volumes und keine Host-Ports. Nach dem Durchlauf entfernt das Skript die zugehörigen Dienste und Volumes. Die laufende Entwicklungsversion bleibt unberührt.

Für einen schnellen Durchlauf wie im Pull Request verwende `npm --prefix docs run generate -- --no-video`. Beide Browser führen alle Schritte ohne Aufnahme und Lesepausen aus. Die erzeugten Seiten enthalten dann nur die schriftliche Anleitung. Vorhandene Videodateien bleiben erhalten. Für Seiten mit Video führe `generate` erneut ohne diesen Zusatz aus.

Bis zu zwei unabhängige Abläufe laufen gleichzeitig. Die Anmeldung erfolgt einzeln. Abläufe mit `fixture: admin` ändern gemeinsame Stammdaten und laufen deshalb am Ende nacheinander.

Für wiederholte Aufnahmen mit bereits gebauten Images desselben Stands kannst du beide Namen angeben.

```bash
DOCS_BACKEND_IMAGE=abrechnung-docs-backend:local \
DOCS_FRONTEND_IMAGE=abrechnung-docs-frontend:local \
npm --prefix docs run generate
```

## Einen Ablauf hinzufügen

1. Kopiere das Beispiel nach `docs/processes/<id>.yaml`. Wähle eine eindeutige ID aus Kleinbuchstaben, Ziffern und Bindestrichen. Der Dateiname bestimmt zusammen mit der ID die URL unter `anleitungen/<id>/`.
2. Beschreibe Ziel, Voraussetzungen und Ergebnis auf Deutsch. `category` gruppiert die Seiten in der Navigation. Kleinere Werte von `order` stehen weiter oben. Mit `next` kannst du auf die ID der nächsten Anleitung verweisen.
3. Wähle mit `fixture` ein Konto und den passenden Ausgangszustand. So startet `expense-empty` mit einer leeren Abrechnung und `expense-review` mit einer eingereichten Abrechnung in der Prüfliste. Jeder Ablauf hat ein eigenes Konto. Ergänze weitere Varianten in [roles](scripts/schema.ts) und im [Seed-Skript](scripts/fixtures/seed.mjs). Verwende ausschließlich fiktive Daten. Die Texte, Eingaben und sichtbaren Kontoinformationen erscheinen öffentlich.
4. Setze `startPath` auf einen internen Pfad wie `/user`. Beschreibe jede Bedienhandlung mit `title`, `instruction` und einer Liste von `actions`. Die Anleitung und die Videoeinblendungen übernehmen denselben Wortlaut. Die Lesedauer folgt der Textlänge. Mit `durationMs` kannst du pro Schritt zwischen 1 und 30 Sekunden vorgeben. Die Zeit für Bedienung und Darstellung kann den Wert überschreiten.
5. Prüfe das Ergebnis aus Nutzersicht. Für eine neu angelegte Auslagenabrechnung prüft `verifyDraft` anhand der ID aus der Detail-URL zusätzlich Name, Projektkennung und Status über die API.

| Aktion           | Felder                | Verhalten                                                                                                          |
| ---------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `click`, `check` | `target`              | Klicken oder Kontrollkästchen aktivieren. Mit `closesDialog: true` wartet `click`, bis der Dialog geschlossen ist. |
| `confirmClick`   | `target`, `message`   | Klicken und die Rückfrage bei exakt passendem Text bestätigen                                                      |
| `fill`           | `target`, `value`     | Eingabefeld ausfüllen                                                                                              |
| `fillDate`       | `target`, `daysAhead` | Datum ab heute in UTC einsetzen, 0 bis 365 Tage im Voraus                                                          |
| `upload`         | `target`, `receipt`   | Einen PDF-Beispielbeleg hochladen, `paper` oder `health`                                                           |
| `download`       | `target`              | Buchungsexport starten und das ZIP auf CSV und XML prüfen                                                          |
| `selectOption`   | `target`, `value`     | Wert eines nativen Auswahlfelds wählen                                                                             |
| `press`          | `target`, `value`     | Taste wie `Enter` drücken                                                                                          |
| `expectVisible`  | `target`              | Auf ein sichtbares Element warten                                                                                  |
| `expectURL`      | `path`                | Auf einen konkreten internen Pfad warten                                                                           |

Wähle für `target` eine der folgenden Varianten.

- `role` mit einem Teil des zugänglichen Namens in `name`. Bei `spinbutton` ist der Name optional.
- `label`, `placeholder`, `text` oder `id` für einen exakten Treffer.
- `editRow` oder `selectRow` mit dem Text der Tabellenzeile, `columnFilter` mit der Spaltenüberschrift oder `checkbox` mit der Nummer des Kontrollkästchens.

Mit `scope: dialog` beschränkst du die Suche auf den geöffneten Dialog. `occurrence` wählt bei mehreren Treffern einen aus. Beide Nummerierungen beginnen bei 1. Für die Projektauswahl öffnet ein Klick das Feld, der nächste wählt die Option.

Die erste Kommentarzeile im Beispiel verbindet YAML-Editoren mit `process.schema.json`. Nach einer Änderung von `scripts/schema.ts` aktualisierst du das Editorschema mit `npm --prefix docs run schema` und formatierst es mit der im Backend festgelegten Biome-Version.

## Ausgabe und Fehler

- Die generierten Seiten in `docs/src/content/docs/anleitungen/` und die Videos samt Vorschaubildern in `docs/public/videos/` werden bei erfolgreicher Generierung mit Aufnahme ersetzt. Ändere ausschließlich die Quellen. Git ignoriert die Ausgaben.
- Fehler nennen Prozess, Browser und Schritt. Screenshots nach der Anmeldung liegen in `docs/.generated/errors/` und stehen bei CI-Fehlern drei Tage als Artefakt `documentation-errors` zur Verfügung.
- Die fertige Website liegt in `docs/dist/`. Mit `npm --prefix docs run check:site` prüfst du den Weg von der Startseite zu „Auslagenabrechnung anlegen“, den Anleitungstext und die mobile Ansicht.

## Veröffentlichung

Wähle unter **Settings → Pages → Build and deployment** die Quelle **GitHub Actions**. Erlaube unter **Settings → Environments → github-pages → Deployment branches and tags** den Branch `main` und füge eine eigene Regel vom Typ **Tag** mit dem Muster `v*.*.*` hinzu. Der Workflow veröffentlicht automatisch nur bei Tag-Pushes im Format `vX.Y.Z`, zum Beispiel `v3.3.0`.

Um die Docs ohne neuen Tag zu veröffentlichen, wähle unter **Actions → Build, Test & Migrate → Run workflow** den Branch `main` und aktiviere **Publish live docs from main and skip publishing Docker images**. Nach erfolgreicher CI ersetzt dieser Lauf die öffentliche Website. Die Produktionsimages werden für die Tests gebaut, aber nicht in die Registries hochgeladen.

Die CI prüft die YAML-Dateien und die Starlight-Metadaten schon während der Pakettests. Nach dem Bau der Produktionsimages laufen die Frontend-Migration und alle Anleitungen parallel. Bei Pull Requests entfällt die Aufnahme. Auf `main`, bei Tags und bei manuellen Läufen entstehen alle Videos. Fehler blockieren auch die Veröffentlichung der Docker-Images.

Bei beiden Veröffentlichungswegen ergänzt die CI Swagger und lädt die Website für GitHub Pages hoch. Die CI testet weder die Videowiedergabe noch Swagger. Starlight liegt unter `/abrechnung/`, Swagger unter `/abrechnung/api/` und die OpenAPI-Datei unter `/abrechnung/api/swagger.json`. Der nächste stabile Release ersetzt die gesamte Website.
