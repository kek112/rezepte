# Rezeptseite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Statische Rezeptseite auf GitHub Pages, gebaut aus Markdown-Dateien im Repo.

**Architecture:** `npm run build` liest `rezepte/*.md`, prüft und parst sie
(`src/rezept.js`, `src/menge.js`), schreibt HTML nach `dist/` (`src/seiten.js`,
`src/build.js`). Suche, Filter, Abhaken und Portionsrechner laufen im Browser
(`public/app.js`). GitHub Actions baut bei jedem Push auf `main` und
veröffentlicht `dist/`.

**Tech Stack:** Node 22 (ESM), `gray-matter`, `marked`, `node:test`, GitHub Actions (`actions/upload-pages-artifact`, `actions/deploy-pages`).

**Spec:** `docs/superpowers/specs/2026-12-21-rezeptseite-design.md`

## Global Constraints

- Node ≥ 22, `"type": "module"`, keine weiteren Laufzeit-Abhängigkeiten außer `gray-matter` und `marked`.
- Alle Texte der Oberfläche auf Deutsch, `<html lang="de">`.
- Alle Links relativ (Seite liegt unter `/rezepte/`).
- Kopfdaten: `titel` (Pflicht, Text), `portionen` (optional, ganze Zahl ≥ 1), `zeit` (optional, Minuten, Zahl), `tags` (optional, Liste), `bild` (optional, Pfad unter `bilder/`), `quelle` (optional, Text/URL).
- Zahlen deutsch formatieren: Komma als Dezimaltrenner.
- Viewport-Meta, Grundschrift ≥ 18 px, Tippflächen ≥ 44 px.

## Review Focus

1. Fehlerhafte Kopfdaten (kein `titel`, `portionen: "vier"`) → Build bricht mit Dateiname + Grund ab, statt das Rezept wegzulassen.
2. Rezept ohne `portionen` → Detailseite zeigt keinen Rechner, Zutaten unverändert.
3. Mengenformen `1/2 TL`, `1,5 l`, `2-3 Eier`, `½ Bund`, `Salz` → richtig erkannt; ohne Zahl bleibt die Zeile beim Umrechnen gleich.
4. Dateinamen mit Umlauten/Leerzeichen (`Käse Spätzle.md`) → stabiler, URL-tauglicher Slug (`kaese-spaetzle`); zwei Dateien mit gleichem Slug → Build-Fehler.
5. `bild` zeigt auf nicht vorhandene Datei → Build-Fehler mit Dateiname.

---

## Dateistruktur

```
package.json
src/menge.js          Mengen parsen/skalieren/formatieren (auch vom Browser genutzt)
src/rezept.js         eine .md-Datei → Rezept-Objekt, mit Prüfung
src/seiten.js         Rezept(e) → HTML-Strings
src/build.js          liest rezepte/, schreibt dist/
public/app.js         Suche, Filter, Abhaken, Portionsrechner
public/style.css
rezepte/              ein Rezept pro .md
bilder/               Fotos
VORLAGE.md            Vorlage für neue Rezepte
test/*.test.js
.github/workflows/pages.yml
```

### Task 1: Projektgerüst und Mengen-Parser

**Files:**
- Create: `package.json`, `.gitignore` (`node_modules/`, `dist/`), `src/menge.js`
- Test: `test/menge.test.js`

**Interfaces:**
- Produces:
  - `parseMenge(zeile: string) -> { menge: number|null, bis: number|null, rest: string }`
  - `skaliere(z: {menge,bis,rest}, faktor: number) -> string` (fertige Zeile)
  - `formatZahl(n: number) -> string`

- [ ] **Step 1: `package.json`** mit `"type": "module"`, `"engines": {"node": ">=22"}`, Scripts `"build": "node src/build.js"`, `"test": "node --test"`; `npm i gray-matter marked`.
- [ ] **Step 2: Failing tests** in `test/menge.test.js`:

