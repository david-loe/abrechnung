---

title: Anmeldung und allgemeine Einstellungen
description: Richte die Anmeldung ein und lege fest, welche Projekte, Rechte und Abrechnungsarten das Team nutzen kann.
sidebar: { label: "Allgemeine Einstellungen" }
---

Mit dem Recht **Administrator** findest du unter **Konfiguration** die allgemeinen Einstellungen, [Reiseregeln](../reiseeinstellungen/) und [Druckeinstellungen](../druckeinstellungen/). Speichere deine Änderungen in jedem Bereich einzeln.

## Anmeldung und E-Mail einrichten

Öffne **Verbindungseinstellungen**. Verwende die Zugangsdaten und Adressen, die du von eurer IT erhalten hast.

| Anmeldeart             | Was du einrichtest                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-Mail mit Anmeldelink | Hinterlege unter **SMTP** Server, Port, Absenderadresse und die passende Anmeldung. Prüfe am Benutzerkonto **Magic Login Email**. An diese Adresse geht der Link. |
| Microsoft              | Trage Client-ID, Client-Secret und Tenant ein. Hinterlege die angezeigte Callback-URL bei der registrierten Anwendung.                                            |
| OpenID Connect (OIDC)  | Hinterlege Server, Client-ID und Client-Secret. Verwende beim Anbieter die angezeigte Callback-URL und die Bereiche `openid email profile`.                       |
| LDAP                   | Trage URL und Bind-Daten ein. Prüfe Suchbasis, Filter und die Zuordnung von Benutzerkennung, Name und E-Mail-Adresse anhand eines Testkontos.                     |

Unter **Anzeigeeinstellungen** legst du Sprache, Symbole, Hilfekontakte und die sichtbaren Anmeldemöglichkeiten fest. Aktiviere hier auch Passkeys, wenn ihr sie verwenden möchtet. Die Personen richten ihre Passkeys anschließend in den [Benutzereinstellungen](../erste-schritte/) ein.

**Funktionstest** – Melde dich in einem privaten Browserfenster mit einem Testkonto an. Prüfe anschließend dessen Namen und Rechte. Bei einem fehlenden Anmeldelink kontrolliere zuerst die hinterlegte Adresse und dann unter [Worker-Jobs](../integrationen/) den Mailversand.

## Projekte und Rechte

Öffne **Konfiguration → Einstellungen**. Die ersten beiden Schalter betreffen die Projektauswahl beim Einreichen.

| Einstellung                                          | Was bewirkt ein Häkchen?                                                                                                                                  |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Benutzer können ALLE Projekte sehen                  | Wer nur einreicht, hat die freie Projektwahl. Ohne Haken stehen nur die zugewiesenen Projekte zur Auswahl.                                                |
| Projektnamen nur bei zugewiesenen Projekten anzeigen | Bei freier Auswahl erscheint für andere Projekte nur die Kennung, etwa `001`. Das Projekt bleibt auswählbar.                                              |
| Standard Zugriffsrechte                              | Neue Konten erhalten die ausgewählten [Rechte](../berechtigungen/). Bestehende Konten änderst du unter **Benutzer**.                                      |
| Abrechnungsarten deaktivieren                        | Auf **Home** verschwindet der angekreuzte Bereich. Die bisherigen Vorgänge bleiben erhalten. Bei einer neuen Installation sind Krankenkosten deaktiviert. |

Wer genehmigt, abschließend prüft, bucht, Benutzer und Projekte anlegt oder die App verwaltet, sieht weiterhin die vollständige Projektliste. Zuständigkeiten begrenzt du über [Betreute Projekte](../berechtigungen/#welche-projekte-sieht-die-person).

Für **Krankenkosten** entfernst du den Haken bei **Abrechnungsarten deaktivieren**, hinterlegst unter **Krankenversicherungen** Namen und E-Mail-Adresse und vergibst die passenden Rechte.

## Vorschüsse, Belege und Wechselkurse

- **Passende Vorschüsse automatisch auswählen** trägt offene, genehmigte Vorschüsse der Person für das gewählte Projekt vorab ein. Bei einer Auslagenabrechnung in Fremdwährung müssen sie zur Währung passen. Die Auswahl lässt sich vor dem Speichern ändern.
- **Uploadtoken Ablaufzeit** bestimmt, wie lange der QR-Code für den [Handyupload](../belege/#der-bon-liegt-neben-der-tastatur) gilt. Die Vorgabe von 600 Sekunden entspricht zehn Minuten. Bei `0` läuft der Code sofort ab.
- **Wechselkursanbieter** legt die Quelle für die Umrechnung in Euro fest. **Frankfurter** fragt den Kurs für den jeweiligen Tag ab, **InforEuro** den Monatskurs. Prüfe unter **Währungen**, ob die benötigten Währungen vorhanden sind.

## Wer darf abgeschlossene Vorgänge löschen?

Mit **Verhindern, dass Eigentümer Abrechnungen nach Abschluss der Überprüfung löschen** sperrst du das Löschen eigener Reisen, Auslagen und Krankenkosten ab **Prüfung abgeschlossen**. Der Schutz gilt auch nach der Buchung.

Bei ausgeschaltetem Schutz können Personen auch eigene genehmigte Vorschüsse löschen, sobald diese gebucht und vollständig verrechnet sind. Die [automatischen Löschfristen](../aufbewahrung/) gelten unabhängig von diesem Schalter.
