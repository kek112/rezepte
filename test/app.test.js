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
  await writeFile(join(dir, 'rezepte', 'seitan.md'),
    '---\ntitel: Seitan\nportionen: 4\n---\n## Zutaten\n- 200 g Pulver\n- 2 TL Räucherpaprika\n- 3 EL Sojasauce\n\n' +
    '## Varianten\n\nJe 200 g Pulver.\n\n### Gyros\n- Dazu: 2 TL Oregano\n\n### Hähnchen-Art\n- Weglassen: Räucherpaprika\n' +
    '- Statt Sojasauce: 1 EL Sojasauce\n- Dazu: 1 TL Salz\n- Anders garen: dämpfen\n');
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
  assert.equal((await sichtbar(page)).length, 4);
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
  assert.deepEqual(await zutaten(), ['250 g Linsen', '2½–4 Möhren', '¾ TL Salz']);
  await page.click('#weniger');
  assert.deepEqual(await zutaten(), ['200 g Linsen', '2-3 Möhren', '1/2 TL Salz']);
  for (let i = 0; i < 10; i++) await page.click('#weniger');
  assert.equal(await page.textContent('#portionen'), '1');
  assert.deepEqual(await zutaten(), ['50 g Linsen', '½–¾ Möhren', '¼ TL Salz']);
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

const FAKE_WAKELOCK = () => {
  window.__locks = { angefordert: 0, freigegeben: 0 };
  Object.defineProperty(navigator, 'wakeLock', {
    value: {
      request: async () => {
        window.__locks.angefordert++;
        const sentinel = new EventTarget();
        sentinel.released = false;
        window.__locks.letzte = sentinel;
        sentinel.release = async () => {
          sentinel.released = true;
          window.__locks.freigegeben++;
          sentinel.dispatchEvent(new Event('release'));
        };
        return sentinel;
      },
    },
  });
};

test('Bildschirm-an-Knopf hält den Bildschirm wach', { skip: !chromium && 'playwright fehlt' }, async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(FAKE_WAKELOCK);
  const page = await ctx.newPage();
  await page.goto(basis + 'linsen/');
  const knopf = page.locator('#wach');
  assert.equal(await knopf.isVisible(), true);
  assert.equal(await knopf.getAttribute('aria-pressed'), 'false');
  await knopf.click();
  await page.waitForFunction(() => window.__locks.angefordert === 1);
  assert.equal(await knopf.getAttribute('aria-pressed'), 'true');

  // Nach einem App-Wechsel (Browser gibt die Sperre frei) wird sie neu angefordert
  await page.evaluate(async () => {
    await window.__locks.letzte.release();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => window.__locks.angefordert === 2);

  // Wahl bleibt beim nächsten Rezept erhalten
  await page.goto(basis + 'kuchen/');
  await page.waitForFunction(() => window.__locks.angefordert === 1);
  assert.equal(await page.locator('#wach').getAttribute('aria-pressed'), 'true');

  await page.locator('#wach').click();
  await page.waitForFunction(() => window.__locks.freigegeben === 1);
  assert.equal(await page.evaluate(() => window.__locks.letzte.released), true);
  assert.equal(await page.locator('#wach').getAttribute('aria-pressed'), 'false');
  await page.goto(basis + 'linsen/');
  assert.equal(await page.evaluate(() => window.__locks.angefordert), 0);
  await ctx.close();
});

test('Ohne Wake-Lock-Unterstützung kein Knopf', { skip: !chromium && 'playwright fehlt' }, async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'wakeLock', { get: () => undefined, configurable: true });
    delete Navigator.prototype.wakeLock;
  });
  const page = await ctx.newPage();
  await page.goto(basis + 'linsen/');
  assert.equal(await page.locator('#wach').count(), 1);
  assert.equal(await page.locator('#wach').isVisible(), false);
  await ctx.close();
});

test('Varianten-Auswahl passt die Zutatenliste an', { skip: !chromium && 'playwright fehlt' }, async () => {
  const page = await browser.newPage();
  await page.goto(basis + 'seitan/');
  const sichtbareZutaten = () => page.$$eval('.zutaten li', (lis) => lis
    .filter((li) => !li.hidden)
    .map((li) => {
      const spans = [...li.querySelectorAll('.zutat')].filter((s) => !s.hidden);
      const text = spans.length ? spans.map((s) => s.textContent).join('') : li.textContent;
      return (li.classList.contains('weg') ? '~' : li.classList.contains('neu') ? '+' : '') + text;
    }));
  assert.deepEqual(await sichtbareZutaten(), ['200 g Pulver', '2 TL Räucherpaprika', '3 EL Sojasauce']);
  assert.equal(await page.isVisible('.varianten-einleitung'), true);

  await page.click('button[data-variante="haehnchen-art"]');
  assert.deepEqual(await sichtbareZutaten(), ['200 g Pulver', '~2 TL Räucherpaprika', '1 EL Sojasauce', 'Dazu für Hähnchen-Art', '+1 TL Salz']);
  assert.equal(await page.getAttribute('button[data-variante="haehnchen-art"]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('button[data-variante=""]', 'aria-pressed'), 'false');
  assert.equal(await page.isVisible('.varianten-hinweis[data-nur="haehnchen-art"]'), true);
  assert.match(page.url(), /#variante=haehnchen-art$/);

  // Portionsrechner rechnet auch die Variante um
  for (let i = 0; i < 4; i++) await page.click('#mehr');
  assert.deepEqual(await sichtbareZutaten(), ['400 g Pulver', '~4 TL Räucherpaprika', '2 EL Sojasauce', 'Dazu für Hähnchen-Art', '+2 TL Salz']);

  await page.click('button[data-variante="gyros"]');
  assert.deepEqual(await sichtbareZutaten(), ['400 g Pulver', '4 TL Räucherpaprika', '6 EL Sojasauce', 'Dazu für Gyros', '+4 TL Oregano']);
  assert.equal(await page.isVisible('.varianten-hinweis[data-nur="haehnchen-art"]'), false);

  // Neuladen behält die Variante, Grundrezept stellt alles zurück
  await page.goto(basis + 'seitan/#variante=haehnchen-art');
  await page.reload();
  assert.deepEqual(await sichtbareZutaten(), ['200 g Pulver', '~2 TL Räucherpaprika', '1 EL Sojasauce', 'Dazu für Hähnchen-Art', '+1 TL Salz']);
  await page.click('button[data-variante=""]');
  assert.deepEqual(await sichtbareZutaten(), ['200 g Pulver', '2 TL Räucherpaprika', '3 EL Sojasauce']);
  assert.doesNotMatch(page.url(), /variante=/);

  // Unbekannte Variante in der Adresse → Grundrezept
  await page.goto(basis + 'seitan/#variante=gibtsnicht');
  await page.reload();
  assert.equal(await page.getAttribute('button[data-variante=""]', 'aria-pressed'), 'true');
  await page.close();
});
