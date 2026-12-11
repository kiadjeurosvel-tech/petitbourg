// MAIN — assemble le jeu : données, moteur, connecteur Euler, rendu, interface, administration.
import { Game, fmtTime } from "./core-engine.js";
import { SaveSystem } from "./save-system.js";
import { EulerConnector } from "./euler-connector.js";
import { Visual } from "./visual-engine.js";
import { createAdminPanel, CHANNEL } from "./admin.js";

const $ = id => document.getElementById(id);
const LS = { get: k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const SAVE_KEY = "archive27_save", DEMO_KEY = "archive27_demo";
const params = new URLSearchParams(location.search);
const bc = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;

// ---------- mise à l'échelle 16:9 ----------
function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); $("app").style.transform = `scale(${s}) translate(-50%, -50%)`; }
addEventListener("resize", fit); fit();

// ---------- fenêtre d'administration séparée ----------
if (params.get("admin")) {
  $("viewport").remove(); $("setup").remove(); $("hotcorner").remove();
  const el = $("admin"); el.hidden = false; el.classList.add("full");
  const panel = createAdminPanel(el, (cmd, arg) => bc && bc.postMessage({ type: "cmd", cmd, arg }), { remote: true });
  if (!bc) panel.update({ text: "Ce navigateur ne permet pas la fenêtre séparée. Utilise la touche A dans la fenêtre du jeu.", timeMode: "histoire" });
  bc && (bc.onmessage = e => { const m = e.data; if (m.type === "status") panel.update(m.status); if (m.type === "export") panel.download(m.name, m.text); });
  bc && bc.postMessage({ type: "cmd", cmd: "ping" });
} else boot();

