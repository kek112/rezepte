import { slugify } from './slug.js';
import { rezeptMarkdown, pruefe, zutatenText, schritteText } from './formular.js';

const REPO = 'kek112/rezepte';
const BRANCH = 'main';
const API = `https://api.github.com/repos/${REPO}`;
const TOKEN = 'rezepte.token';
const ENTWURF = 'rezepte.entwurf';
const FELDER = ['titel', 'portionen', 'zeit', 'tags', 'einleitung', 'zutaten', 'zubereitung', 'varianten', 'notizen', 'quelle'];
const MAX_KANTE = 1600;

const $ = (id) => document.getElementById(id);
const schluesselBereich = $('schluessel-bereich');
const formular = $('formular');
const meldung = $('meldung');
const speichern = $('speichern');

const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const schreib = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

class ApiFehler extends Error {
  constructor(status, text) { super(text); this.status = status; }
}

async function api(pfad, { methode = 'GET', body, token = lies(TOKEN) } = {}) {
  let antwort;
  try {
    antwort = await fetch(API + pfad, {
      method: methode,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiFehler(0, 'Keine Verbindung zu GitHub. Entwurf ist gespeichert, bitte später nochmal versuchen.');
  }
  if (antwort.ok) return antwort.json();
  if (antwort.status === 404 && methode === 'GET') return null;
  if (antwort.status === 401) throw new ApiFehler(401, 'Schlüssel ungültig oder abgelaufen. Bitte neuen Schlüssel eintragen.');
  if (antwort.status === 403 || antwort.status === 404) {
    throw new ApiFehler(antwort.status, `Der Schlüssel hat kein Schreibrecht auf ${REPO} (Contents: Read and write).`);
  }
  throw new ApiFehler(antwort.status, `GitHub meldet Fehler ${antwort.status}. Entwurf ist gespeichert.`);
}

// ---------- Schlüssel ----------

function zeigeBereich(mitSchluessel) {
  schluesselBereich.hidden = mitSchluessel;
  formular.hidden = !mitSchluessel;
}

$('schluessel-speichern').addEventListener('click', async () => {
  const wert = $('schluessel').value.trim();
  const m = $('schluessel-meldung');
  m.className = 'meldung';
  if (!wert) { m.textContent = 'Bitte Schlüssel einfügen.'; m.classList.add('fehler'); return; }
  m.textContent = 'Prüfe Schlüssel …';
  try {
    const repo = await api('', { token: wert });
    if (!repo) throw new ApiFehler(404, `Der Schlüssel hat keinen Zugriff auf ${REPO}.`);
    schreib(TOKEN, wert);
    $('schluessel').value = '';
    m.textContent = '';
    zeigeBereich(true);
  } catch (e) {
    m.textContent = e.message;
    m.classList.add('fehler');
  }
});

$('schluessel-entfernen').addEventListener('click', () => {
  schreib(TOKEN, null);
  zeigeBereich(false);
});

// ---------- Entwurf und Vorschau ----------

const daten = () => Object.fromEntries(FELDER.map((f) => [f, $(`f-${f}`).value]));

function vorschau() {
  const d = daten();
  const ziel = $('vorschau');
  ziel.replaceChildren();
  const zutaten = zutatenText(d.zutaten);
  const schritte = schritteText(d.zubereitung);
  if (!d.titel.trim() && !zutaten.length && !schritte.length) {
    const p = document.createElement('p');
    p.className = 'leer';
    p.textContent = 'Noch nichts eingetragen.';
    ziel.append(p);
    return;
  }
  const h = document.createElement('h3');
  h.textContent = d.titel.trim() || '(ohne Titel)';
  ziel.append(h);
  if (zutaten.length) {
    const ul = document.createElement('ul');
    for (const z of zutaten) {
      const li = document.createElement('li');
      if (z.gruppe !== undefined) { li.className = 'gruppe'; li.textContent = z.gruppe; }
      else li.textContent = z.zutat;
      ul.append(li);
    }
    ziel.append(ul);
  }
  if (schritte.length) {
    const ol = document.createElement('ol');
    for (const s of schritte) { const li = document.createElement('li'); li.textContent = s; ol.append(li); }
    ziel.append(ol);
  }
}

function entwurfLaden() {
  let e = null;
  try { e = JSON.parse(lies(ENTWURF) || 'null'); } catch {}
  if (e) for (const f of FELDER) if (typeof e[f] === 'string') $(`f-${f}`).value = e[f];
}

formular.addEventListener('input', (ev) => {
  if (ev.target.id !== 'f-foto') schreib(ENTWURF, JSON.stringify(daten()));
  vorschau();
});

// ---------- Foto ----------

const FOTO_FEHLER = 'Foto konnte nicht gelesen werden. Bitte ein JPEG- oder PNG-Foto wählen (am iPhone: Kamera → Formate → „Maximale Kompatibilität“).';

async function fotoAlsJpeg(datei) {
  try {
    return await fotoUmwandeln(datei);
  } catch {
    throw new ApiFehler(0, FOTO_FEHLER);
  }
}

async function fotoUmwandeln(datei) {
  let bild;
  let url = null;
  if ('createImageBitmap' in window) {
    bild = await createImageBitmap(datei, { imageOrientation: 'from-image' });
  } else {
    bild = await new Promise((ok, fehl) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = fehl;
      img.src = url = URL.createObjectURL(datei);
    });
  }
  const faktor = Math.min(1, MAX_KANTE / Math.max(bild.width, bild.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bild.width * faktor);
  canvas.height = Math.round(bild.height * faktor);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bild, 0, 0, canvas.width, canvas.height);
  bild.close?.();
  if (url) URL.revokeObjectURL(url);
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new Error('toBlob');
  return new Uint8Array(await blob.arrayBuffer());
}

$('f-foto').addEventListener('change', () => {
  const datei = $('f-foto').files[0];
  const img = $('foto-vorschau');
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  if (datei) { img.src = URL.createObjectURL(datei); img.hidden = false; }
  else img.hidden = true;
});

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const textBase64 = (text) => base64(new TextEncoder().encode(text));

// ---------- Speichern ----------

function melde(text, art, link) {
  meldung.className = `meldung ${art}`;
  meldung.textContent = text;
  if (link) {
    meldung.append(' ');
    const a = document.createElement('a');
    a.href = link.href;
    a.textContent = link.text;
    meldung.append(a);
  }
}

formular.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const d = daten();
  const fehler = pruefe(d);
  if (fehler.length) { melde(fehler.join(' · '), 'fehler'); return; }

  const titel = d.titel.trim();
  const slug = slugify(titel);
  const datei = $('f-foto').files[0];
  speichern.disabled = true;
  melde('Speichere …', '');
  try {
    if (await api(`/contents/rezepte/${slug}.md?ref=${BRANCH}`)) {
      throw new ApiFehler(409, `Ein Rezept mit der Adresse „${slug}“ gibt es schon. Bitte den Titel ändern.`);
    }
    let bild = null;
    if (datei) {
      melde('Verkleinere Foto …', '');
      const jpeg = await fotoAlsJpeg(datei);
      bild = `bilder/${slug}.jpg`;
      const alt = await api(`/contents/${bild}?ref=${BRANCH}`);
      melde('Lade Foto hoch …', '');
      await api(`/contents/${bild}`, {
        methode: 'PUT',
        body: { message: `bild: ${titel}`, content: base64(jpeg), branch: BRANCH, ...(alt ? { sha: alt.sha } : {}) },
      });
    }
    melde('Speichere Rezept …', '');
    await api(`/contents/rezepte/${slug}.md`, {
      methode: 'PUT',
      body: { message: `rezept: ${titel}`, content: textBase64(rezeptMarkdown(d, bild)), branch: BRANCH },
    });
    schreib(ENTWURF, null);
    formular.reset();
    $('foto-vorschau').hidden = true;
    vorschau();
    melde(`„${titel}“ ist gespeichert und in etwa einer Minute online:`, 'erfolg', { href: `../${slug}/`, text: 'zum Rezept' });
  } catch (e) {
    melde(e.message || 'Speichern fehlgeschlagen. Entwurf ist gespeichert.', 'fehler');
    if (e.status === 401) zeigeBereichMitFormular();
  } finally {
    speichern.disabled = false;
  }
});

// Schlüsselfeld zeigen, Formular mit Entwurf bleibt darunter sichtbar
function zeigeBereichMitFormular() {
  schreib(TOKEN, null);
  schluesselBereich.hidden = false;
  schluesselBereich.scrollIntoView({ behavior: 'smooth' });
}

// ---------- Start ----------

entwurfLaden();
vorschau();
zeigeBereich(Boolean(lies(TOKEN)));
