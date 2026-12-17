/* O·C·E·A·N i18n · Laufzeit (aus TSDE OS 1.0.173 herausgelöst) · AGPL-3.0 · github.com/Benji19870/ocean-i18n
   Eine Datei, keine Abhängigkeiten, offline. Regeln und Ablauf: README.md.
   Einbinden:  <script>window.I18N_CONF={pfad:"i18n/"}</script>  (optional)  <script src="ocean-i18n.js"></script>
   Konfiguration (alles optional):
     pfad    Ordner der Sprachdateien (Standard "i18n/")
     quelle  Sprache, in der entwickelt wird (Standard "de") – die letzte Stufe der Kette
     master  Master-Sprache (Standard "en") – vorletzte Stufe
     sprache feste Sprache statt der Systemsprache (z. B. aus einer eigenen Einstellung)
     nur     nur diese Namensräume laden, z. B. ["app"]
   API:  I18N.t("app.schlüssel", {n:3})    Text; {n} {a} … ersetzt; Wert {"one":…,"other":…} → Mehrzahl nach Sprache
         I18N.tn("app.schlüssel", ersatz)  wie t, fehlt der Schlüssel: ersatz
         const t=I18N.ns("app")            Kurzform: t("schlüssel", vars)
         I18N.dom(wurzel, "app", skip)     Oberfläche mit deutschem Text im Code beim Anzeigen übersetzen (Wörterbuch = de.json)
         I18N.text("app", s)               ein einzelner deutscher Text (z. B. für Canvas)
         I18N.later(fn)                    fn jetzt und nach dem Laden der Sprachdateien noch einmal
         I18N.ready (Promise) · I18N.lang ("fr") · I18N.locale ("fr-BE", für Intl) · I18N.missing (fehlende Schlüssel) · I18N.langs
   Kette: Systemsprache (fr-BE) → Grundsprache (fr) → master (en) → quelle (de). */
