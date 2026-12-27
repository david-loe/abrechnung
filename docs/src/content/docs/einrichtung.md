---

title: Die Organisation einrichten
description: Ein Leitfaden für die erste Einrichtung, vom Administrationszugang bis zum erfolgreichen Probelauf.
sidebar: { label: "Ersteinrichtung" }
---

Am Ende dieses Leitfadens kann Mara einen Bon einreichen, Nina die Ausgabe für ihr Projekt freigeben und Lea die Abrechnung prüfen. Die Buchhaltung kann anschließend die Buchungen exportieren.

Du brauchst einen Administrationszugang. Wenn ihr selbst hostet, beginne mit der [Installation](../production-setup/). Bei einer gehosteten Installation erhältst du den Zugang von eurem Anbieter.

## In welcher Reihenfolge gehe ich vor?

1. **Anmeldung testen.** Richte unter **Verbindungseinstellungen** den Mailversand und eure [Anmeldeart](../einstellungen/) ein. Teste die Anmeldung in einem zweiten Browserfenster, bevor du den ersten Zugang schließt.
2. **Organisation prüfen.** Bei einer frischen Installation gibt es bereits eine Organisation, ein Projekt und Beispielkonten. Passe Namen und Buchungseinstellungen an. Hinterlege das Auszahlungskonto, wenn ihr Zahlungsdateien benötigt.
3. **Konten und Kategorien abstimmen.** Gehe die [Stammdaten](../stammdaten/) zusammen mit der Buchhaltung durch. Lege fehlende Sachkonten vor den zugehörigen Kategorien an.
4. **Projekte anlegen.** Verwende eindeutige Kennungen, die auch in der Buchhaltung bekannt sind. Ordne jedes Projekt einer Organisation zu. [Projekt im Video anlegen](../anleitungen/projekt-anlegen/)
5. **Konten für das Team einrichten.** Prüfe zuerst die Standardrechte. Lege dann Benutzer einzeln oder per CSV an und verteile die [Berechtigungen](../berechtigungen/). [Konto für die Prüfung einrichten](../anleitungen/benutzer-anlegen/)
6. **Prüfweg festlegen.** Soll Nina zuerst kontrollieren, ob Ausgaben zum Projekt gehören? Hinterlege sie im Projekt als **Projektprüfperson**. [Zuordnung im Video](../anleitungen/projektpruefung-einrichten/)
7. **Regeln festlegen.** Wähle die benötigten [Abrechnungsarten](../einstellungen/#projekte-und-rechte) und passe die [Reiseeinstellungen](../reiseeinstellungen/) an. Prüfe, wie lange ihr gebuchte und ungenutzte Vorgänge [aufbewahren](../aufbewahrung/) möchtet.

## Probelauf vor dem Start

Verwende eine Testinstallation mit fiktiven Daten und kontrollierten Empfängeradressen. Prüfe vorab, welche E-Mails und Webhooks ausgelöst werden können.

| Wer?          | Aufgabe                                     | Woran erkennst du den Erfolg?                                                 |
| ------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| Mara          | [Bon über 24,90 € einreichen](../auslagen/) | Die Abrechnung steht auf **In fachlicher Prüfung**.                           |
| Nina          | [Ausgabe fachlich freigeben](../pruefung/)  | Die Abrechnung verschwindet aus **Fachlich zu prüfen** und erscheint bei Lea. |
| Lea           | Eine Rückfrage stellen                      | Mara sieht den Kommentar und kann den Einkauf ergänzen.                       |
| Mara und Nina | Erneut einreichen und freigeben             | Lea erhält die korrigierte Fassung.                                           |
| Lea           | Prüfung abschließen                         | Der Bericht ist verfügbar und die Buchhaltung sieht den Vorgang.              |
| Buchhaltung   | [Buchungspaket prüfen](../buchhaltung/)     | Betrag und Projekt stimmen. Die Testdatei bleibt außerhalb des Bankprogramms. |

Wiederhole den Weg ohne Projektprüfperson. Die Ausgabe sollte direkt bei Lea ankommen. Kontrolliere die [Angaben im PDF-Bericht](../druckeinstellungen/). Prüfe auch mit einem normalen Konto, ob wirklich nur die vorgesehenen Aufgaben zugänglich sind.