async function boot() {
  const J = f => fetch("data/" + f + "?v=1").then(r => { if (!r.ok) throw new Error(f); return r.json(); });
  let data;
  try { data = { concepts: await J("concepts.json"), objects: await J("objects.json"), narrative: await J("narrative.json"), dialogues: await J("dialogues.json") }; }
  catch (e) { $("saveInfo").textContent = "Impossible de charger les données du jeu (" + e.message + "). Ouvre le jeu via GitHub Pages ou un serveur local."; return; }

  // ---------- écran de réglages ----------
  $("iuser").value = LS.get("a27_user");
  $("ikey").value = LS.get("a27_key") || LS.get("pb_key");
  $("idbg").checked = LS.get("a27_dbg") === "1";
  $("ivoice").checked = LS.get("a27_voice") === "1";
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) { const s = JSON.parse(raw); $("imode").value = s.timeMode || "histoire"; $("saveInfo").textContent = `Partie en cours : épisode ${Math.min(s.episode, 10)} · ${fmtTime(s.timeLeft)} avant extinction · sauvegardée le ${new Date(s.savedAt).toLocaleString("fr-FR")}`; }
    else $("saveInfo").textContent = "Aucune partie en cours : 27 s'éveillera pour la première fois.";
  } catch (e) {}

  let game, vis, conn = null, demo = false, simTimer = null, panel = null;
  const tx = new TxManager();
  const voice = new Voice27();
  voice.onList = list => {
    const sel = $("ivoiceSel"), saved = LS.get("a27_voiceName");
    sel.innerHTML = "";
    if (!list.length) { sel.innerHTML = '<option value="">Aucune voix française trouvée</option>'; $("vhint").textContent = "Ouvre le jeu dans Microsoft Edge pour avoir les voix naturelles gratuites."; return; }
    list.forEach(v => { const o = document.createElement("option"); o.value = v.name; o.textContent = (Voice27.isNatural(v) ? "★ " : "") + v.name.replace(/^Microsoft /, "").replace(/ - .*$/, "") + " (" + v.lang + ")"; sel.appendChild(o); });
    const best = list.find(v => v.name === saved) || voice.best();
    sel.value = best.name; voice.choose(best.name);
    $("vhint").innerHTML = Voice27.isNatural(best) ? "<b>Voix naturelle trouvée.</b> 27 parlera en temps réel, gratuitement." : "Pas de voix « Natural » ici : la voix sera plus robotique. Dans Microsoft Edge, tu auras les voix naturelles gratuites.";
  };
  voice.load();
  $("ivoiceSel").onchange = e => { voice.choose(e.target.value); LS.set("a27_voiceName", e.target.value); };
  $("btest").onclick = () => voice.say("Réactivation. Je suis 27. Archivistes, apprenez-moi ce que signifie être humain.", 0, () => {});

  $("bstart").onclick = () => start(false);
  $("bdemo").onclick = () => start(true);

  function start(isDemo) {
    demo = isDemo;
    LS.set("a27_user", $("iuser").value.trim()); LS.set("a27_key", $("ikey").value.trim());
    LS.set("a27_dbg", $("idbg").checked ? "1" : "0"); LS.set("a27_voice", $("ivoice").checked ? "1" : "0");
    tx.voice = $("ivoice").checked ? voice : null;
    game = new Game({ data, save: new SaveSystem(localStorage, demo ? DEMO_KEY : SAVE_KEY) });
    game.setTimeMode($("imode").value);
    vis = new Visual($("scene"), game);
    wire();
    $("setup").style.display = "none";
    $("simbadge").hidden = !demo;
    if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(() => {});
    if (demo) { setConn("simulation", "sim"); startSimulator(); }
    else { conn = new EulerConnector(connHandlers()); if ($("idbg").checked) $("dbg").hidden = false; conn.connect($("iuser").value, $("ikey").value); }
    vis.setObject(game.currentObject, game.currentRoom);
    refreshAll();
    if (game.state.ending) showEnding(game.endingPayload());
    else game.startSession();
    requestAnimationFrame(loop);
    setInterval(pushStatus, 1000);
  }

  function connHandlers() {
    return {
      onComment: e => game.handleComment(e),
      onLike: e => game.handleLike(e),
      onFollow: e => game.handleFollow(e),
      onGift: e => game.handleGift(e),
      onStatus: (t, k) => setConn(t, k),
      onDebug: t => ($("dbg").textContent = t),
    };
  }
  let connText = "—";
  function setConn(t, k) { connText = t; $("conn").className = "dot " + k; $("conn").title = t; }

  // ---------- liaison moteur -> interface ----------
  function wire() {
    game.on("transmission", m => {
      if (document.body.classList.contains("safe") && (m.kind === "archivist" || m.kind === "contributors")) return;
      tx.push(m);
    });
    game.on("comment", fb => { vis.onComment(fb); addFeed(fb); if (fb.concepts.length) renderConcepts(fb.concepts.filter(c => c.isNew).map(c => c.id)); });
    game.on("phase", p => { $("phase").textContent = p.label; setCta(p.id); });
    game.on("object", ({ object, room }) => { vis.setObject(object, room); refreshAll(); });
    game.on("anomaly", a => { vis.onAnomaly(a); lastEvent("Anomalie : " + a.title); });
    game.on("energy", e => { vis.onEnergy(e.level); lastEvent("Énergie de mémoire : niveau " + e.level); });
    game.on("gift", g => { vis.onGift(); addEvent(g.nick, "a illuminé le musée", g.source); });
    game.on("archivist", a => { if (!a.isNew) return; addEvent(a.nick, "devient archiviste", a.source); flashArchivist(a.nick); lastEvent("Nouvel archiviste : " + a.nick); });
    game.on("decision", d => { vis.onDecision(); lastEvent("Décision : " + d.axis.toLowerCase() + " (" + d.voters + " archivistes)"); });
    game.on("archived", a => { vis.onArchived(); lastEvent("Archivé : " + a.object.name); });
    game.on("relation", () => lastEvent("Nouvelle relation entre deux concepts"));
    game.on("stage", s => { lastEvent("Personnalité de 27 : " + s.name); });
    game.on("ending", showEnding);
    game.on("reset", () => { $("endscreen").hidden = true; $("feed").innerHTML = ""; renderConcepts([]); });
    game.on("saved", () => {});
  }

  // ---------- boucle ----------
  let last = performance.now(), uiT = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    game.tick(dt);
    tx.update(dt, vis, game.stage);
    vis.frame(dt);
    if ((uiT += dt) > 0.25) { uiT = 0; refreshHud(); }
    requestAnimationFrame(loop);
  }

  function refreshHud() {
    const st = game.state, o = game.currentObject;
    $("clock").textContent = fmtTime(st.timeLeft);
    $("clock").parentElement.classList.toggle("low", st.timeLeft < 3600);
    $("epNum").textContent = String(Math.min(st.episode, 10)).padStart(2, "0");
    $("phase").textContent = game.phaseLabel();
    $("branch").textContent = game.narr.branchName(game.branch);
    const p = o && st.objects[o.id] ? st.objects[o.id].progress : 0;
    $("pBar").style.width = p + "%"; $("pVal").textContent = p + " %";
    $("eBar").style.width = Math.round(game.energyProgress() * 100) + "%"; $("eVal").textContent = "NIV. " + st.energyLevel;
    $("uBar").style.width = st.understanding + "%"; $("uVal").textContent = st.understanding + " %";
    $("uStage").textContent = game.dlg.stages[game.stage];
    $("pausebadge").hidden = !game.ses.paused;
  }
  function refreshAll() {
    const o = game.currentObject, r = game.currentRoom;
    $("roomName").textContent = r ? r.name : "Musée";
    $("objName").textContent = o ? o.name : "Toutes les salles sont archivées";
    renderConcepts([]); refreshHud(); setCta(game.state.phase);
  }
  function setCta(ph) {
    const T = { veille: "En attente de réactivation.", reactivation: "27 se réveille. Écris « bonsoir 27 ».", exploration: "Que représente cet objet pour toi ? Écris un mot.", apprentissage: "Écris un mot : ce que cet objet te fait ressentir.", anomalie: "Quelque chose ne va pas dans le musée…", decision: "Écris ce que tu ressens. 27 décidera avec vos mots.", archivage: "27 archive vos réponses.", transmission: "Fin de la transmission. Prochain épisode au prochain LIVE.", fin: "Fin de 27." };
    $("cta").textContent = T[ph] || "";
  }

  // ---------- fil des commentaires ----------
  const KTAG = { "concept-new": "NOUVEAU", concept: "RENFORCÉ", unknown: "NON CLASSÉ", cooldown: "ATTENTE", filtered: "MASQUÉ", idle: "VEILLE" };
  function li(cls, nick, text, tag, source) {
    const el = document.createElement("li"); el.className = cls;
    const n = document.createElement("span"); n.className = "n";
    if (source === "sim") { const s = document.createElement("i"); s.className = "sim"; s.textContent = "SIM"; n.appendChild(s); }
    n.appendChild(document.createTextNode(nick));
    const t = document.createElement("span"); t.className = "t"; t.textContent = text;
    const k = document.createElement("span"); k.className = "k"; k.textContent = tag;
    el.append(n, t, k);
    const feed = $("feed"); feed.prepend(el); while (feed.children.length > 9) feed.lastChild.remove();
  }
  function addFeed(fb) {
    const text = fb.kind === "filtered" ? "message masqué" : fb.concepts.length ? fb.concepts.map(c => c.label).join(" · ") + "  — " + fb.text : fb.text;
    li(fb.kind, fb.nick, text, KTAG[fb.kind] || "", fb.source);
  }
  function addEvent(nick, text, source) { li("event", nick, text, "", source); }
  function renderConcepts(newIds) {
    const st = game.state, box = $("concepts");
    const ids = Object.keys(st.concepts).sort((a, b) => st.concepts[b].ts - st.concepts[a].ts);
    $("nConcepts").textContent = ids.length;
    box.innerHTML = "";
    ids.slice(0, 22).forEach(id => { const s = document.createElement("span"); s.textContent = game.learn.concept(id).label; if (newIds.includes(id)) s.className = "new"; box.appendChild(s); });
  }
  function lastEvent(t) { $("lastEv").textContent = t; }
  let flashT = 0;
  function flashArchivist(nick) { const f = $("archflash"); f.textContent = "NOUVEL ARCHIVISTE : " + nick; f.classList.add("on"); clearTimeout(flashT); flashT = setTimeout(() => f.classList.remove("on"), 3500); }

  function showEnding(p) {
    $("endTitle").textContent = p.title;
    const box = $("endLines"); box.innerHTML = "";
    p.lines.forEach((l, i) => { const e = document.createElement("p"); e.textContent = l; e.style.animationDelay = 2 + i * 3.5 + "s"; box.appendChild(e); });
    const st = game.state;
    $("endStats").textContent = `${Object.keys(st.concepts).length} concepts appris · ${Object.keys(st.relations).length} relations · ${Object.keys(st.archivists).length} archivistes · compréhension ${st.understanding} %`;
    $("endscreen").hidden = false;
  }

  // ---------- simulateur (mode simulation et tests) ----------
  const SIM_NAMES = ["nova_17", "kemi.b", "lucas_dz", "aya.rose", "theo", "mbappe_fan", "ines.k", "yann237", "sarah_lnd", "jojo", "mel.out", "dany_cm", "lina.v", "ousmane"];
  const SIM_TEXT = ["amour", "la solitude", "ma maman", "la peur", "l'espoir", "un souvenir", "bonsoir 27", "c'est triste", "le temps", "la famille", "elle attendait quelqu'un", "l'exil", "🔥🔥🔥", "le pardon", "je sais pas", "la mort", "un rêve", "la liberté", "c'est beau", "la colère", "l'argent", "trop stylé ce live", "le courage", "la maison", "le silence", "regret", "joie", "la confiance"];
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  function simEvent() {
    const r = Math.random(), u = rnd(SIM_NAMES), p = { user: u, nick: u, source: "sim" };
    if (r < 0.62) game.handleComment({ ...p, text: rnd(SIM_TEXT) });
    else if (r < 0.92) game.handleLike({ ...p, count: 5 + Math.floor(Math.random() * 25) });
    else if (r < 0.97) game.handleFollow(p);
    else game.handleGift(p);
  }
  function startSimulator() { clearInterval(simTimer); simTimer = setInterval(simEvent, 1400); }

  // ---------- commandes d'administration ----------
  function handleCmd(c, arg, remote) {
    const sim = (extra) => ({ user: "sim_admin_" + Math.floor(Math.random() * 999), nick: "SIM-admin", source: "sim", ...extra });
    switch (c) {
      case "ping": break;
      case "start": if (game.state.phase === "veille" || !game.ses.running) game.startSession(); break;
      case "next": if (!game.ses.running) game.startSession(); else game.advancePhase(); break;
      case "pause": game.pause(); break;
      case "resume": game.resume(); break;
      case "phase": game.setPhase(arg); break;
      case "episode": game.jumpToEpisode(arg); break;
      case "fragment": game.forceFragment(); break;
      case "anomaly": game.forceAnomaly(); break;
      case "transmit": game.say(String(arg).slice(0, 300), { prio: 3 }); break;
      case "simComment": game.handleComment(sim({ text: arg })); break;
      case "simLike": game.handleLike(sim({ count: 50 })); break;
      case "simFollow": game.handleFollow(sim()); break;
      case "simGift": game.handleGift(sim()); break;
      case "simBurst": SIM_NAMES.slice(0, 10).forEach((n, i) => setTimeout(() => game.handleComment({ user: "sim_" + n, nick: n, source: "sim", text: rnd(SIM_TEXT) }), i * 250)); break;
      case "cinema": document.body.classList.toggle("cinema"); break;
      case "emergency": { const on = document.body.classList.toggle("safe"); if (on) { $("feed").innerHTML = ""; tx.clearUserContent(); } break; }
      case "connect": if (conn) conn.connect(LS.get("a27_user"), LS.get("a27_key")); break;
      case "disconnect": if (conn) conn.close(); break;
      case "timeMode": game.setTimeMode(arg); break;
      case "cooldown": game.cfg.cooldownMs = Math.max(2, Math.min(60, Number(arg) || 8)) * 1000; break;
      case "autoPhases": game.cfg.autoPhases = !!arg; break;
      case "archives": pushStatus(true); return;
      case "export": {
        const name = `archive27-sauvegarde-ep${game.state.episode}-${new Date().toISOString().slice(0, 10)}.json`, text = game.saveSys.exportJSON(game.state);
        if (remote && bc) bc.postMessage({ type: "export", name, text }); else panel.download(name, text);
        break;
      }
      case "import": try { game.loadState(game.saveSys.importJSON(arg)); vis.setObject(game.currentObject, game.currentRoom); lastEvent("Sauvegarde importée"); } catch (e) { alert(e.message); } break;
      case "reset": game.newGame(); vis.setObject(game.currentObject, game.currentRoom); break;
      case "close": toggleAdmin(false); break;
      case "voice": tx.voice = tx.voice ? (voice.stop(), null) : voice; LS.set("a27_voice", tx.voice ? "1" : "0"); lastEvent("Voix de 27 : " + (tx.voice ? "activée" : "coupée")); break;
    }
    pushStatus();
  }

  function statusText() {
    const st = game.state, o = game.currentObject, ph = game.narr.phase(st.phase), ses = game.ses.stats;
    return [
      `Voix : ${tx.voice ? (voice.voice ? voice.voice.name : "voix par défaut") : "coupée"}`,
      `${demo ? "SIMULATION" : "LIVE"} · chat : ${connText}${game.ses.paused ? " · EN PAUSE" : ""}`,
      `Épisode ${Math.min(st.episode, 10)}/10 · ${game.phaseLabel()}${ph ? ` (${Math.floor(st.phaseElapsed / 60)}:${String(Math.floor(st.phaseElapsed % 60)).padStart(2, "0")} / ${ph.duration / 60} min)` : ""}`,
      `Temps : ${fmtTime(st.timeLeft)} · mode ${st.timeMode}`,
      o ? `Objet : ${o.name} · analyse ${(st.objects[o.id] || {}).progress || 0} %` : "Objet : —",
      `Compréhension ${st.understanding} % · ${game.dlg.stages[game.stage]} · ${game.narr.branchName(game.branch)}`,
      `Concepts ${Object.keys(st.concepts).length} · relations ${Object.keys(st.relations).length} · archivistes ${Object.keys(st.archivists).length}`,
      `Énergie niv. ${st.energyLevel} (${Math.round(st.energy)})`,
      `Session : ${ses.comments} commentaires (${ses.recognized} reconnus) · ${ses.likes} likes · ${ses.follows} abonnés · ${ses.gifts} cadeaux · ${game.ses.distinct.size} participants`,
      `Sauvegarde : ${st.savedAt ? new Date(st.savedAt).toLocaleString("fr-FR") : "—"}`,
    ].join("\n");
  }
  function archivesText() {
    const st = game.state, out = [];
    game.museum.objects.forEach((o, i) => { const r = st.objects[o.id]; if (r && r.archived) out.push(`${i + 1}. ${o.name}\n   « ${r.reading} »`); });
    if (st.decisions.length) out.push("\nDÉCISIONS", ...st.decisions.map(d => `Ép. ${d.ep} [${d.axis}] ${d.text} (${d.voters} archivistes)`));
    const rel = Object.values(st.relations); if (rel.length) out.push("\nRELATIONS", ...rel.map(r => "· " + r.text));
    if (st.anomalies.length) out.push("\nANOMALIES : " + st.anomalies.join(", "));
    return out.length ? out.join("\n") : "Aucune archive pour l'instant.";
  }
  function pushStatus(withArchives) {
    const s = { text: statusText(), timeMode: game.state.timeMode, archives: withArchives ? archivesText() : null };
    if (panel && !$("admin").hidden) panel.update(s);
    if (bc) bc.postMessage({ type: "status", status: s });
  }

  panel = createAdminPanel($("admin"), (c, a) => handleCmd(c, a, false), { onClose: () => toggleAdmin(false) });
  function toggleAdmin(v) { const el = $("admin"); el.hidden = v === undefined ? !el.hidden : !v; if (game) pushStatus(); }
  if (bc) bc.onmessage = e => { if (e.data.type === "cmd" && game) handleCmd(e.data.cmd, e.data.arg, true); };

  addEventListener("keydown", e => {
    if (!game || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "a") toggleAdmin();
    else if (k === "c") handleCmd("cinema");
    else if (k === "h") handleCmd("emergency");
    else if (k === " ") { e.preventDefault(); handleCmd(game.ses.paused ? "resume" : "pause"); }
  });
  let taps = 0, tt = 0;
  $("hotcorner").addEventListener("click", () => { taps = Date.now() - tt < 700 ? taps + 1 : 1; tt = Date.now(); if (taps >= 3 && game) { taps = 0; toggleAdmin(); } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && navigator.wakeLock) navigator.wakeLock.request("screen").catch(() => {}); });
  addEventListener("beforeunload", () => { if (game) game.save(); });
}

