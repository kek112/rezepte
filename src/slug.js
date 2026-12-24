// Dateiname/Titel → URL-taugliche Adresse. Ohne Node-Importe: wird auch im Browser geladen.
const UMLAUTE = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

export function slugify(dateiname) {
  return String(dateiname)
    .replace(/\.md$/i, '')
    .toLowerCase()
    .replace(/[äöüß]/g, (z) => UMLAUTE[z])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Adressen, die die Seite selbst belegt.
export const RESERVIERT = ['neu', 'bilder'];
