# Varianten-Auswahl – Design (kurz)

## Wozu

Ein Grundrezept mit Abwandlungen (z. B. Seitan: Gyros, Hähnchen-Art …) soll beim
Kochen die fertige Zutatenliste der gewählten Variante zeigen, mit
Portionsrechner, statt dass man Änderungen im Kopf zusammenrechnet.

## Entschieden (Nutzer)

- Auswahl-Knöpfe über den Zutaten, Zutatenliste passt sich an, neue Zutaten
  markiert, weggelassene durchgestrichen, geänderte Mengen ersetzt.
- Varianten-Mengen laufen durch den Portionsrechner. Suche findet Variantennamen.
- Feld „Varianten“ im Formular.

## Format in der Rezeptdatei

```
## Varianten

Jeweils auf 250 g Pulver.        ← optionaler Text, steht unter den Knöpfen

### Hähnchen-Art
- Weglassen: Räucherpaprika      ← streicht die passende Zutat
- Statt Sojasauce: 1 EL Sojasauce ← ersetzt die passende Zutat
- Dazu: 1 TL Salz                ← neue Zutat (eine pro Zeile)
- Anders garen: …                ← alles andere ist ein Hinweis zur Variante
```

- „Passend“: Zutat der Grundliste, deren Text den Namen enthält
  (Groß/klein egal). Keine oder mehrere Treffer → Build-Fehler mit Datei,
  Variante und Namen (bei mehreren gewinnt ein exakter Treffer auf den Namen).
- Doppelte Variantennamen, „Grundrezept“ als Name, Weglassen + Statt auf
  dieselbe Zutat → Build-Fehler.

## Calls von Claude

- Gewählte Variante steht in der Adresse (`#variante=haehnchen-art`), Neuladen
  behält sie.
- Neue Zutaten erscheinen am Ende unter „Dazu für <Variante>“.
- Ohne JavaScript sieht man nur das Grundrezept.
- Formular: Textfeld „Varianten“; eine Zeile mit „:“ am Ende (ohne
  Schlüsselwort davor) beginnt eine Variante, sonst gleiche Zeilen wie oben.
  Unpassende Namen meldet das Formular vor dem Speichern.

## Ansätze

1. Text-Abschnitt wie bisher – kein Rechner, kein Zusammenführen. Verworfen.
2. **Änderungen pro Variante (Dazu/Weglassen/Statt) gegen die Grundliste – gewählt.**
   Kurz zu schreiben, Grundrezept bleibt eine Quelle.
3. Jede Variante als vollständige eigene Zutatenliste – einfach zu bauen, aber
   viel Doppelung, und Änderungen am Grundrezept müssten überall nachgezogen werden.
