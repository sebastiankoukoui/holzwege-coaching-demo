# Holzwege – lokale Forschungsansicht

Aktuelle Verfeinerung 27.10.2026: **ein Bauteil und ein Unterbauteil**, neutrale
Segmente, eigene Hersteller-/Gebietsmenüs und «OK» ganz rechts. Ganze
Filterbreite genutzt. Menüs bleiben beim Seitenscroll geöffnet und folgen ihrem Knopf;
bei Routenwechsel werden sie geschlossen. Auch verschachtelte Menüs folgen
ihrem jeweiligen Knopf. Frühere Haus-Mehrfachauswahl wird
auf das aktive Bauteil reduziert, Projektpositionen bleiben erhalten.
Vier Browserprüfungen bestanden. PDF/Hilfetext weiter unverändert zurückgestellt.


Aktueller UI-Stand 27.10.2026: **kompakte Filter und Produkte rechts auf der Karte**.
Segmentierte Haus-/Funktionswahl, nur eine Funktion pro Bauteil. Profile sind
zugeordnete Untergruppen, leere Gruppen bleiben getrennt rechts. Holzarten
mehrfach im Dropdown; Längenbereich mit zwei Reglern, Querschnitt bei Bedarf.
`search-controls.css` ist die abschliessende Stilebene. Explore ergänzt
`length_upper`/`between` und `producer_names` für Kartenpunkte. Produkte und
Details stehen im rechten Kartenbereich, keine zweite Liste unten.
Anleitung bleibt auf Wunsch unverändert und vorläufig.
[Umsetzung und Prüfstand](../../docs/HOLZWEGE_KOMPAKTE_FILTER_UND_KARTENPRODUKTE_2026-10-27.md).

Ergänzung 27.10.2026: **geführte Mehrfachwahl, strikte Filter und Trefferkarte**.
Holzart als Auswahl, Längen mit ≥ / > / = / ≤ / <. Unbekannte Suchwerte werden
bei aktivem Filter ausgeschlossen; technische Recherche bleibt separat.
`explore` akzeptiert `contexts` und `length_operator`, liefert passende Standorte.
OLWO-Produktinfos und exakte Artikelvarianten über `olwo_facts.py` / Faktenmanifest
ergänzt; Quellen-DB unverändert. PDF-Anleitung mit drei Seiten unter `#hilfe`.
[Umsetzung und Prüfstand](../../docs/HOLZWEGE_GEFUEHRTE_SUCHE_DATENQUALITAET_UND_ANLEITUNG_2026-10-27.md).

Aktuell 27.10.2026: **22 Anbieter, 23 Standortangaben und grösseres Haus**.
`/api/producer-map` liest alle vorhandenen Kataloganbieter plus kuratierte
Kontakte, unabhängig von der Planungszuordnung der Produkte. Kontaktstellen,
Orts-/PLZ-Näherungen und Rohholzherkunft bleiben getrennt. Neue Einzelbelege
unter `daten/planung/anbieter-standorte-v1.json`, Kartencluster mit Auswahl.
Hausmodell am Desktop 490 Pixel hoch, Bauteile/Funktionen rechts, mobil darunter.
[Quellen und Prüfstand](../../docs/HOLZWEGE_KARTENABDECKUNG_UND_HAUSLAYOUT_2026-10-27.md).

Aktuell 26.10.2026: **Produktsuche, Vorhaben und Projektkarte**.
`#planen` mit kompaktem Haus, `#produkte` direkt ohne Haus, `#karte` für
Anbieter/Projekt und `#vorhaben` mit Merkliste, Materialprüfung und Bericht.
Produktgruppen/Profile und Hersteller unabhängig filtern; Gebiet oben.
Sichtbare Wahlknöpfe statt nativer Pfeilmenüs, ruhigere Navigation.
`search-shell.js`/`search-shell.css` bilden die abschliessende Seitenebene.
`explore`/`matches` ergänzen `group`, validiertes `area`, Gruppenfacetten und
Standortdaten. Anbieterstandort bleibt von Holzherkunft getrennt.
[Umsetzung und Prüfstand](../../docs/HOLZWEGE_PRODUKTSUCHE_UND_PROJEKTKARTE_2026-10-26.md).

