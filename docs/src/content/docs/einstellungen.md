---

title: Anmeldung und Einstellungen
description: Verbinde eure Anmeldung, richte E-Mails ein und lege fest, welche Funktionen das Team nutzen kann.
---

## Anmeldung und E-Mail einrichten

Öffne **Verbindungseinstellungen**. Verwende die Zugangsdaten und Adressen, die du von eurer IT erhalten hast.

| Anmeldeart             | Was du einrichtest                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-Mail mit Anmeldelink | Hinterlege unter **SMTP** Server, Port, Absenderadresse und die passende Anmeldung. Prüfe am Benutzerkonto **Magic Login Email**. An diese Adresse geht der Link. |
| Microsoft              | Trage Client-ID, Client-Secret und Tenant ein. Hinterlege die angezeigte Callback-URL bei der registrierten Anwendung.                                            |
| OpenID Connect (OIDC)  | Hinterlege Server, Client-ID und Client-Secret. Verwende beim Anbieter die angezeigte Callback-URL und die Bereiche `openid email profile`.                       |
| LDAP                   | Trage URL und Bind-Daten ein. Prüfe Suchbasis, Filter und die Zuordnung von Benutzerkennung, Name und E-Mail-Adresse anhand eines Testkontos.                     |

Wähle unter **Anzeigeeinstellungen** aus, welche Anmeldemöglichkeiten auf der Startseite erscheinen. Aktiviere hier auch Passkeys, wenn ihr sie verwenden möchtet. Die Personen richten ihre Passkeys anschließend in den [Benutzereinstellungen](../erste-schritte/) ein.

**Funktionstest** – Melde dich in einem privaten Browserfenster mit einem Testkonto an. Prüfe anschließend dessen Namen und Rechte. Bei einem fehlenden Anmeldelink kontrolliere zuerst die hinterlegte Adresse und dann unter [Worker-Jobs](../integrationen/) den Mailversand.

## Funktionen für das Team auswählen

- **Abrechnungsarten** – Unter **Einstellungen** bedeutet ein Häkchen bei **Abrechnungsarten deaktivieren**, dass der Bereich ausgeblendet ist. Für Krankenkosten entfernst du dort den Haken, hinterlegst unter **Krankenversicherungen** Namen und E-Mail und vergibst die [passenden Rechte](../berechtigungen/).
- **Neue Konten** – Prüfe die **Standard Zugriffsrechte** vor dem ersten Import. Passe die Rechte bestehender Konten unter **Benutzer** an.
- **Vorschüsse** – Über **Passende Vorschüsse automatisch auswählen** legst du fest, ob die App verfügbare Vorschüsse für das gewählte Projekt vorab einträgt.
- **Währungen** – Prüfe die benötigten Einträge unter **Währungen**. Wähle unter **Wechselkursanbieter** den für eure Abrechnung vorgesehenen Anbieter.

## Reiseregeln festlegen

Öffne **Reisekostenabrechnungseinstellungen** und wähle bei mehreren Organisationen zuerst die gewünschte Organisation. Das angezeigte Basisland bestimmt die Reiseregeln. Kläre vorab, ob nachträgliche Anträge erlaubt sind, wie weit Fahrtzeiten vom beantragten Zeitraum abweichen dürfen und bei welchen Fahrten ihr einen Fahrzeugschein verlangt. Prüfe die Kilometersätze und die Kürzungen für gestellte Mahlzeiten.

Ändert sich ein Kilometersatz zum 1. Januar, setze **Gültig bis** für die bisherigen Sätze auf den 31. Dezember. Lege einen weiteren Zeitraum mit **Gültig ab** 1. Januar an. Das Enddatum kann offenbleiben. Für jede Etappe zählt der Abfahrtstag. Die Zeiträume dürfen sich nicht überschneiden.

Beim Anlegen einer Abrechnung legt das Hauptprojekt die Organisation dauerhaft fest. Innerhalb dieser Organisation kannst du das Hauptprojekt wechseln. Kostenpositionen und Vorschüsse kannst du wie bisher über mehrere Organisationen verteilen.

Kontrolliere unter **Länder** die Einträge für eure Reiseziele. Für die Aktualisierung der Pauschalen gibt es den [Pauschalen-Sync](../integrationen/). Teste die Einstellungen mit einer bekannten Reise und vergleiche die Tagesbeträge und die Gesamtsumme.

## Darstellung und Berichte

Unter **Anzeigeeinstellungen** passt du unter anderem Sprache, Symbole und Hilfekontakte an. Prüfe unter **Druckeinstellungen** das Layout der Berichte. Öffne anschließend eine abgeschlossene Testabrechnung über **Bericht anzeigen** und kontrolliere auch einen mehrseitigen Beleg.

Soll die Organisation PDF-Berichte per E-Mail erhalten, prüfe die Berichtsadresse unter **Organisationen** und den Versand unter **Verbindungseinstellungen**. Teste den Empfang mit einer fiktiven Abrechnung.