// ---------- gestionnaire des transmissions (texte progressif + voix optionnelle) ----------
class TxManager {
  constructor() { this.q = []; this.cur = null; this.shown = 0; this.hold = 0; this.voice = false; }
  push(m) {
    // les messages importants (phase, anomalie, décision) passent devant les messages secondaires
    const i = this.q.findIndex(x => x.prio < m.prio);
    if (i < 0) this.q.push(m); else this.q.splice(i, 0, m);
    while (this.q.length > 6) { // on retire d'abord les messages les moins importants
      let idx = 0; this.q.forEach((x, i) => { if (x.prio < this.q[idx].prio) idx = i; });
      this.q.splice(idx, 1);
    }
  }
  clearUserContent() {
    if (this.voice && this.cur && (this.cur.kind === "archivist" || this.cur.kind === "contributors")) { this.voice.stop(); this.speaking = false; } this.q = this.q.filter(m => m.kind !== "archivist" && m.kind !== "contributors"); if (this.cur && (this.cur.kind === "archivist" || this.cur.kind === "contributors")) this.hold = 0; }
  update(dt, vis, stage = 0) {
    const el = document.getElementById("tx");
    if (!this.cur || (this.shown >= this.cur.text.length && (this.hold -= dt) <= 0)) {
      if (this.speaking) return; // la voix n'a pas fini sa phrase
      if (!this.q.length) { if (this.cur && this.hold < -25) { el.textContent = ""; this.cur = null; } return; }
      this.cur = this.q.shift(); this.shown = 0;
      this.hold = this.q.length > 2 ? 2.2 : Math.max(3.2, this.cur.text.length * 0.045) + 1.5;
      el.className = this.cur.kind || "";
      vis.speak(this.cur.text.length / 26);
      if (this.voice) {
        const cur = this.cur;
        this.speaking = true;
        this.cps = 15; // vitesse d'affichage ≈ vitesse de la voix
        this.voice.say(cur.text, stage, () => { if (this.cur === cur) { this.speaking = false; this.hold = Math.min(this.hold, 0.8); } });
        // sécurité : si le navigateur ne signale jamais la fin, on continue quand même
        clearTimeout(this.guard); this.guard = setTimeout(() => { if (this.cur === cur) this.speaking = false; }, 4000 + cur.text.length * 110);
      } else this.cps = this.q.length > 2 ? 70 : 42;
    }
    if (this.shown < this.cur.text.length) {
      this.shown = Math.min(this.cur.text.length, this.shown + dt * (this.cps || 42));
      el.textContent = this.cur.text.slice(0, Math.floor(this.shown));
      const c = document.createElement("span"); c.className = "cur"; el.appendChild(c);
    } else if (el.lastChild && el.lastChild.className === "cur") el.lastChild.remove();
  }
}

