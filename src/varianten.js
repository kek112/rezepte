// Varianten eines Rezepts lesen und gegen die Grundzutaten auflösen.
// Ohne Node-Importe: wird auch im Browser (Formular) geladen.
import { slugify } from './slug.js';

const DAZU = /^dazu:\s*(.+)$/i;
const WEG = /^weglassen:\s*(.+)$/i;
const STATT = /^statt\s+(.+?):\s*(.+)$/i;

// Text des Abschnitts "## Varianten" → { einleitung, varianten: [{ name, zeilen: [{ art, ziel?, text }] }] }
export function variantenText(inhalt = '') {
  const einleitung = [];
  const varianten = [];
  for (const roh of String(inhalt).split(/\r?\n/)) {
    const kopf = roh.match(/^###\s+(.+?)\s*$/);
    if (kopf) {
      varianten.push({ name: kopf[1], zeilen: [] });
      continue;
    }
    const zeile = roh.trim().replace(/^[-*•]\s*/, '').trim();
    if (!zeile) continue;
    if (!varianten.length) {
      einleitung.push(roh);
      continue;
    }
    let m;
    const ziel = varianten.at(-1).zeilen;
    if ((m = zeile.match(DAZU))) ziel.push({ art: 'dazu', text: m[1].trim() });
    else if ((m = zeile.match(WEG))) ziel.push({ art: 'weg', ziel: m[1].trim() });
    else if ((m = zeile.match(STATT))) ziel.push({ art: 'statt', ziel: m[1].trim(), text: m[2].trim() });
    else ziel.push({ art: 'hinweis', text: zeile });
  }
  return { einleitung: einleitung.join('\n').trim(), varianten };
}

const ganzesWort = (text, name) =>
  new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(text);

// texte: Zutatentexte der Grundliste, null für Gruppenzeilen. Liefert den Index oder wirft einen Fehlertext.
export function findeZutat(name, texte) {
  const klein = name.toLowerCase();
  let treffer = texte.flatMap((t, i) => (t !== null && t.toLowerCase().includes(klein) ? [i] : []));
  if (treffer.length > 1) {
    const genau = treffer.filter((i) => ganzesWort(texte[i], name));
    if (genau.length === 1) treffer = genau;
  }
  if (!treffer.length) throw new Error(`„${name}“ passt zu keiner Zutat`);
  if (treffer.length > 1) throw new Error(`„${name}“ passt zu mehreren Zutaten: ${treffer.map((i) => texte[i]).join(', ')}`);
  return treffer[0];
}

// Prüft und löst auf: [{ name, slug, dazu: [text], weg: [index], statt: [{ index, text }], hinweise: [text] }]
// Wirft Fehler der Form 'Variante „X“: …'.
export function loeseVarianten(gelesen, texte) {
  const slugs = new Set();
  return gelesen.map((v) => {
    const slug = slugify(v.name);
    if (slug === 'grundrezept') throw new Error(`„${v.name}“ ist als Variantenname reserviert`);
    if (!slug) throw new Error(`Variante „${v.name}“ braucht Buchstaben oder Ziffern im Namen`);
    if (slugs.has(slug)) throw new Error(`Variante „${v.name}“ gibt es doppelt`);
    slugs.add(slug);
    const geaendert = new Set();
    const aufgeloest = { name: v.name, slug, dazu: [], weg: [], statt: [], hinweise: [] };
    for (const z of v.zeilen) {
      if (z.art === 'dazu') aufgeloest.dazu.push(z.text);
      else if (z.art === 'hinweis') aufgeloest.hinweise.push(z.text);
      else {
        let index;
        try {
          index = findeZutat(z.ziel, texte);
        } catch (e) {
          throw new Error(`Variante „${v.name}“: ${e.message}`);
        }
        if (geaendert.has(index)) throw new Error(`Variante „${v.name}“: „${texte[index]}“ wird doppelt geändert`);
        geaendert.add(index);
        if (z.art === 'weg') aufgeloest.weg.push(index);
        else aufgeloest.statt.push({ index, text: z.text });
      }
    }
    return aufgeloest;
  });
}

// Formular-Textfeld → Markdown für "## Varianten".
// Zeile mit ":" am Ende (ohne Schlüsselwort) oder "### Name" beginnt eine Variante.
export function variantenMarkdown(text = '') {
  const zeilen = [];
  let inVariante = false;
  for (const roh of String(text).split(/\r?\n/)) {
    const zeile = roh.trim().replace(/^[-*•]\s*/, '').trim();
    if (!zeile) continue;
    const kopf = zeile.match(/^#+\s*(.+)$/) || (!DAZU.test(zeile) && !WEG.test(zeile) && !STATT.test(zeile) && zeile.match(/^([^:]+):$/));
    if (kopf) {
      zeilen.push('', `### ${kopf[1].trim()}`, '');
      inVariante = true;
    } else zeilen.push(inVariante ? `- ${zeile}` : zeile);
  }
  return zeilen.join('\n').trim();
}
