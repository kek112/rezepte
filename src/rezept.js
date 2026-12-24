import matter from 'gray-matter';
import { marked } from 'marked';
import { parseMenge } from './menge.js';
import { slugify, RESERVIERT } from './slug.js';

export { slugify };

// Keine Skript-Links aus Rezepttexten (javascript:, data:, vbscript:)
marked.use({
  walkTokens(t) {
    if ((t.type === 'link' || t.type === 'image') && /^\s*(javascript|data|vbscript):/i.test(t.href)) t.href = '#';
  },
});

// Teilt den Text an "## "-Überschriften: [{ titel, inhalt }]; Text vor der ersten Überschrift hat titel ''.
function abschnitte(text) {
  const teile = [{ titel: '', zeilen: [] }];
  for (const zeile of text.split(/\r?\n/)) {
    const m = zeile.match(/^##\s+(.+?)\s*$/);
    if (m) teile.push({ titel: m[1], zeilen: [] });
    else teile.at(-1).zeilen.push(zeile);
  }
  return teile.map((t) => ({ titel: t.titel, inhalt: t.zeilen.join('\n').trim() }));
}

// Listenpunkte einer Liste sammeln; eingerückte Folgezeilen gehören zum vorigen Punkt.
function listenpunkte(inhalt, muster) {
  const punkte = [];
  for (const zeile of inhalt.split('\n')) {
    const m = zeile.match(muster);
    if (m) punkte.push(m[1].trim());
    else if (zeile.trim() && punkte.length) punkte[punkte.length - 1] += ' ' + zeile.trim();
  }
  return punkte;
}

// Zutaten: Listenpunkte werden Zutaten, andere Zeilen ("Für den Teig:", "### Soße") Gruppen-Überschriften.
function zutatenListe(inhalt) {
  const liste = [];
  for (const zeile of inhalt.split('\n')) {
    const punkt = zeile.match(/^\s*[-*]\s+(.*)$/);
    if (punkt) {
      const text = punkt[1].trim();
      liste.push({ ...parseMenge(text), text });
    } else if (/^\s{2,}\S/.test(zeile) && liste.length && !liste.at(-1).gruppe) {
      const z = liste.at(-1);
      Object.assign(z, parseMenge(`${z.text} ${zeile.trim()}`), { text: `${z.text} ${zeile.trim()}` });
    } else if (zeile.trim()) {
      liste.push({ gruppe: zeile.trim().replace(/^#+\s*/, '').replace(/:\s*$/, '') });
    }
  }
  return liste;
}

function positiveZahl(wert, feld, dateiname, ganz) {
  if (wert === undefined || wert === null || wert === '') return null;
  const n = typeof wert === 'number' ? wert : typeof wert === 'string' && wert.trim() !== '' ? Number(wert) : NaN;
  if (!Number.isFinite(n) || n <= 0 || (ganz && !Number.isInteger(n))) {
    throw new Error(`${dateiname}: ${feld} muss eine ${ganz ? 'ganze ' : ''}Zahl größer 0 sein, ist aber "${wert}"`);
  }
  return n;
}

export function parseRezept(text, dateiname) {
  let kopf, inhalt;
  try {
    ({ data: kopf, content: inhalt } = matter(text, {}));
  } catch (e) {
    throw new Error(`${dateiname}: Kopfdaten sind kein gültiges YAML (${e.reason || e.message})`);
  }
  const titel = typeof kopf.titel === 'string' ? kopf.titel.trim() : kopf.titel != null ? String(kopf.titel) : '';
  if (!titel) throw new Error(`${dateiname}: titel fehlt`);

  let tags = kopf.tags ?? [];
  if (!Array.isArray(tags)) tags = String(tags).split(',');
  tags = tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);

  let zutaten = [];
  let schritte = [];
  const rest = [];
  let einleitung = '';
  for (const a of abschnitte(inhalt)) {
    const name = a.titel.toLowerCase();
    if (name === 'zutaten') {
      zutaten = zutatenListe(a.inhalt);
    } else if (name === 'zubereitung') {
      schritte = listenpunkte(a.inhalt, /^\s*\d+[.)]\s+(.*)$/).map((s) => marked.parseInline(s));
    } else if (!a.titel) {
      if (a.inhalt) einleitung = marked.parse(a.inhalt);
    } else {
      rest.push((a.titel ? `## ${a.titel}\n\n` : '') + a.inhalt);
    }
  }

  const slug = slugify(dateiname);
  if (!slug) throw new Error(`${dateiname}: Dateiname ergibt keine gültige Adresse, bitte Buchstaben oder Ziffern verwenden`);
  if (RESERVIERT.includes(slug)) throw new Error(`${dateiname}: Adresse "${slug}/" ist für die Seite reserviert, bitte Datei umbenennen`);

  let bild = null;
  if (kopf.bild) {
    bild = String(kopf.bild).trim();
    if (!/^bilder\/[^/]/.test(bild) || bild.split('/').includes('..')) {
      throw new Error(`${dateiname}: bild muss in bilder/ liegen, z. B. "bilder/foto.jpg" (ist "${bild}"); ohne Foto die Zeile löschen`);
    }
  }

  return {
    slug,
    titel,
    portionen: positiveZahl(kopf.portionen, 'portionen', dateiname, true),
    zeit: positiveZahl(kopf.zeit, 'zeit', dateiname, false),
    tags,
    bild,
    quelle: kopf.quelle ? String(kopf.quelle) : null,
    zutaten,
    schritte,
    einleitung,
    weiteres: rest.length ? marked.parse(rest.join('\n\n')) : '',
  };
}