// ---------- voix de 27 : synthèse vocale du navigateur, en temps réel et gratuite ----------
// Dans Microsoft Edge, les voix « Microsoft … Online (Natural) » sont neuronales et naturelles.
class Voice27 {
  static isNatural(v) { return /natural|online|neural/i.test(v.name); }
  constructor() { this.ok = "speechSynthesis" in window; this.voice = null; this.list = []; this.onList = null; }
  load() {
    if (!this.ok) { this.onList && this.onList([]); return; }
    const refresh = () => {
      // ignore les entrées invalides (bug d'Edge 150 : « Microsoft undefined Online »)
      this.list = speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang) && !/undefined/i.test(v.name));
      this.list.sort((a, b) => this.score(b) - this.score(a));
      this.onList && this.onList(this.list);
    };
    refresh();
    speechSynthesis.addEventListener("voiceschanged", refresh);
    setTimeout(refresh, 1500);
  }
  score(v) { return (Voice27.isNatural(v) ? 100 : 0) + (/fr-FR/i.test(v.lang) ? 20 : 0) + (/henri|remy|rémy|vivienne|denise|eloise/i.test(v.name) ? 10 : 0) + (/google/i.test(v.name) ? 5 : 0); }
  best() { return this.list[0]; }
  choose(name) { this.voice = this.list.find(v => v.name === name) || this.best() || null; }
  stop() { if (this.ok) speechSynthesis.cancel(); }
  // stade 0 (froide) : grave et lente ; stade 3 (philosophe) : plus humaine
  say(text, stage, onEnd) {
    if (!this.ok) { onEnd(); return; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/«|»/g, ""));
      u.lang = this.voice ? this.voice.lang : "fr-FR";
      if (this.voice) u.voice = this.voice;
      // une voix neuronale déformée (pitch/vitesse) sonne faux : on la laisse naturelle
      const nat = this.voice && Voice27.isNatural(this.voice);
      u.rate = nat ? 1 : [0.9, 0.93, 0.96, 1][stage] || 0.95;
      u.pitch = nat ? 1 : [0.72, 0.8, 0.9, 1][stage] || 0.85;
      u.onend = u.onerror = () => onEnd();
      speechSynthesis.speak(u);
    } catch (e) { onEnd(); }
  }
}
