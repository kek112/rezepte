// Formulardaten → Rezeptdatei. Ohne Node-Importe: wird auch im Browser geladen.
import { slugify, RESERVIERT } from './slug.js';
import { variantenText, loeseVarianten, variantenMarkdown } from './varianten.js';

const leer = (v) => v === undefined || v === null || String(v).trim() === '';

export function zutatenText(text = '') {
  return String(text)
    .split(/\r?\n/)
    .map((z) => z.trim().replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean)
    .map((z) => (/:$/.test(z) ? { gruppe: z.replace(/:+$/, '').trim() } : { zutat: z }));
}

export function schritteText(text = '') {
  return String(text)
    .split(/\r?\n/)
    .map((z) => z.trim().replace(/^(\d+[.)]|[-*•])\s*/, '').trim())
    .filter(Boolean);
}

export function tagsText(text = '') {
  return String(text)
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

// Freitext darf keine Abschnitte anlegen: Überschriften werden kleiner, Trennlinien bleiben Linien.
function entschaerfen(text) {
  return String(text)
    .trim()
    .split(/\r?\n/)
    .map((z) => z.replace(/^\s{0,3}#{1,2}(\s|$)/, '### ').replace(/^\s{0,3}(-{2,}|={2,})\s*$/, '***'))
    .join('\n');
}

export function pruefe(d) {
  const fehler = [];
  const titel = String(d.titel ?? '').trim();
  if (!titel) fehler.push('Titel fehlt');
  else if (!slugify(titel)) fehler.push('Titel braucht Buchstaben oder Ziffern');
  else if (RESERVIERT.includes(slugify(titel))) fehler.push(`Titel „${titel}“ ist reserviert, bitte anders nennen`);
  if (!leer(d.portionen) && !/^\s*[1-9]\d*\s*$/.test(String(d.portionen))) {
    fehler.push('Portionen muss eine ganze Zahl ab 1 sein');
  }
  if (!leer(d.zeit) && !(/^\s*\d+([.,]\d+)?\s*$/.test(String(d.zeit)) && Number(String(d.zeit).replace(',', '.')) > 0)) {
    fehler.push('Zeit muss eine Zahl in Minuten sein');
  }
  if (!leer(d.varianten)) {
    const texte = zutatenText(d.zutaten).map((z) => (z.gruppe !== undefined ? null : z.zutat));
    try {
      loeseVarianten(variantenText(variantenMarkdown(d.varianten)).varianten, texte);
    } catch (e) {
      fehler.push(e.message);
    }
  }
  return fehler;
}

// Kopfdaten als JSON-Strings: gültiges YAML, auch mit ":" "#" oder Anführungszeichen im Text.
export function rezeptMarkdown(d, bild) {
  const kopf = [`titel: ${JSON.stringify(String(d.titel).trim())}`];
  if (!leer(d.portionen)) kopf.push(`portionen: ${Number(d.portionen)}`);
  if (!leer(d.zeit)) kopf.push(`zeit: ${Number(String(d.zeit).replace(',', '.'))}`);
  const tags = tagsText(d.tags);
  if (tags.length) kopf.push(`tags: ${JSON.stringify(tags)}`);
  if (bild) kopf.push(`bild: ${JSON.stringify(bild)}`);
  if (!leer(d.quelle)) kopf.push(`quelle: ${JSON.stringify(String(d.quelle).trim())}`);

  const teile = [`---\n${kopf.join('\n')}\n---`];
  if (!leer(d.einleitung)) teile.push(entschaerfen(d.einleitung));
  const zutaten = zutatenText(d.zutaten);
  if (zutaten.length) {
    const zeilen = [];
    for (const z of zutaten) {
      if (z.gruppe !== undefined) {
        if (zeilen.length) zeilen.push('');
        zeilen.push(`${z.gruppe}:`);
      } else zeilen.push(`- ${z.zutat}`);
    }
    teile.push(`## Zutaten\n\n${zeilen.join('\n')}`);
  }
  const schritte = schritteText(d.zubereitung);
  if (schritte.length) teile.push(`## Zubereitung\n\n${schritte.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
  if (!leer(d.varianten)) teile.push(`## Varianten\n\n${variantenMarkdown(d.varianten)}`);
  if (!leer(d.notizen)) teile.push(`## Notizen\n\n${entschaerfen(d.notizen)}`);
  return teile.join('\n\n') + '\n';
}
