export function esc(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function seite({ titel, wurzel, inhalt }) {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titel)}</title>
<link rel="stylesheet" href="${wurzel}style.css">
<script type="module" src="${wurzel}app.js"></script>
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
      const suche = [r.titel, ...r.tags, ...r.zutaten.map((z) => z.text ?? z.gruppe)].join(' ').toLowerCase();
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
    inhalt: `<header><h1>Rezepte</h1></header>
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

export function renderRezept(r) {
  const zutaten = r.zutaten
    .map((z) =>
      z.gruppe !== undefined
        ? `<li class="gruppe">${esc(z.gruppe)}</li>`
        : `<li><label><input type="checkbox"> <span class="zutat"${
        z.menge !== null ? ` data-menge="${z.menge}"${z.bis !== null ? ` data-bis="${z.bis}"` : ''} data-rest="${esc(z.rest)}"` : ''
      }>${esc(z.text)}</span></label></li>`
    )
    .join('\n');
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
