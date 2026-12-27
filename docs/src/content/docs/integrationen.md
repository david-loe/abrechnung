---

title: Integrationen und Wartung
description: Prüfe fehlgeschlagene Aufgaben, plane die Aktualisierung der Pauschalen und überwache den laufenden Betrieb.
sidebar: { label: "Hintergrundaufgaben" }
---

## Eine E-Mail fehlt oder eine Übertragung ist fehlgeschlagen

1. Öffne **Integrationen → Worker-Jobs**. Filtere nach Status und suche den Auftrag zum passenden Zeitpunkt.
2. Klappe die Zeile über den Pfeil links auf. Vergleiche Fehlermeldung, Anzahl der Versuche und Resultat. Prüfe bei fehlenden E-Mails die SMTP-Einstellungen, bei einem Webhook die Zieladresse und die Antwort des Empfängers.
3. Behebe die Ursache. Prüfe vor einem neuen Versuch, ob die Nachricht oder die Daten bereits angekommen sind. Bei fehlgeschlagenen Aufträgen kannst du **Erneut ausführen** wählen.
4. Aktualisiere die Liste und prüfe das Ergebnis. Bleiben viele Aufgaben liegen, kontrolliere im [Serverbetrieb](../betrieb/) den Worker und Redis.

## Pauschalen automatisch aktualisieren

Öffne **Pauschalen-Sync**, aktiviere den Zeitplan und wähle den gewünschten Ausführungszeitpunkt. Speichere und kontrolliere nach dem nächsten Lauf die Aufgabe unter **Worker-Jobs**. Prüfe bei einem häufigen Reiseziel unter **Länder**, ob für das Reisedatum ein gültiger Eintrag vorhanden ist.

## Ein anderes System benachrichtigen

Mit einem Webhook meldet die App zum Beispiel den Abschluss einer Prüfung an euer Archiv. Die Anleitung für [Paperless-ngx](../webhooks/) zeigt, wie du den PDF-Bericht samt Belegen mitschickst. Soll ein System Daten selbst abrufen, findest du die verfügbaren Endpunkte in der [REST-API](../api/).

## Wann werden Abrechnungen gelöscht?

Über die [Aufbewahrungsrichtlinien](../aufbewahrung/) steuerst du die automatische Löschung gebuchter und ungenutzter Vorgänge. Bei einer neuen Installation ist die Löschung ausgeschaltet.

## Auslastung und Fehlerkorrektur

**Statistiken** zeigt die Nutzung der Abrechnungsarten sowie die Belegung von Datenbank und Dateisystem. Prüfe bei starkem Wachstum zunächst, welche Daten zunehmen.

Unter **Admin Tools** findest du einen Vorgang über seine Referenz. Die Werkzeuge erlauben Änderungen an Name, Person und Projekt unabhängig vom Status. Kontrolliere vor einer Korrektur die Referenz und stimme Änderungen an gebuchten Vorgängen mit der Buchhaltung ab. Nutze für gewöhnliche Rückfragen die [Rückgabe in der Prüfung](../pruefung/).
