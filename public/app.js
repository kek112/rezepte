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
