// MAIN – verbindet Daten, Simulation, Chat, Stimme, Darstellung und Admin.
import { CityEngine, FACTOR_LABELS } from "./city-engine.js";
import { SaveSystem, defaultState } from "./save-system.js";
import { parseComment, SpamGuard } from "./comment-parser.js";
import { QuestionEngine } from "./question-engine.js";
import { VoiceManager } from "./voice-manager.js";
import { VoiceModerator } from "./voice-moderator.js";
import { EulerConnector } from "./euler-connector.js";
import { Visual } from "./visual-engine.js";
import { createAdminPanel, CHANNEL } from "./admin.js";
import { cap, fmtInt, fill } from "./util.js";

const $ = id => document.getElementById(id);
const LS = { get: k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const SAVE_KEY = "stadtleben_save", TEST_KEY = "stadtleben_test", CFG_KEY = "stadtleben_settings";
const params = new URLSearchParams(location.search);
const bc = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
const FICON = { housing: "🏠", jobs: "💼", supply: "🛒", health: "🏥", education: "🎒", energy: "⚡", traffic: "🚗", green: "🌳", fun: "🎬", safety: "🚓" };
const BICON = { haus: "🏠", wohnblock: "🏢", supermarkt: "🛒", baeckerei: "🥨", restaurant: "🍽️", kita: "🧸", schule: "🏫", krankenhaus: "🏥", park: "🌳", spielplatz: "🛝", buero: "🏢", fabrik: "🏭", solarpark: "☀️", polizei: "🚓", feuerwehr: "🚒", kino: "🎬", bahnhof: "🚉", rathaus: "🏛️", bus: "🚌", strasse: "🛣️", auto: "🚗" };

function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); $("app").style.transform = `scale(${s}) translate(-50%, -50%)`; }
addEventListener("resize", fit); fit();

const DEFAULT_CFG = { volume: 1, rate: 1.0, pitch: 1.0, voiceName: "", voiceOn: true, auto: true, idleDelay: 2000, idleCooldown: 7000, cooldown: 8, schub: 100, fest: 1000, prio: {}, hint: true, hostName: "Stadtfunk" };
function loadCfg() { try { return { ...DEFAULT_CFG, ...JSON.parse(LS.get(CFG_KEY) || "{}") }; } catch (e) { return { ...DEFAULT_CFG }; } }
function saveCfg(c) { LS.set(CFG_KEY, JSON.stringify(c)); }

// ---------- separates Admin-Fenster ----------
if (params.get("admin")) {
  for (const id of ["scene", "hud", "setup", "hotcorner", "dbg"]) $(id) && $(id).remove();
  document.body.style.overflow = "auto"; $("app").style.cssText = "position:static;width:auto;height:auto;transform:none;background:#fffaf0";
  const el = $("admin"); el.hidden = false; el.classList.add("full");
  loadData().then(data => {
    const panel = createAdminPanel(el, (cmd, arg) => bc && bc.postMessage({ type: "cmd", cmd, arg }), { remote: true, defs: data.buildings, events: data.events });
    if (!bc) panel.update({ text: "Dieser Browser unterstützt kein separates Admin-Fenster. Nutze Taste A im Spiel." });
    bc && (bc.onmessage = e => { const m = e.data; if (m.type === "status") panel.update(m.status); if (m.type === "export") panel.download(m.name, m.text); });
    bc && bc.postMessage({ type: "cmd", cmd: "ping" });
  }).catch(e => { el.textContent = "Daten konnten nicht geladen werden: " + e.message; });
} else boot();

async function loadData() {
  const J = f => fetch("data/" + f + "?v=1").then(r => { if (!r.ok) throw new Error(f); return r.json(); });
  const [buildings, events, phrases, questions] = await Promise.all([J("buildings.json"), J("events.json"), J("german-phrases.json"), J("questions.json")]);
  return { buildings, events, phrases, questions };
}

