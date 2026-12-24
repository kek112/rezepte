import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';
import { build } from '../src/build.js';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { chromium = null; }
const skip = !chromium && 'playwright fehlt';

const TYPEN = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let server, browser, basis;

// Kleines PNG (40x30, rot) für den Foto-Upload
function png(w, h) {
  const crcTab = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTab[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (typ, daten) => { const l = Buffer.alloc(4); l.writeUInt32BE(daten.length); const td = Buffer.concat([Buffer.from(typ), daten]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const zeilen = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, Buffer.from([255, 0, 0]))])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(zeilen)), chunk('IEND', Buffer.alloc(0))]);
}

before(async () => {
  if (!chromium) return;
  const dir = await mkdtemp(join(tmpdir(), 'rezepte-neu-'));
  await mkdir(join(dir, 'rezepte'));
  await writeFile(join(dir, 'rezepte', 'brot.md'), '---\ntitel: Brot\n---\n');
  const ziel = join(dir, 'dist');
  await build({ quelle: join(dir, 'rezepte'), bilder: join(dir, 'bilder'), ziel });
  server = createServer(async (req, res) => {
    let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pfad.endsWith('/')) pfad += 'index.html';
    try {
      const inhalt = await readFile(join(ziel, pfad));
      res.writeHead(200, { 'content-type': TYPEN[extname(pfad)] || 'application/octet-stream' });
      res.end(inhalt);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => server.listen(0, ok));
  basis = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});

after(async () => { await browser?.close(); server?.close(); });

// Nachgebildete GitHub-API. vorhanden: Pfade, die es schon gibt. status: erzwungener Status für alles.
async function seiteMitApi({ vorhanden = [], status = null, token = 'gut' } = {}) {
  const ctx = await browser.newContext();
  const anfragen = [];
  await ctx.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const auth = req.headers()['authorization'];
    anfragen.push({ methode: req.method(), pfad: url.pathname, auth, body: req.postData() ? JSON.parse(req.postData()) : null });
    const antwort = (s, json) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(json),
      headers: { 'access-control-allow-origin': '*' } });
    if (status) return antwort(status, { message: 'erzwungen' });
    if (auth !== 'Bearer gut') return antwort(401, { message: 'Bad credentials' });
    if (url.pathname === '/repos/kek112/rezepte') return antwort(200, { full_name: 'kek112/rezepte' });
    const datei = url.pathname.replace('/repos/kek112/rezepte/contents/', '');
    if (req.method() === 'GET') return vorhanden.includes(datei) ? antwort(200, { sha: 'abc' }) : antwort(404, { message: 'Not Found' });
    if (req.method() === 'PUT') return antwort(201, { content: { path: datei } });
    return antwort(405, {});
  });
  const page = await ctx.newPage();
  if (token) await page.addInitScript((t) => localStorage.setItem('rezepte.token', t), token);
  await page.goto(basis + 'neu/');
  return { ctx, page, anfragen };
}

const inhalt = (b64) => Buffer.from(b64, 'base64').toString('utf8');

test('Übersicht verlinkt das Formular', { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(basis);
  await page.click('a[href="neu/"]');
  await page.waitForURL(/\/neu\/$/);
  await page.close();
});

test('Schlüssel eintragen, prüfen und entfernen', { skip }, async () => {
  const { ctx, page } = await seiteMitApi({ token: null });
  assert.equal(await page.isVisible('#schluessel-bereich'), true);
  assert.equal(await page.isVisible('#formular'), false);
  await page.fill('#schluessel', 'falsch');
  await page.click('#schluessel-speichern');
  await page.waitForSelector('#schluessel-meldung:has-text("ungültig")');
  assert.equal(await page.evaluate(() => localStorage.getItem('rezepte.token')), null);
  await page.fill('#schluessel', 'gut');
  await page.click('#schluessel-speichern');
  await page.waitForSelector('#formular', { state: 'visible' });
  assert.equal(await page.evaluate(() => localStorage.getItem('rezepte.token')), 'gut');
  await page.click('#schluessel-entfernen');
  await page.waitForSelector('#schluessel-bereich', { state: 'visible' });
  assert.equal(await page.evaluate(() => localStorage.getItem('rezepte.token')), null);
  await ctx.close();
});