"use strict";
(()=>{
const C=window.I18N_CONF||{};
const SRC=C.quelle||"de",MASTER=C.master||"en",PFAD=(C.pfad||"i18n/").replace(/\/?$/,"/");
const raw=String(C.sprache||(navigator.languages&&navigator.languages[0])||navigator.language||SRC).replace(/_/g,"-");
const locale=(()=>{try{return Intl.getCanonicalLocales(raw)[0]||SRC}catch(_){return SRC}})();
const base=locale.split("-")[0].toLowerCase();
const D=new Map(),missing=new Set(),SRCD=new Map();
let IDX={langs:{},ns:{}},lang=SRC,PR=null;
const chain=av=>{const c=[];for(const l of[locale,base,MASTER,SRC])if(av.includes(l)&&!c.includes(l))c.push(l);return c};
const get=u=>fetch(u,{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({}));
const ready=get(PFAD+"index.json").then(ix=>{
  IDX={langs:ix&&ix.langs||{},ns:ix&&ix.ns||{}};
  lang=chain(Object.keys(IDX.langs))[0]||SRC;
  try{PR=new Intl.PluralRules(lang)}catch(_){PR=null}
  try{document.documentElement.lang=lang}catch(_){}
  const ONLY=Array.isArray(C.nur)?C.nur:null;
  return Promise.all(Object.keys(IDX.ns).filter(ns=>!ONLY||ONLY.includes(ns)).map(ns=>{const K=chain(IDX.ns[ns]||[]);return Promise.all(K.map(l=>get(PFAD+ns+"/"+l+".json"))).then(L=>{D.set(ns,L.filter(d=>d&&typeof d==="object"));if(K[K.length-1]===SRC&&L[L.length-1])SRCD.set(ns,L[L.length-1])})}))});
const look=key=>{const i=key.indexOf(".");if(i<1)return undefined;const L=D.get(key.slice(0,i));if(!L)return undefined;const k=key.slice(i+1);
  for(const d of L)if(Object.prototype.hasOwnProperty.call(d,k))return d[k];return undefined};
const fill=(v,vars)=>{if(v&&typeof v==="object"){const n=vars&&+vars.n;const f=PR&&Number.isFinite(n)?PR.select(n):"other";v=v[f]!=null?v[f]:v.other}
  v=String(v==null?"":v);return vars?v.replace(/\{(\w+)\}/g,(m,x)=>vars[x]!=null?String(vars[x]):m):v};
let isReady=false;ready.then(()=>{isReady=true},()=>{isReady=true});
const t=(key,vars)=>{const v=look(key);if(v===undefined){if(isReady)missing.add(key);return key}return fill(v,vars)};
const tn=(key,alt,vars)=>{const v=look(key);return v===undefined?alt:fill(v,vars)};
const later=fn=>{try{fn()}catch(_){}if(!isReady)ready.then(()=>{try{fn()}catch(_){}},()=>{})};
const ATTR=["title","aria-label","placeholder","alt"],DOMS=new Map(),norm=s=>String(s).replace(/\s+/g," ").trim(),rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
let DEC="";
const dict=ns=>{let o=DOMS.get(ns);if(o)return o;o={ex:new Map(),pat:[]};const de=SRCD.get(ns)||{};
  for(const k of Object.keys(de)){const s0=de[k];if(typeof s0!=="string")continue;const v=look(ns+"."+k);if(typeof v!=="string"||(v===s0&&!/\{\w+\}/.test(s0)))continue;
    const src=norm(s0),names=[],re=rx(src).replace(/\\\{(\w+)\\\}/g,(m,n)=>{names.push(n);return n[0]==="n"?"(-?\\d+(?:[.,]\\d+)?)":"(.+?)"});
    if(names.length)o.pat.push({re:new RegExp("^"+re+"$","s"),to:v,names});else o.ex.set(src,v)}
  o.pat.sort((a,b)=>b.re.source.length-a.re.source.length);DOMS.set(ns,o);return o};
const num=v=>{if(!DEC)try{DEC=(1.5).toLocaleString(locale).replace(/\d/g,"")||"."}catch(_){DEC="."}return v.replace(/[.,](?=\d+$)/,DEC)};
const tr=(o,s,d)=>{if(!s||!/[A-Za-zÄÖÜäöüß]/.test(s))return null;const x=o.ex.get(s);if(x!=null)return x;
  for(const p of o.pat){const m=p.re.exec(s);if(m){let out=p.to;p.names.forEach((n,i)=>{let v=m[i+1];if(n[0]==="n")v=num(v);else if(d<3){const t=tr(o,v,d+1);if(t!=null)v=t}out=out.split("{"+n+"}").join(v)});return out}}
  if(d<3&&s.includes(" · ")){let hit=false;const P=s.split(" · ").map(x=>{const t=tr(o,x,d+1);if(t!=null){hit=true;return t}return x});if(hit)return P.join(" · ")}
  const m=d<3&&/^([^\p{L}\p{N}„(]*)(.*?)([^\p{L}\p{N}“).…!?]*)$/u.exec(s);if(m&&(m[1]||m[3])&&m[2]){const t=tr(o,m[2],d+1);if(t!=null)return m[1]+t+m[3]}
  return null};
const text=(ns,s)=>{if(lang===SRC||!isReady)return s;const n=norm(s),t=n.length>700?null:tr(dict(ns),n,0);return t==null?s:t};
const dom=(root,ns,skip)=>{if(!root||isReady&&lang===SRC)return;const run=()=>{if(lang===SRC)return;const o=dict(ns);if(!o.ex.size&&!o.pat.length)return;
  const SK="textarea,script,style,[data-noi18n]"+(skip?","+skip:""),no=el=>!!(el&&el.closest&&el.closest(SK));
  const T=n=>{const v=n.nodeValue;if(!v||!/[A-Za-zÄÖÜäöüß]/.test(v)||no(n.parentElement))return;const s=norm(v);if(s.length>700)return;const t=tr(o,s,0);if(t==null||t===s)return;n.nodeValue=(/^\s/.test(v)?" ":"")+t+(/\s$/.test(v)?" ":"")};
  const A=el=>{if(el.closest("[data-noi18n]"+(skip?","+skip:"")))return;for(const a of ATTR){const v=el.getAttribute(a);if(v&&/[A-Za-zÄÖÜäöüß]/.test(v)){const t=tr(o,norm(v),0);if(t!=null&&t!==v)el.setAttribute(a,t)}}};
  const W=r=>{if(r.nodeType===3){T(r);return}if(r.nodeType!==1||no(r))return;A(r);r.querySelectorAll("*").forEach(A);const w=r.ownerDocument.createTreeWalker(r,4);for(let n=w.nextNode();n;n=w.nextNode())T(n)};
  W(root);new MutationObserver(L=>{for(const m of L){if(m.type==="characterData")T(m.target);else if(m.type==="attributes")A(m.target);else m.addedNodes.forEach(W)}}).observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTR})};
  if(isReady)run();else ready.then(run,()=>{})};
window.I18N={t,tn,ready,later,missing,dom,text,has:k=>look(k)!==undefined,ns:id=>(k,vars)=>t(id+"."+k,vars),
  get lang(){return lang},get locale(){return locale},get langs(){return IDX.langs},get index(){return IDX}};
})();
