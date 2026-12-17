# O·C·E·A·N i18n

Lokalisierung als Unterprogramm: **auf Deutsch entwickeln – Englisch wird Master – alle Sprachen fallen automatisch heraus.**
Aus TSDE OS herausgelöst (dort mit 28 Apps und rund 3 500 Texten im Einsatz). Eine Laufzeit-Datei, ein Werkzeug, ein GitHub-Ablauf. Offline, keine Abhängigkeiten. AGPL-3.0.

```
de.json  ──(Stufe 1)──▶  en.json (Master)  ──(Stufe 2)──▶  fr · nl · it · es · pt · pl · tr …
 du schreibst              KI, von Hand verbesserbar        KI, aus Englisch, Deutsch als Hinweis
```

## In ein neues Projekt einbauen (einmal)
1. `ocean-i18n.js` in den Web-Ordner kopieren und einbinden: `<script src="ocean-i18n.js"></script>`.
2. `i18n.config.json` aus `beispiel/` ins Projekt kopieren: Produktbeschreibung, Sprachen, Marken, Begriffe eintragen.
3. `vorlage/sprachen.yml` nach `.github/workflows/sprachen.yml` kopieren.
4. Auf GitHub das Repo-Secret `DEEPSEEK_API_KEY` anlegen (Settings › Secrets and variables › Actions). Für jedes Projekt ein eigener Schlüssel – dann siehst du die Kosten getrennt.

Ab dann: Jeder Push, der eine `de.json` ändert, übersetzt nur das Neue – erst nach Englisch, dann in alle Sprachen – und committet es auf denselben Branch.

## Das Regelwerk
1. **Entwickelt wird auf Deutsch, aber kein Text steht im Code.** Jeder Text kommt über einen Schlüssel: `t("start")` mit `const t = I18N.ns("app")`. Der deutsche Text steht in `i18n/app/de.json`.
2. **Eine App, ein Ordner.** `i18n/<app>/<sprache>.json`, flache Schlüssel (`"menu.open"`). Ein Teil, der später allein erscheinen soll, bekommt seinen eigenen Ordner.
3. **Schlüssel sind kurz und beschreiben die Stelle, nicht den Text** (`"btn.save"`, nicht `"speichern_klicken"`). Ändert sich der Text, bleibt der Schlüssel.
4. **Platzhalter statt Zusammenstückeln.** `"Fertig nach {a}."` mit `t("fertig", {a: zeit})`. Nie `t("fertig") + " " + zeit + "."` – die Wortstellung ist in jeder Sprache anders. `{n}` ist eine Zahl, `{a}`, `{b}` … sind Text.
5. **Mehrzahl als Objekt:** `{"one": "1 Bahn", "other": "{n} Bahnen"}` mit `t("bahnen", {n})`. Das Werkzeug erzeugt je Sprache die richtigen Formen (Polnisch: one/few/many/other).
6. **Datum, Uhrzeit, Zahlen nur über `Intl` mit `I18N.locale`**, nie fest `"de-DE"`.
7. **Gespeichert werden Schlüssel und Werte, nie übersetzte Texte.** Logs, Dateien, Exporte bleiben sprachunabhängig – dieselben Daten zeigen sich in jeder Sprache richtig.
8. **Marken bleiben.** Produkt- und Eigennamen in `marken` der Konfiguration. Fachbegriffe, die überall gleich übersetzt werden sollen, in `begriffe` (mit kurzer Erklärung) – das Werkzeug legt sie je Sprache einmal fest. Eigene Festlegung in `fest`: `{"fr": {"infeed": "passe"}}`.
9. **Englisch darf von Hand verbessert werden.** Die Korrektur bleibt, bis sich der deutsche Text ändert, und geht beim nächsten Lauf in alle Sprachen. Dasselbe gilt für jede andere Sprache.
10. **Nichts wird geraten, alles wird geprüft.** Platzhalter, Hervorhebungen und HTML-Tags müssen gleich bleiben, sonst wird der Text verworfen; dort steht dann vorerst der Ausgangstext, der nächste Lauf versucht ihn wieder.

Fehlt ein Text in einer Sprache, gilt die Kette **Systemsprache (fr-BE) → Grundsprache (fr) → en → de**. Eine App ist also nie kaputt, nur stellenweise englisch.

## Bestehende App mit deutschem Text im Code
Für gewachsene Apps, die man nicht umbauen will: `I18N.dom(wurzel, "app")` übersetzt die Oberfläche beim Anzeigen. Wörterbuch ist `de.json` – Wert = deutscher Text genau wie angezeigt (`"ui.speichern": "Speichern"`). Muster mit `{a}` (Text) und `{n}` (Zahl), Zeilen „A · B · C“ stückweise, Symbole vorn/hinten bleiben. Ein MutationObserver übersetzt auch alles später Eingefügte. `I18N.text("app", s)` für Canvas-Texte. Für neue Projekte gilt Regel 1.

## Laufzeit (`ocean-i18n.js`)
| | |
|---|---|
| `I18N.t("app.key", vars)` | Text, Platzhalter ersetzt, Mehrzahl nach Sprache |
| `I18N.tn("app.key", ersatz)` | wie `t`, fehlt der Schlüssel: `ersatz` |
| `I18N.ns("app")` | Kurzform `t("key", vars)` |
| `I18N.later(fn)` | `fn` jetzt und nach dem Laden der Sprachdateien noch einmal |
| `I18N.lang`, `I18N.locale` | z. B. `"fr"`, `"fr-BE"` |
| `I18N.ready`, `I18N.missing`, `I18N.langs` | Promise, fehlende Schlüssel, vorhandene Sprachen |
| `I18N.dom(wurzel, "app", skip)`, `I18N.text("app", s)` | siehe oben |

Vor dem Einbinden optional: `window.I18N_CONF = {pfad: "i18n/", sprache: "fr", nur: ["app"]}` (`sprache` = feste Wahl statt Systemsprache, `nur` = nur diese Ordner laden).

## Werkzeug von Hand
```
DEEPSEEK_API_KEY=… node <stack>/werkzeug/uebersetzen.mjs            beide Stufen, nur Geändertes
node <stack>/werkzeug/uebersetzen.mjs --dry                         zeigt nur, was zu tun wäre
node <stack>/werkzeug/uebersetzen.mjs --mock                        Probelauf ohne KI („⟦fr⟧…“)
  --langs fr,it   --ns app   --all (alles neu)   --nur-master (nur de → en)   --conf <datei>
```
`i18n/index.json` baut das Werkzeug aus den Ordnern selbst. Der Stand je Sprache liegt in `i18n-stand/` (mit committen).

Kosten: DeepSeek, rund 3 500 Texte je Sprache für Cent-Beträge. Der Schlüssel kommt nur aus der Umgebung bzw. dem GitHub-Secret, wird nie gespeichert oder ausgegeben; hinaus gehen nur Oberflächentexte, keine Nutzerdaten.

## Prüfen
`node test/test.mjs` – Probelauf auf dem Beispiel: beide Stufen, polnische Mehrzahl, nur Geändertes, Handkorrektur bleibt, Löschen, fehlender Schlüssel.
