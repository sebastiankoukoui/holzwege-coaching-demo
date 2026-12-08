# Holzwege für das Coaching

Interaktive Testfassung mit Hausansicht, Produktsuche, Karte und Vorhaben. Der mitgelieferte datierte Suchbestand läuft direkt mit Python.

## Im Browser testen

[Öffentliche Holzwege-Demo](https://sebastiankoukoui.github.io/holzwege-coaching-demo/) mit Haus, Produktsuche, Karte und Merkliste. Der Suchbestand hat den Stand vom 28. Oktober 2026.

[Codespace öffnen](https://codespaces.new/sebastiankoukoui/holzwege-coaching-demo?quickstart=1). Wenn der Browser die Vorschau nicht automatisch öffnet, in Codespaces unter **Ports** bei **8778 · Holzwege** auf **Open in Browser** klicken. Die Vorschau ist über den privaten Port an den GitHub-Zugang gebunden.

**Testweg:** Dach wählen, «Dachrand / Stirn- und Traufbretter» anklicken, dann «Passende Produkte anzeigen». Über «Karte» lassen sich die Treffer nach Anbieterort ansehen.

## Lokal testen

Unter Windows kann `Start-Holzwege.cmd` direkt geöffnet werden. Alternativ `python src/holzwege/server.py --port 8778` ausführen und im Browser `http://127.0.0.1:8778/` öffnen.

[Suchdaten und Quellen](Datenstand.json) · [Quellenregister](Quellen/Quellenregister.csv) · [Pflege](Pflege.md)

Die Coaching-Fassung verwendet eigene Produktschemata und verlinkt auf die Herstelleroriginale.
