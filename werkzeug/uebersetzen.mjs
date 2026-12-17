#!/usr/bin/env node
/* O·C·E·A·N i18n · Übersetzer (aus TSDE OS 1.0.173 herausgelöst) · AGPL-3.0
   Zwei Stufen in einem Lauf:
     1. quelle → master   (de → en): jede i18n/<app>/de.json ergibt en.json – nur neue/geänderte deutsche Texte.
     2. master → sprachen (en → fr, it, …): Englisch ist Master, Deutsch geht als Hinweis mit.
   Von Hand verbesserte Texte (auch in en.json) bleiben, bis sich ihr Ausgangstext ändert.

   Aufruf im Projektordner:
     DEEPSEEK_API_KEY=… node <stack>/werkzeug/uebersetzen.mjs
     node <stack>/werkzeug/uebersetzen.mjs --dry       zeigt nur, was zu tun wäre (ohne Schlüssel)
     node <stack>/werkzeug/uebersetzen.mjs --mock      Probelauf ohne KI (Texte als „⟦fr⟧…“)
   Schalter: --conf <datei> (Standard i18n.config.json) · --langs fr,it · --ns app,menu · --all · --nur-master

   Prüfung je Text: gleiche Platzhalter ({n} {a} …), gleiche {b:…}-Hervorhebungen und HTML-Tags, nicht leer, Mehrzahl mit den
   Formen der Zielsprache (Intl.PluralRules). Fällt ein Text zweimal durch, steht dort vorerst der Ausgangstext – ohne Stand,
   der nächste Lauf versucht ihn wieder. Stand je Sprache: <stand>/<sprache>.json (Hash des Ausgangstextes je Schlüssel).
   Der Schlüssel kommt nur aus der Umgebung und wird nie ausgegeben oder gespeichert. Es gehen nur Oberflächentexte hinaus. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const argv = process.argv.slice(2);
const arg = n => { const i = argv.indexOf("--" + n); return i < 0 ? null : (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : true); };
const CONF_F = path.resolve(arg("conf") || "i18n.config.json");
if (!fs.existsSync(CONF_F)) { console.error("Keine Konfiguration: " + CONF_F + " (Vorlage: beispiel/i18n.config.json)"); process.exit(2); }
const rd = f => JSON.parse(fs.readFileSync(f, "utf8"));
const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2) + "\n"); };
const CF = rd(CONF_F), DIR = path.dirname(CONF_F);
const ROOT = path.resolve(DIR, CF.pfad || "i18n"), STAND = path.resolve(DIR, CF.stand || "i18n-stand");
const SRC = CF.quelle || "de", MASTER = CF.master || "en";
const DRY = !!arg("dry"), MOCK = !!arg("mock"), ALL = !!arg("all"), ONLYM = !!arg("nur-master");
const KEY = process.env.DEEPSEEK_API_KEY || "";
const API = (CF.anbieter && CF.anbieter.url) || "https://api.deepseek.com/chat/completions";
const MODEL = (CF.anbieter && CF.anbieter.modell) || "deepseek-chat";
const BATCH = 60, PAR = 4;
const sha = v => crypto.createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 12);
const MARKEN = CF.marken || [], BEGR = CF.begriffe || {}, FEST = CF.fest || {};
const LANGS = String(arg("langs") && arg("langs") !== true ? arg("langs") : (CF.sprachen || []).join(",")).split(",").map(s => s.trim()).filter(Boolean);
for (const l of [SRC, MASTER, ...LANGS]) if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(l)) { console.error("Sprache ungültig: " + l); process.exit(2); }
if (LANGS.includes(SRC) || LANGS.includes(MASTER)) { console.error("quelle/master nicht in „sprachen“ eintragen."); process.exit(2); }
if (!DRY && !MOCK && !KEY) { console.error("DEEPSEEK_API_KEY fehlt (oder --dry / --mock)."); process.exit(2); }
if (!fs.existsSync(ROOT)) { console.error("Ordner fehlt: " + ROOT); process.exit(2); }

const NSF = arg("ns") && arg("ns") !== true ? String(arg("ns")).split(",") : null;
const allNs = () => fs.readdirSync(ROOT).filter(n => fs.statSync(path.join(ROOT, n)).isDirectory());
const langName = (l, inL) => { try { const n = new Intl.DisplayNames([inL], { type: "language" }).of(l); return n.charAt(0).toUpperCase() + n.slice(1); } catch (_) { return l; } };
const cats = l => { try { return new Intl.PluralRules(l).resolvedOptions().pluralCategories; } catch (_) { return ["one", "other"]; } };

/* ── Prüfung ── */
const flat = v => typeof v === "object" && v ? Object.values(v).join(" ") : String(v ?? "");
const phs = v => [...new Set(flat(v).match(/\{\w+\}/g) || [])].sort().join(",");
const bs = v => (flat(v).match(/\{b:/g) || []).length;
const tags = v => (flat(v).match(/<\/?[a-z][a-z0-9]*/gi) || []).map(t => t.toLowerCase()).sort().join(",");
function ok(src, out, l) {
  if (src && typeof src === "object") {
    if (!out || typeof out !== "object" || out.other == null) return "Mehrzahl ohne other";
    for (const c of cats(l)) if (typeof out[c] !== "string" || !out[c].trim()) { if (c !== "other" && out.other) continue; return "Form " + c + " fehlt"; }
  } else if (typeof out !== "string" || (!out.trim() && String(src).trim())) return "leer";
  if (phs(src) !== phs(out)) return "Platzhalter " + phs(src) + " ≠ " + phs(out);
  if (typeof src === "string" ? bs(src) !== bs(out) : bs(out) < bs(src)) return "{b:…}";
  if (typeof src === "string" && tags(src) !== tags(out)) return "HTML-Tags";
  return "";
}
const clean = (src, out, l) => { if (!src || typeof src !== "object" || !out || typeof out !== "object") return out; const o = {}; for (const c of cats(l)) o[c] = out[c] ?? out.other; return o; };

/* ── KI ── */
const STATS = { tok: 0 };
async function ask(system, user) {
  for (let tr = 0; tr < 4; tr++) {
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY },
        body: JSON.stringify({ model: MODEL, temperature: 0.2, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) });
      if (r.status === 429 || r.status >= 500) { await new Promise(f => setTimeout(f, 2000 * (tr + 1))); continue; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(); STATS.tok += (j.usage && j.usage.total_tokens) || 0;
      return JSON.parse(j.choices[0].message.content);
    } catch (e) { if (tr === 3) throw new Error(String(e.message || e).split(KEY || "\u0000").join("***")); await new Promise(f => setTimeout(f, 1500)); }
  }
}
const mock = (v, l) => { const m = s => "⟦" + l + "⟧" + s; if (v && typeof v === "object") { const o = {}; for (const c of cats(l)) o[c] = m(v[c] ?? v.other); return o; } return String(v).trim() ? m(v) : v; };

