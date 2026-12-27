import { skaliere } from './menge.js';

// Übersicht: Suche und Tag-Filter (wirken zusammen)
const suche = document.getElementById('suche');
if (suche) {
  const eintraege = [...document.querySelectorAll('#liste li')];
  const knoepfe = [...document.querySelectorAll('button[data-tag]')];
  const leer = document.getElementById('leer');
  let tag = null;

  const filtern = () => {
    const woerter = suche.value.toLowerCase().split(/\s+/).filter(Boolean);
    let treffer = 0;
    for (const li of eintraege) {
      const text = li.dataset.suche;
      const tags = li.dataset.tags.split('|');
      const passt = woerter.every((w) => text.includes(w)) && (!tag || tags.includes(tag));
      li.hidden = !passt;
      if (passt) treffer++;
    }
    leer.hidden = treffer > 0;
  };

  suche.addEventListener('input', filtern);
  for (const k of knoepfe) {
    k.addEventListener('click', () => {
      tag = tag === k.dataset.tag ? null : k.dataset.tag;
      for (const andere of knoepfe) andere.setAttribute('aria-pressed', String(andere.dataset.tag === tag));
      filtern();
    });
  }
}

// Rezept: Zutaten abhaken
for (const box of document.querySelectorAll('.zutaten input[type="checkbox"]')) {
  box.addEventListener('change', () => box.closest('li').classList.toggle('erledigt', box.checked));
}

// Rezept: Portionsrechner
const anzeige = document.getElementById('portionen');
const liste = document.querySelector('.zutaten[data-basis]');
if (anzeige && liste) {
  const basis = Number(liste.dataset.basis);
  let portionen = basis;
  const mengen = [...liste.querySelectorAll('.zutat[data-menge]')].map((el) => ({
    el,
    original: el.textContent,
    z: {
      menge: Number(el.dataset.menge),
      bis: el.dataset.bis ? Number(el.dataset.bis) : null,
      rest: el.dataset.rest,
    },
  }));

  const setzen = (n) => {
    portionen = Math.max(1, n);
    anzeige.textContent = String(portionen);
    for (const { el, z, original } of mengen) {
      el.textContent = portionen === basis ? original : skaliere(z, portionen / basis);
    }
  };

  document.getElementById('mehr').addEventListener('click', () => setzen(portionen + 1));
  document.getElementById('weniger').addEventListener('click', () => setzen(portionen - 1));
}

// Rezept: Bildschirm anlassen (Wake Lock). Die Wahl gilt auch für die nächsten Rezepte.
const wach = document.getElementById('wach');
if (wach && 'wakeLock' in navigator && navigator.wakeLock) {
  const SCHLUESSEL = 'rezepte.bildschirmAn';
  let sperre = null;
  let gewollt = false;

  const anzeigen = () => wach.setAttribute('aria-pressed', String(gewollt));

  const anfordern = async () => {
    if (!gewollt || sperre || document.visibilityState !== 'visible') return;
    try {
      sperre = await navigator.wakeLock.request('screen');
      sperre.addEventListener('release', () => { sperre = null; });
    } catch {
      sperre = null; // z. B. Energiesparmodus: Knopf bleibt an, nächster Versuch beim Zurückkehren
    }
  };

  const setzen = async (an) => {
    gewollt = an;
    anzeigen();
    try { localStorage.setItem(SCHLUESSEL, an ? '1' : '0'); } catch {}
    if (an) await anfordern();
    else if (sperre) await sperre.release();
  };

  wach.hidden = false;
  wach.addEventListener('click', () => setzen(!gewollt));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      sperre = sperre && !sperre.released ? sperre : null;
      anfordern();
    }
  });

  let gespeichert = false;
  try { gespeichert = localStorage.getItem(SCHLUESSEL) === '1'; } catch {}
  if (gespeichert) setzen(true);
}

// Rezept: Varianten-Auswahl. Gewählte Variante steht in der Adresse (#variante=…).
const wahl = document.querySelector('.varianten-wahl');
if (wahl) {
  const knoepfe = [...wahl.querySelectorAll('button[data-variante]')];
  const bekannt = new Set(knoepfe.map((k) => k.dataset.variante));
  const enthaelt = (wert, slug) => Boolean(slug) && (wert || '').split(' ').includes(slug);

  const zeigen = (slug) => {
    if (!bekannt.has(slug)) slug = '';
    for (const k of knoepfe) k.setAttribute('aria-pressed', String(k.dataset.variante === slug));
    for (const el of document.querySelectorAll('[data-nur]')) el.hidden = el.dataset.nur !== slug;
    for (const el of document.querySelectorAll('[data-ausser]')) el.hidden = enthaelt(el.dataset.ausser, slug);
    for (const li of document.querySelectorAll('[data-weg]')) li.classList.toggle('weg', enthaelt(li.dataset.weg, slug));
    const adresse = location.pathname + location.search + (slug ? `#variante=${slug}` : '');
    history.replaceState(null, '', adresse);
  };

  const ausAdresse = () => (location.hash.match(/^#variante=([a-z0-9-]+)$/) || [])[1] || '';
  for (const k of knoepfe) k.addEventListener('click', () => zeigen(k.dataset.variante));
  window.addEventListener('hashchange', () => zeigen(ausAdresse()));
  zeigen(ausAdresse());
}
