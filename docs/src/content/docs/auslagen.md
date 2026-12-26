---

title: Auslagen abrechnen
description: Erfasse Einkäufe einzeln oder per CSV, teile einen Bon auf mehrere Projekte auf und ergänze die Belege.
sidebar: { label: "Auslagen" }
---

Du hast Kopierpapier fürs Büro bezahlt? Lege dafür eine Auslagenabrechnung an. Gehört die Ausgabe zu einer konkreten Reise, etwa die Teilnahmegebühr für ein Seminar, erfasse sie direkt [in der Reise](../reisekosten/).

## Einen Einkauf erfassen

1. Wähle auf **Home** die Schaltfläche **Auslagenabrechnung hinzufügen**. Gib der Abrechnung einen Namen wie „Büromaterial Dezember“ und wähle das Projekt. Eine Kategorie kannst du als Vorgabe für die Ausgaben auswählen.
2. Speichere mit **Auslagenabrechnung hinzufügen**. Die Meldung zu fehlenden Auslagen verschwindet, sobald du den ersten Einkauf erfasst hast.
3. Wähle **Auslage hinzufügen** und [lade den Beleg hoch](../belege/). Beschreibe den Einkauf möglichst konkret, etwa „Kopierpapier für den Seminarraum“.
4. Übernimm Rechnungsdatum, Währung und Betrag vom Bon. Prüfe Projekt, Kategorie und gegebenenfalls den angezeigten Steuersatz. Wähle **Auslage hinzufügen**.

Weitere Bons kannst du einzeln in derselben Abrechnung erfassen. Hältst du dich an eine monatliche oder projektbezogene Aufteilung, findest du die Ausgaben später leichter wieder.

[Abrechnung anlegen](../anleitungen/auslagenabrechnung-anlegen/) · [Auslage mit Beleg erfassen](../anleitungen/auslage-erfassen/)

## Mehrere Auslagen per CSV importieren

Du hast die Einkäufe schon in einer Tabelle? Öffne auf **Home** die Abrechnung im Status **In Arbeit**. Lade neben **Auslage hinzufügen** die **CSV Vorlage** herunter. Die [Vorlage unter „Auslagen prüfen“](../pruefung/#eine-abrechnung-für-jemand-anderen-anlegen) ist für ganze Abrechnungen gedacht.

Lass die ersten beiden Zeilen stehen. Ab Zeile 3 erfasst du **eine Auslage mit einer Position pro Zeile**. Im Beispiel übernimmt die App für beide Bons das Projekt und die Kategorie der Abrechnung.

```csv
03.12.2025;Papier;14,90;EUR;;;;Büro
04.12.2025;Stifte;10,00;EUR;;;;
```

| Spalte              | Was trägst du ein?                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Datum, Beschreibung | Rechnungsdatum wie `03.12.2025` und was du gekauft hast. Das Datum darf nicht in der Zukunft liegen.                                                      |
| Brutto              | Betrag ohne Währungszeichen, etwa `14,90` oder `14.90`.                                                                                                   |
| Währung             | Kürzel wie `EUR`. Hast du die Abrechnung in einer Fremdwährung angelegt, verwende sie in jeder Zeile.                                                     |
| Projekt             | Leer lassen für das Projekt der Abrechnung.                                                                                                               |
| Kategorie           | Leer lassen für die Kategorie der Abrechnung. Fehlt diese, sucht die App eine Standardkategorie oder nimmt die einzige für Auslagen verfügbare Kategorie. |
| MwSt. %             | Steuersatz eurer Organisation, etwa `19` für 19 %. Ein leeres Feld zählt als `0`.                                                                         |
| Bemerkung           | Freiwillige Notiz, im Beispiel „Büro“.                                                                                                                    |

Für ein anderes Projekt oder eine andere Kategorie brauchst du in der CSV die **internen IDs**. Projektkennung und Kategoriename funktionieren hier nicht. Am einfachsten änderst du die Zuordnung nach dem Import in der Auslage.

1. Speichere die Datei als **CSV in UTF-8** mit Semikolon als Trennzeichen. Wähle **CSV Import** und öffne die Datei. Die App fügt die Auslagen sofort hinzu. Ein zweiter Import erzeugt doppelte Einträge.
2. Prüfe Anzahl und Summe (hier zwei Auslagen über zusammen 24,90 €). Öffne jede Auslage, [lade den Beleg hoch](../belege/) und speichere. Einen einzelnen Bon kannst du dabei auf [mehrere Positionen aufteilen](#ein-bon-für-zwei-projekte).

**Fehler beim Import?** Bei einem ungültigen Eintrag wird keine Zeile der Datei gespeichert. `CSV data row 1` meint die erste Datenzeile, also Zeile 3 der Vorlage. Fehlt eine eindeutige Kategorie, wähle sie zuerst in der Abrechnung und importiere die Datei erneut.

## Ein Bon für zwei Projekte

Auf einem Bon über 24,90 € stehen Papier fürs Büro und Stifte für ein Seminar. Lade den Bon einmal hoch und wähle **Position hinzufügen**. Teile den Gesamtbetrag auf.

| Beschreibung | Projekt          |  Betrag |
| ------------ | ---------------- | ------: |
| Kopierpapier | Büroorganisation | 14,90 € |
| Stifte       | Seminare         | 10,00 € |

Prüfe für jede Position die Kategorie. Die Summe beider Positionen muss dem Betrag entsprechen, den du abrechnen möchtest.

## Ich habe in einer anderen Währung bezahlt

Bei einzelnen Fremdwährungsbelegen wählst du die Währung an der jeweiligen Ausgabe. Sind alle Ausgaben in derselben Fremdwährung, kannst du schon beim Anlegen **Fremdwährung verwenden** auswählen. Dann müssen auch die zugeordneten Vorschüsse zu dieser Währung passen.

## Einreichen und nachbessern

Vergleiche die Zusammenfassung mit deinen Belegen und wähle **Zum Prüfen**. Ist die Schaltfläche grau, öffne die angezeigten Fehler. Prüfe, ob jede Ausgabe mindestens eine Position und einen Beleg hat. Eine gespeicherte Ausgabe kann noch unvollständig sein.

Auf **Home** siehst du am [Status](../status/), wer als Nächstes dran ist. Kommt die Abrechnung zurück, öffne den Kommentar, ergänze die fehlenden Angaben und wähle erneut **Zum Prüfen**.

[Abrechnung einreichen](../anleitungen/auslagen-einreichen/) · [Rückfrage beantworten](../anleitungen/auslagen-korrigieren/) · [Auslagen prüfen](../pruefung/)
