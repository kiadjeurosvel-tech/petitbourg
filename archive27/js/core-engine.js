// CORE ENGINE — état global, temps, interactions, phases, sauvegarde.
// Aucune dépendance au DOM : testable dans Node.
import { HumanLearning, computeUnderstanding, stageOf, dominantAxis, pairKey } from "./human-learning.js";
import { Museum } from "./museum-engine.js";
import { Narrative } from "./narrative-engine.js";
import { TOTAL_TIME, defaultState } from "./save-system.js";

// Filtre repris de Petitbourg LIVE (insultes, liens).
export const BAD = /(pute|putain|salope|connard|connasse|encul|nique|fdp|ntm|batard|pd\b|nazi|n[i1]gg|fuck|bitch|shit|merde|bite\b|chatte|sexe|porn|http|www\.|\.com)/i;

export const DEFAULT_CONFIG = {
  cooldownMs: 8000,                       // cooldown individuel entre deux commentaires pris en compte
  rateHistoire: TOTAL_TIME / (10 * 2100), // 24 h fictives réparties sur 10 lives de 35 min
  rateContinu: 7200 / 86400,              // mode continu : 2 h fictives par jour réel
  episodeCost: TOTAL_TIME / 10,           // mode épisode : temps retiré à chaque archivage
  energySteps: [400, 1200, 2500, 5000],   // seuils d'énergie (multipliés selon l'activité)
  idleSec: 32,                            // relance de 27 si personne n'a rien transmis
  autoPhases: true,
  relationWindowMs: 120000,
};

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return [h, m, s].map(x => String(x).padStart(2, "0")).join(":");
}

const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? o[k] : ""));

export class Game {
  constructor({ data, save, config = {}, now = () => Date.now(), rand = Math.random }) {
    this.data = data;
    this.saveSys = save;
    this.cfg = { ...DEFAULT_CONFIG, ...config };
    this.now = now;
    this.rand = rand;
    this.learn = new HumanLearning(data.concepts, data.dialogues);
    this.museum = new Museum(data.objects);
    this.narr = new Narrative(data.narrative);
    this.dlg = data.dialogues;
    this.st = save.load();
    this.listeners = {};
    this.resetSession();
    this.applyContinuous();
    this.dirty = false;
    this.saveTimer = 0;
  }

