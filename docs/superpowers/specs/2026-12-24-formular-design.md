# Rezept-Formular – Design (kurz)

## Wozu

Rezepte am Handy direkt auf der Website eintragen, ohne Chat und ohne Markdown.
Nur der Besitzer trägt ein.

## Entschieden (Nutzer)

- Variante 2: Formular auf der Seite, schreibt über die GitHub-API ins Repo.
- Nur eine Person trägt ein → kein Server, kein Login, persönlicher Schlüssel.

## Ansätze

1. Knopf öffnet den GitHub-Editor mit Vorlage – billig, aber Markdown tippen, Fotos umständlich.
2. **Formular + GitHub-API mit persönlichem Schlüssel im Browser – gewählt.**
3. Formular + eigener Server mit Login – nur nötig für mehrere Personen.

## Calls von Claude

- Seite `neu/`, verlinkt von der Übersicht („+ Neues Rezept“), `noindex`.
- Schlüssel: fine-grained Personal Access Token, nur Repo `kek112/rezepte`,
  Berechtigung „Contents: Read and write“. Liegt nur im `localStorage` des
  Geräts; „Schlüssel entfernen“-Knopf. Beim Eintragen wird er gegen die API
  geprüft (Schreibrecht auf das Repo).
- Felder: Titel (Pflicht), Portionen, Zeit (Min), Tags (Komma), Einleitung,
  Zutaten (eine pro Zeile, Zeile mit `:` am Ende = Gruppe), Zubereitung
  (ein Schritt pro Zeile, führende Nummern werden entfernt), Notizen, Quelle, Foto.
- Foto wird im Browser auf max. 1600 px (lange Seite) verkleinert, JPEG,
  gespeichert als `bilder/<slug>.jpg`.
- Kopfdaten werden als JSON-Strings geschrieben (gültiges YAML), damit Titel
  mit `:` `#` `"` sicher sind.
- Speichern: erst Foto, dann Rezeptdatei (zwei Commits), damit kein Build an
  einem fehlenden Bild scheitert. Gibt es `rezepte/<slug>.md` schon, wird
  nichts überschrieben, sondern ein Fehler gezeigt.
- Entwurf wird bei jeder Eingabe lokal gespeichert und erst nach Erfolg gelöscht.
- Live-Vorschau von Zutaten und Schritten unter dem Formular.
- Slug `neu` ist für die Formularseite reserviert → Build-Fehler.
- Kein Bearbeiten oder Löschen über die Website (nicht verlangt).
