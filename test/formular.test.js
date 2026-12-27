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

test('Review: unendliche oder hexadezimale Zeit wird abgelehnt', () => {
  assert.deepEqual(pruefe({ titel: 'X', zeit: '1e400' }), ['Zeit muss eine Zahl in Minuten sein']);
  assert.deepEqual(pruefe({ titel: 'X', zeit: '0x10' }), ['Zeit muss eine Zahl in Minuten sein']);
  assert.deepEqual(pruefe({ titel: 'X', zeit: '7,5' }), []);
});

test('Review: Überschriften in Einleitung/Notizen ersetzen keine Abschnitte', () => {
  const md = rezeptMarkdown({
    titel: 'X',
    einleitung: 'Hallo\n## Zutaten\n- 1 kg Zucker\nText\n---',
    zutaten: '200 g Mehl',
    zubereitung: 'Backen.',
    notizen: '## Zubereitung\n1. ups\n## Zutaten\n- 5 kg Salz',
  });
  const r = parseRezept(md, 'x.md');
  assert.deepEqual(r.zutaten.map((z) => z.text), ['200 g Mehl']);
  assert.deepEqual(r.schritte, ['Backen.']);
  assert.match(r.weiteres, /5 kg Salz/);
  assert.match(r.einleitung, /1 kg Zucker/);
  assert.doesNotMatch(r.einleitung, /<h2>/);
});

test('Review: Schritte verlieren Aufzählungszeichen', () => {
  assert.deepEqual(schritteText('- A\n* B\n• C'), ['A', 'B', 'C']);
});

test('Review: lange Titel ergeben höchstens 80 Zeichen Adresse', async () => {
  const { slugify: s } = await import('../src/slug.js');
  const slug = s('Sehr '.repeat(100) + 'langer Titel');
  assert.ok(slug.length <= 80, `Länge ${slug.length}`);
  assert.doesNotMatch(slug, /-$/);
});

test('Review: javascript-Links im Rezepttext werden entfernt', () => {
  const r = parseRezept('---\ntitel: X\n---\n## Zubereitung\n1. [klick](javascript:alert(1)) und [ok](https://example.org)\n', 'x.md');
  assert.doesNotMatch(r.schritte[0], /javascript:/);
  assert.match(r.schritte[0], /href="https:\/\/example\.org"/);
});

test('Varianten aus dem Formular ergeben gültige Varianten', () => {
  const d = {
    titel: 'Seitan',
    zutaten: '250 g Seitanpulver\n2 TL Räucherpaprika\n3 EL Sojasauce',
    varianten: 'Jeweils auf 250 g Pulver.\nGyros:\nDazu: 2 TL Oregano\n\nHähnchen-Art:\n- Weglassen: Räucherpaprika\nStatt Sojasauce: 1 EL Sojasauce\nAnders garen: dämpfen',
  };
  assert.deepEqual(pruefe(d), []);
  const r = parseRezept(rezeptMarkdown(d, null), 'seitan.md');
  assert.deepEqual(r.varianten.map((v) => v.name), ['Gyros', 'Hähnchen-Art']);
  assert.deepEqual(r.varianten[0].dazu.map((z) => z.text), ['2 TL Oregano']);
  assert.equal(r.varianten[1].weg.length, 1);
  assert.equal(r.varianten[1].statt[0].zutat.text, '1 EL Sojasauce');
  assert.match(r.varianten[1].hinweise[0], /dämpfen/);
  assert.match(r.variantenEinleitung, /250 g Pulver/);
});

test('pruefe meldet Varianten, die zu keiner Zutat passen', () => {
  const fehler = pruefe({ titel: 'X', zutaten: '1 TL Senf', varianten: 'Rind:\nWeglassen: Tomatenmark' });
  assert.deepEqual(fehler, ['Variante „Rind“: „Tomatenmark“ passt zu keiner Zutat']);
});
