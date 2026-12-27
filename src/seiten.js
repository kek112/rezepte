export function esc(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function seite({ titel, wurzel, inhalt, skript = null, noindex = false }) {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}<title>${esc(titel)}</title>
<link rel="stylesheet" href="${wurzel}style.css">
<script type="module" src="${wurzel}app.js"></script>${skript ? `\n<script type="module" src="${skript}"></script>` : ''}
</head>
<body>
${inhalt}
</body>
</html>
`;
}

function zeitText(min) {
  if (min < 60) return `${min} Min`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h} Std ${rest} Min` : `${h} Std`;
}

function meta(r) {
  const teile = [];
  if (r.zeit) teile.push(`⏱ ${zeitText(r.zeit)}`);
  if (r.portionen) teile.push(`${r.portionen} Portionen`);
  return teile.length ? `<p class="meta">${teile.map(esc).join(' · ')}</p>` : '';
}

const sortiert = (rezepte) => [...rezepte].sort((a, b) => a.titel.localeCompare(b.titel, 'de'));

export function renderIndex(rezepte) {
  const alleTags = [...new Set(rezepte.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, 'de'));
  const liste = sortiert(rezepte)
    .map((r) => {
      const suche = [
        r.titel, ...r.tags, ...r.zutaten.map((z) => z.text ?? z.gruppe),
        ...(r.varianten ?? []).flatMap((v) => [v.name, ...v.dazu.map((z) => z.text)]),
      ].join(' ').toLowerCase();
      return `<li data-tags="${esc(r.tags.join('|'))}" data-suche="${esc(suche)}">
<a href="${esc(r.slug)}/"><span class="titel">${esc(r.titel)}</span>${meta(r)}</a>
</li>`;
    })
    .join('\n');
  const tagKnoepfe = alleTags
    .map((t) => `<button type="button" data-tag="${esc(t)}" aria-pressed="false">${esc(t)}</button>`)
    .join('\n');
  return seite({
    titel: 'Rezepte',
    wurzel: '',
    inhalt: `<header class="kopfzeile"><h1>Rezepte</h1><a class="neu-link" href="neu/">+ Neues Rezept</a></header>
<main>
<input id="suche" type="search" placeholder="Suchen (Titel, Zutat …)" aria-label="Rezepte durchsuchen" autocomplete="off">
${tagKnoepfe ? `<div class="tags">\n${tagKnoepfe}\n</div>` : ''}
<ul id="liste" class="liste">
${liste}
</ul>
<p id="leer" class="leer" hidden>Kein Rezept gefunden.</p>
</main>`,
  });
}

