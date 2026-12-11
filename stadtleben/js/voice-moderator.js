// VOICE MODERATOR – die Persönlichkeit: entscheidet, WAS und WANN gesprochen wird.
// Inaktivität: nach exakt idleDelay ms ohne relevante Interaktion (und ohne laufende Sprache) wird eine Moderation geplant.
// Eine neue Interaktion verwirft die geplante Moderation. Antworten auf Fragen blockieren die Auto-Moderation.
import { Picker, fill, cap } from "./util.js";
import { NEED_TO_TYPE } from "./question-engine.js";

export const PRIO = { answer: 1, problem: 2, milestone: 3, buildDone: 3, event: 4, follow: 3, solved: 4, buildStart: 5, likes: 5, info: 5, greet: 6, unknown: 7, idle: 9 };
const TTL = { answer: 40000, problem: 30000, buildStart: 12000, greet: 15000, unknown: 12000, idle: 6000, follow: 25000, likes: 15000 };

export class VoiceModerator {
  constructor({ voice, city, phrases, now = () => Date.now(), rand = Math.random, cfg = {} }) {
    this.voice = voice; this.city = city; this.P = phrases; this.now = now; this.rand = rand;
    this.cfg = {
      auto: true,              // automatische Moderation bei Inaktivität
      idleDelay: 2000,         // exakt 2 s ohne Interaktion
      idleCooldown: 7000,      // Sprach-Cooldown zwischen zwei Inaktivitäts-Moderationen (ab Ende der letzten)
      maxQueue: 4,
      kindCooldown: { buildStart: 9000, buildDone: 4000, greet: 25000, unknown: 18000, likes: 20000, solved: 20000, event: 6000, info: 4000 },
      prio: { ...PRIO },
      ...cfg,
    };
    this.picker = new Picker(rand, 16);
    this.lastInteraction = now(); this.lastIdleEnd = -1e12; this.lastKind = {}; this.planned = null;
    this.followBuf = []; this.followTimer = null; this.idleCats = [];
    this.stats = { idle: 0, answers: 0, dropped: 0, discarded: 0 };
  }

  set(cfg) { if (cfg.prio) { Object.assign(this.cfg.prio, cfg.prio); delete cfg.prio; } Object.assign(this.cfg, cfg); }

  // ---------- Status ----------
  get answering() { return this.voice.has(i => i.kind === "answer"); }
  status() {
    if (!this.voice.enabled) return "stumm";
    if (this.voice.current) return this.voice.current.kind === "answer" ? "antwortet" : this.voice.current.kind === "idle" ? "moderiert" : "spricht";
    if (this.voice.size) return "bereitet vor";
    return "hört zu";
  }
  quietFor() { return this.now() - Math.max(this.lastInteraction, this.voice.lastEnd || 0); }

  // ---------- Interaktion: verwirft geplante Moderation ----------
  interaction() {
    this.lastInteraction = this.now();
    const n = this.voice.remove(i => i.kind === "idle");
    if (n) this.stats.discarded += n;
    this.planned = null;
  }

  // ---------- zentrale Ausgabe ----------
  say(kind, text, opts = {}) {
    if (!text) return null;
    const now = this.now(), cd = opts.cooldown ?? this.cfg.kindCooldown[kind] ?? 0;
    if (!opts.force && cd && now - (this.lastKind[kind] || -1e12) < cd) { this.stats.dropped++; return null; }
    const prio = opts.priority ?? this.cfg.prio[kind] ?? 5;
    // Warteschlange begrenzen: unwichtigstes Element fliegt raus, sonst der neue Satz
    if (this.voice.size >= this.cfg.maxQueue) {
      const worst = this.voice.queue[this.voice.queue.length - 1];
      const vip = ["answer", "follow", "problem", "milestone"].includes(kind);
      if (worst && (worst.priority > prio || (vip && worst.priority >= prio && worst.kind !== "answer"))) { this.voice.remove(i => i === worst); this.stats.dropped++; }
      else if (!vip || this.voice.size >= this.cfg.maxQueue + 2) { this.stats.dropped++; return null; }   // wichtige Ansagen dürfen die Grenze kurz überschreiten
    }
    // nie denselben Satz zweimal direkt hintereinander
    if (this.voice.current && this.voice.current.text === text) return null;
    if (this.voice.queue.some(q => q.text === text)) return null;
    this.lastKind[kind] = now;
    this.picker.remember(text);
    return this.voice.enqueue(text, { priority: prio, kind, ttl: opts.ttl ?? TTL[kind], meta: opts.meta });
  }
  line(list, vars) { return fill(this.picker.pick(list), vars); }

