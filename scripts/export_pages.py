"""Export the browser demo from the curated coaching snapshot."""
from pathlib import Path
import json
import shutil
import sys
from contextlib import closing

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "src/holzwege"))
import server
import producer_catalog
import producer_matching
import origin_review
from producer_enrichment import FILE as EXTRA_FILE, read
from product_discovery import group_of, map_locations
from product_use import LINEAR
from search_filters import species_names

target = root / "docs"
shutil.copytree(root / "src/holzwege/web", target, dirs_exist_ok=True)
shutil.copy2(root / "scripts/pages-catalog.js", target / "pages-catalog.js")
(target / ".nojekyll").touch()

products = producer_matching.products()
providers = map_locations(products)
with closing(producer_catalog.connect(producer_catalog.location()[0])) as con:
    sources_by_id = {row["id"]: json.loads(row["details_json"]) for row in con.execute("SELECT id,details_json FROM sources")}
sources_by_id.update({item["id"]: item for item in read(EXTRA_FILE).get("sources", [])})
public_fields = """
id producer family manufacturer_article_number record_type width_mm height_mm
thickness_mm deck_width_mm length_mm dimension_options grade surface species
origin_region origin_countries origin_status origin_claims origin_context context_origin_claims
source_url source_locator product_description geometry_status presentation visual_profile visual_type_id
lamella_count reviewed_type_ids reviewed_component_ids reviewed_layer_ids
edge_profiles density_kg_m3 material_construction execution_options facts_checked_on producer_role
""".split()
catalogue = []
for product in products:
    if not product["presentation"]["type_ids"] or product["record_type"] == "table_row_unresolved":
        continue
    ids = [product.get("source_id"), *product.get("additional_source_ids", [])]
    ids.extend(claim["source_id"] for claim in product.get("origin_claims", []) if claim.get("source_id"))
    sources = [sources_by_id[key] for key in dict.fromkeys(ids) if key in sources_by_id]
    sources.extend(origin_review.sources_for(product))
    sources = {source["url"]: source for source in sources if source.get("url")}
    catalogue.append({
        "product": {k: product[k] for k in public_fields if k in product},
        "group": group_of(product),
        "woods": sorted(species_names(product.get("species", []))),
        "sources": [{k: s[k] for k in ("url", "producer", "retrieved_at", "sha256") if s.get(k)} for s in sources.values()],
    })

payload = {
    "catalogue": catalogue,
    "providers": providers,
    "linear": sorted(LINEAR),
    "bootstrap": {"products": []},
    "data-status": {"ratings": 0, "available": False},
    "product-taxonomy": server.taxonomy(),
    "building-parts": {"components": server.building_components(), "construction_guide": server.construction_guide()},
    "hausschnitt": server.load_hausschnitt(),
}
(target / "pages-data.json").write_text(
    json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
)

def edit(file, old, new):
    path = target / file
    s = path.read_text(encoding="utf-8")
    assert old in s, (file, old)
    path.write_text(s.replace(old, new), encoding="utf-8")

edit("index.html", '<script src="app.js" defer>', '<script src="pages-catalog.js" defer></script>\n  <script src="app.js" defer>')
edit("index.html", 'Lokaler akademischer Prototyp · Datenstand und Grenzen je Quelle.', 'Öffentliche Demo · Ergänzungen 09.12.2026.')
edit("index.html", 'Mein Vorhaben <span', 'Merkliste <span')
edit("app.js", 'async function api(path){', 'async function api(path){return pagesApi(path);}\nasync function localApi(path){')
edit("app.js", 'Der lokale Datenstand ist nicht erreichbar.', 'Die Demodaten konnten nicht geladen werden.')
edit("app.js", ' Bitte den lokalen Server prüfen und die Seite neu laden.', ' Bitte die Seite neu laden.')
edit("search-shell.js", '<a class="hw-direct-search" href="#produkte">Direkt suchen</a>', '<div><a class="hw-direct-search" href="testfaelle.html">Testfälle</a> <a class="hw-direct-search" href="#produkte">Direkt suchen</a></div>')
edit("search-shell.js", "async function hwRenderProject(){", "async function hwRenderProject(){return pagesRenderSaved();}\nasync function hwRenderFullProject(){")
edit("search-shell.js", "function hwCount(){", "function hwCount(){return pagesSavedCount();}\nfunction hwCountFullProject(){")
edit("search-shell.js", ",'quellen','gebaeude','entdecken'", "")
edit("search-shell.js", '<p>Holzwege ist ein lokaler Forschungsprototyp. Produktangaben bleiben mit ihren Originalquellen verknüpft.</p>', '<p>Diese öffentliche Fassung enthält das Haus, die Produktsuche, die Karte und eine Merkliste im Browser. Grundbestand 28.10.2026, Ergänzungen 09.12.2026.</p>')
edit("search-shell.js", '<a class="hw-link-button" href="#quellen">Originalbestände durchsuchen</a><a class="hw-link-button" href="#gebaeude">Gebäudebedarf schätzen</a><button class="hw-link-button" data-hw-legacy-shelf>Frühere Quellenablage (${project.saved.length})</button>', '<a class="hw-link-button" href="#produkte">Produkte suchen</a>')
edit("search-shell.js", 'Herstellerbilder und Zeichnungen dienen derzeit der lokalen Entwurfsprüfung. Lignumdata wird im vereinbarten akademischen Rahmen genutzt; das Angebot wird nicht gespiegelt.', 'Die Produktkarten zeigen eigene Querschnittsschemata. Die Originalquellen findest du in den Produktdetails.')
edit("search-shell.js", '<button type="button" data-hw-map-mode="project" aria-pressed="false">Mein Vorhaben</button>', '')
edit("search-shell.js", '<button type="button" data-hw-map-mode="project" aria-pressed="${hw.mapMode===\'project\'}">Mein Vorhaben</button>', '')
edit("house-products.js", 'async function hpSave(id,button){', 'async function hpSave(id,button){return pagesToggleSaved(id,button);}\nasync function hpSaveFullProject(id,button){')
edit("house-products.js", "saved=hpSavedPosition(row.matched_type_id)?.producer_product_ids.includes(p.id)", "saved=pagesIsSaved(p.id)")
edit("house-products.js", 'Für Vorhaben merken', 'Zur Merkliste hinzufügen')
edit("house-products.js", 'Aus der Position entfernen', 'Aus der Merkliste entfernen')
edit("house-products.js", '<div class="hp-image-mode" hidden role="group" aria-label="Bildansicht"><button type="button" data-hp-view="photo" aria-pressed="${productMediaMode()===\'photo\'}">Bilder</button><button type="button" data-hp-view="schema" aria-pressed="${productMediaMode()===\'schema\'}">Schema</button></div>', '')
edit("house-products.js", 'Passende Herstellerbilder, sonst Zeichnung oder eigenes Schema.', 'Die Produktkarten zeigen eigene Querschnittsschemata.')
print(f"{len(catalogue)} searchable products exported to {target}")