function quelleHtml(q) {
  if (/^https?:\/\//.test(q)) return `<a href="${esc(q)}">${esc(q.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a>`;
  return esc(q);
}

const mengenDaten = (z) =>
  z.menge !== null ? ` data-menge="${z.menge}"${z.bis !== null ? ` data-bis="${z.bis}"` : ''} data-rest="${esc(z.rest)}"` : '';

function variantenWahl(r) {
  const knoepfe = [{ slug: '', name: 'Grundrezept' }, ...r.varianten]
    .map((v) => `<button type="button" data-variante="${esc(v.slug)}" aria-pressed="${v.slug === ''}">${esc(v.name)}</button>`)
    .join('\n');
  const hinweise = r.varianten
    .filter((v) => v.hinweise.length)
    .map((v) => `<div class="varianten-hinweis" data-nur="${esc(v.slug)}" hidden>\n<ul>${v.hinweise.map((h) => `<li>${h}</li>`).join('')}</ul>\n</div>`)
    .join('\n');
  return `<div class="varianten-wahl" role="group" aria-label="Variante">
${knoepfe}
</div>
${r.variantenEinleitung ? `<p class="varianten-einleitung">${r.variantenEinleitung}</p>` : ''}
${hinweise}`;
}

export function renderRezept(r) {
  const varianten = r.varianten ?? [];
  const zutatenLi = r.zutaten.map((z, i) => {
    if (z.gruppe !== undefined) return `<li class="gruppe">${esc(z.gruppe)}</li>`;
    const weg = varianten.filter((v) => v.weg.includes(i)).map((v) => v.slug);
    const statt = varianten.flatMap((v) => v.statt.filter((s) => s.index === i).map((s) => ({ slug: v.slug, zutat: s.zutat })));
    const ausser = statt.length ? ` data-ausser="${esc(statt.map((s) => s.slug).join(' '))}"` : '';
    const alternativen = statt
      .map((s) => `<span class="zutat geaendert" data-nur="${esc(s.slug)}" hidden${mengenDaten(s.zutat)}>${esc(s.zutat.text)}</span>`)
      .join('');
    return `<li${weg.length ? ` data-weg="${esc(weg.join(' '))}"` : ''}><label><input type="checkbox"> <span class="zutat"${ausser}${mengenDaten(z)}>${esc(z.text)}</span>${alternativen}</label></li>`;
  });
  for (const v of varianten.filter((v) => v.dazu.length)) {
    zutatenLi.push(`<li class="gruppe" data-nur="${esc(v.slug)}" hidden>Dazu für ${esc(v.name)}</li>`);
    for (const z of v.dazu) {
      zutatenLi.push(`<li class="neu" data-nur="${esc(v.slug)}" hidden><label><input type="checkbox"> <span class="zutat"${mengenDaten(z)}>${esc(z.text)}</span></label></li>`);
    }
  }
  const zutaten = zutatenLi.join('\n');
  const rechner = r.portionen
    ? `<div class="rechner">
<button type="button" id="weniger" aria-label="Weniger Portionen">−</button>
<output id="portionen" aria-live="polite">${r.portionen}</output> Portionen
<button type="button" id="mehr" aria-label="Mehr Portionen">+</button>
</div>`
    : '';
  const tags = r.tags.length ? `<p class="tags-klein">${r.tags.map((t) => `<span>${esc(t)}</span>`).join(' ')}</p>` : '';
  return seite({
    titel: r.titel,
    wurzel: '../',
    inhalt: `<header class="kopfzeile"><a class="zurueck" href="../">← Alle Rezepte</a>
<button type="button" id="wach" aria-pressed="false" hidden title="Bildschirm bleibt an, solange das Rezept offen ist">☀︎ Bildschirm an</button></header>
<main class="rezept">
${r.bild ? `<img src="../${esc(r.bild)}" alt="${esc(r.titel)}" class="foto">` : ''}
<h1>${esc(r.titel)}</h1>
${meta(r)}
${tags}
${r.einleitung ? `<div class="einleitung">\n${r.einleitung}</div>` : ''}
${r.zutaten.length ? `<section>
<h2>Zutaten</h2>
${varianten.length ? variantenWahl(r) : ''}
${rechner}
<ul class="zutaten"${r.portionen ? ` data-basis="${r.portionen}"` : ''}>
${zutaten}
</ul>
</section>` : ''}
${r.schritte.length ? `<section>
<h2>Zubereitung</h2>
<ol class="schritte">
${r.schritte.map((s) => `<li>${s}</li>`).join('\n')}
</ol>
</section>` : ''}
${r.weiteres ? `<section class="weiteres">\n${r.weiteres}</section>` : ''}
${r.quelle ? `<p class="quelle">Quelle: ${quelleHtml(r.quelle)}</p>` : ''}
</main>`,
  });
}

const feld = (id, label, attrs = '', hinweis = '') =>
  `<label for="f-${id}">${label}</label>${hinweis ? `<small>${hinweis}</small>` : ''}<input id="f-${id}" name="${id}" ${attrs}>`;
const textfeld = (id, label, zeilen, hinweis = '', platzhalter = '') =>
  `<label for="f-${id}">${label}</label>${hinweis ? `<small>${hinweis}</small>` : ''}<textarea id="f-${id}" name="${id}" rows="${zeilen}" placeholder="${esc(platzhalter)}"></textarea>`;

export function renderFormular() {
  return seite({
    titel: 'Neues Rezept',
    wurzel: '../',
    skript: '../neu.js',
    noindex: true,
    inhalt: `<header><a class="zurueck" href="../">← Alle Rezepte</a></header>
<main class="formularseite">
<h1>Neues Rezept</h1>

<section id="schluessel-bereich" hidden>
<p>Zum Speichern braucht die Seite einmalig deinen GitHub-Schlüssel. Er bleibt nur auf diesem Gerät.</p>
<details>
<summary>Schlüssel erstellen</summary>
<ol>
<li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Neuen fine-grained Token anlegen</a></li>
<li>Repository access: <b>Only select repositories</b> → <b>kek112/rezepte</b></li>
<li>Permissions → Repository → <b>Contents: Read and write</b></li>
<li>Ablaufdatum: am besten <b>90 Tage</b>, dann <b>Generate token</b> und hier einfügen.</li>
</ol>
</details>
<label for="schluessel">GitHub-Schlüssel</label>
<input id="schluessel" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…">
<button type="button" id="schluessel-speichern" class="haupt">Schlüssel speichern</button>
<p id="schluessel-meldung" class="meldung" aria-live="polite"></p>
</section>

<form id="formular" hidden novalidate>
${feld('titel', 'Titel *', 'required autocomplete="off"')}
<div class="zwei">
<div>${feld('portionen', 'Portionen', 'inputmode="numeric" autocomplete="off"')}</div>
<div>${feld('zeit', 'Zeit (Minuten)', 'inputmode="numeric" autocomplete="off"')}</div>
</div>
${feld('tags', 'Tags', 'autocomplete="off" placeholder="hauptgericht, vegan"', 'mit Komma trennen')}
${textfeld('einleitung', 'Einleitung', 2)}
${textfeld('zutaten', 'Zutaten', 8, 'eine pro Zeile · Zeile mit „:“ am Ende wird Überschrift', 'Teig:\n200 g Mehl\n1/2 TL Salz')}
${textfeld('zubereitung', 'Zubereitung', 8, 'ein Schritt pro Zeile', 'Mehl und Salz mischen.\nTeig 10 Minuten kneten.')}
${textfeld('varianten', 'Varianten', 6, 'Name mit „:“ am Ende, darunter Zeilen mit „Dazu:“, „Weglassen:“ oder „Statt Zutat:“', 'Gyros:\nDazu: 2 TL Oregano\nHähnchen-Art:\nWeglassen: Räucherpaprika\nStatt Sojasauce: 1 EL Sojasauce')}
${textfeld('notizen', 'Notizen', 3)}
${feld('quelle', 'Quelle', 'autocomplete="off" placeholder="Link oder Name"')}
<label for="f-foto">Foto</label>
<input id="f-foto" name="foto" type="file" accept="image/*">
<img id="foto-vorschau" alt="" hidden>

<section class="vorschau-bereich">
<h2>Vorschau</h2>
<div id="vorschau"><p class="leer">Noch nichts eingetragen.</p></div>
</section>

<p id="meldung" class="meldung" aria-live="polite"></p>
<button type="submit" id="speichern" class="haupt">Rezept speichern</button>
<p class="leise"><button type="button" id="schluessel-entfernen" class="link">Schlüssel von diesem Gerät entfernen</button></p>
</form>
</main>`,
  });
}
