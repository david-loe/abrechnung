---

title: Hintergrundaufgaben und Aufbewahrung
description: Prüfe fehlgeschlagene Aufgaben, plane die Aktualisierung der Pauschalen und steuere die automatische Löschung.
sidebar: { label: "Integrationen und Wartung" }
---

## Eine E-Mail fehlt oder eine Übertragung ist fehlgeschlagen

1. Öffne **Integrationen → Worker-Jobs**. Filtere nach Status und suche den Auftrag zum passenden Zeitpunkt.
2. Öffne die Zeile. Vergleiche Fehlermeldung, Anzahl der Versuche und Ergebnis. Prüfe bei fehlenden E-Mails die SMTP-Einstellungen, bei einem Webhook die Zieladresse und die Antwort des Empfängers.
3. Behebe die Ursache. Prüfe vor einem neuen Versuch, ob die Nachricht oder die Daten bereits angekommen sind. Bei fehlgeschlagenen Aufträgen kannst du **Erneut ausführen** wählen.
4. Aktualisiere die Liste und prüfe das Ergebnis. Bleiben viele Aufgaben liegen, kontrolliere im [Serverbetrieb](../betrieb/) den Worker und Redis.

## Pauschalen automatisch aktualisieren

Öffne **Pauschalen-Sync**, aktiviere den Zeitplan und wähle den gewünschten Ausführungszeitpunkt. Speichere und kontrolliere nach dem nächsten Lauf die Aufgabe unter **Worker-Jobs**. Prüfe bei einem häufigen Reiseziel unter **Länder**, ob für das Reisedatum ein gültiger Eintrag vorhanden ist.

## Ein anderes System benachrichtigen

Wähle unter **Webhooks** die Schaltfläche **Webhook hinzufügen**. Gib dem Eintrag einen eindeutigen Namen. Wähle die Abrechnungsarten und den Status, bei dem die Nachricht ausgelöst werden soll. Hinterlege die mit dem Empfänger vereinbarte URL, Methode und die benötigten Felder. Prüfe, welche Daten den Server verlassen.

Teste mit einer fiktiven Abrechnung am vorgesehenen Testziel. Vergleiche den Eintrag unter **Worker-Jobs** mit dem Eingang im Zielsystem. Soll ein System Daten selbst abrufen, findest du die verfügbaren Endpunkte in der [REST-API](../api/).

## Wann werden Abrechnungen gelöscht?

Unter **Aufbewahrungsrichtlinien** legst du Zeitplan und Fristen in Tagen fest. Für die Frist zählt die letzte Änderung am Vorgang. Jede Löschfrist ist bei einer neuen Installation auf **0** gesetzt. Damit ist die jeweilige automatische Löschung ausgeschaltet.

| Einstellung                           | Betroffene Vorgänge                         |
| ------------------------------------- | ------------------------------------------- |
| Gebuchte Vorgänge                     | Gebuchte Reisen, Auslagen und Krankenkosten |
| Ungenutzte genehmigte Reisen          | Reisen im Status **Genehmigt**              |
| Ungenutzte Auslagen und Krankenkosten | Abrechnungen im Status **In Arbeit**        |

Eine Vorwarnung per E-Mail lässt sich gesondert einstellen. **0** schaltet hier nur die Vorwarnung aus. Vorschüsse fallen nicht unter diese drei Löschregeln.

:::caution[Vor dem ersten Löschlauf]
Stimme die Fristen mit den Verantwortlichen ab. Sichere benötigte Berichte und prüfe die Datensicherung, bevor du die Regeln aktivierst. Die Löschung kann schon beim nächsten Lauf ältere Vorgänge erfassen.
:::

## Auslastung und Fehlerkorrektur

**Statistiken** zeigt die Nutzung der Abrechnungsarten sowie die Belegung von Datenbank und Dateisystem. Prüfe bei starkem Wachstum zunächst, welche Daten zunehmen.

Unter **Admin Tools** findest du einen Vorgang über seine Referenz. Die Werkzeuge erlauben Änderungen an Name, Person und Projekt unabhängig vom Status. Kontrolliere vor einer Korrektur die Referenz und stimme Änderungen an gebuchten Vorgängen mit der Buchhaltung ab. Nutze für gewöhnliche Rückfragen die [Rückgabe in der Prüfung](../pruefung/).
