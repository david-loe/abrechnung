---

title: Aufbewahrungsrichtlinien
description: Für welche Vorgänge gilt eine Löschfrist, wann kommt die Vorwarnung und welche Daten bleiben erhalten?
---

Unter **Integrationen → Aufbewahrungsrichtlinien** legst du fest, wie lange ein Vorgang seit der **letzten Änderung** in der App bleibt. Auch bei einer Reise in der Zukunft läuft die Frist schon ab der Genehmigung. Bloßes Öffnen startet sie nicht neu.

:::caution[Vor dem ersten Löschlauf]
Stimme die Fristen mit den Verantwortlichen ab. Sichere benötigte Berichte und prüfe die [Datensicherung](../betrieb/#daten-sichern). Wenn du eine Frist einschaltest oder verkürzt, kann der nächste Lauf ältere Vorgänge ohne Vorwarnung löschen.
:::

## Welche Vorgänge werden gelöscht?

Trage je Regel ganze Tage ein. **0** schaltet die jeweilige Löschung aus. Bei einer neuen Installation stehen alle drei Fristen auf **0**.

| Löschregel                            | Betroffene Vorgänge                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Gebuchte Vorgänge                     | Reisen, Auslagen und Krankenkosten im Status **Gebucht**. **Prüfung abgeschlossen** reicht noch nicht. |
| Ungenutzte genehmigte Reisen          | Alle Reisen im Status **Genehmigt**, auch wenn bereits Etappen oder Belege vorliegen.                  |
| Ungenutzte Auslagen und Krankenkosten | Alle Abrechnungen im Status **In Arbeit**, auch nach einer Rückgabe zur Korrektur.                     |

Vorschüsse und laufende Prüfungen sind ausgenommen. Der [Löschschutz für Eigentümer](../einstellungen/#wer-darf-abgeschlossene-vorgänge-löschen) hat keinen Einfluss auf die automatische Löschung.

**Was bleibt erhalten?** Der Löschlauf entfernt den aktuellen Vorgang. Frühere Fassungen und Belegdateien bleiben in der Datenbank.

Bei genehmigten Reisen bleibt auch der separate Datensatz `ApprovedTravel` erhalten. Die Namen der reisenden und der genehmigenden Person sowie Zeitraum, Ziel und Reisegrund können deshalb weiterhin im PDF **Liste aller genehmigten Reisen** erscheinen.

Für Kopien in [Paperless-ngx](../webhooks/) und für Sicherungen gelten eure dortigen Aufbewahrungsregeln.

## Zeitplan und Vorwarnung

1. Wähle im **Zeitplan** die **Frequenz** und den Zeitpunkt. Voreingestellt ist ein täglicher Lauf um 01:00 Uhr. Entfernst du den Haken bei **Aktiviert**, pausieren Löschung und Vorwarnung für alle drei Regeln.
2. Unter **Informationsmail vor dem Löschen** gibst du an, wie viele Tage vorher die Person, der die Abrechnung gehört, eine E-Mail bekommen soll. Voreingestellt sind sieben Tage. Die App begrenzt den Vorlauf auf die jeweilige Löschfrist. **0** schaltet nur die Mail aus.
3. Wähle **Speichern**. Prüfe unter [Worker-Jobs](../integrationen/) den nächsten Lauf von `retentionPolicy.apply` und bei erwarteten Mails auch `notifications.email.send`.

Wähle für Vorwarnungen **Täglich** und prüfe den [Mailversand](../einstellungen/#anmeldung-und-e-mail-einrichten). Die App verschickt die Warnung nur am vorgesehenen Tag. Ein wöchentlicher Lauf kann ihn verpassen, mehrere Läufe am selben Tag können mehrere Mails auslösen. Die Löschung hängt nicht vom Empfang der Mail ab.

## Beispiel mit 30 Tagen Frist

Mara hat ihren Entwurf am **1. Januar** zuletzt geändert. Die App zählt die vollen Kalendertage ab dem 2. Januar. Bei täglichem Lauf und sieben Tagen Vorwarnung erhält Mara am **25. Januar** den Hinweis. Bleibt der Entwurf unverändert, löscht die App ihn am **1. Februar**.

Speichert Mara vor dem Löschlauf eine Änderung, beginnt die Frist von vorn. Reicht sie die Abrechnung ein, fällt sie aus der Regel für **In Arbeit** heraus.
