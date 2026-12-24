import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderIndex, renderRezept } from '../src/seiten.js';
import { build } from '../src/build.js';

function rezept(extra = {}) {
  return {
    slug: 'x', titel: 'X', portionen: 4, zeit: 30, tags: [], bild: null, quelle: null,
    zutaten: [
      { menge: 200, bis: null, rest: 'g Linsen', text: '200 g Linsen' },
      { menge: null, bis: null, rest: 'Salz', text: 'Salz' },
    ],
    schritte: ['Kochen.'], weiteres: '', ...extra,
  };
}

test('renderIndex sortiert und setzt Filterdaten', () => {
  const html = renderIndex([
    rezept({ slug: 'zwiebel', titel: 'Zwiebelkuchen', tags: ['backen'] }),
    rezept({ slug: 'apfel', titel: 'Äpfel im Schlafrock', tags: ['backen', 'süß'] }),
  ]);
  assert.ok(html.indexOf('Äpfel im Schlafrock') < html.indexOf('Zwiebelkuchen'));
  assert.match(html, /<html lang="de">/);
  assert.match(html, /data-tags="backen\|süß"/);
  assert.match(html, /data-suche="[^"]*linsen/);
  assert.match(html, /href="apfel\/"/);
  assert.match(html, /id="suche"/);
  assert.match(html, /<button[^>]*data-tag="süß"/);
});

test('renderIndex escaped Titel', () => {
  const html = renderIndex([rezept({ titel: 'A <b> & "C"' })]);
  assert.match(html, /A &lt;b&gt; &amp; &quot;C&quot;/);
  assert.doesNotMatch(html, /A <b>/);
});

test('renderRezept mit Portionen hat Rechner und Mengendaten', () => {
  const html = renderRezept(rezept());
  assert.match(html, /id="portionen"/);
  assert.match(html, /data-basis="4"/);
  assert.match(html, /data-menge="200"/);
  assert.match(html, /200 g Linsen/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /href="\.\.\/style\.css"/);
  assert.match(html, /30 Min/);
});

test('renderRezept ohne Portionen hat keinen Rechner', () => {
  const html = renderRezept(rezept({ portionen: null }));
  assert.doesNotMatch(html, /id="portionen"/);
  assert.match(html, /200 g Linsen/);
});

test('renderRezept zeigt Bild und Quelle als Link', () => {
  const html = renderRezept(rezept({ bild: 'bilder/x.jpg', quelle: 'https://example.org/r' }));
  assert.match(html, /<img src="\.\.\/bilder\/x\.jpg"/);
  assert.match(html, /<a href="https:\/\/example\.org\/r"/);
});

async function projekt(dateien) {
  const dir = await mkdtemp(join(tmpdir(), 'rezepte-'));
  await mkdir(join(dir, 'rezepte'));
  await mkdir(join(dir, 'bilder'));
  for (const [name, inhalt] of Object.entries(dateien)) await writeFile(join(dir, name), inhalt);
  return { quelle: join(dir, 'rezepte'), bilder: join(dir, 'bilder'), ziel: join(dir, 'dist') };
}

test('build schreibt Übersicht und Unterseiten', async () => {
  const p = await projekt({
    'rezepte/linsen.md': '---\ntitel: Linsen\n---\n',
    'rezepte/Käse Spätzle.md': '---\ntitel: Käsespätzle\n---\n',
    'bilder/a.jpg': 'x',
  });
  await build(p);
  const index = await readFile(join(p.ziel, 'index.html'), 'utf8');
  assert.match(index, /Käsespätzle/);
  await access(join(p.ziel, 'linsen', 'index.html'));
  await access(join(p.ziel, 'kaese-spaetzle', 'index.html'));
  await access(join(p.ziel, 'style.css'));
  await access(join(p.ziel, 'app.js'));
  await access(join(p.ziel, 'menge.js'));
  await access(join(p.ziel, 'bilder', 'a.jpg'));
});

test('build bricht bei doppeltem Slug ab', async () => {
  const p = await projekt({
    'rezepte/käse.md': '---\ntitel: A\n---\n',
    'rezepte/kaese.md': '---\ntitel: B\n---\n',
  });
  await assert.rejects(build(p), (e) => /käse\.md/.test(e.message) && /kaese\.md/.test(e.message));
});

test('build bricht bei fehlendem Bild ab', async () => {
  const p = await projekt({ 'rezepte/x.md': '---\ntitel: X\nbild: bilder/fehlt.jpg\n---\n' });
  await assert.rejects(build(p), /x\.md: .*fehlt\.jpg/);
});

test('build ignoriert Nicht-Markdown-Dateien', async () => {
  const p = await projekt({ 'rezepte/x.md': '---\ntitel: X\n---\n', 'rezepte/.gitkeep': '' });
  await build(p);
});

test('renderRezept zeigt Originaltext und Gruppen', () => {
  const html = renderRezept(rezept({ zutaten: [
    { gruppe: 'Für den Teig' },
    { menge: 0.5, bis: null, rest: 'TL Salz', text: '1/2 TL Salz' },
  ] }));
  assert.match(html, />1\/2 TL Salz</);
  assert.match(html, /<li class="gruppe">Für den Teig<\/li>/);
});

test('Suchtext enthält keine Gruppenzeilen als undefined', () => {
  const html = renderIndex([rezept({ zutaten: [{ gruppe: 'Teig' }, { menge: 1, bis: null, rest: 'Ei', text: '1 Ei' }] })]);
  assert.doesNotMatch(html, /undefined/);
  assert.match(html, /data-suche="[^"]*1 ei/);
});

test('Einleitung steht vor den Zutaten', () => {
  const html = renderRezept(rezept({ einleitung: '<p>Kurz gesagt.</p>' }));
  const pos = html.indexOf('Kurz gesagt');
  assert.ok(pos >= 0, 'Einleitung fehlt');
  assert.ok(pos < html.indexOf('<h2>Zutaten</h2>'));
});

test('build reserviert die Adresse neu/ für das Formular', async () => {
  const p = await projekt({ 'rezepte/neu.md': '---\ntitel: Neu\n---\n' });
  await assert.rejects(build(p), /neu\.md: .*reserviert/);
});

test('build erzeugt die Formularseite und verlinkt sie', async () => {
  const p = await projekt({ 'rezepte/x.md': '---\ntitel: X\n---\n' });
  await build(p);
  const neu = await readFile(join(p.ziel, 'neu', 'index.html'), 'utf8');
  assert.match(neu, /<form id="formular"/);
  assert.match(neu, /name="robots" content="noindex"/);
  assert.match(await readFile(join(p.ziel, 'index.html'), 'utf8'), /href="neu\/"/);
  await access(join(p.ziel, 'formular.js'));
  await access(join(p.ziel, 'slug.js'));
});
