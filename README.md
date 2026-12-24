# Holzwege

[Holzwege öffnen](https://sebastiankoukoui.github.io/holzwege-coaching-demo/) · [Direkt zur Produktsuche](https://sebastiankoukoui.github.io/holzwege-coaching-demo/#produkte) · [Karte](https://sebastiankoukoui.github.io/holzwege-coaching-demo/#karte) · [Videoanleitung](https://sebastiankoukoui.github.io/holzwege-coaching-demo/#hilfe)

Holzwege hilft bei der Suche nach Produkten aus Schweizer Holz. Die Auswahl umfasst 896 Katalogeinträge von 29 Anbietern. Je nach Katalog entspricht ein Eintrag einer einzelnen Abmessung oder einem Angebot in mehreren Varianten.

## Eine Terrasse in Zürich planen

[Beispiel öffnen](https://sebastiankoukoui.github.io/holzwege-coaching-demo/?beispiel=terrasse#planen). Im Umkreis von 150 km erscheinen vier Angebote aus Lärche oder Douglasie. In den Produktdetails lassen sich die Angaben der Anbieter prüfen. Die Merkliste bleibt im verwendeten Browser gespeichert.

Die Karte zeigt Anbieterstandorte. Der Filter bezieht sich auf die Luftlinie zum gewählten Ort. Die Angabe zur Holzherkunft stammt vom Anbieter und kann für einen Artikel oder ein Sortiment gelten. Einen Nachweis für eine bestimmte Lieferung erhält man beim Anbieter.

## Website betreiben

GitHub Pages veröffentlicht den Ordner [docs](docs) aus dem Branch `main`. Für die lokale Vorschau im Stammverzeichnis `python -m http.server 8778 --bind 127.0.0.1 --directory docs` ausführen und [die Suche öffnen](http://127.0.0.1:8778/).

Der Webkatalog liegt in [pages-data.json](docs/pages-data.json). Bei Änderungen auch die [Varianten](docs/Varianten.html) und Suchbeispiele prüfen. In der Produktsuche dürfen nur Angebote mit eindeutiger Schweizer Holzherkunft erscheinen. Die Anwendung nutzt eigene Produktschemata und verlinkt die Originalquellen.

Die Python-Entwicklungsdateien ausserhalb von `docs` sind für GitHub Pages nicht erforderlich. Für die aktuelle Vorschau dient der Befehl oben.