Aktuell 25.10.2026: **Bildwahl nach Erkennbarkeit**, individuelle
Balkenquerschnitte, korrigierte Nut/Kamm-/OSB-/Spanplatten-/Dübelwand-Schemata.
Duo/Trio aus konkreten Originalzeilen, 28 getrennte Typen, Lignatherm-Rohdichte
und Hersteller-Kantenzeichnungen. Eine schwebende Herkunftserklärung auch im
Detailbereich, kein doppelter Titeltooltip. [Umsetzung und Prüfstand](../../docs/HOLZWEGE_BILDWAHL_UND_BAUTEILPROFILE_2026-10-25.md).

Ergänzung 25.10.2026: **ruhigere Produktansicht und korrekte Profile**.
Rhomboid mit schrägen Flanken, Duo mit einer mittigen Fuge, 16 zusätzliche
Herstellerbilder, ein Filterbereich und Infoblasen. Schweizerflagge ohne
weissen Rahmen. [Umsetzung und Prüfung](../../docs/HOLZWEGE_UI_UND_PROFILE_2026-10-25.md).
`refinement.css` bündelt die eigene, neutrale Gestaltung als letzte Stilebene.

Neu am 25.10.2026: **Herstellerbilder ↔ Querschnitte** mit passenden
Unterscheidungen für SSH/BSH/LVL/Duo/CLT, Holzfarben, Logos und kompakteren
Karten. Herkunftsmarker statt wiederholtem Text, kleine Merken-Aktion mit
Hover-/Tastatur-/Touchbedienung. 19 zusätzliche Angebotsfamilien getrennt
vom alten Datenbanksnapshot. [Quellen und Prüfstand](../../docs/HOLZWEGE_PRODUKTBILDER_UND_HERKUNFT_2026-10-25.md).

`daten/planung/produkt-medien-v1.json` registriert Bildquellen/Zuordnungen;
`produzenten-ergaenzungen-v1.json` die geprüften Familien und Quellen.
`/api/producer-files/media:<id>` liefert nur registrierte lokale Bilder.
Binärmedien unter dem konfigurierten Daten-Root in `medien/2026-10-25/`,
Git-ignoriert. Reproduzierbarer Import: `python scripts/cache_holzwege_media.py`.
Lokal zur Entwurfsprüfung; Publikations-/Weitergabelizenzen nicht abgeleitet.
Der Server selbst lädt keine Herstellerbilder aus dem Netz nach.
`explore`/`matches` liefern ergänzend `type_counts` für Kontext-/Herkunfts-
und Text-/Anbieterfilter; Massfilter bleiben vom Produktart-Facettenzähler getrennt.

Neu am 24.10.2026: **Produktbibliothek direkt unter dem Haus** mit eigenen
schematischen Darstellungen, sichtbaren Produktart-/Anbieterfiltern und
Inline-Quellendetails. Der Weg zu Produkten erfordert keinen Positionsdialog.
Gewählte Hauskörper sind getönt und umrandet. Erst Merken speichert einen
Bedarf nach Projektvalidierung. [Umsetzung und Prüfstand](../../docs/HOLZWEGE_PRODUKTBIBLIOTHEK_2026-10-24.md).

`/api/producer-catalog/explore` verwendet dieselben Regeln wie `matches`,
erlaubt aber `type_id=` für alle zu Bauteil/Funktion gehörenden Produktarten.
Zusätzliche Filter: `q`, `producer`; Herkunft `CH|all`, Seite und optionale
Masse unverändert. Für Masse zuerst eine Produktart wählen. Keine Datenmutation.

Aktuelle Korrektur 23.10.2026: ein lokal eingebundenes **Three.js-Modell**
ersetzt die verworfene SVG-Hausskizze. Neun Bereiche, darunter Terrasse;
Dachschalung, Vordach und Dachrand als eigene Anwendungen mit Produktvarianten.
[Gliederung, Werkzeugwahl, Quellen und Prüfstand](../../docs/HOLZWEGE_ANWENDUNGEN_UND_3D_2026-10-23.md).

Neu am 23.10.2026: **räumliches Haus als Bauteileinstieg**, mit getrennter
Fassaden-, Tragwerks-, Dämmungs- und Installationsebenenwahl. Funktionen öffnen
die Produktarten; Bauweisen und weitere Quellen folgen auf Wunsch.
Desktop, Tablet, Mobil- und Tastaturbedienung geprüft.
[Gestaltung und Prüfstand](../../docs/HOLZWEGE_RAEUMLICHE_BAUTEILWAHL_2026-10-23.md).

