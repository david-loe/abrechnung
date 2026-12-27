---

title: PDF-Berichte gestalten
description: Passe das Seitenlayout an und bestimme für jede Abrechnungsart, welche Angaben im PDF erscheinen.
sidebar: { label: "Druckeinstellungen" }
---

Öffne **Konfiguration → Druckeinstellungen**. Das Layout gilt für alle Berichte. Unter **Optionen** wählst du die Inhalte für Reisen, Auslagen, Krankenkosten und Vorschüsse einzeln aus.

## Seite, Schrift und Tabellen

Maße gibst du in PDF-Punkten an. 72 Punkte entsprechen 2,54 cm.

| Einstellung                  | Bedeutung und Vorgabe                                                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seitengröße                  | Breite und Höhe einer Seite. 595,28 × 841,89 Punkte entsprechen DIN A4 im Hochformat.                                                                                                          |
| Seitenrand                   | Abstand des Inhalts zum Seitenrand. 30 Punkte sind rund 1 cm.                                                                                                                                  |
| Zellenrand                   | Abstand in Tabellenzellen. **X** lässt seitlich Platz (2 Punkte), **Unten** unter dem Text (4 Punkte).                                                                                         |
| Schriftart und Schriftgrößen | **Inter** ist voreingestellt, **NotoSans** steht ebenfalls zur Wahl. **S** (9) gilt etwa für Detailtabellen, **M** (11) für die Zusammenfassung und **L** (16) für die Abrechnungsart im Kopf. |
| Textfarbe und Rahmenfarbe    | Farben für Schrift und Tabellenlinien als Hexwert, etwa `#000` für Schwarz oder `#555555` für Grau. Beide sind anfangs schwarz.                                                                |
| Rahmenstärke                 | Dicke der Tabellenlinien, voreingestellt ist 1 Punkt.                                                                                                                                          |

## Welche Angaben erscheinen im Bericht?

Bei einer neuen Installation sind alle Optionen angehakt. Möchtest du zum Beispiel Rückfragen ausblenden, aber den Hinweis für die Buchhaltung behalten, entferne nur den Haken bei **Kommentare**.

| Option                          | Inhalt                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Genehmigungs- und Prüfungsdaten | Wann und von wem der Vorgang genehmigt oder geprüft wurde, einschließlich einer fachlichen Freigabe.                  |
| Projekt                         | Kennung und Name im Kopf. Bei mehreren Projekten stehen die Kennungen weiterhin in der Zusammenfassung.               |
| Metainformationen               | Name der Person und je nach Abrechnung etwa Reisegrund und Ziel, Zeitraum, Wechselkurs oder Patient und Versicherung. |
| Zusätzliche Besitzer Details    | Das Feld **Zusätzliche Details** aus dem Benutzerkonto. Nur bei eingeschalteten Metainformationen verfügbar.          |
| Kommentare                      | Nachrichten zum Vorgang, etwa eine Rückfrage der Prüfstelle.                                                          |
| Bemerkungen                     | Die Spalte für Notizen zu einzelnen Auslagen und Etappen.                                                             |
| Buchungsvermerk                 | Der gesonderte Hinweis der Prüfstelle für die Buchhaltung.                                                            |

## Ergebnis kontrollieren

Wähle **Speichern** und öffne bei einer abgeschlossenen Testabrechnung **Bericht anzeigen**. Auch für ältere Vorgänge erzeugt die App die PDF beim Abruf neu. Prüfe lange Texte, Seitenumbrüche und angehängte Belege. Ausgeblendete Angaben können auf den Belegen selbst stehen.

Für den Versand per E-Mail hinterlegst du unter **Organisationen** die **E-Mail Adresse für Berichte**. Aktiviere unter **Verbindungseinstellungen → PDF via Email** den Versand und wähle die Sprache. Diese Sprache gilt auch für [PDFs per Webhook](../webhooks/), selbst bei ausgeschaltetem Mailversand.
