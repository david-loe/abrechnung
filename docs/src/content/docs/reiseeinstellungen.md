---

title: Reiseregeln und Pauschalen einstellen
description: Welche Grenzen lösen eine Warnung aus? Wie wirken sich Kilometersätze, gestellte Mahlzeiten und Reiseländer auf die Erstattung aus?
sidebar: { label: "Reiseeinstellungen" }
---

Öffne **Konfiguration → Reisekostenabrechnungseinstellungen**. Vergleiche die Voreinstellungen mit eurer Reisekostenregelung.

## Antrag und Reisezeitraum

- **Reiseanträge für die Vergangenheit erlauben** – Setze den Haken für nachträgliche Anträge. Wer Reisen [direkt anlegen darf](../berechtigungen/), kann auch ohne Haken einen vergangenen Reisebeginn wählen.
- **Maximale Länge einer Dienstreise** – Der gespeicherte Wert bestimmt, wie viele Tage höchstens zwischen Start- und Enddatum liegen dürfen (Vorgabe 92 Tage). Bei `2` kann eine am Montag beginnende Reise spätestens am Mittwoch enden.
- **Abweichungstoleranz der Etappen** – Die gespeicherte Toleranz gilt vor und nach dem beantragten Reisezeitraum (Vorgabe jeweils drei Tage). Bei `0` gelten nur die beantragten Tage. Überschreiten etwa [importierte Etappen](../reisekosten/#etappen-aus-einer-früheren-reise-übernehmen) die Toleranz, warnt die App.
- **Abrechnung für Ehepartner bei Reisen erlauben** – Wer im Antrag **Ehepartner mitabrechnen** wählt, muss die Mitreisenden namentlich angeben. Die App verdoppelt dann nur die Verpflegungs- und Übernachtungspauschalen.

## Wann warnt die App?

Bei Unterschreitung dieser Werte warnt die App. Die Reise lässt sich trotzdem einreichen.

| Einstellung                    | Was wird verglichen?                                                                                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mindestdauer einer Reise       | Zeit von der ersten Abfahrt bis zur letzten Ankunft (Vorgabe 8 Stunden). Unabhängig von der Warnschwelle gibt es die Verpflegungspauschale erst bei **mehr als acht Stunden**.                                      |
| Minimaler betrieblicher Anteil | Dienstliche Tage geteilt durch alle Reisetage (Vorgabe `0,5` für 50 %). Für Kosten mit Zweck **Gemischt** zählt der tatsächliche Anteil. Sind drei von vier Tagen dienstlich, werden von 100 € also 75 € erstattet. |

## Eigenes Fahrzeug

Unter **Entfernungspauschalen** legst du die Erstattung pro gefahrenem Kilometer fest. Voreingestellt sind 0,30 € für **Auto**, 0,20 € für **Motorrad** und 0,15 € für **Weg zur Arbeit**.

Wähle beim **Fahrzeugschein** zwischen **erforderlich** (Pflicht für die Erstattung) und **optional** (freiwilliger Upload). In beiden Fällen übernimmt die App einen hinterlegten Schein aus dem Benutzerkonto. Die dritte Option **gar nicht** blendet den Upload aus und lässt den Schein im Reisebericht weg.

## Mahlzeiten und Übernachtungen

Die **Verpflegungspauschalenkürzung** bezieht sich auch bei An- und Abreise auf den **vollen Tagessatz**. Entfernt die reisende Person unter [Pauschalen bearbeiten](../anleitungen/pauschalen-bearbeiten/) ein Häkchen, zieht die App den eingestellten Anteil ab. Voreingestellt sind `0,2` für Frühstück und je `0,4` für Mittag- und Abendessen. Die Pauschale kann dabei nie negativ werden.

**Beispiel** – Am Anreisetag gibt es 14 €, der volle Tagessatz beträgt 28 €. Für ein gestelltes Mittagessen zieht die App 40 % von 28 € ab, also 11,20 €. Es bleiben **2,80 €**.

Für **Verpflegung** und **Übernachtung** gibt es jeweils zwei weitere Einstellungen.

- Der **Faktor** bestimmt den erstatteten Anteil von `0` bis `1` (Vorgabe `1`). Er gilt nach der Kürzung. Mit `0,5` bleiben im Beispiel 1,40 €.
- **Ausnahmen der Faktorisierung** sind Länder, in denen für diese Pauschale immer der Faktor `1` gilt. Die Kürzung für Mahlzeiten gilt weiterhin.

Für private Tage gibt es keine Pauschalen. Wer um Mitternacht noch auf einer Etappe unterwegs ist, erhält für diese Nacht keine Übernachtungspauschale.

## Welches Land bestimmt den Satz?

| Einstellung                                               | Wirkung                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Letzter Tätigkeitsort                                     | Für die Rückreise gilt standardmäßig das **Reiseziel** aus dem Antrag. Bei **Letzter Ort der Reise** zählt das Ziel der letzten Etappe. Für eine Reise nach Paris mit Rückfahrt nach Köln ergibt das Frankreich bzw. Deutschland. Reisende können die Auswahl unter **Pauschalen bearbeiten** ändern. |
| Ausweichland für die Pauschalen                           | Fehlt für das Reisedatum ein gültiger Satz, verwendet die App die Sätze des Ausweichlands (Vorgabe Luxemburg). Auch dort muss ein gültiger Eintrag vorliegen.                                                                                                                                         |
| Land ab der zweiten Nacht im Flugzeug oder auf dem Schiff | Bei grenzüberschreitenden Etappen über mehrere Nächte gelten unterwegs die Verpflegungssätze des gewählten Landes. Voreingestellt sind Österreich für Flüge und Luxemburg für Schiffe und Fähren.                                                                                                     |

Prüfe unter **Länder** den Gültigkeitszeitraum und mögliche Sonderbeträge für einzelne Städte. Über **Pauschalen von** kann ein Land die Sätze eines anderen Landes verwenden. Für regelmäßige Aktualisierungen gibt es den [Pauschalen-Sync](../integrationen/#pauschalen-automatisch-aktualisieren).
