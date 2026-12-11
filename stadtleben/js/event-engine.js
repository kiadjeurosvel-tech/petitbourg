// EVENT ENGINE – Probleme aus der Simulation, Zufallsereignisse, Like-Schwellen, ausgelöste Ereignisse.

const PROBLEM_TEST = {
  stau: m => m.trafficLoad > 1.0,
  strom: m => m.energyRatio < 1,
  wohnungsnot: (m, s) => m.freeHousing <= 0 && s.happiness >= 45,
  arbeit: m => m.workers >= 8 && m.unemployment > 0.3,
  versorgung: m => m.pop >= 15 && m.factors.supply < 0.6,
  gesundheit: m => m.pop >= 30 && m.factors.health < 0.6,
  bildung: m => m.kids >= 6 && m.factors.education < 0.6,
  natur: m => m.pop >= 20 && m.factors.green < 0.35,
  pleite: (m, s) => s.money < 30 && s.orders.length > 0,
};
const SOLVED = { stau: "Der Stau hat sich aufgelöst.", strom: "Die Stromversorgung ist wieder stabil.", wohnungsnot: "Es gibt wieder freie Wohnungen.", arbeit: "Die Arbeitslosigkeit ist gesunken.", versorgung: "Die Versorgung ist wieder gut.", gesundheit: "Die medizinische Versorgung reicht wieder.", bildung: "Alle Kinder haben einen Platz.", natur: "Die Stadt ist wieder grüner.", pleite: "Die Stadtkasse hat sich erholt." };

export class EventEngine {
  constructor(city) { this.city = city; this.problems = new Set(); this.announced = new Map(); this.pending = new Map(); this.randomAcc = 0; this.priorities = {}; this.randomEvery = 75; }
  get s() { return this.city.state; }
  get defs() { return this.city.eventDefs; }

  effects() {
    const now = this.city.now(); const fx = { speed: 1, happy: 0, traffic: 0, blackout: false, weather: null };
    const act = this.s.events.active;
    for (let i = act.length - 1; i >= 0; i--) {
      const a = act[i];
      if (a.until <= now) { act.splice(i, 1); continue; }
      const e = a.effect || {};
      if (e.speed) fx.speed = Math.max(fx.speed, e.speed);
      if (e.happy) fx.happy += e.happy;
      if (e.traffic) fx.traffic += e.traffic;
      if (e.blackout) fx.blackout = true;
      if (e.weather) fx.weather = e.weather;
    }
    return fx;
  }

  priority(id, fallback) { return this.priorities[id] ?? fallback; }

  // Zeitgesteuerter Effekt + Einmaleffekte (Geld, Einwohner)
  start(kind, id, def, extra = {}) {
    const now = this.city.now(), e = def.effect || {};
    if (e.money) this.s.money += e.money;
    if (e.pop) { const free = this.city.metrics.freeHousing; const n = Math.min(e.pop, Math.max(0, free)); this.s.population += n; }
    if (e.duration) this.s.events.active.push({ id, kind, until: now + e.duration * 1000, effect: e, title: def.title });
    this.s.events.last[id] = now;
    this.city.log(def.icon, def.title);
    this.city.emit("event", { kind, id, def, priority: this.priority(id, def.priority || (kind === "triggered" ? 3 : 5)), ...extra });
  }

  check() {
    const m = this.city.metrics, s = this.s, now = this.city.now();
    // 1) Probleme: Beginn mit Hysterese (muss 3 s bestehen), Lösung wird ebenfalls gemeldet
    for (const id in PROBLEM_TEST) {
      const def = this.defs.problems[id]; if (!def) continue;
      const on = PROBLEM_TEST[id](m, s);
      if (on && !this.problems.has(id)) {
        const since = this.pending.get(id) || now; this.pending.set(id, since);
        if (now - since >= 3000) {
          this.problems.add(id); this.pending.delete(id);
          const last = s.events.last[id] || 0;
          if (now - last >= def.cooldown * 1000) {
            s.events.last[id] = now; this.announced.set(id, now);
            this.city.log(def.icon, def.title);
            this.city.emit("problem", { id, def, priority: this.priority(id, def.priority) });
          }
        }
      } else if (!on) {
        this.pending.delete(id);
        if (this.problems.has(id)) {
          this.problems.delete(id);
          const t0 = this.announced.get(id); this.announced.delete(id);
          if (t0 && now - t0 >= 15000) { this.city.log("✅", SOLVED[id]); this.city.emit("solved", { id, text: SOLVED[id] }); }
        }
      }
    }
    // 2) Zufallsereignisse
    this.randomAcc += 1;
    if (this.randomAcc >= this.randomEvery) {
      this.randomAcc = 0;
      const ids = Object.keys(this.defs.random).filter(id => {
        const d = this.defs.random[id];
        if (d.need === "housing" && m.freeHousing < 2) return false;
        if (id === "regen" && this.effects().weather) return false;
        return now - (s.events.last[id] || 0) > 300000;
      });
      if (ids.length) { const id = ids[Math.floor(this.city.rand() * ids.length)]; this.start("random", id, this.defs.random[id]); }
    }
  }

  // Von Zuschauern ausgelöst (Fest, Sturm …) – mit globalem Cooldown
  trigger(id, by) {
    const def = this.defs.triggered[id]; if (!def) return { status: "invalid" };
    const now = this.city.now(), last = this.s.events.last[id] || 0;
    if (now - last < (def.cooldown || 120) * 1000) return { status: "cooldown", wait: Math.ceil(((def.cooldown || 120) * 1000 - (now - last)) / 1000) };
    this.start("triggered", id, def, { by });
    return { status: "ok" };
  }

  // Likes laden Energie auf; Schwellen sind konfigurierbar (likes.*.every)
  addLikes(n, by) {
    const L = this.s.likeEnergy; L.total += n; L.schub += n; L.fest += n; this.s.stats.likes += n;
    this.s.money += n * (this.likeCoins ?? 0.5);          // Likes = kleine Spenden in die Stadtkasse
    const out = [];
    for (const id of ["fest", "schub"]) {
      const def = this.defs.likes[id];
      if (L[id] >= def.every) { L[id] = 0; if (id === "fest") L.schub = 0; this.start("likes", id, def, { by }); out.push(id); break; }
    }
    return out;
  }
  forceRandom(id) { const def = this.defs.random[id] || this.defs.triggered[id]; if (!def) return false; this.start(this.defs.random[id] ? "random" : "triggered", id, def); return true; }
  forceProblem(id) { const def = this.defs.problems[id]; if (!def) return false; this.s.events.last[id] = this.city.now(); this.city.log(def.icon, def.title + " (Test)"); this.city.emit("problem", { id, def, priority: this.priority(id, def.priority), test: true }); return true; }
}
