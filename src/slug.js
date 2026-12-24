// Dateiname/Titel → URL-taugliche Adresse. Ohne Node-Importe: wird auch im Browser geladen.
const UMLAUTE = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

const MAX_LAENGE = 80;

export function slugify(dateiname) {
  let slug = String(dateiname)
    .replace(/\.md$/i, '')
    .toLowerCase()
    .replace(/[äöüß]/g, (z) => UMLAUTE[z])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length > MAX_LAENGE) {
    slug = slug.slice(0, MAX_LAENGE);
    const schnitt = slug.lastIndexOf('-');
    if (schnitt > MAX_LAENGE / 2) slug = slug.slice(0, schnitt);
    slug = slug.replace(/-+$/, '');
  }
  return slug;
}

// Adressen, die die Seite selbst belegt.
export const RESERVIERT = ['neu', 'bilder'];
