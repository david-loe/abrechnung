# Basisland und Basiswährung einer Organisation

[Diskussion #673](https://github.com/david-loe/abrechnung/discussions/673) beschreibt, welche Unterschiede bei einer österreichischen Reisekostenabrechnung relevant werden können. Der erste Schritt trennt die Auswahl der Regeln von den Reisedaten. Aktiv sind ausschließlich das deutsche Regelwerk und EUR. Belege in anderen Währungen bleiben möglich.

## Welche Angabe entscheidet worüber?

| Angabe                        | Beispiel          | Verwendung                                                                       |
| ----------------------------- | ----------------- | -------------------------------------------------------------------------------- |
| Basisland der Organisation    | DE                | Bestimmt das Regelwerk und damit den Pauschalenkatalog.                          |
| Reiseziel und Ort             | Frankreich, Paris | Bestimmen innerhalb des gewählten Katalogs den Satz für den jeweiligen Reisetag. |
| Basiswährung der Organisation | EUR               | Bestimmt die Einheit für Projektbudget, Saldo, Erstattungen und Buchungen.       |
| Belegwährung                  | USD               | Bestimmt zusammen mit dem Datum und der Basiswährung den Wechselkurs.            |

Jede Organisation hat eigene [Reisekosteneinstellungen](../common/types.ts) unter `travelSettings`. Das darin enthaltene `baseCountry` wählt das Regelwerk. Beim Anlegen eines Projekts übernimmt der Server die Basiswährung der Organisation unveränderlich für Budget und Saldo.

Reisen, Auslagen, Krankenkosten und Vorschüsse erhalten beim Anlegen die Organisation ihres Hauptprojekts als feste `organisation`. Ein Wechsel des Hauptprojekts ist innerhalb dieser Organisation möglich. Solange ein Projekt als Hauptprojekt verwendet wird, bleibt auch seine Organisation fest. Die Zuordnung bestimmt unter anderem die Reiseregeln, das Berichtslogo und die Berichtsadresse.

Kostenpositionen und Vorschüsse können weiterhin aus anderen Organisationen stammen. Die bisherigen Prüfungen der Basiswährungen und Berechtigungen gelten unverändert. Für eine Fahrt von Organisation A gilt beispielsweise der Kilometersatz von A, auch wenn ein Projekt von B die Kosten trägt.

## Berechnung und Pauschalen

1. Der [TravelCalculator](../common/travel/calculator.ts) sortiert die Etappen für die Abrechnung, prüft Konflikte und ermittelt Fortschritt und beruflichen Anteil. Vorschau und Server wählen über [travelRules](../common/travel/rules.ts) dieselbe Implementierung für das Basisland in den Reisekosteneinstellungen der Berichtsorganisation.
2. Das Regelwerk erhält die gesamte Reise mit Etappen, Orten und Eingaben der einzelnen Tage. Es bestimmt die Zuordnung zu Tagen und Ländern, Verpflegung, Übernachtungen und Erstattung für das eigene Fahrzeug. Die [deutsche Implementierung](../common/travel/rules/de.ts) enthält die heutigen Zeitgrenzen und Kürzungen. Ein weiteres Regelwerk kann die Etappen zeitlich anders aufteilen.
3. Ein Reiseziel enthält pro Basisland einen eigenen [Pauschalenkatalog](../common/types.ts). Für eine Reise nach Österreich mit deutschem Basisland liest die Berechnung im Datensatz `AT` die Tabelle `lumpSums.DE.rates`. Auch der Satz für Deutschland als Reiseziel gehört zum deutschen Katalog. Ein österreichischer Katalog würde für beide Ziele eigene Werte liefern.
4. Jeder Katalog besitzt eigene Gültigkeitszeiträume, Ortsausnahmen und Verweise auf andere Ziele. `LumpSumTable<Rate>` lässt die Betragsfelder offen. Nur `GermanLumpSum` gibt `catering8`, `catering24` und `overnight` vor. Die deutsche Regel löst Verweise und das konfigurierte Ersatzland ausschließlich innerhalb von `DE` auf. Zyklen führen zu einem Fehler.

Pro Berechnung lädt der Rechner jedes benötigte Land höchstens einmal. Er speichert auch laufende Abfragen bis zum Ende der Berechnung. So können parallele Abrechnungen unterschiedliche Daten verwenden. Der [Import](../backend/integrations/lumpSums/sync.ts) liest die vorhandenen Anfangsdaten in einer Abfrage und ergänzt neuere Zeiträume gesammelt. Er schreibt ausschließlich in `lumpSums.DE.rates` und erhält lokal bearbeitete Sätze.

### Entfernungspauschalen

Jeder Eintrag in `travelSettings.distanceRefunds` enthält die Sätze für alle Fahrzeugarten, ein Anfangsdatum `validFrom` und ein optionales Enddatum `validUntil`. Beide Grenzen gehören zum Zeitraum. Ein offener Zeitraum hat `validUntil: null`. Die Zeiträume dürfen sich nicht überschneiden. Für jede Fahrt zählt der Abfahrtstag der Etappe nach der UTC-Datumslogik der Reise. Fehlt für diesen Tag ein Satz, muss die Lücke vor dem Speichern der Fahrt geschlossen werden. Ein ausdrücklich eingetragener Satz von null ist gültig.

### Mehrere Länderanteile an einem Tag

In [TravelDay](../common/types.ts) gelten der Reisezweck und die Angaben zu gestellten Mahlzeiten für den Tag. `lumpSums.catering` enthält die berechneten Anteile. Jeder Anteil hat sein eigenes Land, gegebenenfalls einen abweichenden Ort (`special`), den Schlüssel des Satzes (`rate`) und den fertigen Betrag (`refund.amount`). Ein optionaler Bruch `fraction` mit ganzzahligem Zähler und Nenner dokumentiert, welcher Anteil des Satzes angesetzt wurde. Summen, Buchungen und Exporte verwenden den fertigen Betrag. Die Übernachtung unter `lumpSums.overnight` hat ein eigenes Land und wird einmal berücksichtigt.

Die deutsche Berechnung liefert höchstens einen Verpflegungsanteil mit `catering8` oder `catering24`. Ein künftiges Regelwerk könnte bei mehr als drei Stunden je angefangener Stunde ein Zwölftel ansetzen. In diesem Beispiel ergäben drei Stunden und eine Minute vier Zwölftel. Für einen Tag mit zwei Ländern könnten die Ergebnisse so aussehen. Die Beträge sind frei gewählt.

| Land | Satz  | Zähler | Nenner | Erstattung |
| ---- | ----- | -----: | -----: | ---------: |
| AT   | daily |      4 |     12 |  10,00 EUR |
| DE   | daily |      3 |     12 |   8,25 EUR |

Die genaue Aufteilung von Reisezeiten, die Behandlung der Mindestdauer und die Rundung gehören in das jeweilige Regelwerk. Eine automatische österreichische Berechnung ist noch offen.

## Umstieg bestehender Installationen

Die [Initialisierung](../backend/migrations.ts) läuft vor der ersten Synchronisation. Sie kopiert die bisherigen globalen Einstellungen in jede Organisation. Für die bisherigen Kilometersätze beginnt der offene Zeitraum am 01.01.1900. Die Initialisierung ergänzt fehlende Basiswährungen mit EUR, verschiebt das Basisland in die Reisekosteneinstellungen und entfernt es vom Projekt. Sie übernimmt für alle Berichte einschließlich der Historie die Organisation des Hauptprojekts. Ist eine Zuordnung unmöglich, nennt die Fehlermeldung die betroffene Sammlung und die Berichts-ID.

Für gespeicherte Reisetage werden Land und Ort den einzelnen Pauschalen zugeordnet. Die bisherigen Ländertabellen liegen anschließend unter `lumpSums.DE.rates`, die Verweise unter `lumpSums.DE.lumpSumsFrom`. Bereits umgestellte Datensätze bleiben beim nächsten Start unverändert. Die Initialisierung erhält berechnete Beträge und Salden.

Frontend und Backend gemeinsam aktualisieren. `GET /organisation` liefert die jeweiligen Reisekosteneinstellungen. Der bisherige globale Abruf entfällt. `POST /admin/travelSettings` erwartet `organisation` als ID und `travelSettings` als vollständige Einstellungen. `/specialLumpSums` gruppiert Orte zuerst nach Basisland und dann nach Reiseziel. Eine Ortsliste für Paris liegt beispielsweise unter `data.DE.FR`.

## Erweiterung um ein weiteres Basisland

- Einen eigenen Satztyp und eine Tabelle im [Länderschema](../backend/models/country.ts) anlegen. Die Tabelle auch bei vorhandenen Reisezielen initialisieren. Quelle, Aktualisierung und Regeln für fehlende Sätze gehören zum jeweiligen Katalog.
- Das Regelwerk mit eigener Währung in `common/travel/rules/` implementieren und zusammen mit dem neuen `BaseCountry` registrieren. Sobald sich die einstellbaren Parameter unterscheiden, lassen sich die Varianten von `TravelSettings` über `baseCountry` unterscheiden und im Formular gezielt anzeigen.
- Fehlende Eingaben in Formular, API und Datenmodell ergänzen. Wenn beispielsweise ein genauer Grenzübertritt benötigt wird, muss dessen Zeitpunkt erfasst werden. Etappenende und Mitternachtsland liefern diese Information nicht zuverlässig. Zusätzliche Ergebnisse wie getrennte steuerliche Anteile brauchen eigene Felder bis zur Buchung und zum Export.
- Für dasselbe Reiseziel mit zwei Basisländern unterschiedliche Zeiträume, Beträge, Ortsausnahmen und fehlende Sätze testen. Zusätzlich Vorschau, gespeicherte Abrechnung, PDF und Buchungen vergleichen.

## Erweiterung um eine weitere Basiswährung

Die Währung der Pauschalen und die Basiswährung müssen aktuell übereinstimmen. Für abweichende Kombinationen ist vor der Freigabe eine ausdrückliche Umrechnungsregel für Pauschalen und Kilometersätze erforderlich. Kurse und ihr Cache, Eingabevorgaben, Rundung, Sammelbuchungen und die EUR-gebundene SEPA-Ausgabe müssen die neue Einheit berücksichtigen. Erst dann gehören weitere Einträge in `baseCurrencies` und `baseCurrencyByCode`.
