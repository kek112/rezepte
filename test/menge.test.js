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
  assert.equal(skaliere(parseMenge('1/2 TL Salz'), 1), '0,5 TL Salz');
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