  // ---------- événements ----------
  on(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); return this; }
  emit(type, p) { (this.listeners[type] || []).forEach(f => { try { f(p); } catch (e) { console.error(e); } }); (this.listeners["*"] || []).forEach(f => f(type, p)); }

  resetSession() {
    this.ses = {
      running: false, paused: false,
      users: new Map(), distinct: new Set(), epUsers: new Set(),
      votes: new Map(), lastConcept: null, lastSay: this.now(), idleIdx: 0,
      stats: { comments: 0, recognized: 0, likes: 0, follows: 0, gifts: 0 },
    };
  }

  // ---------- accès ----------
  get state() { return this.st; }
  get stage() { return stageOf(this.st.understanding); }
  get currentObject() { return this.museum.objectForEpisode(this.st.episode); }
  get currentRoom() { const o = this.currentObject; return o ? this.museum.room(o.room) : null; }
  get branch() { return dominantAxis(this.st.axes, null); }
  phaseLabel() { const p = this.narr.phase(this.st.phase); return p ? p.label : this.st.phase === "fin" ? "EXTINCTION" : "VEILLE"; }
  distinctCount() { return Math.max(1, this.ses.epUsers.size); }
  energyScale() { return Math.max(0.4, Math.min(3, this.ses.distinct.size / 10)); }

  pick(list) { return list[Math.floor(this.rand() * list.length) % list.length]; }
  byStage(arr) { return arr[Math.min(this.stage, arr.length - 1)]; }

  say(text, opt = {}) {
    this.ses.lastSay = this.now();
    this.emit("transmission", { text, prio: opt.prio || 1, kind: opt.kind || "info" });
  }

  // ---------- temps ----------
  applyContinuous() {
    const now = this.now();
    if (this.st.timeMode === "continu" && !this.st.ending) {
      const dt = Math.max(0, (now - (this.st.lastRealTs || now)) / 1000);
      this.st.timeLeft = Math.max(0, this.st.timeLeft - dt * this.cfg.rateContinu);
    }
    this.st.lastRealTs = now;
  }

  setTimeMode(m) {
    if (!["histoire", "continu", "episode"].includes(m)) return;
    this.applyContinuous();
    this.st.timeMode = m; this.dirty = true; this.emit("state");
  }

  tick(dt) {
    this.saveTimer += dt;
    if (this.saveTimer > 10) { this.saveTimer = 0; if (this.dirty) this.save(); }
    if (this.st.ending) return;
    if (this.st.timeMode === "continu") this.applyContinuous();
    if (!this.ses.running || this.ses.paused) { this.st.lastRealTs = this.now(); return; }
    if (this.st.timeMode === "histoire") this.st.timeLeft = Math.max(0, this.st.timeLeft - dt * this.cfg.rateHistoire);
    this.st.lastRealTs = this.now();
    this.dirty = true;
    if (this.st.timeLeft <= 0) { this.triggerEnding(); return; }

    this.st.phaseElapsed += dt;
    if (this.cfg.autoPhases && this.shouldAdvance()) this.advancePhase();

    const active = ["exploration", "apprentissage", "decision"].includes(this.st.phase);
    if (active && (this.now() - this.ses.lastSay) / 1000 > this.cfg.idleSec) {
      const qs = this.byStage(this.dlg.idleQuestions);
      const q = this.st.phase === "decision" ? this.narr.dilemma(this.st.episode).prompt : qs[this.ses.idleIdx++ % qs.length];
      this.say(q, { kind: "question" });
    }
  }

  shouldAdvance() {
    const p = this.narr.phase(this.st.phase);
    if (!p) return false;
    const el = this.st.phaseElapsed;
    if (this.st.phase === "apprentissage") {
      const rec = this.museum.ensure(this.st, this.currentObject.id);
      if (rec.progress >= 100 && el >= 360) return true;        // analyse terminée tôt
      if (el < p.duration) return false;
      return rec.progress >= 60 || el >= p.duration + 300;        // peu d'archivistes : on prolonge jusqu'à 5 min
    }
    return el >= p.duration;
  }

  // ---------- session ----------
  startSession() {
    if (this.st.ending) { this.emit("ending", this.endingPayload()); return; }
    if (!this.currentObject) { this.triggerEnding(); return; }
    this.applyContinuous();
    this.resetSession();
    this.ses.running = true;
    this.enterPhase("reactivation");
  }
  pause() { this.ses.paused = true; this.emit("state"); }
  resume() { this.ses.paused = false; this.st.lastRealTs = this.now(); this.emit("state"); }

  advancePhase() {
    const next = this.narr.nextPhaseId(this.st.phase);
    if (next) this.enterPhase(next); else this.endEpisode();
  }

  enterPhase(id) {
    const st = this.st, o = this.currentObject;
    if (!o) return;
    st.phase = id; st.phaseElapsed = 0; this.dirty = true;
    const rec = this.museum.ensure(st, o.id);
    const room = this.museum.room(o.room);
    this.emit("phase", { id, label: this.phaseLabel() });
    switch (id) {
      case "reactivation": {
        const n = Object.keys(st.concepts).length;
        this.say(fill(this.pick(this.byStage(this.dlg.reactivation)), { n }), { prio: 3 });
        this.say(`Épisode ${st.episode}. Temps restant avant extinction : ${fmtTime(st.timeLeft)}.`, { prio: 2 });
        break;
      }
      case "exploration":
        st.energy = 0; st.energyLevel = 0;
        rec.discovered = true;
        this.ses.epUsers = new Set();
        this.emit("object", { object: o, room });
        this.say(fill(this.dlg.exploration[0], { salle: room.name }) + " " + room.ambiance, { prio: 2 });
        this.say(o.intro, { prio: 3 });
        this.say(o.question, { prio: 3, kind: "question" });
        break;
      case "apprentissage":
        this.say(this.pick(this.byStage(this.dlg.apprentissage)), { prio: 2, kind: "question" });
        break;
      case "anomalie": {
        const a = this.narr.chooseAnomaly(st);
        if (!st.anomalies.includes(a.id)) st.anomalies.push(a.id);
        this.emit("anomaly", a);
        a.lines.forEach(l => this.say(l, { prio: 3, kind: "anomaly" }));
        break;
      }
      case "decision":
        this.ses.votes = new Map();
        this.say(fill(this.dlg.decisionOpen, { prompt: this.narr.dilemma(st.episode).prompt }), { prio: 3, kind: "question" });
        break;
      case "archivage": this.resolveAndArchive(); break;
      case "transmission": {
        this.say(this.narr.revelation(st.episode), { prio: 3, kind: "revelation" });
        const nxt = this.museum.objectForEpisode(st.episode + 1);
        if (nxt) this.say(fill(this.dlg.nextHint, { salle: this.museum.room(nxt.room).name, objet: nxt.name }), { prio: 2 });
        break;
      }
    }
    this.save();
  }

  resolveAndArchive() {
    const st = this.st, o = this.currentObject;
    // 1. décision collective
    const dec = this.narr.resolveDecision(st, this.ses.votes);
    if (!dec.voters) this.say(this.dlg.decisionNoInput, { prio: 2 });
    st.decisions.push({ ep: st.episode, axis: dec.axis, text: dec.text, voters: dec.voters });
    st.flags["ep" + st.episode] = dec.axis;
    st.axes[dec.axis] += 3;
    this.say(fill(this.dlg.decisionMade, { n: dec.voters, choix: dec.text }), { prio: 3, kind: "decision" });
    this.emit("decision", dec);
    // 2. archivage de l'objet
    const rec = this.museum.ensure(st, o.id);
    const axis = dominantAxis(rec.tally, dec.axis);
    const reading = this.museum.archive(st, o.id, axis);
    this.say(fill(this.dlg.archive, { objet: o.name, lecture: reading }), { prio: 3, kind: "archive" });
    const names = {}; this.ses.users.forEach((u, id) => (names[id] = u.nick || id));
    const top = this.museum.topContributors(st, o.id, 3, names);
    if (top.length) this.say("Principaux archivistes de cet objet : " + top.join(", ") + ".", { prio: 1, kind: "contributors" });
    if (st.timeMode === "episode") st.timeLeft = Math.max(0, st.timeLeft - this.cfg.episodeCost);
    st.branch = dominantAxis(st.axes, null);
    this.recompute();
    this.emit("archived", { object: o, reading, axis });
  }

  endEpisode() {
    const st = this.st;
    this.ses.running = false;
    st.phase = "veille"; st.phaseElapsed = 0;
    st.episode += 1;
    this.save();
    if (st.episode > this.museum.count || st.timeLeft <= 0) { this.triggerEnding(); return; }
    this.say(fill(this.dlg.sessionEnd, { temps: fmtTime(st.timeLeft) }), { prio: 2 });
    this.emit("phase", { id: "veille", label: "VEILLE" });
  }

  triggerEnding() {
    const st = this.st;
    if (!st.ending) {
      this.recompute();
      const key = this.narr.endingKey(st);
      st.ending = { key, ts: new Date().toISOString(), concepts: Object.keys(st.concepts).length, archivists: Object.keys(st.archivists).length };
      st.timeLeft = 0;
    }
    st.phase = "fin";
    this.ses.running = false;
    this.save();
    this.say(this.dlg.ending, { prio: 3, kind: "anomaly" });
    const p = this.endingPayload();
    p.lines.forEach(l => this.say(l, { prio: 3, kind: "ending" }));
    this.emit("ending", p);
  }
  endingPayload() { const e = this.narr.ending(this.st.ending.key); return { key: this.st.ending.key, title: e.title, lines: e.lines }; }

  recompute() {
    const before = this.stage;
    this.st.understanding = computeUnderstanding(this.st);
    if (this.stage !== before) this.emit("stage", { stage: this.stage, name: this.dlg.stages[this.stage] });
  }

  // ---------- interactions ----------
  userOf(id, nick) {
    let u = this.ses.users.get(id);
    if (!u) { u = { nick: nick || id, lastTs: 0, lastText: "", n: 0 }; this.ses.users.set(id, u); }
    if (nick) u.nick = nick;
    return u;
  }

  handleComment({ user, nick, text, source = "live" }) {
    const id = String(user || "?").toLowerCase();
    const fb = { user: id, nick: nick || user, text: String(text || "").slice(0, 120), source, kind: "unknown", concepts: [] };
    this.ses.stats.comments++;
    if (BAD.test(fb.text)) { fb.kind = "filtered"; fb.text = ""; this.emit("comment", fb); return fb; }
    const active = this.ses.running && !this.ses.paused && !["veille", "fin"].includes(this.st.phase);
    if (!active) { fb.kind = "idle"; this.emit("comment", fb); return fb; }

    const u = this.userOf(id, fb.nick);
    const now = this.now();
    const norm = fb.text.trim().toLowerCase();
    if (now - u.lastTs < this.cfg.cooldownMs || (norm && norm === u.lastText)) { fb.kind = "cooldown"; this.emit("comment", fb); return fb; }
    u.lastTs = now; u.lastText = norm; u.n++;
    this.ses.distinct.add(id); this.ses.epUsers.add(id);

    const st = this.st, o = this.currentObject;
    const ids = this.learn.classify(fb.text);
    const studying = ["exploration", "apprentissage", "anomalie", "decision"].includes(st.phase);

    if (!ids.length) {
      fb.kind = "unknown";
      if (studying) this.applyFragments(this.museum.contribute(st, o.id, id, null, false, this.distinctCount()));
      this.emit("comment", fb);
      return fb;
    }

    this.ses.stats.recognized++;
    const prevCount = (st.objects[o.id] && st.objects[o.id].contributors[id]) || 0;
    const w = 1 / (1 + 0.35 * prevCount);
    ids.forEach((cid, i) => {
      const c = this.learn.concept(cid);
      const isNew = !st.concepts[cid];
      if (isNew) {
        st.concepts[cid] = { count: 1, firstBy: fb.nick, ep: st.episode, ts: now };
        this.say(fill(this.pick(this.byStage(this.dlg.conceptNew)), { concept: c.label, def: c.def }), { prio: 2, kind: "concept" });
        if (cid === "peur" && !st.emotionRule) { st.emotionRule = true; this.say(this.dlg.emotionDecision, { prio: 2, kind: "concept" }); }
      } else st.concepts[cid].count++;
      st.axes[c.axis] += w * 0.5;
      fb.concepts.push({ id: cid, label: c.label, axis: c.axis, isNew });
      // relation avec le concept précédent (autre archiviste, ou même commentaire)
      const lc = this.ses.lastConcept;
      if (lc && lc.id !== cid && now - lc.ts < this.cfg.relationWindowMs && (lc.user !== id || i > 0)) this.relate(lc.id, cid);
      this.ses.lastConcept = { id: cid, user: id, ts: now };
    });
    fb.kind = fb.concepts.some(c => c.isNew) ? "concept-new" : "concept";

    const axis = this.learn.concept(ids[0]).axis;
    if (studying) this.applyFragments(this.museum.contribute(st, o.id, id, axis, true, this.distinctCount()));
    if (st.phase === "decision") {
      const v = this.ses.votes.get(id) || {};
      ids.forEach(cid => { const a = this.learn.concept(cid).axis; v[a] = (v[a] || 0) + 1; });
      this.ses.votes.set(id, v);
    }
    this.recompute();
    this.dirty = true;
    this.emit("comment", fb);
    return fb;
  }

  relate(a, b) {
    const st = this.st, k = pairKey(a, b);
    if (!st.relations[k]) {
      st.relations[k] = { strength: 1, text: this.learn.relationText(a, b), ep: st.episode };
      // les relations écrites à la main passent en priorité ; les relations génériques peuvent être écartées si le flux est chargé
      this.say(st.relations[k].text, { prio: this.learn.special[k] ? 2 : 1, kind: "relation" });
      this.emit("relation", { key: k, ...st.relations[k] });
    } else st.relations[k].strength++;
  }

  applyFragments(res) {
    const o = this.currentObject;
    this.emit("progress", { progress: res.progress });
    res.newFragments.forEach(i => this.say(fill(this.dlg.fragment, { pct: [30, 65, 100][i], texte: o.fragments[i] }), { prio: 3, kind: "fragment" }));
  }

  handleLike({ user, nick, count = 1, source = "live" }) {
    this.ses.stats.likes += count;
    this.emit("like", { user, nick, count, source });
    if (!this.ses.running || this.ses.paused || this.st.ending) return;
    const st = this.st;
    st.energy += Math.min(50, Math.max(1, count));
    const steps = this.cfg.energySteps.map(s => s * this.energyScale());
    while (st.energyLevel < steps.length && st.energy >= steps[st.energyLevel]) {
      st.energyLevel++;
      const lvl = st.energyLevel;
      this.say(fill(this.dlg.energy[lvl - 1], { n: lvl, souvenir: this.memoryEcho() }), { prio: 1, kind: "energy" });
      this.emit("energy", { level: lvl });
    }
    this.dirty = true;
  }
  energyProgress() {
    const steps = this.cfg.energySteps.map(s => s * this.energyScale());
    const lv = this.st.energyLevel;
    if (lv >= steps.length) return 1;
    const lo = lv ? steps[lv - 1] : 0;
    return Math.max(0, Math.min(1, (this.st.energy - lo) / (steps[lv] - lo)));
  }
  memoryEcho() {
    const rel = Object.values(this.st.relations);
    if (rel.length) return this.pick(rel).text;
    const cs = Object.keys(this.st.concepts);
    if (cs.length) { const c = this.learn.concept(this.pick(cs)); return c.label + ". " + c.def; }
    return "aucune donnée. Ma mémoire est encore vide.";
  }

  handleFollow({ user, nick, source = "live" }) {
    const id = String(user || "?").toLowerCase();
    this.ses.stats.follows++;
    const isNew = !this.st.archivists[id];
    if (isNew) this.st.archivists[id] = { nick: nick || user, since: new Date().toISOString(), ep: this.st.episode };
    this.dirty = true;
    this.emit("archivist", { user: id, nick: nick || user, isNew, source });
    if (isNew && this.ses.running) this.say(fill(this.pick(this.dlg.archiviste), { nom: nick || user }), { prio: 1, kind: "archivist" });
  }

  handleGift({ user, nick, source = "live" }) {
    this.ses.stats.gifts++;
    this.emit("gift", { user, nick: nick || user, source }); // purement esthétique
  }

  // ---------- administration ----------
  setPhase(id) { if (this.narr.phase(id) && this.currentObject && !this.st.ending) { this.ses.running = true; this.enterPhase(id); } }
  jumpToEpisode(n) {
    n = Math.max(1, Math.min(this.museum.count, n | 0));
    this.st.episode = n; this.st.phase = "veille"; this.ses.running = false; this.save();
    this.emit("object", { object: this.currentObject, room: this.currentRoom });
    this.emit("phase", { id: "veille", label: "VEILLE" });
  }
  forceFragment() {
    const i = this.museum.forceFragment(this.st, this.currentObject.id);
    if (i != null) this.say(fill(this.dlg.fragment, { pct: [30, 65, 100][i], texte: this.currentObject.fragments[i] }), { prio: 3, kind: "fragment" });
    this.emit("progress", { progress: this.museum.ensure(this.st, this.currentObject.id).progress });
  }
  forceAnomaly() { const a = this.narr.chooseAnomaly(this.st); this.emit("anomaly", a); a.lines.forEach(l => this.say(l, { prio: 3, kind: "anomaly" })); }
  newGame() {
    this.saveSys.clear();
    const cycle = (this.st.cycle || 1) + 1;
    this.st = defaultState(); this.st.cycle = cycle;
    this.resetSession(); this.save();
    this.emit("reset"); this.emit("object", { object: this.currentObject, room: this.currentRoom }); this.emit("state");
  }
  loadState(st) { this.st = st; this.resetSession(); this.save(); this.emit("reset"); this.emit("object", { object: this.currentObject, room: this.currentRoom }); this.emit("state"); }
  save() { this.dirty = false; this.saveSys.save(this.st); this.emit("saved", this.st.savedAt); }
}
