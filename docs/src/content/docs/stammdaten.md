---

title: Projekte, Konten und Kategorien
description: Richte die Zuordnung zur Buchhaltung ein, verteile die fachliche Prüfung und importiere mehrere Datensätze.
sidebar: { label: "Stammdaten und CSV" }
---

Mara kauft Papier für ein Seminar. Das **Projekt** sagt, wofür sie das Geld ausgegeben hat. Die **Kategorie** beschreibt die Art der Ausgabe. Über das **Sachkonto** landet die Ausgabe an der richtigen Stelle im Buchungsexport.

## Organisation und Buchhaltung verbinden

Öffne unter **Organisationen** den Eintrag mit dem Stift. Prüfe den Namen und unter **Buchungseinstellungen** gemeinsam mit der Buchhaltung die Konten für Forderungen, Verbindlichkeiten und Kursdifferenzen.

- Ordne die Reisekostenarten den vorgesehenen Konten zu. Prüfe bei aktiver Umsatzsteuererfassung die Steuersätze und Vorsteuerkonten.
- Hinterlege unter **Auszahlungskonten** für jedes verwendete Konto Name, Kontoinhaber und IBAN. Wenn ihr Bankbuchungen in den Export einschließt, braucht auch jedes dieser Konten ein Sachkonto.
- Lege fehlende Konten unter **Sachkonten** an. Verknüpfe anschließend unter **Kategorien** jede Kategorie mit ihrem Konto. Wähle, ob sie für Auslagen, Reisen oder beides verfügbar ist.

## Wer prüft ein Projekt?

1. Öffne **Projekte** und wähle **Projekt hinzufügen**. Gib eine eindeutige Kennung, die Organisation und einen verständlichen Namen an.
2. Soll „Sommerseminar“ zu „Seminare“ gehören? Wähle **Seminare** als **Übergeordnetes Projekt** innerhalb derselben Organisation.
3. Wähle bei Bedarf eine **Projektprüfperson**. Speichere und öffne das Projekt zur Kontrolle erneut.

Ohne eigene Prüfperson übernimmt das Unterprojekt die Zuständigkeit vom nächsten übergeordneten Projekt mit Prüfperson. Eine eigene Auswahl hat Vorrang. Gibt es auf keiner Ebene eine Prüfperson, gehen eingereichte Abrechnungen direkt zur abschließenden Prüfung.

**Bei einem Wechsel** kann sich auch die Zuständigkeit für offene fachliche Prüfungen ändern. Prüfe nach dem Speichern die betroffenen Unterprojekte und die Liste **Fachlich zu prüfen**.

[Projekt anlegen](../anleitungen/projekt-anlegen/) · [Projektprüfperson zuweisen](../anleitungen/projektpruefung-einrichten/)

## Viele Einträge per CSV anlegen

Lade im jeweiligen Bereich die **CSV Vorlage** herunter. Lass die ersten beiden Zeilen stehen und trage die Daten ab Zeile 3 ein. Formatiere Kennungen wie 001 als Text, damit die führenden Nullen erhalten bleiben.

| Import     | Worauf kommt es an?                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Sachkonten | Eindeutige Kontonummer und Name. Bestehende Konten bleiben unverändert.                                                          |
| Kategorien | Erst die Sachkonten importieren. In `ledgerAccount` steht die Kontonummer, in `for` steht `ExpenseReport`, `Travel` oder `both`. |
| Projekte   | Verwende in `organisation` den genauen Namen der vorhandenen Organisation.                                                       |
| Benutzer   | Trage bei `projects.assigned` die Projektkennung ein. Prüfe bei Anmeldung per E-Mail auch `fk.magiclogin`.                       |

Beginne mit einer kleinen Datei. **CSV Import** verarbeitet die ausgewählte Datei direkt. Kontrolliere danach die Liste. Wenn einzelne Zeilen fehlen, prüfe die Fehlermeldungen und gleiche die schon angelegten Einträge ab, bevor du weitere Daten importierst.
