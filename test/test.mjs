/* O·C·E·A·N i18n · Probelauf ohne KI (--mock) auf einer Kopie des Beispiels. Aufruf: node test/test.mjs */
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import cp from "node:child_process";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), STACK = path.resolve(HERE, ".."), SCR = path.join(STACK, "werkzeug", "uebersetzen.mjs");
const T = fs.mkdtempSync(path.join(os.tmpdir(), "oi18n-")); fs.cpSync(path.join(STACK, "beispiel"), T, { recursive: true });
const run = (...a) => cp.execFileSync(process.execPath, [SCR, "--mock", ...a], { cwd: T, encoding: "utf8", env: Object.assign({}, process.env, { DEEPSEEK_API_KEY: "" }) });
const rd = f => JSON.parse(fs.readFileSync(path.join(T, f), "utf8"));
let bad = 0; const check = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };

run();
const ix = rd("i18n/index.json"), en = rd("i18n/demo/en.json"), pl = rd("i18n/demo/pl.json");
check(JSON.stringify(ix.ns.demo) === JSON.stringify(["de", "en", "fr", "nl", "it", "es", "pt", "pl", "tr"]), "index.json: de, en, dann alle Sprachen – " + ix.ns.demo.join(","));
check(ix.langs.fr === "Français" && ix.langs.pl === "Polski", "Sprachnamen in der eigenen Sprache");
check(en.titel === "⟦en⟧Fräsen mit Spirale", "Stufe 1: de → en");
check(pl.titel === "⟦pl⟧⟦en⟧Fräsen mit Spirale", "Stufe 2: en → pl aus dem Master");
check(["one", "few", "many", "other"].every(c => pl.bahnen[c]) && pl.bahnen.many.includes("{n}"), "Mehrzahl polnisch one/few/many/other");
check(pl.fertig.includes("{a}"), "Platzhalter bleiben");
const o2 = run(); check(/de → en \(English\): 0 übersetzt/.test(o2) && !/[1-9]\d* übersetzt/.test(o2), "zweiter Lauf: nichts neu");
// Handkorrektur im Master bleibt
const enF = path.join(T, "i18n/demo/en.json"), e2 = rd("i18n/demo/en.json"); e2.start = "Start"; fs.writeFileSync(enF, JSON.stringify(e2, null, 2));
const o3 = run(); check(rd("i18n/demo/en.json").start === "Start" && rd("i18n/demo/fr.json").start === "⟦fr⟧Start", "Handkorrektur in en bleibt und geht in alle Sprachen");
// geänderter deutscher Text → nur der neu, durch beide Stufen
const deF = path.join(T, "i18n/demo/de.json"), d = rd("i18n/demo/de.json"); d.werkzeug = "Fräser"; d.neu = "Neu"; fs.writeFileSync(deF, JSON.stringify(d, null, 2));
const o4 = run(); check(/de → en \(English\): 2 übersetzt/.test(o4) && rd("i18n/demo/it.json").werkzeug === "⟦it⟧⟦en⟧Fräser" && rd("i18n/demo/it.json").neu, "geänderter/neuer deutscher Text: nur diese, durch beide Stufen");
delete d.neu; fs.writeFileSync(deF, JSON.stringify(d, null, 2)); run();
check(!("neu" in rd("i18n/demo/en.json")) && !("neu" in rd("i18n/demo/tr.json")), "gelöschter Text verschwindet überall");
const ohne = cp.spawnSync(process.execPath, [SCR], { cwd: T, encoding: "utf8", env: Object.assign({}, process.env, { DEEPSEEK_API_KEY: "" }) });
check(ohne.status === 2 && /DEEPSEEK_API_KEY fehlt/.test(ohne.stderr), "ohne Schlüssel: klare Meldung, nichts geändert");
fs.rmSync(T, { recursive: true, force: true });
console.log(bad ? `ROT · ${bad} Fehler` : "GRÜN");
process.exit(bad ? 1 : 0);
