// Mengen am Zeilenanfang erkennen und umrechnen.
// Ohne Node-Importe: wird auch im Browser geladen.

const BRUECHE = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const ZAHL = String.raw`(?:\d{1,3}(?:\.\d{3})+(?![\d,])|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[¼½¾⅓⅔⅛])?|[¼½¾⅓⅔⅛])`;
const MUSTER = new RegExp(String.raw`^(${ZAHL})(?:\s*[-–]\s*(${ZAHL}))?\s*(.*)$`, 's');

function zahlWert(text) {
  text = text.trim();
  if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) return Number(text.replace(/\./g, ''));
  const gemischterBruch = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (gemischterBruch) return Number(gemischterBruch[1]) + Number(gemischterBruch[2]) / Number(gemischterBruch[3]);
  const bruch = text.match(/^(\d+)\/(\d+)$/);
  if (bruch) return Number(bruch[1]) / Number(bruch[2]);
  const gemischt = text.match(/^(\d+(?:[.,]\d+)?)?\s*([¼½¾⅓⅔⅛])?$/);
  let wert = 0;
  if (gemischt[1]) wert += Number(gemischt[1].replace(',', '.'));
  if (gemischt[2]) wert += BRUECHE[gemischt[2]];
  return wert;
}

export function parseMenge(zeile) {
  const text = zeile.trim();
  const m = text.match(MUSTER);
  if (!m) return { menge: null, bis: null, rest: text };
  return {
    menge: zahlWert(m[1]),
    bis: m[2] ? zahlWert(m[2]) : null,
    rest: m[3].trim(),
  };
}

export function formatZahl(n) {
  const gerundet = Math.round(n * 100) / 100;
  return String(gerundet).replace('.', ',');
}

const VIERTEL = ['', '¼', '½', '¾'];

function aufSchritt(n, schritt) {
  return Math.max(schritt, Math.round(n / schritt) * schritt);
}

function alsBruch(n) {
  const ganz = Math.floor(n + 1e-9);
  const rest = VIERTEL[Math.round((n - ganz) * 4)];
  return (ganz ? String(ganz) : '') + rest;
}

// Rundet eine umgerechnete Menge so, wie man sie in der Küche abmisst.
// Die Einheit steht am Anfang von rest ("g Mehl", "l Brühe", "TL Salz").
export function kuechenZahl(n, rest = '') {
  const einheit = (rest.match(/^([a-zA-Z]+)\b/) || [])[1]?.toLowerCase() ?? '';
  if (['g', 'gr', 'gramm', 'ml'].includes(einheit)) {
    const schritt = n < 10 ? 1 : n < 100 ? 5 : n < 1000 ? 10 : 50;
    return formatZahl(aufSchritt(n, schritt));
  }
  if (['kg', 'l', 'liter'].includes(einheit)) return formatZahl(aufSchritt(n, 0.05));
  if (n < 3) return alsBruch(aufSchritt(n, 0.25));
  if (n < 10) return alsBruch(aufSchritt(n, 0.5));
  return String(Math.round(n));
}

export function skaliere(z, faktor) {
  if (z.menge === null) return z.rest;
  let zahl = kuechenZahl(z.menge * faktor, z.rest);
  if (z.bis !== null) zahl += '–' + kuechenZahl(z.bis * faktor, z.rest);
  return z.rest ? `${zahl} ${z.rest}` : zahl;
}