async function boot() {
  let data;
  try { data = await loadData(); }
  catch (e) { $("saveInfo").textContent = "Spieldaten konnten nicht geladen werden (" + e.message + "). Öffne das Spiel über GitHub Pages oder einen lokalen Server, nicht als Datei."; $("saveInfo").style.color = "#c0392b"; return; }

  const cfg = loadCfg();
  // ---------- Startbildschirm ----------
  $("iUser").value = LS.get("slt_user") || LS.get("a27_user") || "";
  $("iKey").value = LS.get("slt_key") || LS.get("a27_key") || LS.get("pb_key");   // gleicher Schlüssel wie Petitbourg (gleiche Domain)
  $("iVoice").checked = cfg.voiceOn; $("iDbg").checked = LS.get("slt_dbg") === "1";
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) { const s = JSON.parse(raw); $("saveInfo").textContent = `Gespeicherte Stadt: ${s.cityName || "Neustadt"} · ${s.population} Einwohner · Tag ${s.clock && s.clock.day} · gespeichert ${new Date(s.savedAt).toLocaleString("de-DE")}`; }
    else $("saveInfo").textContent = "Noch keine Stadt gespeichert: Es wird eine neue Stadt gegründet.";
  } catch (e) {}

  const voice = new VoiceManager({ synth: window.speechSynthesis, Utterance: window.SpeechSynthesisUtterance });
  voice.setVolume(cfg.volume); voice.setRate(cfg.rate); voice.setPitch(cfg.pitch);
  const voicesReady = voice.init(cfg.voiceName).then(list => {
    $("iVoiceSel").innerHTML = list.length ? list.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join("") : "<option>keine deutsche Stimme</option>";
    if (voice.voice) $("iVoiceSel").value = voice.voice.name;
    $("voiceInfo").textContent = list.length ? `${list.length} deutsche Stimme(n) gefunden. Empfehlung: Microsoft Edge mit einer „Natural“-Stimme klingt am natürlichsten.` : voice.error;
    $("voiceInfo").classList.toggle("err", !list.length);
    return list;
  });
  window.speechSynthesis && (window.speechSynthesis.onvoiceschanged = () => voicesReady.then(() => { if (!voice.voices.length) voice.init(cfg.voiceName); }));
  $("iVoiceSel").onchange = () => { voice.setVoice($("iVoiceSel").value); cfg.voiceName = $("iVoiceSel").value; saveCfg(cfg); };
  $("bVoiceTest").onclick = () => { voice.enabled = true; voice.speak("Hallo! Ich bin die Stimme von Stadtleben Live. Wenn du mich hörst, kommt der Ton an."); };
  $("bStart").onclick = () => start(false);
  $("bTest").onclick = () => start(true);

  let city, vis, mod, qe, conn = null, test = false, save, started = false;
  const guard = new SpamGuard({ userCooldown: cfg.cooldown });
  const recent = []; // Zeitstempel relevanter Kommentare (Aktivitätsanzeige)

  function start(isTest) {
    if (started) return; started = true; test = isTest;
    LS.set("slt_user", $("iUser").value.trim()); LS.set("slt_key", $("iKey").value.trim()); LS.set("slt_dbg", $("iDbg").checked ? "1" : "0");
    cfg.voiceOn = $("iVoice").checked; saveCfg(cfg);
    save = new SaveSystem(localStorage, test ? TEST_KEY : SAVE_KEY);
    const isNew = !save.hasSave();
    const state = save.load();
    state.stats.sessions++;
    city = new CityEngine({ defs: data.buildings, events: data.events, state });
    city.events.likeCoins = 0.5;
    data.events.likes.schub.every = cfg.schub; data.events.likes.fest.every = cfg.fest;
    qe = new QuestionEngine({ city, topics: data.questions.topics, hostName: cfg.hostName });
    mod = new VoiceModerator({ voice, city, phrases: data.phrases, cfg: { auto: cfg.auto, idleDelay: cfg.idleDelay, idleCooldown: cfg.idleCooldown, prio: { ...cfg.prio } } });
    voice.setEnabled(cfg.voiceOn);
    voice.onStart = item => { $("subText").textContent = item.text; $("mod").classList.add("talking"); $("sub").classList.add("talking"); };
    voice.onEnd = item => { $("mod").classList.remove("talking"); $("sub").classList.remove("talking"); mod.onSpeechEnd(item); };
    vis = new Visual($("scene"), city);
    wireCity();
    $("setup").style.display = "none";
    $("modName").textContent = cfg.hostName;
    $("testBadge").hidden = !test;
    $("hint").hidden = !cfg.hint;
    vis.start();
    if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(() => {});
    if (!test) connect();
    else city.log("🧪", "Testmodus gestartet (eigener Spielstand)");
    mod.plain("info", fill(data.phrases.intro[isNew ? 0 : 1], { pop: state.population }), { force: true, priority: 2 });
    let lastT = performance.now();
    setInterval(() => { const n = performance.now(); city.tick((n - lastT) / 1000); lastT = n; mod.tick(); }, 100);
    setInterval(() => { city.state.stats.liveSeconds += 1; renderHud(); }, 1000);
    setInterval(() => persist(), 10000);
    addEventListener("beforeunload", persist);
    document.addEventListener("visibilitychange", () => { if (document.hidden) persist(); else if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(() => {}); });
    renderHud(true);
    setInterval(publishStatus, 1000);
  }
  function persist() { if (city) { save.save(city.state); } }

  // ---------- Euler ----------
  function connect() {
    if (conn) conn.close();
    conn = new EulerConnector({
      onStatus: (t, lvl) => { const b = $("connBadge"); b.hidden = lvl === "ok" || test; b.textContent = "Chat: " + t; },
      onDebug: t => { const d = $("dbg"); d.hidden = !$("iDbg").checked; d.textContent = t; },
      onComment: e => handleComment(e), onLike: e => handleLike(e), onFollow: e => handleFollow(e), onGift: e => handleGift(e),
    });
    conn.connect($("iUser").value, $("iKey").value);
  }

  // ---------- Chat-Verarbeitung ----------
  function feed(e, action, result, cls = "") {
    if (!city) return;
    city.logAction({ nick: e.nick, text: e.text || "", action, result, sim: e.source !== "live" });
    renderFeed();
  }
  function handleComment(e) {
    if (!city) return;
    const now = Date.now();
    city.state.stats.comments++;
    const p = parseComment(e.text);
    if (p.kind === "empty") return;
    city.contributor(e.user, e.nick, "comments");
    const relevant = !["chat"].includes(p.kind);
    if (relevant) { mod.interaction(); recent.push(now); }
    const g = guard.check(e.user, p, now);
    if (!g.ok) {
      if (g.reason === "cooldown" && ["build", "infra", "demolish", "trigger", "lights"].includes(p.kind)) feed(e, `⏳ kurz warten (${g.wait || ""} s)`, "Spam-Schutz");
      return;
    }
    const D = data.buildings;
    switch (p.kind) {
      case "build": case "infra": {
        const def = D[p.type];
        const res = city.buildings.request(p.type, e.user, e.nick, now);
        const icon = BICON[p.type] || "🏗️";
        const msgs = { started: `${icon} baut ${def.akk}`, upgrade: `${icon} stockt ein Wohnhaus auf`, queued: `${icon} ${cap(def.name)} auf der Bauliste`, merged: `${icon} Stimme für ${def.akk} (${res.count})`, noSpace: "🚧 kein Bauland mehr", unique: `ℹ️ ${cap(def.akk)} gibt es schon`, queueFull: "📋 Bauliste voll", invalid: "❔" };
        const resultTxt = res.status === "queued" ? `fehlen ${res.missing} Münzen` : ["started", "upgrade"].includes(res.status) || (p.kind === "infra" && res.status === "started") ? city.consequence(p.type) : res.status === "merged" ? "hat jetzt Vorrang" : "";
        feed(e, msgs[res.status] || "", resultTxt);
        if (["started", "upgrade", "queued"].includes(res.status)) { city.contributor(e.user, e.nick, "builds"); city.state.stats.actions++; }
        if (res.expanded) mod.plain("info", pick(data.phrases.district), { force: true, priority: 4 });
        if (p.kind === "infra" && res.status === "started") break;          // Ansage kommt über infraDone
        mod.buildResult(res, def, e.nick);
        if (res.building && !res.building.infra) vis.bubble(e.text, e.nick, res.building); else vis.bubble(e.text, e.nick);
        break;
      }
      case "demolish": {
        const def = D[p.type]; const res = city.buildings.demolish(p.type);
        if (res.status === "ok") { feed(e, `💥 reißt ${def.akk} ab`, "Platz frei, Rückerstattung 20 %"); mod.plain("info", fill(pick(data.phrases.demolish), { b_cap: cap(def.der) }), { force: true }); vis.onDemolish(res.building); city.log("💥", `${cap(def.der)} abgerissen (${e.nick})`); }
        else if (res.status === "last") { feed(e, "🛑 Abriss abgelehnt", "das letzte seiner Art"); mod.plain("info", pick(data.phrases.demolishNo), { cooldown: 20000 }); }
        else feed(e, "🤷 nichts zum Abreißen", "");
        break;
      }
      case "lights": {
        city.setLights(p.on);
        feed(e, p.on ? "💡 Straßenbeleuchtung an" : "🌑 Straßenbeleuchtung aus", p.on ? "sicherer, mehr Stromverbrauch" : "spart Strom");
        mod.plain("info", pick(p.on ? data.phrases.lightsOn : data.phrases.lightsOff), { cooldown: 15000 });
        city.log(p.on ? "💡" : "🌑", `Licht ${p.on ? "an" : "aus"} (${e.nick})`);
        break;
      }
      case "trigger": {
        const r = city.events.trigger(p.id, e.nick);
        const t = data.events.triggered[p.id];
        if (r.status === "ok") feed(e, `${t.icon} ${t.title}`, "Ereignis ausgelöst");
        else feed(e, `${t.icon} ${t.title}`, `geht erst wieder in ${r.wait} s`);
        break;
      }
      case "question": {
        city.state.stats.questions++;
        const a = qe.answer(e.text, e.nick);
        mod.answer(a.text, e.nick);
        feed(e, a.known ? "❓ Frage beantwortet" : "❓ Frage (unbekannt)", a.known ? "" : "ehrliche Antwort: weiß ich nicht");
        vis.bubble(e.text, e.nick);
        break;
      }
      case "negated": feed(e, "🗳️ Meinung notiert", `gegen ${D[p.type].akk.replace(/^(ein|eine|einen) /, "")}`); break;
      case "greeting": feed(e, "👋 Hallo!", ""); mod.greet(e.nick); break;
      case "unknown": feed(e, "💬 Kommentar", ""); mod.unknown(e.nick); break;
      case "chat": feed(e, "💬", ""); break;
    }
    renderHud();
  }
  function handleLike(e) {
    if (!city) return;
    const n = Math.max(1, Math.min(500, Number(e.count) || 1));
    city.events.addLikes(n, e.nick);
    vis.hearts(Math.min(4, Math.ceil(n / 10)));
  }
  function handleFollow(e) {
    if (!city) return;
    mod.interaction();
    const r = city.citizens.addFollower(e.nick || e.user, Date.now());
    city.state.stats.follows++;
    if (!r.added) return;
    vis.addCitizen(e.nick || e.user);
    feed({ ...e, text: "folgt jetzt" }, "🏡 neuer Einwohner", r.homeless ? "Wohnungen knapp!" : "zieht ein");
    city.log("🏡", `${e.nick || e.user} ist eingezogen`);
    mod.follow(e.nick || e.user, r.homeless);
  }
  function handleGift(e) {
    if (!city) return;
    city.state.stats.gifts++;
    city.state.money += 20;
    vis.fireworks(3); vis.coins(10);
    feed({ ...e, text: "Geschenk" }, "🎁 Danke!", "+20 Münzen, Feuerwerk");
    mod.plain("event", fill(pick(data.phrases.gift), { name: e.nick }), { cooldown: 8000 });
  }

  // ---------- Reaktionen auf die Simulation ----------
  let doneTimes = [], lastBoom = 0;
  function wireCity() {
    const P = data.phrases, D = data.buildings;
    city.on("buildStart", ({ building, admin }) => { vis.onBuildStart(building); renderHud(); });
    city.on("buildDone", ({ building }) => {
      const def = D[building.type];
      vis.onBuildDone(building);
      mod.buildDone(building, def);
      city.log(BICON[building.type] || "🏗️", `${def.name} eröffnet` + (building.by && building.by !== "Admin" ? ` · Idee: ${building.by}` : ""));
      banner(`${BICON[building.type] || ""} ${def.name} eröffnet!`, building.by && building.by !== "Admin" ? `Idee von ${building.by}` : "");
      const now = Date.now(); doneTimes = doneTimes.filter(t => now - t < 60000); doneTimes.push(now);
      if (doneTimes.length >= 3 && now - lastBoom > 180000) { lastBoom = now; mod.plain("info", pick(P.boom), { force: true, priority: 6 }); }
      persist(); renderHud(true);
    });
    city.on("infraDone", ({ building, order }) => {
      const t = building.type;
      if (t === "bus") { mod.plain("buildDone", fill(pick(P.bus), { n: building.n }), { force: true }); city.log("🚌", `Bus Nr. ${building.n} fährt · Idee: ${order.nick}`); banner("🚌 Neuer Bus!", `Idee von ${order.nick}`); }
      if (t === "auto") { mod.plain("info", pick(P.car), { cooldown: 20000 }); }
      if (t === "strasse") {
        if (building.district) { vis.onDistrict(); mod.plain("buildDone", pick(P.district), { force: true }); city.log("🛣️", `Neues Viertel erschlossen · Idee: ${order.nick}`); banner("🛣️ Neues Viertel!", `Idee von ${order.nick}`); }
        else { mod.plain("buildDone", pick(P.road), { force: true }); city.log("🛣️", `Neue Straße · Idee: ${order.nick}`); banner("🛣️ Neue Straße", "weniger Stau, weniger Grün"); }
      }
      if (order.by !== "admin") vis.bubble(order.nick ? order.type === "strasse" ? "Straße!" : D[t].name + "!" : "", order.nick);
      persist(); renderHud(true);
    });
    city.on("district", ({ auto }) => { vis.onDistrict(); if (auto) city.log("🛣️", "Neues Viertel automatisch erschlossen"); });
    city.on("problem", ({ def, priority }) => { mod.say("problem", pick(def.say), { force: true, priority }); banner(`${def.icon} ${def.title}`, "", "#ffb3ad"); });
    city.on("solved", ({ text }) => mod.plain("solved", text));
    city.on("event", ({ kind, id, def, priority }) => {
      mod.event(def, priority);
      const e = def.effect || {};
      if (e.weather === "fest") vis.fireworks(6);
      if (e.money > 0) vis.coins(Math.min(14, Math.round(e.money / 3)));
      if (kind === "likes" || kind === "triggered") banner(`${def.icon} ${def.title}`, kind === "likes" ? "dank eurer Likes" : "");
    });
    city.on("milestone", ({ reached }) => { mod.plain("milestone", fill(pick(P.milestone), { pop: reached }), { force: true }); vis.fireworks(4); banner(`🎉 ${reached} Einwohner!`, "Meilenstein"); });
    city.on("evening", () => mod.plain("info", pick(P.night), { cooldown: 60000, priority: 8 }));
    city.on("morning", () => mod.plain("info", pick(P.morning), { cooldown: 60000, priority: 8 }));
    city.on("money", ({ delta }) => { if (delta > 0 && Math.random() < 0.35) vis.coins(2); });
    city.on("history", () => renderEvents());
  }
  const pick = list => mod.picker.pick(list);

  // ---------- HUD ----------
  let bannerQ = [], bannerBusy = false;
  function banner(title, sub = "", color) {
    bannerQ.push({ title, sub, color }); if (bannerQ.length > 3) bannerQ.shift();
    if (!bannerBusy) nextBanner();
  }
  function nextBanner() {
    const b = bannerQ.shift(), el = $("banner");
    if (!b) { bannerBusy = false; el.hidden = true; return; }
    bannerBusy = true; el.hidden = false; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
    el.style.background = b.color || ""; el.innerHTML = esc(b.title) + (b.sub ? `<small class="who">${esc(b.sub)}</small>` : "");
    setTimeout(nextBanner, 3800);
  }
  let lastPop = -1, lastBld = -1;
  function renderHud(force) {
    if (!city) return;
    const s = city.state, m = city.metrics;
    const pop = s.population, bld = m.buildings;
    $("sPop").textContent = fmtInt(pop); $("sBld").textContent = bld;
    if (pop !== lastPop && lastPop >= 0) bump("sPop"); if (bld !== lastBld && lastBld >= 0) bump("sBld");
    lastPop = pop; lastBld = bld;
    const h = Math.round(s.happiness);
    $("sHappy").textContent = h + " %"; $("sHappyBar").style.width = h + "%";
    $("sHappyBar").style.background = h >= 70 ? "#59b36f" : h >= 45 ? "#f4b630" : "#ef6f6c";
    $("sMood").textContent = h >= 75 ? "😄" : h >= 55 ? "🙂" : h >= 40 ? "😐" : "😟";
    $("sMoney").textContent = fmtInt(Math.floor(s.money));
    $("sTime").textContent = city.timeText(); $("sDay").textContent = "Tag " + s.clock.day;
    $("sSun").textContent = city.isNight() ? "🌙" : "☀️";
    $("modState").textContent = mod.status();
    const L = s.likeEnergy; $("likeBar").style.width = Math.min(100, (L.schub / data.events.likes.schub.every) * 100) + "%";
    const now = Date.now(); while (recent.length && now - recent[0] > 60000) recent.shift();
    $("actText").textContent = `${recent.length} Aktionen/min · ${fmtInt(L.total)} Likes`;
    renderOrders(); renderFactors();
    if (force) { renderFeed(); renderEvents(); }
  }
  function bump(id) { const el = $(id); el.classList.remove("bumped"); void el.offsetWidth; el.classList.add("bumped"); }
  let feedSig = "";
  function renderFeed() {
    const list = city.state.actions.slice(0, 3), sig = list.map(a => a.at + a.nick).join("|");
    if (sig === feedSig) return; const old = feedSig; feedSig = sig;
    $("feed").innerHTML = list.map((a, i) => `<li class="${i === 0 && old && !old.startsWith(a.at + a.nick) ? "new" : ""} ${a.sim ? "sim" : ""}"><span class="top"><span class="who">${esc(a.nick)}</span><span class="txt">„${esc(a.text)}“</span></span><span class="act">${esc(a.action)}</span>${a.result ? `<span class="res">→ ${esc(a.result)}</span>` : ""}</li>`).join("") || `<li><span class="txt">Noch keine Kommentare. Schreib einfach los!</span></li>`;
  }
  function renderOrders() {
    const D = data.buildings, bs = city.buildings.underConstruction(), os = city.state.orders;
    const html = [
      ...bs.map(b => `<li><span>${BICON[b.type] || "🏗️"}</span><span class="name">${esc(D[b.type].name)}<br><small>${esc(b.by || "")}</small></span><div class="bar"><div style="width:${Math.round(b.progress * 100)}%"></div></div></li>`),
      ...os.slice(0, Math.max(0, 3 - bs.length)).map(o => `<li class="wait"><span>${BICON[o.type] || "📋"}</span><span class="name">${esc(D[o.type].name)}${o.votes > 1 ? " ×" + o.votes : ""}<br><small>${D[o.type].cost > city.state.money ? `wartet auf ${Math.ceil(D[o.type].cost - city.state.money)} 🪙` : !D[o.type].infra && !o.upgrade && !city.buildings.freeSlot(D[o.type].row) ? "wartet auf Bauland" : "startet gleich"}</small></span></li>`),
    ].join("");
    $("orders").innerHTML = html || `<li class="empty">Keine Baustelle. Was bauen wir?</li>`;
  }
  let evSig = "";
  function renderEvents() {
    const list = city.state.history.slice(0, 3), sig = list.map(h => h.at).join("|");
    if (sig === evSig) return; const isNew = evSig !== ""; evSig = sig;
    $("events").innerHTML = list.map((h, i) => `<li class="${i === 0 && isNew ? "new" : ""}"><i>${h.icon}</i><span>${esc(h.text)}<small>Tag ${h.day} · ${h.time}</small></span></li>`).join("") || `<li class="empty">Noch ist alles ruhig.</li>`;
  }
  function renderFactors() {
    const f = city.metrics.factors;
    $("factors").innerHTML = ["housing", "jobs", "supply", "health", "education", "energy", "traffic", "green"].map(k => {
      const v = Math.round(f[k] * 100), c = v >= 75 ? "#59b36f" : v >= 50 ? "#f4b630" : "#ef6f6c";
      return `<li title="${FACTOR_LABELS[k]}"><i>${FICON[k]}</i><div class="bar"><div style="width:${v}%;background:${c}"></div></div></li>`;
    }).join("");
  }

  // ---------- Test-Zuschauer ----------
  let bots = null;
  const BOT_NAMES = ["Lena", "Jonas", "Mia", "Leon", "Emma", "Paul", "Hannah", "Felix", "Sophie", "Lukas", "Marie", "Ben", "Lea", "Finn", "Anna", "Elias", "Laura", "Noah", "Clara", "Tim", "Nele", "Max", "Ida", "Ole", "Greta", "Theo", "Frieda", "Karl", "Mila", "Jan"];
  const BOT_SAY = {
    build: ["Baue einen Supermarkt", "Wir brauchen mehr Wohnungen!", "Mach einen Park", "Füge einen Bus hinzu", "Die Stadt braucht ein Krankenhaus", "Wir brauchen mehr Arbeitsplätze", "Schule bitte!", "Kino!!", "Bäckerei", "Hochhaus bauen", "Fabrik", "Solarpark für Strom", "Straße bauen", "Bahnhof?", "Können wir eine Kita bauen?", "Restaurant mit Pizza", "Polizei", "Spielplatz für die Kids"],
    question: ["Wie viele Einwohner haben wir?", "Warum ist hier so viel Verkehr?", "Was bringt ein Park?", "Was können wir noch bauen?", "Was kostet ein Krankenhaus?", "Wie viel Geld haben wir?", "Was fehlt der Stadt?", "Wer bist du?", "Wie spät ist es in der Stadt?", "Warum sind die Leute unzufrieden?", "Was passiert wenn wir eine Fabrik bauen?", "Was ist der Sinn des Lebens?"],
    chat: ["lol", "haha", "cool", "nice", "❤️", "geil", "wow"],
    greet: ["Hallo!", "Moin zusammen", "Hi", "Servus"],
    other: ["Licht an", "Party!", "Ich mag Züge", "keine Fabrik bitte", "asdf", "Wie geht's?"],
  };
  function runBots(opt) {
    clearInterval(bots); bots = null; if (!opt) return;
    const names = BOT_NAMES.slice(0, Math.max(1, Math.min(BOT_NAMES.length, opt.n)));
    const every = Math.max(150, 60000 / Math.max(5, opt.rate));
    bots = setInterval(() => {
      const nick = names[Math.floor(Math.random() * names.length)], user = "test_" + nick.toLowerCase(), r = Math.random();
      if (r < 0.15) return handleLike({ user, nick, count: 5 + Math.floor(Math.random() * 20), source: "test" });
      if (r < 0.18) return handleFollow({ user: user + Math.floor(Math.random() * 999), nick: nick + Math.floor(Math.random() * 99), source: "test" });
      const cat = r < 0.55 ? "build" : r < 0.72 ? "question" : r < 0.84 ? "chat" : r < 0.9 ? "greet" : "other";
      const list = BOT_SAY[cat];
      handleComment({ user, nick, text: list[Math.floor(Math.random() * list.length)], source: "test" });
    }, every);
  }

  // ---------- Admin ----------
  const adminEl = $("admin");
  let panel = null;
  function openAdmin() {
    if (!city) return;
    if (!panel) panel = createAdminPanel(adminEl, (c, a) => command(c, a), { defs: data.buildings, events: data.events });
    adminEl.hidden = !adminEl.hidden; publishStatus();
  }
  function status() {
    if (!city) return { text: "Spiel noch nicht gestartet." };
    const s = city.state, m = city.metrics;
    return {
      text: `${test ? "TESTMODUS (eigener Spielstand)" : "LIVE"} · Simulation ${city.running ? "läuft" : "PAUSIERT"} · Tempo ${city.speed}×\n` +
        `Chat: ${test ? "nicht verbunden (Test)" : conn && conn.connected ? "verbunden" : "nicht verbunden"} · Nachrichten ${conn ? conn.nMsg : 0}\n` +
        `Einwohner ${s.population}/${m.housing} · Jobs ${m.employed}/${m.jobs} · Zufriedenheit ${Math.round(s.happiness)} % (Ziel ${Math.round(m.target)})\n` +
        `Kasse ${Math.floor(s.money)} (+${(m.income - m.upkeep).toFixed(1)}/5 s) · Verkehr ${Math.round(m.trafficLoad * 100)} % · Strom ${Math.round(m.energyRatio * 100)} %\n` +
        `Stimme: ${voice.textOnly ? "TEXTMODUS – " + (voice.error || "") : voice.enabled ? (voice.voice ? voice.voice.name : "?") : "aus"} · Status ${mod.status()} · Warteschlange ${voice.size}\n` +
        `Auto-Moderation ${mod.cfg.auto ? "an" : "aus"} · ruhig seit ${(mod.quietFor() / 1000).toFixed(1)} s · Ansagen ${mod.stats.idle} · verworfen ${mod.stats.discarded} · gedrosselt ${mod.stats.dropped}\n` +
        `Gespeichert: ${s.savedAt ? new Date(s.savedAt).toLocaleTimeString("de-DE") : "–"}${save.lastError ? " · " + save.lastError : ""}`,
      voices: voice.voices.map(v => v.name), voice: voice.voice && voice.voice.name, voiceOn: voice.enabled,
      cfg: { ...cfg, cityName: s.cityName, prio: { ...mod.cfg.prio } },
    };
  }
  function publishStatus() { const st = status(); if (panel && !adminEl.hidden) panel.update(st); bc && bc.postMessage({ type: "status", status: st }); }
  function command(c, a) {
    if (!city) return;
    const now = Date.now();
    switch (c) {
      case "close": adminEl.hidden = true; break;
      case "ping": break;
      case "pause": city.running = false; break;
      case "resume": city.running = true; break;
      case "speed": city.speed = a || 1; break;
      case "saveNow": persist(); break;
      case "place": { const b = city.buildings.adminPlace(a, now); if (!b) alertMsg("Kein freies Grundstück für diesen Typ."); break; }
      case "event": { const [k, id] = String(a).split(":"); if (k === "problem") city.events.forceProblem(id); else if (k === "milestone") city.emit("milestone", { reached: city.state.population }); else city.events.forceRandom(id); break; }
      case "money": city.state.money += 200; vis.coins(12); break;
      case "clearOrders": city.buildings.cancelOrders(); break;
      case "simComment": handleComment({ user: "test_" + String(a.nick).toLowerCase(), nick: a.nick, text: a.text, source: "test" }); break;
      case "simLike": handleLike({ user: "test_like", nick: "Testzuschauer", count: 25, source: "test" }); break;
      case "simFollow": { const n = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)] + Math.floor(Math.random() * 100); handleFollow({ user: "test_" + n, nick: n, source: "test" }); break; }
      case "simGift": handleGift({ user: "test_gift", nick: "Testzuschauer", source: "test" }); break;
      case "bots": runBots(a); break;
      case "voiceToggle": cfg.voiceOn = !voice.enabled; voice.setEnabled(cfg.voiceOn); saveCfg(cfg); break;
      case "voiceTest": voice.speak("Test, Test. Hier spricht " + cfg.hostName + ". Wenn ihr mich im Stream hört, ist der Ton richtig eingestellt."); break;
      case "voiceSel": voice.setVoice(a); cfg.voiceName = a; saveCfg(cfg); break;
      case "volume": voice.setVolume(a); cfg.volume = a; saveCfg(cfg); break;
      case "rate": voice.setRate(a); cfg.rate = a; saveCfg(cfg); break;
      case "pitch": voice.setPitch(a); cfg.pitch = a; saveCfg(cfg); break;
      case "auto": mod.set({ auto: !!a }); cfg.auto = !!a; saveCfg(cfg); break;
      case "idleDelay": if (a >= 500) { mod.set({ idleDelay: a }); cfg.idleDelay = a; saveCfg(cfg); } break;
      case "idleCooldown": if (a >= 0) { mod.set({ idleCooldown: a }); cfg.idleCooldown = a; saveCfg(cfg); } break;
      case "say": mod.plain("info", a, { force: true, priority: 1 }); break;
      case "voiceStop": voice.stop(); break;
      case "voicePause": voice.paused ? voice.resume() : voice.pause(); break;
      case "prio": mod.set({ prio: { ...a } }); cfg.prio = { ...cfg.prio, ...a }; Object.assign(city.events.priorities, { ...(a.problem !== undefined ? Object.fromEntries(Object.keys(data.events.problems).map(k => [k, a.problem])) : {}) }); saveCfg(cfg); break;
      case "chatCfg": if (a.cooldown > 0) { guard.set({ userCooldown: a.cooldown }); cfg.cooldown = a.cooldown; } if (a.schub > 0) { data.events.likes.schub.every = cfg.schub = a.schub; } if (a.fest > 0) { data.events.likes.fest.every = cfg.fest = a.fest; } saveCfg(cfg); break;
      case "connect": if (!test) connect(); break;
      case "disconnect": conn && conn.close(); break;
      case "hideChat": toggleHide(); break;
      case "hint": cfg.hint = !cfg.hint; $("hint").hidden = !cfg.hint; saveCfg(cfg); break;
      case "cityName": if (a) { city.state.cityName = a.slice(0, 30); persist(); } break;
      case "export": { const text = save.exportJSON(city.state), name = `stadtleben_${new Date().toISOString().slice(0, 10)}.json`; if (panel) panel.download(name, text); bc && bc.postMessage({ type: "export", name, text }); break; }
      case "import": try { const st = save.importJSON(a); save.save(st); location.reload(); } catch (e) { alertMsg(e.message); } break;
      case "reset": save.clear(); save.save(defaultState()); location.reload(); break;
    }
    publishStatus();
  }
  function alertMsg(t) { if (panel && !adminEl.hidden) alert(t); else bc && bc.postMessage({ type: "status", status: { ...status(), text: "⚠️ " + t } }); }
  function toggleHide() { $("app").classList.toggle("hidechat"); vis && (vis.hideChat = $("app").classList.contains("hidechat")); }
  bc && (bc.onmessage = e => { if (e.data && e.data.type === "cmd") command(e.data.cmd, e.data.arg); });
  addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
    if (e.key === "a" || e.key === "A") openAdmin();
    if (e.key === "h" || e.key === "H") toggleHide();
    if (e.key === " " && city) { city.running = !city.running; e.preventDefault(); }
  });
  let taps = 0, tt = 0;
  $("hotcorner").addEventListener("click", () => { taps = Date.now() - tt < 700 ? taps + 1 : 1; tt = Date.now(); if (taps >= 3) { taps = 0; openAdmin(); } });
  // Für automatisierte Tests
  window.__stadtleben = { get city() { return city; }, get mod() { return mod; }, voice, handleComment, handleLike, handleFollow, handleGift, command, start };
}

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
