import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRezept } from '../src/rezept.js';
import { renderRezept, renderIndex } from '../src/seiten.js';

const BASIS = `---
titel: Seitan
portionen: 4
---
## Zutaten

Trocken:
- 250 g Seitanpulver
- 2 TL Räucherpaprika
Flüssig:
- 230 ml kaltes Wasser
- 3 EL Sojasauce
- 1 TL Senf

## Zubereitung

1. Kneten.
`;

const mit = (varianten) => BASIS + `\n## Varianten\n\n${varianten}\n\n## Notizen\n\nN\n`;

test('Varianten werden gegen die Grundliste aufgelöst', () => {
  const r = parseRezept(mit(`Jeweils auf 250 g Pulver.

### Gyros / Döner
- Dazu: 2 TL Oregano
- Dazu: 1 Prise Zimt

### Hähnchen-Art
- Weglassen: Räucherpaprika
- Statt sojasauce: 1 EL Sojasauce
- Dazu: 1 TL Salz
- Anders garen: Als Rolle **dämpfen**.`), 'seitan.md');
  assert.match(r.variantenEinleitung, /Jeweils auf 250 g Pulver/);
  assert.equal(r.varianten.length, 2);
  const [gyros, huhn] = r.varianten;
  assert.equal(gyros.name, 'Gyros / Döner');
  assert.equal(gyros.slug, 'gyros-doener');
  assert.deepEqual(gyros.dazu.map((z) => z.text), ['2 TL Oregano', '1 Prise Zimt']);
  assert.equal(gyros.dazu[0].menge, 2);
  assert.equal(huhn.slug, 'haehnchen-art');
  // Indizes beziehen sich auf r.zutaten (inkl. Gruppenzeilen)
  assert.equal(r.zutaten[huhn.weg[0]].text, '2 TL Räucherpaprika');
  assert.equal(huhn.statt.length, 1);
  assert.equal(r.zutaten[huhn.statt[0].index].text, '3 EL Sojasauce');
  assert.equal(huhn.statt[0].zutat.text, '1 EL Sojasauce');
  assert.equal(huhn.statt[0].zutat.menge, 1);
  assert.equal(huhn.hinweise.length, 1);
  assert.match(huhn.hinweise[0], /<strong>Anders garen:<\/strong> Als Rolle <strong>dämpfen<\/strong>\./);
  // Varianten stehen nicht zusätzlich als Text unter dem Rezept
  assert.doesNotMatch(r.weiteres, /Gyros/);
  assert.match(r.weiteres, /Notizen/);
});

test('Rezept ohne Varianten hat leere Liste', () => {
  const r = parseRezept(BASIS, 'seitan.md');
  assert.deepEqual(r.varianten, []);
  assert.equal(r.variantenEinleitung, '');
});

test('Variante mit unbekannter Zutat bricht ab', () => {
  assert.throws(() => parseRezept(mit('### Rind\n- Weglassen: Tomatenmark'), 'seitan.md'),
    /seitan\.md: Variante „Rind“: „Tomatenmark“ passt zu keiner Zutat/);
});

test('Mehrdeutiger Name bricht ab, exakter Treffer gewinnt', () => {
  assert.throws(() => parseRezept(mit('### X\n- Weglassen: a'), 'seitan.md'), /„a“ passt zu mehreren Zutaten/);
  const md = BASIS.replace('- 1 TL Senf', '- 1 TL Senf\n- 1 EL Senfkörner');
  const r = parseRezept(md + '\n## Varianten\n\n### X\n- Weglassen: Senf\n', 'seitan.md');
  assert.equal(r.zutaten[r.varianten[0].weg[0]].text, '1 TL Senf');
});

test('Doppelte oder reservierte Variantennamen brechen ab', () => {
  assert.throws(() => parseRezept(mit('### Gyros\n- Dazu: Salz\n### gyros\n- Dazu: Pfeffer'), 'seitan.md'), /Variante „gyros“ gibt es doppelt/);
  assert.throws(() => parseRezept(mit('### Grundrezept\n- Dazu: Salz'), 'seitan.md'), /„Grundrezept“ ist als Variantenname reserviert/);
});

test('Weglassen und Statt auf dieselbe Zutat bricht ab', () => {
  assert.throws(() => parseRezept(mit('### X\n- Weglassen: Senf\n- Statt Senf: 2 TL Senf'), 'seitan.md'), /Senf.*doppelt geändert/);
});

test('Rezeptseite enthält Auswahl und Variantendaten', () => {
  const r = parseRezept(mit('Jeweils auf 250 g.\n\n### Hähnchen-Art\n- Weglassen: Räucherpaprika\n- Statt Sojasauce: 1 EL Sojasauce\n- Dazu: 1 TL Salz\n- Hinweis: Anders garen.'), 'seitan.md');
  const html = renderRezept(r);
  assert.match(html, /<div class="varianten-wahl"[^>]*>/);
  assert.match(html, /<button type="button" data-variante="" aria-pressed="true">Grundrezept<\/button>/);
  assert.match(html, /<button type="button" data-variante="haehnchen-art" aria-pressed="false">Hähnchen-Art<\/button>/);
  assert.match(html, /<li data-weg="haehnchen-art"><label><input type="checkbox"> <span class="zutat"[^>]*>2 TL Räucherpaprika/);
  assert.match(html, /<span class="zutat" data-ausser="haehnchen-art"[^>]*>3 EL Sojasauce<\/span><span class="zutat geaendert" data-nur="haehnchen-art" hidden data-menge="1"[^>]*>1 EL Sojasauce<\/span>/);
  assert.match(html, /<li class="gruppe" data-nur="haehnchen-art" hidden>Dazu für Hähnchen-Art<\/li>/);
  assert.match(html, /<li class="neu" data-nur="haehnchen-art" hidden><label><input type="checkbox"> <span class="zutat" data-menge="1"[^>]*>1 TL Salz<\/span>/);
  assert.match(html, /<div class="varianten-hinweis" data-nur="haehnchen-art" hidden>/);
  assert.match(html, /Jeweils auf 250 g\./);
});

test('Rezept ohne Varianten hat keine Auswahl', () => {
  assert.doesNotMatch(renderRezept(parseRezept(BASIS, 'seitan.md')), /varianten-wahl/);
});

test('Suche findet Variantennamen', () => {
  const r = parseRezept(mit('### Gyros / Döner\n- Dazu: 2 TL Oregano'), 'seitan.md');
  assert.match(renderIndex([r]), /data-suche="[^"]*gyros \/ döner[^"]*oregano/);
});