function sysPrompt(from, l, terms, withCtx) {
  return `You are a professional software localizer. Translate user-interface strings of "${CF.produkt || "an app"}" from ${langName(from, "en")} into ${langName(l, "en")} (${l}).
${withCtx ? `${langName(from, "en")} is the master text. The ${langName(SRC, "en")} original is given as extra context ("ctx"); if they differ, follow the master.\n` : ""}Rules:
- Natural, idiomatic, concise UI language as native apps in ${langName(l, "en")} use it. Buttons and labels short. Use the form of address native apps in this language usually use.
- Keep EXACTLY: placeholders like {n} {a} {n2} (never translate or remove), markers {b:…} (keep "{b:" and "}", translate only the text inside), HTML tags, emoji, symbols and arrows (› · → ✓ …), leading/trailing spaces, line breaks, units, URLs, file names.
- Keep these names unchanged: ${MARKEN.join(", ") || "(none)"}.
- Keep ALL-CAPS strings in capitals.
${Object.keys(terms).length ? `- Use these fixed terms consistently: ${Object.entries(terms).map(([k, v]) => `"${k}" → "${v}"`).join("; ")}.\n` : ""}- Plurals: if a source value is an object, return an object with exactly these plural categories for ${l}: ${cats(l).join(", ")} (CLDR), each a full string; use {n} wherever the number is shown.
Answer with one JSON object {"<id>": <translation>} for every id given, nothing else.`;
}
async function terms(l, st) {   // Begriffe je Sprache einmal festlegen, dann überall gleich
  const fest = FEST[l] || {}, have = st._begriffe || {};
  const need = Object.keys(BEGR).filter(k => !fest[k] && !have[k]);
  if (need.length && !DRY) {
    if (MOCK) need.forEach(k => have[k] = "⟦" + l + "⟧" + k);
    else { const r = await ask(`You are a professional software localizer for ${langName(l, "en")} (${l}). Give the best short UI term for each English term of "${CF.produkt || "an app"}". Answer as JSON {"<term>":"<translation>"}.`, JSON.stringify(Object.fromEntries(need.map(k => [k, BEGR[k]]))));
      for (const k of need) if (r && typeof r[k] === "string" && r[k].trim()) have[k] = r[k].trim(); }
    st._begriffe = have;
  }
  return Object.assign({}, have, fest);
}
const pool = async (jobs, n) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (i < jobs.length) await jobs[i++](); })); };

