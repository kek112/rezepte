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
    { menge: 200, bis: null, rest: 'g rote Linsen' },
    { menge: null, bis: null, rest: 'Salz' },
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
