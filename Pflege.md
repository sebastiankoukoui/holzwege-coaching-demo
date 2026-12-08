# Holzwege nachführen

Die Abgabe enthält einen versionierten lokalen Suchbestand. Der Eintrag in `Datenstand.json` beschreibt den Stand dieser Kopie. Die Anwendung fragt beim Öffnen der Produktsuche keine Herstellerportale ab.

## Quellen finden

- `Quellen/Quellenregister.csv` enthält Quellen-ID, Anbieter, Originaladresse, Abrufstand und Prüfsumme, soweit dokumentiert. Im Produktdetail stehen die verknüpften Quellen und gegebenenfalls die Fundstelle. Das Register verweist auf die Originale.
- `daten/planung/katalogzeilen-korrekturen-v1.json` enthält die Dachrand-Stichprobe. Die Korrektur gilt für genau die gespeicherte Zeile und die zugehörige Quelle.
- `olwo-fakten-v1.json` und `herkunftspruefung-v1.json` dokumentieren nachgeprüfte Angaben und weiterhin offene Fälle. Die Prüflisten für Masse und Herkunft liegen daneben als CSV.
- `anbieter-standorte-v1.json` dokumentiert Anbieterorte. Eine Ortsangabe ist ein eigener Beleg und beantwortet die Frage zur Herkunft des Holzes nicht.

## Einen Stand aktualisieren

1. Den bisherigen Abgabeordner als datierten Stand aufbewahren. Änderungen in einer Kopie durchführen.
2. Beim Anbieter die konkrete Artikelnummer, Katalogfassung oder Überschrift mit dem Eintrag vergleichen. URL, Datum und benötigte Fundstelle erfassen. Neue Dokumente im Quellenregister dokumentieren.
3. Die Fachaussage auf die betreffende Ausführung beziehen. Deckbreite, Querschnitt, Nennlänge, mögliche Zuschnitte und Holzherkunft in ihren jeweiligen Feldern belassen. Fehlende Angaben als offen führen.
4. Kleine Ergänzungen in den Prüfdateien nachführen. Bei einem aktualisierten SQLite-Bestand die neue Datei unter `daten/lokal/produzenten/` ablegen und in der dortigen `stand.json` auswählen. Die Datei muss weiterhin `produkte.sqlite3` heissen. Bei mehreren Ständen einen Unterordner wie `2027-01/produkte.sqlite3` angeben und `data_root` bei `.` belassen. Die Anwendung erwartet das bestehende Datenbankschema und stabile IDs für gespeicherte Projekte.
5. Den lokalen Server neu starten. Die Doppellatte 60 × 30 × 5’000 mm, die sechs EU-Zuschnitte, einen offenen Herkunftsfall und die Kartenansicht prüfen. Falls sich die Originalzeile im Katalog geändert hat, die betroffene Korrektur neu beurteilen.
6. Die Suchdaten mit Quellenregister, Prüflisten und Änderungshinweis gemeinsam versionieren. `Datenstand.json` um Stand, Umfang und SHA-256 ergänzen. Unter Windows liefert `Get-FileHash .\produkte.sqlite3 -Algorithm SHA256` die Prüfsumme, wenn der Datenbankordner geöffnet ist.

Der Lignumdata-Zugang bleibt bei der berechtigten Person. Der Anhang enthält Verweise auf die Originalsuche. Der separate lokale ecobau-Recherchebestand und Drittmedien stehen ausserhalb dieses Abgabestands. Vor Weitergabe ausserhalb des vereinbarten akademischen Rahmens die Nutzungsbedingungen für die zugrunde liegenden Bestände prüfen.
