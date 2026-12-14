---

title: Buchungen und Zahlungen vorbereiten
description: Wähle geprüfte Vorgänge aus, exportiere CSV und SEPA und halte fest, was bereits gebucht ist.
sidebar: { label: "Export und Buchung" }
---

Öffne **Auslagen buchen**, **Reisen buchen**, **Krankenkosten buchen** oder **Vorschüsse buchen**. In der Liste stehen abgeschlossene Prüfungen beziehungsweise genehmigte Vorschüsse aus deinen betreuten Projekten.

## Buchungspaket erstellen

1. Prüfe die Namen, Referenzen, Projekte und Beträge. Öffne bei Bedarf den Bericht. Beachte den Buchungsvermerk und bereits verrechnete Vorschüsse.
2. Markiere die gewünschten Zeilen und wähle **Buchungen exportieren**.
3. Prüfe das Ausführungsdatum und den Gesamtbetrag je Organisation. Wähle für jede Auszahlung das richtige Konto.
4. Wähle im Dialog **Buchungen exportieren**. Öffne die heruntergeladene ZIP-Datei.

| Datei          | Verwendung                                                                           |
| -------------- | ------------------------------------------------------------------------------------ |
| `bookings.csv` | Buchungssätze für eure Buchhaltungssoftware                                          |
| `.xml`         | SEPA-Zahlungsdatei für die jeweilige Organisation, sofern ein Betrag auszuzahlen ist |

Der Download löst keine Überweisung aus. Prüfe die Zahlungsdatei vor der Freigabe in eurem Bankprogramm. Vergewissere dich bei einem erneuten Export, dass die Zahlung dort nicht schon vorliegt.

## Wann wähle ich „Ja“?

Nach dem Download fragt die App, ob sie die Auswahl als gebucht markieren soll.

- **Ja** setzt die verarbeiteten Vorgänge auf **Gebucht**. Du findest sie später über **Anzeigen Gebucht**.
- **Nein** lässt sie in der offenen Liste. Hast du die Buchungen später verarbeitet, markiere die Zeilen und wähle **Auswahl auf Gebucht setzen**.

Kontrolliere, ob noch ausgewählte Einträge in der offenen Liste stehen. Prüfe diese einzeln, bevor du den Export wiederholst.

[Buchungspaket im Video erstellen](../anleitungen/buchungen-exportieren/)

## Was tun, wenn etwas fehlt?

- **Bankkonto der Person fehlt** – Bitte sie, in den **Benutzereinstellungen** ihr Bankkonto zu prüfen.
- **Auszahlungskonto oder Sachkonto fehlt** – Lass die [Buchungseinstellungen der Organisation](../stammdaten/) prüfen.
- **Nur die CSV ist vorhanden** – Prüfe, ob nach Verrechnung der Vorschüsse überhaupt eine Auszahlung übrig bleibt.
- **Ein Vorschuss hat noch einen Restbetrag** – Kläre den Ausgleich mit der zuständigen Person. Unter **Vorschuss genehmigen** kann sie am offenen Vorschuss über **Verrechnungseintrag hinzufügen** Betrag und Betreff eines bereits erfolgten Ausgleichs eintragen und **Verrechnen** wählen.