```js
assert.deepEqual(parseMenge('200 g Linsen'), { menge: 200, bis: null, rest: 'g Linsen' });
assert.deepEqual(parseMenge('1,5 l Brühe'), { menge: 1.5, bis: null, rest: 'l Brühe' });
assert.deepEqual(parseMenge('1/2 TL Salz'), { menge: 0.5, bis: null, rest: 'TL Salz' });
assert.deepEqual(parseMenge('½ Bund Petersilie'), { menge: 0.5, bis: null, rest: 'Bund Petersilie' });
assert.deepEqual(parseMenge('2-3 Eier'), { menge: 2, bis: 3, rest: 'Eier' });
assert.deepEqual(parseMenge('Salz'), { menge: null, bis: null, rest: 'Salz' });
assert.equal(skaliere(parseMenge('200 g Linsen'), 1.5), '300 g Linsen');
assert.equal(skaliere(parseMenge('2-3 Eier'), 2), '4–6 Eier');
assert.equal(skaliere(parseMenge('Salz'), 3), 'Salz');
assert.equal(formatZahl(0.3333), '0,33');
assert.equal(formatZahl(2), '2');
```

- [ ] **Step 3:** `npm test` → FAIL (Modul fehlt).
- [ ] **Step 4: Implement** in `src/menge.js`. Erkennt am Zeilenanfang: Ganzzahl, Dezimalzahl mit `,` oder `.`, Bruch `a/b`, Unicode `¼ ½ ¾`, Bereich mit `-` oder `–`. `formatZahl` rundet auf 2 Nachkommastellen, entfernt Nullen, Komma als Trenner. Datei darf nichts aus Node importieren (läuft auch im Browser).
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat: Mengen parsen und skalieren`

### Task 2: Rezeptdatei parsen und prüfen

**Files:**
- Create: `src/rezept.js`
- Test: `test/rezept.test.js`

**Interfaces:**
- Consumes: `parseMenge` aus Task 1.
- Produces:
  - `slugify(dateiname: string) -> string` (`'Käse Spätzle.md'` → `'kaese-spaetzle'`)
  - `parseRezept(text: string, dateiname: string) -> Rezept`
  - `Rezept = { slug, titel, portionen: number|null, zeit: number|null, tags: string[], bild: string|null, quelle: string|null, zutaten: {menge,bis,rest}[], schritte: string[] /* HTML */, weiteres: string /* HTML */ }`
  - Fehler: `throw new Error(\`${dateiname}: <Grund>\`)`

- [ ] **Step 1: Failing tests:** Beispieltext mit Kopf, `## Zutaten` (2 Zeilen), `## Zubereitung` (2 Schritte), `## Notizen` → Felder wie erwartet; `slugify` für Umlaute/ß/Leerzeichen; ohne `titel` → wirft `/linsen\.md: titel fehlt/`; `portionen: vier` → wirft `/portionen/`; ohne `portionen` → `portionen === null`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement** mit `gray-matter` für den Kopf, Abschnitte an `## ` trennen (Überschrift case-insensitiv), Listenpunkte `- `/`* ` bzw. `1. ` ausschneiden, Schritte und Rest mit `marked` nach HTML.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: Rezeptdateien parsen und prüfen`

### Task 3: HTML-Seiten und Build

**Files:**
- Create: `src/seiten.js`, `src/build.js`, `public/style.css`, `rezepte/linsensuppe.md` (Beispiel), `VORLAGE.md`
- Test: `test/seiten.test.js`, `test/build.test.js`

**Interfaces:**
- Consumes: `parseRezept`, `formatZahl`.
- Produces:
  - `renderIndex(rezepte: Rezept[]) -> string` – Liste alphabetisch nach Titel; jedes `<li>` hat `data-tags="a b"` und `data-suche="<titel + zutaten, kleingeschrieben>"`; Suchfeld `#suche`, Tag-Knöpfe `button[data-tag]`.
  - `renderRezept(r: Rezept) -> string` – Zutaten als `<li><label><input type="checkbox"> <span data-menge data-bis data-rest>…</span></label></li>`; Rechner `#portionen` (−/+ Knöpfe, Startwert `r.portionen`) nur wenn `portionen` gesetzt; `data-basis="<portionen>"` am Zutaten-`<ul>`.
  - `build({ quelle: 'rezepte', bilder: 'bilder', ziel: 'dist' }) -> Promise<void>` – schreibt `dist/index.html`, `dist/<slug>/index.html`, kopiert `public/*`, `bilder/*` und `src/menge.js`.

- [ ] **Step 1: Failing tests:** `renderIndex` enthält beide Titel in alphabetischer Reihenfolge und `data-tags`; Titel mit `<` wird escaped; `renderRezept` ohne `portionen` enthält kein `id="portionen"`; `build` in einem Temp-Ordner mit 2 Rezepten erzeugt `index.html` und beide Unterseiten; doppelter Slug → wirft mit beiden Dateinamen; `bild: bilder/fehlt.jpg` → wirft `/fehlt\.jpg/`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement.** Seiten verlinken `style.css`/`app.js` relativ (`../` auf Unterseiten). `build.js` ruft `build()` auf, wenn direkt gestartet. `style.css`: Grundschrift 18 px, Tippflächen ≥ 44 px, eine Spalte, max. Breite 40rem, Bild oben volle Breite.
- [ ] **Step 4:** `npm test` → PASS; `npm run build` → `dist/linsensuppe/index.html` existiert.
- [ ] **Step 5: Commit** `feat: Seiten bauen`

### Task 4: Browser-Logik

**Files:**
- Create: `public/app.js` (ES-Modul, importiert `./menge.js` bzw. `../menge.js`)
- Test: `test/app.test.js` (Playwright gegen `dist/`, Chromium ist vorinstalliert, `require('playwright')`)

**Interfaces:**
- Consumes: DOM-Attribute aus Task 3, `parseMenge`/`skaliere` aus Task 1.

- [ ] **Step 1: Failing tests** (nach `npm run build`, Seite per `file://`):
  - Übersicht: Tippen von „linsen“ in `#suche` blendet Nicht-Treffer aus; Klick auf `button[data-tag="suppe"]` zeigt nur Rezepte mit dem Tag, zweiter Klick hebt den Filter auf.
  - Detail: Klick auf „+“ bei 4 Portionen → 5 und `200 g` wird `250 g`; Zeile „Salz“ bleibt „Salz“; Checkbox anklicken streicht Zeile durch (Klasse `erledigt`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement.** Suche und Tag-Filter wirken zusammen (UND). Portionen nicht unter 1.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: Suche, Filter und Portionsrechner`

### Task 5: Veröffentlichen

**Files:**
- Create: `.github/workflows/pages.yml`, `README.md`

- [ ] **Step 1: Workflow:** Trigger `push` auf `main` + `workflow_dispatch`; Job `build`: checkout, `actions/setup-node` (22, Cache npm), `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact` (`dist`); Job `deploy`: `actions/deploy-pages`, `permissions: pages: write, id-token: write`.
- [ ] **Step 2: README:** Adresse der Seite, „Neues Rezept: `VORLAGE.md` kopieren nach `rezepte/<name>.md`, Bild nach `bilder/`“.
- [ ] **Step 3: Pages einschalten:** `gh api -X POST repos/kek112/rezepte/pages -f build_type=workflow`. Schlägt das wegen privatem Repo fehl, dem Nutzer melden (Repo öffentlich machen oder Pro) – nicht selbst ändern.
- [ ] **Step 4: Push auf `main`** (nach Freigabe durch den Nutzer), Actions-Lauf abwarten: `gh api repos/kek112/rezepte/actions/runs?per_page=1` → `conclusion: success`.
- [ ] **Step 5: Prüfen:** `https://kek112.github.io/rezepte/` und `/rezepte/linsensuppe/` laden (Playwright-Screenshot, Handy-Viewport).
- [ ] **Step 6: Commit** `ci: auf GitHub Pages veröffentlichen`

## Danach: Rezepte hinzufügen (Ablauf im Chat)

1. Du schickst Rezept (Text, Foto oder Link).
2. Claude schreibt `rezepte/<slug>.md` nach `VORLAGE.md`, ggf. Bild nach `bilder/`.
3. `npm test && npm run build` lokal, dann commit + push auf `main` → Seite aktualisiert sich in ~1 Minute.
