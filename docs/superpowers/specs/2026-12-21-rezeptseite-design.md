# Rezeptseite – Design (kurz)

## Wozu

Eigene Rezepte an einem Ort, am Handy in der Küche abrufbar, ohne App und ohne
Konto. Rezepte kommen im Chat mit Claude rein (abgetippt, Foto, Link); Claude
legt sie als Datei in diesem Repo ab, die Seite baut sich danach neu.

## Ziele

- Pro Rezept eine Markdown-Datei mit Kopfdaten: Titel, Portionen, Zeit, Tags,
  optional Bild und Quelle.
- Übersichtsseite mit Suche (Titel, Zutaten) und Tag-Filter.
- Detailseite fürs Handy: große Schrift, Zutaten abhaken, Portionsrechner, der
  die Mengen umrechnet.
- Fotos liegen im Repo.
- Neues Rezept = Datei anlegen + committen → GitHub Actions baut und
  veröffentlicht auf `https://kek112.github.io/rezepte/`.

## Nicht-Ziele

- Kein Bearbeiten im Browser, kein Login, kein Server, keine Datenbank.
- Kein Framework (kein React, kein Static-Site-Generator).

## Anti-Ziele

- Ein Rezept mit Tippfehler im Kopf darf nicht still verschwinden: der Build
  bricht mit Dateinamen und Grund ab.
- Mengen ohne Zahl („Salz“, „etwas Öl“) dürfen der Rechner nicht verfälschen.

## Randbedingungen

- Eigenes Repo `kek112/rezepte` (entschieden). Das Repo ist privat; GitHub
  Pages braucht dafür GitHub Pro, sonst muss es öffentlich werden.
- Woodplanner bleibt unberührt.

## Ansätze

1. **Unterordner im Woodplanner-Repo** – sofort da, aber schräge Adresse,
   Rezept-Commits lösen die Flutter-CI aus, Deploy löscht `gh-pages`. Verworfen.
2. **Eigenes Repo, eigenes kleines Node-Build-Skript** – gewählt. Volle
   Kontrolle über Portionsrechner und Layout, zwei kleine Abhängigkeiten.
3. **Eigenes Repo mit Jekyll (Pages-Standard)** – kein Build-Skript, aber
   Portionsrechner und Validierung wären Liquid-Gefrickel. Verworfen.

## Calls von Claude

- Node 22, `gray-matter` (Kopfdaten) und `marked` (Markdown), Tests mit
  `node:test`.
- Deploy über `actions/deploy-pages` (kein `gh-pages`-Branch).
- Kopfdaten-Schlüssel deutsch: `titel`, `portionen`, `zeit` (Minuten), `tags`,
  `bild`, `quelle`.
- Zutaten unter `## Zutaten` als Liste, Schritte unter `## Zubereitung` als
  nummerierte Liste, alles Weitere (`## Notizen` usw.) wird als Text angezeigt.
- Abgehakte Zutaten werden nicht gespeichert (Neuladen = leer).
