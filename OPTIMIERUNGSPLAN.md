# Optimierungsplan für GalleryShare

Große Galerien sollen sich nach Verbindungsabbrüchen weiter hochladen und herunterladen lassen. Die ZIP-Erstellung soll Server-Neustarts überstehen.

## 1. ZIP zuverlässig bereitstellen

- Den lokalen Streaming-Fix deployen. ZIP64-Archive werden in Teilen direkt nach R2 geschrieben. Auf dem Server muss keine vollständige ZIP-Datei liegen.
- Die betroffene 17-GB-Galerie aus den vorhandenen Originalen neu erzeugen, sofern alle Dateien vollständig hochgeladen und registriert wurden.
- ZIP-Jobs dauerhaft in der Datenbank erfassen und in einem separaten Prozess abarbeiten. Unterbrochene Jobs nach einem Neustart wieder aufnehmen und vorübergehende Fehler automatisch erneut versuchen.
- Den Status in der Galerie anzeigen. Einzelne Originaldateien sollen bereits herunterladbar sein, während das Gesamtarchiv erstellt wird.

## 2. Downloads direkt aus R2

- Die API prüft den Zugriff auf die Galerie und erstellt eine zeitlich begrenzte, signierte Download-URL. Der Browser lädt das Archiv direkt aus R2. [Cloudflare R2 – Downloads](https://developers.cloudflare.com/r2/objects/download-objects/)
- Auf den unterstützten Browsern prüfen, ob ein abgebrochener Download per HTTP-Range fortgesetzt werden kann. Dabei auch den Fall testen, dass die signierte URL inzwischen abgelaufen ist.

## 3. Uploads fortsetzen und Durchsatz messen

- Upload-ID und bestätigte Teile dauerhaft speichern. Beim Fortsetzen den Stand mit R2 abgleichen und nur fehlende Teile übertragen. [Cloudflare R2 – Multipart-Uploads](https://developers.cloudflare.com/r2/objects/upload-objects/)
- Übertragungsrate, Fehlversuche und Wartezeiten zwischen Upload-Teilen messen. Parallelität anhand dieser Daten abstimmen.
- Die erwartete Dauer am tatsächlichen Upload-Durchsatz ausrichten. 17 GB benötigen bei 20 Mbit/s rechnerisch rund 1 Stunde und 53 Minuten, bei 100 Mbit/s rund 23 Minuten.

## Abnahmetest vor der Freigabe

1. Eine 17-GB-Galerie in der veröffentlichten Umgebung hochladen. Die Verbindung unterbrechen und prüfen, dass bereits bestätigte Teile beim Fortsetzen erhalten bleiben.
2. Den Server während der ZIP-Erstellung neu starten. Prüfen, dass die Verarbeitung automatisch wieder anläuft und die Galerie den Status korrekt anzeigt.
3. Eine einzelne Originaldatei herunterladen, während das Gesamtarchiv noch erstellt wird.
4. Den ZIP-Download bei halber Strecke unterbrechen und fortsetzen. Anschließend das vollständige Archiv entpacken und die enthaltenen Dateien prüfen.

**Erster Schritt:** Den vorhandenen ZIP-Fix live prüfen und die betroffene Galerie wieder nutzbar machen. Danach folgen der direkte R2-Download und fortsetzbare Uploads.

## Umsetzung und Live-Abnahme am 25. November 2026

- Das Update ist auf galleryshare.de veröffentlicht. PM2 betreibt API und ZIP-Worker als getrennte Prozesse.
- Chromium hat 17,00 GB synthetische Daten hochgeladen. Nach einem simulierten Verbindungsabbruch und Neuladen hat der Browser drei bestätigte Teile aus R2 übernommen und ausgelassen. Über drei parallele Übertragungen wurden vom Testserver aus durchschnittlich 782 Mbit/s erreicht. Die Testgalerie wurde anschließend entfernt.
- Der ZIP-Worker hat die bestehende Galerie mit 750 Dateien und 17,84 GB nach einem kontrollierten Neustart fertig archiviert. Ein Original ließ sich schon während der ZIP-Erstellung herunterladen.
- Chromium hat den ZIP-Download direkt aus R2 gestartet. Nach Ablauf eines kurzlebigen Testlinks hat die aktive Galerie einen neuen Download-Link mit funktionierendem HTTP-Range ausgegeben.
- Der vollständige Download wurde bei 8,92 GB unterbrochen und ab demselben Byte per HTTP 206 fortgesetzt. Die CRC32-Prüfsummen aller 750 ZIP-Einträge waren gültig. Der Download vom Testserver aus erreichte durchschnittlich 544 Mbit/s.
- Der Produktionsbuild und alle 40 Backend-Tests waren erfolgreich.