Neu am 18.10.2026: **Bauteil wählen → Funktion → Produktart → Masse** führt
zur lokalen Produzenten-Materialsuche. Schweizer Holzherkunft laut Anbieter
ist der Standardfilter. Nennmass, Zuschnitt, Bereich und unbekannt bleiben
getrennt. Produktquellen je Position merken und im Vorhabenbericht prüfen.
Einfache eigene SVG-Bilder zeigen Produktformen; keine privaten CAD-Schraffuren.
[Bedienung, Recherche und Grenzen](../../docs/HOLZWEGE_MATERIALSUCHE_PRODUZENTEN_2026-10-18.md).

`/api/building-parts` liefert Bauteile/Funktionen; der lesende Endpunkt
`/api/producer-catalog/matches` verwendet Produktart, Bauteil, Funktion,
Masse in mm, Holzart und Klasse. `origin=CH|all`, `verified=1` und `page`
steuern Herkunft, belegte Nennmasse und Seiten. Ergebnisse werden auch unter
`producer_catalog` je Position von `/api/project` mitgeführt. Neue optionale
Positionsfelder: `component_id`, `layer_id`, `producer_product_ids`.
Die Quellen-SQLite bleibt unverändert; der Website-Start bezieht keine Quellen.

Neu am 18.10.2026: **Sortimente** (`#sortimente`) zeigt lokal gesicherte
Produzentenproduktdaten. Gruppen, Artikel/Ausführungen und offene Familien
werden getrennt gezählt. Anbieter und Holzherkunft filtern, Produktdetails,
Quellen-PDFs und eigene DXF-Optionen öffnen; JSON/CSV/SQLite lokal exportieren.
[Datenstand und Methodik](../../docs/PRODUZENTENSORTIMENTE_UND_HOLZWEGE_2026-10-18.md).

`daten/lokal/produzenten/stand.json` in diesem Worktree konfiguriert mit
`database` und `data_root` die gemeinsame Datenablage im Hauptprojekt. Beide
Werte sind absolute lokale Pfade. SQLite wird ausschliesslich lesend geöffnet.
Ohne Konfiguration meldet die Ansicht einen fehlenden Bestand. Der Website-
Start löst keinen Produzentenabruf aus. Generator und Quellenkonfiguration
liegen im Hauptprojekt; für einen neuen Stand die Dokumentation beachten.

Zusätzliche lesende Endpunkte:

- `/api/producer-catalog/summary`: Zählungen und Abdeckung je Anbieter.
- `/api/producer-catalog?view=groups|products&q=...&producer=...&origin=...`:
  gefilterte, paginierte Übersicht; weitere Parameter `group`, `page`, `page_size`.
- `/api/producer-catalog/product?id=...`: Fachfelder, Quellen und CAD-Optionen.
- `/api/producer-files/...`: registrierte lokale Originale, CAD-Dateien und
  Exporte innerhalb von `data_root`. HTML-Originale werden als Text behandelt.

Neu seit 18.09.2026: der **Hausschnitt** als Einstieg über das Bauteil, im
Schritt «Gebäude grob schätzen». Bauteil im Schnitt wählen, Umkreis setzen,
Betriebe mit Produktion in der Schweiz ansehen. Hintergrund, Befunde und
Grenzen: [docs/HAUSSCHNITT_IN_HOLZWEGE_2026-09-18.md](../../docs/HAUSSCHNITT_IN_HOLZWEGE_2026-09-18.md).

Im Projektordner unter Windows `Start-Holzwege.cmd` doppelklicken. Der bisherige
Einstieg `Start-Prototyp.cmd` führt ebenfalls zu Holzwege. Der Launcher sucht
Python 3.10 oder neuer (zuerst die Codex-Laufzeit, dann `py -3` oder `python`),
verwendet einen bereits laufenden Server **dieses Projektordners** wieder oder
wählt einen freien Port zwischen 8765 und 8785. Ein neuer Server startet ohne
zusätzliches sichtbares Terminal; die Website öffnet sich im Browser. Der
Server ist ausschliesslich über `127.0.0.1` erreichbar. Für Fehlersuche im
Vordergrund:

```powershell
.\Start-Holzwege.cmd --serve 8765
```

Die Python-Erkennung und den aktuellen Datenstatus ohne Browserstart prüfen:

```powershell
.\Start-Holzwege.cmd --check
```

Materialpositionen, Quellenablage und Merkliste liegen nur im Browser (`localStorage`). Diese
Speicherung gilt je Adresse **und Port**. Der Launcher hält bei wiederholtem
Start denselben Port, solange der Server läuft. Nach einem Neustart kann ein
belegter Port eine andere Browser-Speicherung bedeuten; das Vorhaben daher
bei Bedarf als JSON exportieren und später wieder importieren. Verschiedene
Browser haben ebenfalls getrennte Speicher.

