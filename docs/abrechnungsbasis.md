# Basisland und Basiswährung einer Organisation

[Diskussion #673](https://github.com/david-loe/abrechnung/discussions/673) beschreibt, welche Unterschiede bei einer österreichischen Reisekostenabrechnung relevant werden können. Der erste Schritt trennt die Auswahl der Regeln von den Reisedaten. Aktiv sind ausschließlich das deutsche Regelwerk und EUR. Belege in anderen Währungen bleiben möglich.

## Welche Angabe entscheidet worüber?

| Angabe                        | Beispiel          | Verwendung                                                                       |
| ----------------------------- | ----------------- | -------------------------------------------------------------------------------- |
| Basisland der Organisation    | DE                | Bestimmt das Regelwerk und damit den Pauschalenkatalog.                          |
| Reiseziel und Ort             | Frankreich, Paris | Bestimmen innerhalb des gewählten Katalogs den Satz für den jeweiligen Reisetag. |
| Basiswährung der Organisation | EUR               | Bestimmt die Einheit für Projektbudget, Saldo, Erstattungen und Buchungen.       |
| Belegwährung                  | USD               | Bestimmt zusammen mit dem Datum und der Basiswährung den Wechselkurs.            |

Die Organisation legt die Vorgaben fest. Beim Anlegen eines Projekts liest der Server beide Werte von der Organisation und speichert sie unveränderlich am Projekt. Dadurch bleibt die Einheit des bereits gebuchten Saldos eindeutig. Eine spätere Änderung an der Organisation gilt für neue Projekte. Auch neue Abrechnungen in einem bestehenden Projekt verwenden weiterhin dessen bisherige Basis. Ein Wechsel zu einer Organisation mit abweichender Basis ist für dieses Projekt gesperrt.

Eine Abrechnung verwendet das Regelwerk ihres Hauptprojekts. Positionen können auf mehrere Projekte verteilt werden, solange ihre Basiswährungen übereinstimmen. Der Server prüft dies bei der Positionsvalidierung und bei der Buchung. Die Zuordnung zum Projekt fixiert weder die globalen Reiseeinstellungen noch eine bestimmte Version des Programmcodes.

## Berechnung und Pauschalen

1. Der [TravelCalculator](../common/travel/calculator.ts) sortiert die Etappen für die Abrechnung, prüft Konflikte und ermittelt Fortschritt und beruflichen Anteil. Vorschau und Server wählen über [travelRules](../common/travel/rules.ts) dieselbe Implementierung für das Basisland des Projekts.
2. Das Regelwerk erhält die gesamte Reise mit Etappen, Orten und Eingaben der einzelnen Tage. Es bestimmt die Zuordnung zu Tagen und Ländern, Verpflegung, Übernachtungen und Erstattung für das eigene Fahrzeug. Die [deutsche Implementierung](../common/travel/rules/de.ts) enthält die heutigen Zeitgrenzen und Kürzungen. Ein weiteres Regelwerk kann die Etappen zeitlich anders aufteilen.
3. Ein Reiseziel enthält pro Basisland einen eigenen [Pauschalenkatalog](../common/types.ts). Für eine Reise nach Österreich mit deutschem Basisland liest die Berechnung im Datensatz `AT` die Tabelle `lumpSums.DE.rates`. Auch der Satz für Deutschland als Reiseziel gehört zum deutschen Katalog. Ein österreichischer Katalog würde für beide Ziele eigene Werte liefern.
4. Jeder Katalog besitzt eigene Gültigkeitszeiträume, Ortsausnahmen und Verweise auf andere Ziele. `LumpSumTable<Rate>` lässt die Betragsfelder offen. Nur `GermanLumpSum` gibt `catering8`, `catering24` und `overnight` vor. Die deutsche Regel löst Verweise und das konfigurierte Ersatzland ausschließlich innerhalb von `DE` auf. Zyklen führen zu einem Fehler.

Pro Berechnung lädt der Rechner jedes benötigte Land höchstens einmal. Er speichert auch laufende Abfragen bis zum Ende der Berechnung. So können parallele Abrechnungen unterschiedliche Daten verwenden. Der [Import](../backend/integrations/lumpSums/sync.ts) liest die vorhandenen Anfangsdaten in einer Abfrage und ergänzt neuere Zeiträume gesammelt. Er schreibt ausschließlich in `lumpSums.DE.rates` und erhält lokal bearbeitete Sätze.

## Umstieg bestehender Installationen

Die [Initialisierung](../backend/migrations.ts) läuft vor der ersten Synchronisation. Sie ergänzt DE und EUR für bestehende Organisationen und Projekte, verschiebt die bisherigen Listen nach `lumpSums.DE.rates` und die Verweise nach `lumpSums.DE.lumpSumsFrom`. Bereits umgestellte Datensätze bleiben beim nächsten Start unverändert. Abrechnungen und Salden werden dabei nicht neu berechnet.

Die Datenform von `/country` und `/admin/country` ändert sich entsprechend. `/specialLumpSums` gruppiert Orte zuerst nach Basisland und dann nach Reiseziel. Eine Ortsliste für Paris liegt beispielsweise unter `data.DE.FR`. Frontend und Backend deshalb gemeinsam aktualisieren. Die Organisationsfelder bleiben im Formular verborgen, solange jeweils nur ein Wert verfügbar ist.

## Erweiterung um ein weiteres Basisland

- Einen eigenen Satztyp und eine Tabelle im [Länderschema](../backend/models/country.ts) anlegen. Die Tabelle auch bei vorhandenen Reisezielen initialisieren. Quelle, Aktualisierung und Regeln für fehlende Sätze gehören zum jeweiligen Katalog.
- Das Regelwerk mit eigener Währung in `common/travel/rules/` implementieren und zusammen mit dem neuen `BaseCountry` registrieren. Länderspezifische Parameter und Prüfungen gezielt ergänzen. Die heutigen `TravelSettings` gelten installationsweit.
- Fehlende Eingaben in Formular, API und Datenmodell ergänzen. Wenn beispielsweise ein genauer Grenzübertritt benötigt wird, muss dessen Zeitpunkt erfasst werden. Etappenende und Mitternachtsland liefern diese Information nicht zuverlässig. Zusätzliche Ergebnisse wie getrennte steuerliche Anteile brauchen eigene Felder bis zur Buchung und zum Export.
- Für dasselbe Reiseziel mit zwei Basisländern unterschiedliche Zeiträume, Beträge, Ortsausnahmen und fehlende Sätze testen. Zusätzlich Vorschau, gespeicherte Abrechnung, PDF und Buchungen vergleichen.

## Erweiterung um eine weitere Basiswährung

Die Währung der Pauschalen und die Basiswährung müssen aktuell übereinstimmen. Für abweichende Kombinationen ist vor der Freigabe eine ausdrückliche Umrechnungsregel für Pauschalen und Kilometersätze erforderlich. Kurse und ihr Cache, Eingabevorgaben, Rundung, Sammelbuchungen und die EUR-gebundene SEPA-Ausgabe müssen die neue Einheit berücksichtigen. Erst dann gehören weitere Einträge in `baseCurrencies` und `baseCurrencyByCode`.
