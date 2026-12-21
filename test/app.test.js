import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import { build } from '../src/build.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  chromium = null;
}

const TYPEN = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let server, browser, basis;

before(async () => {
  if (!chromium) return;
  const dir = await mkdtemp(join(tmpdir(), 'rezepte-app-'));
  await mkdir(join(dir, 'rezepte'));
  await writeFile(join(dir, 'rezepte', 'linsen.md'),
    '---\ntitel: Linsensuppe\nportionen: 4\ntags: [suppe, schnell essen]\n---\n## Zutaten\nBasis:\n- 200 g Linsen\n- 2-3 Möhren\n- 1/2 TL Salz\n');
  await writeFile(join(dir, 'rezepte', 'kuchen.md'),
    '---\ntitel: Apfelkuchen\ntags: [backen]\n---\n## Zutaten\n- 3 Äpfel\n');
  await writeFile(join(dir, 'rezepte', 'brot.md'),
    '---\ntitel: Linsenbrot\ntags: [backen]\n---\n## Zutaten\n- 100 g Linsenmehl\n');
  const ziel = join(dir, 'dist');
  await build({ quelle: join(dir, 'rezepte'), bilder: join(dir, 'bilder'), ziel });
  server = createServer(async (req, res) => {
    let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pfad.endsWith('/')) pfad += 'index.html';
    try {
      const inhalt = await readFile(join(ziel, pfad));
      res.writeHead(200, { 'content-type': TYPEN[extname(pfad)] || 'application/octet-stream' });
      res.end(inhalt);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, ok));
  basis = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

const sichtbar = (page) =>
  page.$$eval('#liste li', (lis) => lis.filter((li) => !li.hidden).map((li) => li.querySelector('.titel').textContent));

test('Suche und Tag-Filter auf der Übersicht', { skip: !chromium && 'playwright fehlt' }, async () => {
  const page = await browser.newPage();
  await page.goto(basis);
  await page.fill('#suche', 'LINSEN');
  assert.deepEqual(await sichtbar(page), ['Linsenbrot', 'Linsensuppe']);
  await page.click('button[data-tag="backen"]');
  assert.deepEqual(await sichtbar(page), ['Linsenbrot']);
  await page.fill('#suche', '');
  assert.deepEqual(await sichtbar(page), ['Apfelkuchen', 'Linsenbrot']);
  await page.click('button[data-tag="backen"]');
  assert.equal((await sichtbar(page)).length, 3);
  assert.equal(await page.getAttribute('button[data-tag="backen"]', 'aria-pressed'), 'false');
  await page.click('button[data-tag="schnell essen"]');
  assert.deepEqual(await sichtbar(page), ['Linsensuppe']);
  await page.click('button[data-tag="schnell essen"]');
  await page.fill('#suche', 'gibtsnicht');
  assert.equal(await page.isVisible('#leer'), true);
  await page.close();
});

test('Portionsrechner und Abhaken', { skip: !chromium && 'playwright fehlt' }, async () => {
  const page = await browser.newPage();
  await page.goto(basis + 'linsen/');
  const zutaten = () => page.$$eval('.zutat', (s) => s.map((x) => x.textContent));
  assert.deepEqual(await zutaten(), ['200 g Linsen', '2-3 Möhren', '1/2 TL Salz']);
  await page.click('#mehr');
  assert.equal(await page.textContent('#portionen'), '5');
  assert.deepEqual(await zutaten(), ['250 g Linsen', '2,5–3,75 Möhren', '0,63 TL Salz']);
  await page.click('#weniger');
  assert.deepEqual(await zutaten(), ['200 g Linsen', '2-3 Möhren', '1/2 TL Salz']);
  for (let i = 0; i < 10; i++) await page.click('#weniger');
  assert.equal(await page.textContent('#portionen'), '1');
  assert.deepEqual(await zutaten(), ['50 g Linsen', '0,5–0,75 Möhren', '0,13 TL Salz']);
  await page.click('.zutaten li:nth-child(2) label');
  assert.equal(await page.$eval('.zutaten li:nth-child(2)', (li) => li.classList.contains('erledigt')), true);
  await page.close();
});

test('Rezept ohne Portionen hat keinen Rechner und keinen Skriptfehler', { skip: !chromium && 'playwright fehlt' }, async () => {
  const page = await browser.newPage();
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(e.message));
  await page.goto(basis + 'kuchen/');
  assert.equal(await page.$('#portionen'), null);
  assert.equal(await page.textContent('.zutat'), '3 Äpfel');
  assert.deepEqual(fehler, []);
  await page.close();
});