test('Rezept mit Foto speichern', { skip }, async () => {
  const { ctx, page, anfragen } = await seiteMitApi();
  await page.fill('#f-titel', 'Käse Spätzle');
  await page.fill('#f-portionen', '4');
  await page.fill('#f-zeit', '40');
  await page.fill('#f-tags', 'Hauptgericht, vegetarisch');
  await page.fill('#f-zutaten', 'Teig:\n400 g Mehl\n4 Eier\nBelag:\n200 g Bergkäse');
  await page.fill('#f-zubereitung', 'Teig rühren.\nSpätzle schaben.');
  await page.setInputFiles('#f-foto', { name: 'foto.png', mimeType: 'image/png', buffer: png(40, 30) });
  // Vorschau
  await page.waitForSelector('#vorschau li:has-text("400 g Mehl")');
  assert.equal(await page.isVisible('#vorschau :text("Belag")'), true);
  await page.click('#speichern');
  await page.waitForSelector('#meldung.erfolg');
  assert.match(await page.textContent('#meldung'), /Käse Spätzle/);
  assert.equal(await page.getAttribute('#meldung a', 'href'), '../kaese-spaetzle/');

  const puts = anfragen.filter((a) => a.methode === 'PUT');
  assert.deepEqual(puts.map((p) => p.pfad), [
    '/repos/kek112/rezepte/contents/bilder/kaese-spaetzle.jpg',
    '/repos/kek112/rezepte/contents/rezepte/kaese-spaetzle.md',
  ]);
  assert.ok(puts.every((p) => p.auth === 'Bearer gut' && p.body.branch === 'main'));
  const jpg = Buffer.from(puts[0].body.content, 'base64');
  assert.deepEqual([...jpg.subarray(0, 3)], [0xff, 0xd8, 0xff], 'Foto als JPEG');
  const md = inhalt(puts[1].body.content);
  assert.match(md, /titel: "Käse Spätzle"/);
  assert.match(md, /bild: "bilder\/kaese-spaetzle\.jpg"/);
  assert.match(md, /Teig:\n- 400 g Mehl\n- 4 Eier\n\nBelag:\n- 200 g Bergkäse/);
  assert.match(md, /1\. Teig rühren\.\n2\. Spätzle schaben\./);
  assert.match(puts[1].body.message, /Käse Spätzle/);
  // Formular und Entwurf sind danach leer
  assert.equal(await page.inputValue('#f-titel'), '');
  assert.equal(await page.evaluate(() => localStorage.getItem('rezepte.entwurf')), null);
  await ctx.close();
});

test('Großes Foto wird verkleinert', { skip }, async () => {
  const { ctx, page, anfragen } = await seiteMitApi();
  await page.fill('#f-titel', 'Großes Foto');
  await page.setInputFiles('#f-foto', { name: 'gross.png', mimeType: 'image/png', buffer: png(3200, 1000) });
  await page.click('#speichern');
  await page.waitForSelector('#meldung.erfolg');
  const jpg = Buffer.from(anfragen.find((a) => a.methode === 'PUT').body.content, 'base64');
  // JPEG-SOF0-Marker suchen und Breite/Höhe lesen
  const i = jpg.findIndex((b, k) => b === 0xff && (jpg[k + 1] === 0xc0 || jpg[k + 1] === 0xc2));
  assert.deepEqual([jpg.readUInt16BE(i + 7), jpg.readUInt16BE(i + 5)], [1600, 500]);
  await ctx.close();
});

test('Vorhandenes Rezept wird nicht überschrieben', { skip }, async () => {
  const { ctx, page, anfragen } = await seiteMitApi({ vorhanden: ['rezepte/brot.md'] });
  await page.fill('#f-titel', 'Brot');
  await page.click('#speichern');
  await page.waitForSelector('#meldung.fehler:has-text("gibt es schon")');
  assert.equal(anfragen.filter((a) => a.methode === 'PUT').length, 0);
  assert.equal(await page.inputValue('#f-titel'), 'Brot');
  await ctx.close();
});

test('Fehler in Feldern verhindern das Speichern', { skip }, async () => {
  const { ctx, page, anfragen } = await seiteMitApi();
  await page.fill('#f-portionen', 'vier');
  await page.click('#speichern');
  await page.waitForSelector('#meldung.fehler');
  const text = await page.textContent('#meldung');
  assert.match(text, /Titel fehlt/);
  assert.match(text, /Portionen/);
  assert.equal(anfragen.filter((a) => a.methode !== 'GET' || a.pfad.includes('contents')).length, 0);
  await ctx.close();
});

test('Abgelaufener Schlüssel: Entwurf bleibt, Schlüsselfeld erscheint', { skip }, async () => {
  const { ctx, page } = await seiteMitApi();
  await page.fill('#f-titel', 'Suppe');
  await page.fill('#f-zutaten', '1 l Wasser');
  await page.evaluate(() => localStorage.setItem('rezepte.token', 'abgelaufen'));
  await page.click('#speichern');
  await page.waitForSelector('#meldung.fehler:has-text("Schlüssel")');
  assert.equal(await page.isVisible('#schluessel-bereich'), true);
  await page.reload();
  assert.equal(await page.inputValue('#f-titel'), 'Suppe');
  assert.equal(await page.inputValue('#f-zutaten'), '1 l Wasser');
  await ctx.close();
});

test('Ohne Schreibrecht verständliche Meldung', { skip }, async () => {
  const { ctx, page } = await seiteMitApi();
  await page.fill('#f-titel', 'Suppe');
  await page.route('https://api.github.com/repos/kek112/rezepte/contents/**', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Resource not accessible by personal access token"}', headers: { 'access-control-allow-origin': '*' } })
      : route.fulfill({ status: 404, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } }));
  await page.click('#speichern');
  await page.waitForSelector('#meldung.fehler:has-text("Schreibrecht")');
  await ctx.close();
});

test('Review: nicht lesbares Foto gibt verständliche Meldung', { skip }, async () => {
  const { ctx, page, anfragen } = await seiteMitApi();
  await page.fill('#f-titel', 'Foto kaputt');
  await page.setInputFiles('#f-foto', { name: 'IMG_1.HEIC', mimeType: 'image/heic', buffer: Buffer.from('kein bild') });
  await page.click('#speichern');
  await page.waitForSelector('#meldung.fehler:has-text("Foto")');
  assert.match(await page.textContent('#meldung'), /JPEG/);
  assert.equal(anfragen.filter((a) => a.methode === 'PUT').length, 0);
  await ctx.close();
});
