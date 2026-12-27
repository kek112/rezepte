import { readdir, readFile, writeFile, mkdir, rm, cp, access } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRezept } from './rezept.js';
import { renderIndex, renderRezept, renderFormular } from './seiten.js';

const HIER = dirname(fileURLToPath(import.meta.url));
const WURZEL = resolve(HIER, '..');

async function existiert(pfad) {
  try {
    await access(pfad);
    return true;
  } catch {
    return false;
  }
}

export async function build({
  quelle = join(WURZEL, 'rezepte'),
  bilder = join(WURZEL, 'bilder'),
  ziel = join(WURZEL, 'dist'),
} = {}) {
  const dateien = (await readdir(quelle)).filter((d) => d.toLowerCase().endsWith('.md')).sort();
  const rezepte = [];
  const fehler = [];
  const slugs = new Map();
  const bilderBasis = dirname(bilder);

  for (const datei of dateien) {
    try {
      const r = parseRezept(await readFile(join(quelle, datei), 'utf8'), datei);
      if (r.bild && !(await existiert(join(bilderBasis, r.bild)))) {
        throw new Error(`${datei}: Bild ${r.bild} nicht gefunden`);
      }
      if (slugs.has(r.slug)) {
        throw new Error(`${slugs.get(r.slug)} und ${datei} ergeben beide die Adresse "${r.slug}/"; bitte eine umbenennen`);
      }
      slugs.set(r.slug, datei);
      rezepte.push(r);
    } catch (e) {
      fehler.push(e.message);
    }
  }
  if (fehler.length) throw new Error(`Rezepte fehlerhaft:\n- ${fehler.join('\n- ')}`);

  await rm(ziel, { recursive: true, force: true });
  await mkdir(ziel, { recursive: true });
  await writeFile(join(ziel, 'index.html'), renderIndex(rezepte));
  for (const r of rezepte) {
    await mkdir(join(ziel, r.slug));
    await writeFile(join(ziel, r.slug, 'index.html'), renderRezept(r));
  }
  await mkdir(join(ziel, 'neu'));
  await writeFile(join(ziel, 'neu', 'index.html'), renderFormular());
  await cp(join(WURZEL, 'public'), ziel, { recursive: true });
  for (const modul of ['menge.js', 'slug.js', 'formular.js', 'varianten.js']) await cp(join(HIER, modul), join(ziel, modul));
  if (await existiert(bilder)) await cp(bilder, join(ziel, 'bilder'), { recursive: true });
  await writeFile(join(ziel, '.nojekyll'), '');
  return rezepte;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build()
    .then((r) => console.log(`${r.length} Rezepte gebaut → dist/`))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
