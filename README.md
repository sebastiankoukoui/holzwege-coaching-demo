# Holzwege für das Coaching

Holzprodukte am Haus, in der Suche oder auf der Karte finden und im Browser merken.

## Im Browser testen

[Öffentliche Holzwege-Demo](https://sebastiankoukoui.github.io/holzwege-coaching-demo/) mit Haus, Produktsuche, Karte und Merkliste. Der Webstand vom 23. Dezember 2026 umfasst 2’081 Einträge von 33 Anbietern. Varianten und Sammelartikel zählen als Suchzeilen. Die 896 Schweizer Angaben beziehen sich auf die beschriebenen Angebote. Die Herkunft eines Lieferloses ist beim Anbieter zu klären.

[Videoanleitung mit sieben Kapiteln](https://sebastiankoukoui.github.io/holzwege-coaching-demo/#hilfe) · [Beispiel Zürich selbst testen](https://sebastiankoukoui.github.io/holzwege-coaching-demo/?beispiel=terrasse#planen)

GitHub Pages verwendet den Ordner `docs`. Die nachfolgende Python-Testfassung und die Quelldaten im Stammverzeichnis haben einen früheren Stand. Ein erneuter Export aus dieser Fassung würde die neuere Websuche überschreiben.

## Frühere Python-Testfassung

[Codespace öffnen](https://codespaces.new/sebastiankoukoui/holzwege-coaching-demo?quickstart=1). Wenn der Browser die Vorschau nicht automatisch öffnet, in Codespaces unter **Ports** bei **8778 · Holzwege** auf **Open in Browser** klicken. Die Vorschau ist über den privaten Port an den GitHub-Zugang gebunden.

Im Film führt die Suche für eine Terrasse von der Holzart über den Anbieterort und den Herkunftsbeleg bis zur Merkliste.

## Lokal testen

Unter Windows kann `Start-Holzwege.cmd` direkt geöffnet werden. Alternativ `python src/holzwege/server.py --port 8778` ausführen und im Browser `http://127.0.0.1:8778/` öffnen.

[Suchdaten und Quellen](Datenstand.json) · [Quellenregister](Quellen/Quellenregister.csv) · [Pflege](Pflege.md)

Die Coaching-Fassung verwendet eigene Produktschemata und verlinkt auf die Herstelleroriginale.
