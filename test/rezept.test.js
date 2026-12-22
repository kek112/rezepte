import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRezept, slugify } from '../src/rezept.js';

const BEISPIEL = `---
titel: Linsensuppe
portionen: 4
zeit: 45
tags: [suppe, vegetarisch]
quelle: Oma
---

## Zutaten

- 200 g rote Linsen
- Salz

## Zubereitung

1. Linsen **waschen**.
2. Kochen.

## Notizen

Schmeckt am nächsten Tag besser.
`;

test('parseRezept liest Kopf und Abschnitte', () => {
  const r = parseRezept(BEISPIEL, 'linsensuppe.md');
  assert.equal(r.slug, 'linsensuppe');
  assert.equal(r.titel, 'Linsensuppe');
  assert.equal(r.portionen, 4);
  assert.equal(r.zeit, 45);
  assert.deepEqual(r.tags, ['suppe', 'vegetarisch']);
  assert.equal(r.quelle, 'Oma');
  assert.equal(r.bild, null);
  assert.deepEqual(r.zutaten, [
    { menge: 200, bis: null, rest: 'g rote Linsen', text: '200 g rote Linsen' },
    { menge: null, bis: null, rest: 'Salz', text: 'Salz' },
  ]);
  assert.equal(r.schritte.length, 2);
  assert.match(r.schritte[0], /<strong>waschen<\/strong>/);
  assert.match(r.weiteres, /<h2>Notizen<\/h2>/);
  assert.match(r.weiteres, /nächsten Tag/);
});

test('slugify macht URL-taugliche Namen', () => {
  assert.equal(slugify('Käse Spätzle.md'), 'kaese-spaetzle');
  assert.equal(slugify('Grüße aus Köln!.md'), 'gruesse-aus-koeln');
  assert.equal(slugify('linsensuppe.md'), 'linsensuppe');
});

test('ohne titel bricht ab', () => {
  assert.throws(() => parseRezept('---\nportionen: 2\n---\n', 'linsen.md'), /linsen\.md: titel fehlt/);
});

test('ungültige portionen bricht ab', () => {
  assert.throws(() => parseRezept('---\ntitel: X\nportionen: vier\n---\n', 'x.md'), /x\.md: .*portionen/);
  assert.throws(() => parseRezept('---\ntitel: X\nportionen: 0\n---\n', 'x.md'), /portionen/);
});

test('ungültige zeit bricht ab', () => {
  assert.throws(() => parseRezept('---\ntitel: X\nzeit: lang\n---\n', 'x.md'), /x\.md: .*zeit/);
});

test('kaputtes YAML nennt die Datei', () => {
  assert.throws(() => parseRezept('---\ntitel: [kaputt\n---\n', 'kaputt.md'), /kaputt\.md/);
});

test('ohne portionen ist portionen null', () => {
  const r = parseRezept('---\ntitel: X\n---\n## Zutaten\n- Salz\n', 'x.md');
  assert.equal(r.portionen, null);
  assert.deepEqual(r.tags, []);
  assert.deepEqual(r.schritte, []);
});

test('tags als Text werden zur Liste', () => {
  const r = parseRezept('---\ntitel: X\ntags: suppe\n---\n', 'x.md');
  assert.deepEqual(r.tags, ['suppe']);
});

test('Zutaten behalten Originaltext und Gruppen', () => {
  const r = parseRezept('---\ntitel: X\n---\n## Zutaten\n\nFür den Teig:\n- 1/2 TL Salz\n\n### Für die Soße\n- ½ Bund Dill\n', 'x.md');
  assert.deepEqual(r.zutaten, [
    { gruppe: 'Für den Teig' },
    { menge: 0.5, bis: null, rest: 'TL Salz', text: '1/2 TL Salz' },
    { gruppe: 'Für die Soße' },
    { menge: 0.5, bis: null, rest: 'Bund Dill', text: '½ Bund Dill' },
  ]);
});

test('bild muss in bilder/ liegen', () => {
  assert.throws(() => parseRezept('---\ntitel: X\nbild: rezepte/x.jpg\n---\n', 'x.md'), /x\.md: bild muss/);
  assert.throws(() => parseRezept('---\ntitel: X\nbild: /bilder/x.jpg\n---\n', 'x.md'), /bild muss/);
  assert.throws(() => parseRezept('---\ntitel: X\nbild: bilder/../x.jpg\n---\n', 'x.md'), /bild muss/);
});

test('leerer Slug bricht ab', () => {
  assert.throws(() => parseRezept('---\ntitel: X\n---\n', '!!!.md'), /!!!\.md: .*Dateiname/);
});

test('portionen muss eine echte Zahl sein', () => {
  assert.throws(() => parseRezept('---\ntitel: X\nportionen: true\n---\n', 'x.md'), /portionen/);
  assert.throws(() => parseRezept('---\ntitel: X\nportionen: [4]\n---\n', 'x.md'), /portionen/);
});

test('Text vor der ersten Überschrift ist die Einleitung', () => {
  const r = parseRezept('---\ntitel: X\n---\nKurz *gesagt*.\n\n## Zutaten\n- Salz\n\n## Notizen\nN\n', 'x.md');
  assert.match(r.einleitung, /<em>gesagt<\/em>/);
  assert.doesNotMatch(r.weiteres, /gesagt/);
  assert.match(r.weiteres, /Notizen/);
});