Beim Serverstart wird **nur dann** ein Import versucht, wenn die lokale
SQLite-Datei fehlt und genau der bekannte Snapshot
`daten/lokal/ecobau/produktliste_2026-09-16.html` vorhanden ist. Dabei findet
kein Netzabruf statt. Fehlt auch dieser Snapshot, startet die Website mit
leerer ecobau-Suche und nennt den fehlenden Datenstand. Ein Importfehler wird
im Vordergrundmodus angezeigt; die Website bleibt mit einem ehrlichen
Datenstatus erreichbar.

Der Import kann ausdrücklich wiederholt werden:

```powershell
python scripts/ecobau_import.py --snapshot daten/lokal/ecobau/produktliste_2026-09-16.html --observed-on 2026-09-16
```

`python` kann dabei durch den Pfad der verfügbaren Python-3.10-Laufzeit
ersetzt werden. `--output` legt eine andere SQLite-Datei unter
`daten/lokal/ecobau/` fest; `--expect-min-ratings` setzt die
Mindestanzahl für einen plausiblen Listenimport. `--live` ruft stattdessen
einmalig die öffentliche ecobau-Listenansicht ab und speichert den Snapshot
lokal. Das geschieht niemals beim Website-Start und setzt die Prüfung der
Nutzungsbedingungen voraus. Die lokale Datenbank und der HTML-Snapshot sind
gitignoriert und gehören nicht zu einer Veröffentlichung.

**Planen** startet mit einer [groben Gebäudeschätzung](../../docs/HOLZWEGE_GEBAEUDESCHAETZUNG_2026-09-17.md):
Gebäudeabmessungen und kombinierbare Bauweisen für Wände, Decken und Dach
liefern eine offen angenommene Holzvolumen- und Massenspanne. Editierbare
Lieferstrecken zeigen ausschliesslich einen hypothetischen LKW-Vergleich zur
Baustelle. Unter «Material gezielt prüfen» lassen sich bis zu 80
Materialpositionen aus sechs Holzproduktgruppen und 24 Typen anlegen.
Direkt zuordenbare Holzrahmen-, Skelett- und CLT-Anteile der Skizze lassen
sich auf Wunsch als editierbare Materialpositionen übernehmen; Skizze und
Positionen liegen in einer exportierbaren Projektdatei und im Bericht.
Stückzahl, Zuschnittlänge und eine dokumentierte Rohdichte können die
Mengen- und Umweltprojektion präzisieren. Eine angenommene Handelslänge
liefert zusätzlich einen getrennten Brutto-Zuschnittbedarf. Die gewählte Region ordnet
Standorte und Quellen ein; Rohholzland,
Rohholzregion und Lieferlos bleiben getrennte Nachweisfragen. Eine optionale
Gesamtmasse für den Umweltkontext verlangt einen Beleg oder eine eigene
Annahme. Der zentrale Entscheidungsüberblick verbindet Quellenvergleich,
Herkunftsevidenz, Bezugs-/Verarbeitungskontakte und generischen Umweltkontext.
Er zeigt alle Positionen des Vorhabens als visuelles Entscheidungsbild und führt
per Klick zu Artikelquellen, Belegstufen und offenen Nachweisen der einzelnen
Position. Der Vorhabenbericht ist als lesbare HTML- und Druckansicht erreichbar.
Maßkonflikte werden als andere Ausführungen ausgewiesen; regionale Ziele
erzeugen passende Nachweisanfragen. Zwei belegte Beispielpfade führen durch
die Anwendung. Separate Recherche ist unter **Quellen & Methode** sekundär.
Ein HTML-Bericht enthält den Arbeitsstand mit optionalem Leistungsbeschrieb.
[Beispielabläufe und Grenzen](../../docs/HOLZWEGE_INTEGRIERTER_ENTSCHEIDUNGSWEG_2026-09-16.md).

Unter dem Umweltkontext steht ein eigener, klar fiktiver
[LKW-Transportvergleich](../../docs/TRANSPORTWIRKUNG_HOLZWEGE_PILOT_2026-09-17.md)
für dieselbe angenommene Tonne Brettschichtholz. Etappen, Eingabemassen,
Strecken und Faktor sind sichtbar. Das Beispiel benutzt keine Artikel- oder
Vorhabendaten und wird keinem KBOB-Materialwert hinzugerechnet.

