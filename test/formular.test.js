import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rezeptMarkdown, pruefe, zutatenText, schritteText } from '../src/formular.js';
import { parseRezept, slugify } from '../src/rezept.js';

const voll = {
  titel: 'Omas Kuchen: "der Beste" #1',
  portionen: '8',
  zeit: '75',
  tags: 'Backen, süß, ',
  einleitung: 'Ein Klassiker.',
  zutaten: 'Teig:\n200 g Mehl\n- 1/2 TL Salz\n\nBelag:\n3 Äpfel',
  zubereitung: '1. Teig kneten.\n2) Belegen.\n\nBacken.',
  notizen: 'Hält drei Tage.',
  quelle: 'https://example.org/kuchen',
};

test('rezeptMarkdown ergibt eine gültige Rezeptdatei (Rundreise)', () => {
  const md = rezeptMarkdown(voll, 'bilder/omas-kuchen.jpg');
  const r = parseRezept(md, 'omas-kuchen.md');
  assert.equal(r.titel, 'Omas Kuchen: "der Beste" #1');
  assert.equal(r.portionen, 8);
  assert.equal(r.zeit, 75);
  assert.deepEqual(r.tags, ['backen', 'süß']);
  assert.equal(r.bild, 'bilder/omas-kuchen.jpg');
  assert.equal(r.quelle, 'https://example.org/kuchen');
  assert.deepEqual(r.zutaten, [
    { gruppe: 'Teig' },
    { menge: 200, bis: null, rest: 'g Mehl', text: '200 g Mehl' },
    { menge: 0.5, bis: null, rest: 'TL Salz', text: '1/2 TL Salz' },
    { gruppe: 'Belag' },
    { menge: 3, bis: null, rest: 'Äpfel', text: '3 Äpfel' },
  ]);
  assert.deepEqual(r.schritte, ['Teig kneten.', 'Belegen.', 'Backen.']);
  assert.match(r.einleitung, /Ein Klassiker/);
  assert.match(r.weiteres, /<h2>Notizen<\/h2>/);
  assert.match(r.weiteres, /drei Tage/);
});

test('rezeptMarkdown lässt leere Felder weg', () => {
  const md = rezeptMarkdown({ titel: 'Brot' }, null);
  assert.doesNotMatch(md, /portionen|zeit|tags|bild|quelle|## /);
  assert.equal(parseRezept(md, 'brot.md').titel, 'Brot');
});

test('pruefe meldet Fehler in Feldern', () => {
  assert.deepEqual(pruefe(voll), []);
  assert.deepEqual(pruefe({ titel: '  ' }), ['Titel fehlt']);
  assert.deepEqual(pruefe({ titel: 'X', portionen: 'vier' }), ['Portionen muss eine ganze Zahl ab 1 sein']);
  assert.deepEqual(pruefe({ titel: 'X', portionen: '2.5' }), ['Portionen muss eine ganze Zahl ab 1 sein']);
  assert.deepEqual(pruefe({ titel: 'X', zeit: '-3' }), ['Zeit muss eine Zahl in Minuten sein']);
  assert.deepEqual(pruefe({ titel: '!!!' }), ['Titel braucht Buchstaben oder Ziffern']);
  assert.deepEqual(pruefe({ titel: 'Neu' }), ['Titel „Neu“ ist reserviert, bitte anders nennen']);
});

test('Hilfen für die Vorschau', () => {
  assert.deepEqual(zutatenText('Teig:\n- 200 g Mehl\n\n'), [{ gruppe: 'Teig' }, { zutat: '200 g Mehl' }]);
  assert.deepEqual(schritteText('1. A\n\n2) B\nC'), ['A', 'B', 'C']);
});

test('slugify aus formular.js und rezept.js sind dieselbe', async () => {
  const { slugify: s2 } = await import('../src/slug.js');
  assert.equal(s2('Omas Kuchen: "der Beste" #1'), slugify('Omas Kuchen: "der Beste" #1'));
  assert.equal(s2('Omas Kuchen'), 'omas-kuchen');
});
