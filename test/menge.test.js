import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMenge, skaliere, formatZahl } from '../src/menge.js';

test('parseMenge erkennt Mengenformen', () => {
  assert.deepEqual(parseMenge('200 g Linsen'), { menge: 200, bis: null, rest: 'g Linsen' });
  assert.deepEqual(parseMenge('1,5 l Brühe'), { menge: 1.5, bis: null, rest: 'l Brühe' });
  assert.deepEqual(parseMenge('1/2 TL Salz'), { menge: 0.5, bis: null, rest: 'TL Salz' });
  assert.deepEqual(parseMenge('½ Bund Petersilie'), { menge: 0.5, bis: null, rest: 'Bund Petersilie' });
  assert.deepEqual(parseMenge('2-3 Eier'), { menge: 2, bis: 3, rest: 'Eier' });
  assert.deepEqual(parseMenge('2 – 3 Eier'), { menge: 2, bis: 3, rest: 'Eier' });
  assert.deepEqual(parseMenge('1 ½ Tassen Mehl'), { menge: 1.5, bis: null, rest: 'Tassen Mehl' });
  assert.deepEqual(parseMenge('Salz'), { menge: null, bis: null, rest: 'Salz' });
  assert.deepEqual(parseMenge('etwas Öl'), { menge: null, bis: null, rest: 'etwas Öl' });
  assert.deepEqual(parseMenge('3 Eier'), { menge: 3, bis: null, rest: 'Eier' });
  assert.deepEqual(parseMenge('500g Mehl'), { menge: 500, bis: null, rest: 'g Mehl' });
});

test('skaliere rechnet um', () => {
  assert.equal(skaliere(parseMenge('200 g Linsen'), 1.5), '300 g Linsen');
  assert.equal(skaliere(parseMenge('2-3 Eier'), 2), '4–6 Eier');
  assert.equal(skaliere(parseMenge('Salz'), 3), 'Salz');
  assert.equal(skaliere(parseMenge('1/2 TL Salz'), 1), '½ TL Salz');
});

test('formatZahl formatiert deutsch', () => {
  assert.equal(formatZahl(0.3333), '0,33');
  assert.equal(formatZahl(2), '2');
  assert.equal(formatZahl(1.5), '1,5');
});

test('Tausenderpunkt und gemischte Brüche', () => {
  assert.deepEqual(parseMenge('1.000 g Mehl'), { menge: 1000, bis: null, rest: 'g Mehl' });
  assert.deepEqual(parseMenge('1 1/2 Tassen Mehl'), { menge: 1.5, bis: null, rest: 'Tassen Mehl' });
  assert.equal(skaliere(parseMenge('1 1/2 Tassen Mehl'), 2), '3 Tassen Mehl');
  assert.deepEqual(parseMenge('1.5 l Wasser'), { menge: 1.5, bis: null, rest: 'l Wasser' });
});

test('küchentaugliche Rundung beim Umrechnen', () => {
  const s = (zeile, f) => skaliere(parseMenge(zeile), f);
  // Gewichte und Volumen
  assert.equal(s('250 g rote Linsen', 1.25), '310 g rote Linsen');
  assert.equal(s('15 g Margarine', 1.25), '20 g Margarine');
  assert.equal(s('5 g Margarine', 1.25), '6 g Margarine');
  assert.equal(s('5 g Hefe', 0.05), '1 g Hefe');
  assert.equal(s('175 ml Sojadrink', 0.75), '130 ml Sojadrink');
  assert.equal(s('1000 g Mehl', 1.27), '1250 g Mehl');
  assert.equal(s('1 l Gemüsebrühe', 1.25), '1,25 l Gemüsebrühe');
  assert.equal(s('1 kg Kartoffeln', 1.33), '1,35 kg Kartoffeln');
  // Stück, Löffel, Prisen
  assert.equal(s('1 Zwiebel', 1.25), '1¼ Zwiebel');
  assert.equal(s('1/2 TL Kreuzkümmel', 1.25), '¾ TL Kreuzkümmel');
  assert.equal(s('1 EL Tomatenmark', 0.5), '½ EL Tomatenmark');
  assert.equal(s('1 Prise Kurkuma', 0.1), '¼ Prise Kurkuma');
  assert.equal(s('3 Eier', 1.25), '4 Eier');
  assert.equal(s('6 Eier', 0.75), '4½ Eier');
  assert.equal(s('12 Datteln', 1.25), '15 Datteln');
  assert.equal(s('2-3 Möhren', 1.25), '2½–4 Möhren');
  assert.equal(s('Salz', 2), 'Salz');
});