  // ---------- Tick: Inaktivitätslogik ----------
  tick() {
    if (!this.cfg.auto || !this.voice.enabled) return;
    if (this.voice.current || this.voice.size || this.answering) return;   // laufende Sprache nie unterbrechen
    const now = this.now();
    if (this.quietFor() < this.cfg.idleDelay) return;
    if (now - this.lastIdleEnd < this.cfg.idleCooldown) return;
    const text = this.idleLine();
    if (!text) return;
    const it = this.voice.enqueue(text, { priority: this.cfg.prio.idle, kind: "idle", ttl: TTL.idle });
    this.planned = it; this.stats.idle++;
    this.picker.remember(text);
  }
  onSpeechEnd(item) { if (item.kind === "idle") this.lastIdleEnd = this.now(); if (item === this.planned) this.planned = null; }

  idleLine() {
    const s = this.city.state, m = this.city.metrics, I = this.P.idle;
    const top = this.city.topContributor();
    const need = m.lowest.find(k => m.factors[k] < 0.75 && I.need[k]);
    const cats = [];
    if (need) cats.push("need", "need");
    cats.push("general", "general", "status");
    if (top && top.builds >= 2) cats.push("praise");
    cats.push("quiz", "fact");
    // Kategorie nicht zweimal in Folge
    const last = this.idleCats[this.idleCats.length - 1];
    let pool = cats.filter(c => c !== last); if (!pool.length) pool = cats;
    const cat = pool[Math.floor(this.rand() * pool.length)];
    this.idleCats.push(cat); if (this.idleCats.length > 5) this.idleCats.shift();
    const h = Math.round(s.happiness);
    const vars = { pop: s.population, buildings: m.buildings, happy: h, money: Math.floor(s.money), employed: m.employed, unemployed: m.unemployed, time: this.city.timeText().replace(":", " Uhr "), mood: h >= 70 ? this.P.moods.good : h >= 45 ? this.P.moods.ok : this.P.moods.bad, top: top ? top.nick : "", n: top ? top.builds : 0 };
    let list = cat === "need" ? I.need[need] : I[cat];
    if (cat === "status" && m.unemployed === 0) list = list.filter(t => !t.includes("{unemployed}"));
    const fresh = list.filter(t => !this.picker.recent.includes(fill(t, vars)) && !this.picker.recent.includes(t));
    const tpl = (fresh.length ? fresh : list)[Math.floor(this.rand() * (fresh.length ? fresh : list).length)];
    const text = fill(tpl, vars).replace(/(\d+) Uhr 00/, "$1 Uhr");
    if (this.voice.lastText === text) return null;
    return text;
  }

  // ---------- Reaktionen auf Spielereignisse ----------
  answer(text, name) { this.interaction(); this.stats.answers++; return this.say("answer", text, { force: true, meta: { name } }); }
  buildResult(res, def, name) {
    const v = { name, akk: def.akk, akk_cap: cap(def.akk.replace(/^einen /, "ein ")), b: def.name, b_cap: cap(def.der), missing: res.missing, count: res.count };
    switch (res.status) {
      case "started": return this.say("buildStart", this.line(this.P.buildStart, v));
      case "upgrade": return this.say("buildStart", this.line(this.P.upgrade, v), { force: true });
      case "queued": return this.say("info", this.line(this.P.queued, v), { force: true });
      case "merged": return res.count >= 2 && res.count <= 4 ? this.say("info", this.line(this.P.grouped, v), { force: true }) : null;
      case "noSpace": return this.say("info", this.line(this.P.noSpace, v), { force: true });
      case "unique": return this.say("info", this.line(this.P.uniqueExists, v), { force: true });
      case "queueFull": return this.say("info", this.line(this.P.queueFull, v), { force: true });
    }
    return null;
  }
  buildDone(b, def) {
    const list = (this.P.buildDone[b.type] || this.P.buildDone._);
    return this.say("buildDone", this.line(list, { name: b.by, b_cap: cap(def.der), jobs: def.jobs || 0 }), { force: b.type !== "haus" });
  }
  problem(def) { return this.say("problem", this.line(def.say, {}), { force: true }); }
  event(def, prio) { return this.say("event", this.line(def.say, {}), { priority: prio }); }
  plain(kind, text, opts) { return this.say(kind, text, opts); }

  // Follower kurz sammeln, damit 5 Abos nicht 5 Ansagen ergeben
  follow(name, homeless) {
    this.followBuf.push({ name, homeless });
    if (this.followTimer) return;
    this.followTimer = setTimeout(() => {
      const buf = this.followBuf; this.followBuf = []; this.followTimer = null;
      let text = buf.length === 1 ? this.line(this.P.follow, { name: buf[0].name }) : this.line(this.P.followMany, { names: buf.slice(0, 4).map(b => b.name).join(", ").replace(/, ([^,]*)$/, " und $1") + (buf.length > 4 ? ` und ${buf.length - 4} weitere` : "") });
      if (buf.some(b => b.homeless)) text += this.P.noHome[0];
      this.say("follow", text, { force: true });
    }, 2500);
  }
  greet(name) { return this.say("greet", this.line(this.P.greet, { name })); }
  unknown(name) { return this.say("unknown", this.line(this.P.unknown, { name })); }
  needHint(need) { const t = NEED_TO_TYPE[need]; return t; }
}
