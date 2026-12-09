# Holzwege nachführen

Die Abgabe enthält einen versionierten lokalen Suchbestand. Der Eintrag in `Datenstand.json` beschreibt den Stand dieser Kopie. Die Anwendung fragt beim Öffnen der Produktsuche keine Herstellerportale ab.

## Quellen finden

- `Quellen/Quellenregister.csv` enthält Quellen-ID, Anbieter, Originaladresse, Abrufstand und Prüfsumme, soweit dokumentiert. Im Produktdetail stehen die verknüpften Quellen und gegebenenfalls die Fundstelle. Das Register verweist auf die Originale.
- `Holzwege/daten/planung/katalogzeilen-korrekturen-v1.json` enthält die Dachrand-Stichprobe. Zusätzlich sind die geprüften Querschnitte für das frische Kantholz von Blumer Lehmann in derselben Datei dokumentiert. Die Korrektur gilt für die gespeicherte Zeile und die zugehörige Quelle.
- `olwo-fakten-v1.json` und `herkunftspruefung-v1.json` dokumentieren nachgeprüfte Angaben und weiterhin offene Fälle. Die Prüflisten für Masse und Herkunft liegen daneben als CSV.
- `produzenten-ergaenzungen-v1.json` erfasst manuell geprüfte Produktfamilien und konkrete Artikel. Neue Ausführungen werden hier mit stabiler ID, Anbieter, Produktname, Quelle, Fundstelle, Prüfdatum, Massachsen und separatem Herkunftsbeleg erfasst. Bestehende Zeilen bleiben über ihre ID verknüpft. Übersichtszeilen ohne eigene Ausführung können aus der Suche ausgeblendet werden.
- `anbieter-standorte-v1.json` dokumentiert Anbieterorte. Eine Ortsangabe ist ein eigener Beleg und beantwortet die Frage zur Herkunft des Holzes nicht.

## Einen Stand aktualisieren

1. Den bisherigen Abgabeordner als datierten Stand aufbewahren. Änderungen in einer Kopie durchführen.
2. Beim Anbieter die konkrete Artikelnummer, Katalogfassung oder Überschrift mit dem Eintrag vergleichen. URL, Datum und benötigte Fundstelle erfassen. Neue Dokumente im Quellenregister dokumentieren.
3. Die Fachaussage auf die betreffende Ausführung beziehen. Deckbreite, Querschnitt, Nennlänge, mögliche Zuschnitte und Holzherkunft in ihren jeweiligen Feldern belassen. Fehlende Angaben als offen führen.
4. Kleine Ergänzungen in den Prüfdateien nachführen. Bei einem aktualisierten SQLite-Bestand die neue Datei unter `Holzwege/daten/lokal/produzenten/` ablegen und in der dortigen `stand.json` auswählen. Die Datei muss weiterhin `produkte.sqlite3` heissen. Bei mehreren Ständen einen Unterordner wie `2027-01/produkte.sqlite3` angeben und `data_root` bei `.` belassen. Die Anwendung erwartet das bestehende Datenbankschema und stabile IDs für gespeicherte Projekte.
5. Den lokalen Server neu starten. Die Doppellatte 60 × 30 × 5’000 mm, die sechs EU-Zuschnitte, einen offenen Herkunftsfall, den Dachtest (Kantholz, Artikel 124944, FLEX 50 bei «Alle», LIGNATHERM 180 bei «Schweizer Holz») und die Terrassenkarte prüfen. Falls sich die Originalzeile im Katalog geändert hat, die betroffene Korrektur neu beurteilen.
6. Die Suchdaten mit Quellenregister, Prüflisten und Änderungshinweis gemeinsam versionieren. `Datenstand.json` um Stand, Umfang und SHA-256 ergänzen. Unter Windows liefert `Get-FileHash .\produkte.sqlite3 -Algorithm SHA256` die Prüfsumme, wenn der Datenbankordner geöffnet ist.

Der Lignumdata-Zugang bleibt bei der berechtigten Person. Der Anhang enthält Verweise auf die Originalsuche. Der separate lokale ecobau-Recherchebestand und Drittmedien stehen ausserhalb dieses Abgabestands. Vor Weitergabe ausserhalb des vereinbarten akademischen Rahmens die Nutzungsbedingungen für die zugrunde liegenden Bestände prüfen.

## Ergänzungen vom 9. Dezember 2026

- Despond: Die französischen Katalogzeilen nach Angebotstyp erschliessen. Breite und Deckbreite getrennt führen. Die angegebene Länge bleibt ein Bereich.
- Tschopp: Herstellerbroschüre, Seite 3, enthält acht konkrete Formatpaare für Buttholz 27 mm. Breiten und Längen in diesen Paaren speichern. Der Zertifikatsumfang bezieht sich auf die Schalungsplatten, Handelsware separat beurteilen.
- Swiss Krono Menznau: Jede Formatspalte mit ihren zugehörigen Dicken erfassen. Roh, melaminbeschichtet und mit Grundierfolie separat führen. Die Holzdeklaration beschreibt den Rohstoffmix und lässt die Herkunft der konkreten Ausführung offen. Diese Einträge sind unter «Alle» sichtbar. Eine CH-Zuordnung benötigt eine ausführungsspezifische Quelle.
- Regionale Angebote: Angebot auf Anfrage, publizierten Querschnitt und feste Länge separat dokumentieren. Bei PLZ-Punkten bleibt die genaue Lage des Werks offen. Anbieterort, Produktionsort und Holzherkunft sind eigene Felder.

Nach der Aktualisierung «Despond» und «Buttholz» unter «Schweizer Holz» suchen, «SwissSpan P2» und «Eiche» von HZ Kämpf unter «Alle». Prüfen, dass Buttholz bei Breite 1’000 mm und Länge 1’500 mm keinen Treffer liefert und dass SwissSpan P2 in 50 mm nur mit der dokumentierten Länge von 2’800 mm erscheint.
