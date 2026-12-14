# Anleitungen mit Starlight und Playwright

Eine Datei in `docs/processes/` beschreibt den Ablauf, den Text der Anleitung und die erwarteten Ergebnisse. Das [Beispiel für Auslagen](processes/auslagenabrechnung-anlegen.yaml) erstellt eine echte Abrechnung in einer temporären Installation. Das Video beginnt nach der Anmeldung.

## Handbuch bearbeiten

Die Startseite und die Kapitel zu Reisekosten, Auslagen, Hosting und Produktionsbetrieb stammen aus [abrechnung-doc](https://github.com/david-loe/abrechnung-doc/tree/cdcc2e64897e18e1547bb55bc15471c6fbf3788e). Pflege diese Inhalte direkt in `docs/src/content/docs/` und die Navigation in `docs/astro.config.mjs`. Die Installationsanleitung bindet `deploy-compose.yml` aus demselben Checkout ein. Der Unterordner `anleitungen/` bleibt für automatisch erzeugte Seiten reserviert.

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

`generate` baut die beiden Produktionsimages und startet eine eigene Compose-Umgebung aus der Produktionskonfiguration. Die Dienste teilen sich eine interne Verbindung über Loopback. Die Umgebung verwendet eine temporäre Konfiguration, eigene Volumes und keine Host-Ports. Nach dem Durchlauf entfernt das Skript die zugehörigen Dienste und Volumes. Die laufende Entwicklungsversion bleibt unberührt.

Für wiederholte Aufnahmen mit bereits gebauten Images desselben Stands kannst du beide Namen angeben.

```bash
DOCS_BACKEND_IMAGE=abrechnung-docs-backend:local \
DOCS_FRONTEND_IMAGE=abrechnung-docs-frontend:local \
npm --prefix docs run generate
```

## Einen Ablauf hinzufügen

1. Kopiere das Beispiel nach `docs/processes/<id>.yaml`. Wähle eine eindeutige ID aus Kleinbuchstaben, Ziffern und Bindestrichen. Der Dateiname bestimmt zusammen mit der ID die URL unter `anleitungen/<id>/`.
2. Beschreibe Ziel, Voraussetzungen und Ergebnis auf Deutsch. `category` gruppiert die Seiten in der Navigation. Kleinere Werte von `order` stehen weiter oben.
3. Verwende `fixture: expense-report-user` für ein reguläres Konto mit der Berechtigung für eigene Auslagen und dem Projekt „001 Büroorganisation“. Jeder Prozess erhält in jedem Browser ein eigenes Konto. Ergänze weitere Rollen im Seed-Skript und im Schema. Verwende ausschließlich fiktive Daten. Die Texte, Eingaben und sichtbaren Kontoinformationen erscheinen öffentlich.
4. Setze `startPath` auf einen internen Pfad wie `/user`. Beschreibe jede Bedienhandlung mit `title`, `instruction` und einer Liste von `actions`. Die Anleitung und die Videoeinblendungen übernehmen denselben Wortlaut. Die Lesedauer folgt der Textlänge. Mit `durationMs` kannst du pro Schritt zwischen 1 und 30 Sekunden vorgeben. Die Zeit für Bedienung und Darstellung kann den Wert überschreiten.
5. Prüfe das Ergebnis aus Nutzersicht. Für eine neu angelegte Auslagenabrechnung prüft `verifyDraft` anhand der ID aus der Detail-URL zusätzlich Name, Projektkennung und Status über die API.

| Aktion           | Felder            | Verhalten                                |
| ---------------- | ----------------- | ---------------------------------------- |
| `click`, `check` | `target`          | Klicken oder Kontrollkästchen aktivieren |
| `fill`           | `target`, `value` | Eingabefeld ausfüllen                    |
| `selectOption`   | `target`, `value` | Wert eines nativen Auswahlfelds wählen   |
| `press`          | `target`, `value` | Taste wie `Enter` drücken                |
| `expectVisible`  | `target`          | Auf ein sichtbares Element warten        |
| `expectURL`      | `path`            | Auf einen konkreten internen Pfad warten |

Ein Ziel verwendet entweder `role` und `name` oder genau eines der Felder `label`, `placeholder` und `text`. Rollen verwenden einen Teil des zugänglichen Namens, die übrigen Angaben den exakten Text. Bei gleichnamigen Schaltflächen lässt sich die Suche mit `scope: dialog` auf den geöffneten Dialog beschränken. Für die Projektauswahl der App öffnet ein Klick das Feld, der nächste wählt die Option.

Die erste Kommentarzeile im Beispiel verbindet YAML-Editoren mit `process.schema.json`. Nach einer Änderung von `scripts/schema.ts` aktualisierst du das Editorschema mit `npm --prefix docs run schema` und formatierst es mit der im Backend festgelegten Biome-Version.

## Ausgabe und Fehler

- Die generierten Seiten in `docs/src/content/docs/anleitungen/` und die Videos samt Vorschaubildern in `docs/public/videos/` werden bei erfolgreicher Generierung ersetzt. Ändere ausschließlich die Quellen. Git ignoriert die Ausgaben.
- Fehler nennen Prozess, Browser und Schritt. Screenshots nach der Anmeldung liegen in `docs/.generated/errors/` und stehen bei CI-Fehlern drei Tage als Artefakt `documentation-errors` zur Verfügung.
- Die fertige Website liegt in `docs/dist/`. Die CI prüft die Website einschließlich Swagger mit `npm --prefix docs run check:site -- --api`.

## Veröffentlichung

Vor der ersten Veröffentlichung unter **Settings → Pages → Build and deployment** die Quelle **GitHub Actions** wählen. In **Settings → Environments → github-pages** die Freigabe für Versions-Tags einrichten. Die Workflow-Prüfung akzeptiert ausschließlich Tag-Pushes im Format `vX.Y.Z`, zum Beispiel `v3.2.4`.

Pull Requests, `main`, Tags und manuelle CI-Läufe bauen und prüfen die Dokumentation. Ein Fehler blockiert auch die Veröffentlichung der Docker-Images. Nur ein erfolgreicher stabiler Tag veröffentlicht das geprüfte Pages-Artefakt. Starlight liegt unter `/abrechnung/`, Swagger unter `/abrechnung/api/` und die OpenAPI-Datei unter `/abrechnung/api/swagger.json`. Der nächste stabile Release ersetzt die gesamte Website.