| Lokale API | Aufgabe |
| --- | --- |
| `/api/health` | Kleiner Dienst-/Projektordnernachweis für den Launcher |
| `/api/product-taxonomy` | Sechs Gruppen und 24 Produkttypen für die Positionsauswahl |
| `/api/region-presets` | Benannte Kantonsgruppen mit Definition und Quellenverweis |
| `POST /api/building-estimate` | Transparente Vorentwurfsbandbreite für Holzvolumen, Masse und optionale Fertigprodukt-Lieferstrecken; keine Server-Speicherung |
| `POST /api/project` | Vorhaben mit höchstens 80 Positionen validieren und Quellen-/Standort-/Umweltanalyse erzeugen, ohne Server-Speicherung oder Netzabruf |
| `/api/planning-schema` | Bauteilfelder, Einheiten und Auswahlwerte |
| `POST /api/plan` | Historischer, weiterhin getesteter Einzelbedarfsweg; wird von der aktuellen V2-Oberfläche nicht geladen |
| `/api/bootstrap` | Handelsartikel und kuratierte Fälle, vertiefte Betriebsprofile, Waldkontext und Quellabdeckung |
| `/api/businesses?q=&canton=&cantons=&category=&page=&page_size=` | Breites lokales Register; mehrere Kantone und Kategorien optional durch Komma getrennt |
| `/api/lignumdata-guide` | Geführte Originalsuche, Bereiche und Quellenbeobachtungen |
| `/api/environment-demo` | Normtür-Referenzfall mit Annahmen und Bilanzgrenze |
| `/api/transport-pilot` | Fiktiver LKW-Routenvergleich; mögliche Werkstandorte und historische Distanzreferenzen bleiben getrennte Zusatzdaten |
| `/api/ratings?q=&purpose=&group=&rating=&detail=&page=&page_size=` | Getrennter Bewertungssuchindex |
| `/api/ratings/{RatingID}` | Listenzeile und datierte Details mit Feldabgleich |
| `/api/data-status` | Listen-/Detailabdeckung, Fehler und externe Verweise |

`detail=checked|missing|issue` trennt abgeglichene Details, fehlende
Beobachtungen und Prüfbedarf. Die Liste belegt weder aktuelle Gültigkeit
noch eine Zuordnung zu einem Lieferantenartikel.

Die umfangreichen Datensätze unter `daten/lokal/` gehören nicht zu Git.
Ohne sie zeigen Register und Handelsimport einen fehlenden Stand; die sieben
kuratierten Fälle und amtlichen Kontextdaten bleiben verfügbar. Die
[Abdeckung und Reproduktion](../../docs/HOLZWEGE_V2_ABDECKUNG_2026-09-16.md)
verweist auf die getrennten Importwege. Website und Launcher laden Produkt-,
Bewertungs- und Betriebsdaten niemals selbst live nach. Nur die ausdrücklich
angeklickte Ortssuche fragt den swisstopo SearchServer direkt aus dem Browser
an. Die gewählte Gebietsdefinition und ihre Grenzen sind in
[Regionalität im Vorhaben](../../docs/REGIONALITAET_IM_VORHABEN_2026-09-17.md)
beschrieben.

Der [Detailimport](../../docs/ECOBAU_DETAILS_2026-09-16.md) wird separat gestartet
und lässt sich in begrenzten Paketen fortsetzen. Im Bewertungsbereich liest
«Stand aktualisieren» den lokalen Fortschritt neu; dies löst keinen Netzabruf aus.
HTML-Quellenproben und Detaildaten bleiben ebenfalls unter `daten/lokal/ecobau/`.

Tests im Projektordner:

```powershell
python -m unittest discover -s tests -v
```

Die aktuelle V2-Abnahme ist `node tests/holzwege_project_v2_browser.cjs`.
Sie verwendet standardmässig Port 8779; `HOLZWEGE_URL` kann auf die laufende
Website `http://127.0.0.1:8778` zeigen. Benötigt Playwright und Edge;
`NODE_PATH` kann auf die gebündelten Codex-Node-Pakete zeigen. Ein frischer
Browserkontext schützt die Projekte im Nutzerbrowser. Desktop und
390/360 Pixel sind geprüft, Screenshots unter `tmp/holzwege-v2/`.
Die früheren Browser-Testdateien beschreiben V1 und sind keine V2-Abnahme.

Der frühere Zehn-Beispiele-Prototyp bleibt per
`python src/ecobau_prototyp/server.py --port 8766` direkt startbar.