/* ── eine Zielsprache: from → l ── */
async function runLang(from, l) {
  const sf = path.join(STAND, l + ".json"), st = fs.existsSync(sf) ? rd(sf) : {};
  const withCtx = from !== SRC;
  const T = withCtx ? await terms(l, st) : Object.assign({}, FEST[l] || {});
  const rep = { l, neu: 0, gleich: 0, weg: 0, fehler: [] }, work = [], outs = {}, offen = new Set(st._offen || []);
  for (const ns of allNs()) {
    if (NSF && !NSF.includes(ns)) continue;
    const ff = path.join(ROOT, ns, from + ".json"); if (!fs.existsSync(ff)) continue;
    const S = rd(ff), sp = path.join(ROOT, ns, SRC + ".json"), CTX = withCtx && fs.existsSync(sp) ? rd(sp) : {};
    const tf = path.join(ROOT, ns, l + ".json"), cur = fs.existsSync(tf) ? rd(tf) : {};
    const out = outs[ns] = {}, order = Object.keys(CTX).concat(Object.keys(S).filter(k => !(k in CTX)));
    for (const k of order) {
      if (!(k in S)) continue;
      const id = ns + "." + k, h = sha(S[k]);
      // vorhandene Übersetzung ohne Stand (von Hand oder aus der Zeit vor dem Stack) wird übernommen – außer sie ist als offen gemerkt
      if (!ALL && k in cur && st[id] === undefined && !offen.has(id)) st[id] = h;
      if (!ALL && k in cur && st[id] === h) { out[k] = cur[k]; rep.gleich++; continue; }
      work.push({ ns, k, id, h, src: S[k], ctx: CTX[k] }); out[k] = cur[k] ?? S[k];
    }
    for (const k of Object.keys(cur)) if (!(k in S)) { rep.weg++; delete st[ns + "." + k]; }
  }
  if (DRY) { console.log(`${from} → ${l}: ${work.length} zu übersetzen, ${rep.gleich} unverändert, ${rep.weg} entfallen`); return rep; }
  const sys = sysPrompt(from, l, T, withCtx);
  const put = (w, v) => { outs[w.ns][w.k] = clean(w.src, v, l); st[w.id] = w.h; offen.delete(w.id); rep.neu++; };
  const req = B => JSON.stringify(B.map((w, i) => Object.assign({ id: "s" + i, src: w.src, app: w.ns }, withCtx && w.ctx !== undefined ? { ctx: w.ctx } : {})));
  const batches = []; for (let i = 0; i < work.length; i += BATCH) batches.push(work.slice(i, i + BATCH));
  const retry = [];
  await pool(batches.map(B => async () => {
    let r = null;
    if (MOCK) r = Object.fromEntries(B.map((w, i) => ["s" + i, mock(w.src, l)]));
    else try { r = await ask(sys, req(B)); } catch (e) { console.error(`${l}: Stapel fehlgeschlagen – ${e.message}`); }
    B.forEach((w, i) => { const v = r && r["s" + i], why = v === undefined ? "keine Antwort" : ok(w.src, v, l); if (why) retry.push(w); else put(w, v); });
    process.stdout.write(".");
  }), PAR);
  await pool(retry.map(w => async () => {
    let v; try { const r = MOCK ? { s0: mock(w.src, l) } : await ask(sys, req([w])); v = r && r.s0; } catch (_) {}
    const why = v === undefined ? "keine Antwort" : ok(w.src, v, l);
    if (why) { outs[w.ns][w.k] = w.src; delete st[w.id]; offen.add(w.id); rep.fehler.push(w.id + " (" + why + ")"); } else put(w, v);
  }), PAR);
  for (const ns of Object.keys(outs)) wr(path.join(ROOT, ns, l + ".json"), outs[ns]);
  st._offen = [...offen]; if (!st._offen.length) delete st._offen;
  wr(sf, st);
  console.log(`\n${from} → ${l} (${langName(l, l)}): ${rep.neu} übersetzt, ${rep.gleich} unverändert, ${rep.weg} entfallen, ${rep.fehler.length} vorerst Ausgangstext`);
  rep.fehler.slice(0, 20).forEach(f => console.log("  · " + f));
  return rep;
}

/* ── index.json aus den Ordnern neu bauen ── */
function index() {
  const ix = { langs: {}, ns: {} }, order = [SRC, MASTER, ...LANGS];
  for (const ns of allNs()) {
    const ls = fs.readdirSync(path.join(ROOT, ns)).filter(f => /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*\.json$/.test(f)).map(f => f.slice(0, -5));
    if (!ls.length) continue;
    ix.ns[ns] = ls.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
    for (const l of ix.ns[ns]) ix.langs[l] = langName(l, l);
  }
  wr(path.join(ROOT, "index.json"), ix);
}

const reps = [];
reps.push(await runLang(SRC, MASTER));
if (!ONLYM) for (const l of LANGS) reps.push(await runLang(MASTER, l));
if (!DRY) index();
const bad = reps.reduce((s, r) => s + r.fehler.length, 0);
console.log(`\nFertig: ${SRC} → ${MASTER}${ONLYM ? "" : " → " + LANGS.join(", ")}${STATS.tok ? " · " + STATS.tok + " Tokens" : ""}${bad ? " · " + bad + " Texte vorerst Ausgangstext (nächster Lauf versucht sie wieder)" : ""}`);
