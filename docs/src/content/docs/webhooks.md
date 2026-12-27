---

title: PDF-Berichte per Webhook an Paperless-ngx senden
description: Übertrage geprüfte Auslagenabrechnungen mit Belegen automatisch an Paperless-ngx und kontrolliere den Eingang.
sidebar: { label: "Webhook für Paperless-ngx" }
---

Mit diesem Webhook schickt die App jede neu geprüfte Auslagenabrechnung samt Belegen als eine PDF an Paperless-ngx. Bereits abgeschlossene Vorgänge bleiben unberührt.

## Zugang vorbereiten

Verwende ein eigenes Paperless-Konto mit dem [Recht, Dokumente hinzuzufügen](https://docs.paperless-ngx.com/permissions/). Öffne im Benutzermenü **Mein Profil** und erzeuge über den kreisförmigen Pfeil ein [API-Token](https://docs.paperless-ngx.com/api/#authorization). Behandle es wie ein Passwort.

Der Webhook erfasst **alle Projekte** der gewählten Abrechnungsart. Prüfe, wer die Berichte in Paperless sehen darf und welche Angaben die [Druckeinstellungen](../druckeinstellungen/) einschließen. Der Worker von abrechnung muss die Paperless-Adresse erreichen können.

## Auslöser festlegen

1. Öffne **Integrationen → Webhooks → Webhook hinzufügen**. Gib dem Webhook einen Namen wie „Auslagen ins Archiv“.
2. Trage unter **Ausführungsreihenfolge** `1` ein. Bei mehreren passenden Webhooks stellt die App kleinere Nummern zuerst in die Warteschlange.
3. Wähle als **Abrechnungstyp** die **Auslagenabrechnung**. Trage bei **Ausführen bei Status** die Zahl `30` für **Prüfung abgeschlossen** ein. Lass **Ist Aktiv?** angehakt.

Vor Status `30` hängt die App keine PDF an. Das spätere Markieren als **Gebucht** löst keinen Webhook aus.

## PDF übertragen

Wähle unter **Request** die **Methode** `POST`. Ersetze in der **URL** die Beispieldomain durch eure Paperless-Adresse. Lass den Schrägstrich am Ende stehen.

```text
https://paperless.example.org/api/documents/post_document/
```

Trage in **Header** das folgende JSON ein. Ersetze nur `DEIN_API_TOKEN`. Das Wort `Token` und das Leerzeichen bleiben stehen.

```json
{
  "Authorization": "Token DEIN_API_TOKEN"
}
```

1. Trage unter **Body** `{}` ein. Aktiviere **Body-Objekt zu FormData konvertieren**, damit die App Dateien mitschicken kann.
2. Gib unter **Name des Form Fields für das PDF** genau `document` ein. Die App verwendet die Referenz als Dateinamen, etwa `E-002.pdf`.
3. Für den einfachen Upload kannst du das **Skript** unverändert lassen. Wähle **Speichern**.

**Optionaler Titel** – Soll das Dokument in Paperless wie die Abrechnung heißen, ersetze das Skript durch diese Funktion und speichere. Sie ersetzt den gesamten **Body**. Die App hängt die PDF anschließend an.

```js
function run(input) {
  return { body: { title: input.name } }
}
```

## Ist der Bericht angekommen?

1. Schließe in einer Testinstallation die [Prüfung einer fiktiven Abrechnung](../anleitungen/pruefung-abschliessen/) ab.
2. Klappe unter [Worker-Jobs](../integrationen/) den Auftrag `webhooks.deliver` auf. Unter **Resultat** bedeutet `status: 200`, dass Paperless die Verarbeitung gestartet hat. In `body` steht die Auftrags-ID.
3. Öffne in Paperless das fertige Dokument und kontrolliere die Belegseiten. Fehlt es, prüfe vor einem erneuten Versand den [Verarbeitungsstand in Paperless](https://docs.paperless-ngx.com/api/#posting-documents). Mit der ID kannst du ihn auch über `/api/tasks/?task_id=AUFTRAGS-ID` abrufen.

**Der Auftrag ist fehlgeschlagen?** Bei `401` oder `403` prüfe den Header und die Rechte des Paperless-Kontos. Meldet Paperless eine fehlende Datei, kontrolliere Status `30`, den Haken bei **FormData** und den Feldnamen `document`.
