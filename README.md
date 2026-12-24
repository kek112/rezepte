# Rezepte

Meine Rezeptsammlung: https://kek112.github.io/rezepte/

Jedes Rezept ist eine Markdown-Datei in `rezepte/`, Fotos liegen in `bilder/`.
Bei jedem Push auf `main` baut GitHub Actions die Seite neu (etwa eine Minute).

## Neues Rezept

**Über die Website:** https://kek112.github.io/rezepte/neu/ (Link „+ Neues Rezept“ auf der Übersicht).
Beim ersten Mal fragt die Seite nach einem GitHub-Schlüssel (fine-grained Token,
nur dieses Repo, „Contents: Read and write“); er bleibt nur im Browser dieses Geräts.
Entwürfe werden automatisch gespeichert.

**Von Hand:**

1. `VORLAGE.md` nach `rezepte/<name>.md` kopieren und ausfüllen.
2. Optional ein Foto nach `bilder/` legen und im Kopf als `bild: bilder/<datei>.jpg` eintragen.
3. Committen und pushen.

Ist ein Rezept fehlerhaft (kein `titel`, `portionen` keine Zahl, Bild fehlt),
bricht der Build ab und nennt Datei und Grund; die alte Seite bleibt online.

## Format

- `titel` (Pflicht), `portionen` (ganze Zahl, schaltet den Portionsrechner ein),
  `zeit` (Minuten), `tags` (Liste), `bild`, `quelle` (Link oder Text).
- `## Zutaten` als Liste (`- 200 g Mehl`). Erkannte Mengen: `200`, `1,5`, `1/2`, `½`, `2-3`.
  Zeilen ohne Zahl (`Salz`) bleiben beim Umrechnen gleich.
- `## Zubereitung` als nummerierte Liste.
- Alles andere (`## Notizen`, `## Tipps` …) wird unverändert angezeigt.

## Lokal

```
npm ci
npm test        # Browser-Tests laufen nur, wenn Playwright installiert ist
npm run build   # → dist/
```
