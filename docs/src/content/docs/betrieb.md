---

title: Sicherungen, Updates und Fehlersuche
description: Sichere eine selbst betriebene Installation, prüfe die Wiederherstellung und begleite ein Update.
sidebar: { label: "Laufender Betrieb" }
---

Die Befehle gelten für die [Produktionsinstallation](../production-setup/) mit Docker Compose und der MongoDB-Datenbank `abrechnung`. Führe sie im Verzeichnis der Installation aus. Wenn ihr eine externe Datenbank verwendet, nutze das Sicherungsverfahren eures Anbieters.

## Daten sichern

Plane einen Zeitpunkt ohne Änderungen an Abrechnungen und ohne laufende Hintergrundaufträge. Das folgende Beispiel sichert die Anwendungsdaten einschließlich der Belege. Wähle einen Speicherort mit ausreichend Platz.

```sh
umask 077
archiv="abrechnung-$(date +%Y%m%d-%H%M%S).archive"
docker compose exec -T db mongodump --db abrechnung --archive > "$archiv" &&
  test -s "$archiv" && echo "Archiv erstellt: $archiv"
```

Prüfe die Ausgabe auf Fehler. Eine Datei allein belegt noch keine erfolgreiche Sicherung. Bewahre das Archiv geschützt und getrennt vom Server auf. Sichere auch die Compose-Datei, die `.env`, eigene Konfigurationsdateien und die eingesetzten Image-Versionen. Das MongoDB-Archiv enthält keine Redis-Warteschlange.

## Wiederherstellung testen

Verwende ein eigenes Compose-Projekt mit einem neuen, leeren Datenbank-Volume. Starte dort nur die Datenbank. Die Variable `archiv` verweist auf die zuvor erstellte Datei.

```sh
probe="abrechnung-probe-$(date +%Y%m%d%H%M%S)"
docker compose -p "$probe" up -d db
docker compose -p "$probe" exec -T db mongosh --quiet --eval 'db.runCommand({ping: 1})'
```

Warte, bis die Datenbank mit `ok: 1` antwortet. Spiele das Archiv in dieses Testprojekt ein.

```sh
docker compose -p "$probe" exec -T db mongorestore --archive --stopOnError < "$archiv"
docker compose -p "$probe" exec -T db mongosh abrechnung --quiet --eval 'db.getCollectionNames()'
docker compose -p "$probe" down
```

Prüfe die Anzahl wiederhergestellter Dokumente und die Liste der Sammlungen. **down** lässt das Test-Volume bestehen. Behandle es wie das Archiv. Für einen vollständigen Probelauf verwende eine isolierte Installation mit eigenen Adressen, ohne ausgehende E-Mails oder Webhooks. Öffne dort eine bekannte Abrechnung samt Beleg und vergleiche Betrag und Status mit dem Original.

## Update durchführen

1. Prüfe die [Versionshinweise](https://github.com/david-loe/abrechnung/releases). Für Installationen vor Version 2.6.3 ist zunächst der Zwischenschritt auf 2.6.3 erforderlich.
2. Plane ein Wartungsfenster. Notiere die laufenden Versionen und prüfe eine aktuelle Sicherung. Vergleiche eure Compose-Datei mit der Vorlage für die Zielversion.
3. Verwende zusammengehörige Versionen für Frontend, Backend und Worker. Der Worker verwendet dasselbe Image wie das Backend. Die mitgelieferten Tags `:3` bleiben innerhalb der Hauptversion 3.
4. Lade die Images und starte die Dienste mit der neuen Konfiguration. Das Backend führt erforderliche Datenmigrationen beim Start aus.

```sh
docker compose pull backend frontend worker
docker compose up -d
docker compose ps
docker compose logs --tail=100 backend worker
```

Prüfe die Anmeldung, einen vorhandenen Bericht mit Beleg und die **Worker-Jobs**. Schlägt eine Migration fehl, halte den Zugriff geschlossen und prüfe die erste Fehlermeldung. Kläre vor einem Rückwechsel, welche Daten bereits geändert wurden. Für die Wiederherstellung brauchst du die zueinander passenden Daten und Images.

## Wo suche ich bei einem Fehler?

| Beobachtung                                  | Erste Prüfung                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Anmeldeseite erreichbar, Anmeldung scheitert | Stimmen die öffentlichen URLs, die Rücksprungadresse des Anbieters und die [Verbindungseinstellungen](../einstellungen/)? |
| Oberfläche lädt, Daten fehlen                | Prüfe **backend** und **db** mit `docker compose ps` sowie die Backend-Protokolle.                                        |
| Mails oder Webhooks kommen nicht an          | Prüfe **worker**, **redis** und die [Auftragsdetails](../integrationen/).                                                 |
| Speicherplatz wird knapp                     | Öffne **Statistiken**. Vergleiche Datenbankgröße, Dateisystem und lokal abgelegte Sicherungen.                            |

Entferne vor der Weitergabe von Protokollen Anmeldelinks, Zugangsdaten und personenbezogene Angaben.
