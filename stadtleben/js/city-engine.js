// CITY ENGINE – zentraler Spielzustand, Kennzahlen, Wirtschaft, Uhrzeit, Verlauf.
// Ohne DOM: läuft im Browser und in Node-Tests (now() wird injiziert).
import { Emitter, clamp } from "./util.js";
import { BuildingEngine } from "./building-engine.js";
import { CitizenEngine } from "./citizen-engine.js";
import { TrafficEngine } from "./traffic-engine.js";
import { EventEngine } from "./event-engine.js";

export const MINUTES_PER_SECOND = 6;          // 1 Echtsekunde = 6 Stadtminuten -> 1 Stadttag = 4 Minuten
export const FACTOR_LABELS = { housing: "Wohnen", jobs: "Arbeit", supply: "Versorgung", health: "Gesundheit", education: "Bildung", energy: "Energie", traffic: "Verkehr", green: "Natur", fun: "Freizeit", safety: "Sicherheit" };
const WEIGHTS = { housing: 0.12, jobs: 0.14, supply: 0.13, health: 0.11, education: 0.09, energy: 0.11, traffic: 0.1, green: 0.09, fun: 0.06, safety: 0.05 };

export class CityEngine extends Emitter {
  constructor({ defs, events, state, now = () => Date.now(), rand = Math.random }) {
    super();
    this.defs = defs; this.eventDefs = events; this.state = state; this.now = now; this.rand = rand;
    this.running = true; this.speed = 1;
    this.buildings = new BuildingEngine(this);
    this.citizens = new CitizenEngine(this);
    this.traffic = new TrafficEngine(this);
    this.events = new EventEngine(this);
    this.moneyAcc = 0; this.eventAcc = 0;
    // bereits überschrittene Meilensteine (z. B. Startbevölkerung) nicht erneut feiern
    while (events.milestones[state.milestone] !== undefined && events.milestones[state.milestone] < state.population) state.milestone++;
    this.metrics = this.compute();
  }

  get effects() { return this.events.effects(); }

  // ---------- Kennzahlen ----------
  compute() {
    const s = this.state, D = this.defs;
    const sum = { residents: 0, jobs: 0, supply: 0, education: 0, health: 0, energyUse: 0, energyProd: 40, traffic: 0, green: 12, fun: 0, safety: 0, happy: 0, income: 0, upkeep: 0, mobility: 0 };
    for (const b of s.buildings) {
      if (b.state !== "fertig") continue;
      const d = D[b.type]; if (!d) continue;
      const lv = b.level || 1;
      sum.residents += (d.residents || 0) * lv;
      sum.jobs += d.jobs || 0; sum.supply += d.supply || 0; sum.education += d.education || 0; sum.health += d.health || 0;
      if ((d.energy || 0) < 0) sum.energyUse += -d.energy * (b.type === "haus" ? lv : 1);
      sum.energyProd += d.energyProd || 0;
      sum.traffic += d.traffic || 0; sum.green += d.green || 0; sum.fun += d.fun || 0; sum.safety += d.safety || 0;
      sum.happy += d.happy || 0; sum.income += d.income || 0; sum.upkeep += d.upkeep || 0; sum.mobility += d.mobility || 0;
    }
    sum.jobs += s.buses * (D.bus ? D.bus.jobs : 1);
    sum.upkeep += s.buses * (D.bus ? D.bus.upkeep : 0.8) + s.roads * (D.strasse ? D.strasse.upkeep : 0.3);
    sum.green += s.roads * (D.strasse ? D.strasse.green : -4);
    const fx = this.events ? this.events.effects() : { happy: 0, traffic: 0, blackout: false };
    const pop = s.population;
    if (s.lights) sum.energyUse += 4;
    sum.energyUse += pop * 0.25;
    const workers = Math.round(pop * 0.6), kids = Math.round(pop * 0.2);
    const employed = Math.min(workers, sum.jobs);
    const unemployed = workers - employed;
    const tr = this.traffic.compute(sum, pop, fx.traffic);
    const energyRatio = fx.blackout ? 0 : sum.energyProd / Math.max(1, sum.energyUse);
    const f = {
      housing: pop <= sum.residents ? 1 : clamp(1 - (pop - sum.residents) / Math.max(6, pop) * 3),
      jobs: workers ? employed / workers : 1,
      supply: clamp((sum.supply + 10) / Math.max(1, pop)),
      health: clamp((sum.health + 25) / Math.max(1, pop)),
      education: clamp((sum.education + 4) / Math.max(1, kids)),
      energy: clamp(energyRatio),
      traffic: clamp(1 - Math.max(0, tr.load - 0.6) * 1.5),
      green: clamp(sum.green / (pop * 0.25 + 6)),
      fun: clamp((sum.fun + 3) / (pop * 0.12 + 3)),
      safety: clamp((sum.safety + 30) / Math.max(1, pop)),
    };
    let score = 0; for (const k in WEIGHTS) score += WEIGHTS[k] * f[k];
    // Nichtlinear: fehlende Grundversorgung schlägt deutlich auf die Stimmung durch
    const target = clamp(15 + 78 * score * score + Math.min(8, sum.happy * 0.3) + fx.happy, 5, 100);
    const lowest = Object.keys(f).sort((a, b) => f[a] - f[b]);
    return {
      pop, housing: sum.residents, freeHousing: Math.max(0, sum.residents - pop), workers, kids, employed, unemployed,
      unemployment: workers ? unemployed / workers : 0, jobs: sum.jobs, supply: sum.supply, education: sum.education, health: sum.health,
      energyProd: sum.energyProd, energyUse: sum.energyUse, energyRatio, traffic: tr, trafficLoad: tr.load,
      green: sum.green, fun: sum.fun, safety: sum.safety, income: this.incomeOf(sum, employed, pop), upkeep: sum.upkeep,
      factors: f, target, lowest, happiness: s.happiness,
      buildings: s.buildings.filter(b => b.state === "fertig").length, building: s.buildings.filter(b => b.state === "bau").length,
    };
  }
  incomeOf(sum, employed, pop) { return employed * 0.6 + sum.income * clamp(pop / 30, 0.3, 1) + 2; }

  // ---------- Simulation ----------
  tick(dt) {
    if (!this.running) return;
    dt = Math.min(dt, 2);                           // nach Tab-Pause nicht springen
    const s = this.state, fx = this.events.effects();
    const speed = this.speed * fx.speed;
    // Uhr
    const before = s.clock.minute;
    s.clock.minute += dt * speed * MINUTES_PER_SECOND;
    if (s.clock.minute >= 1440) { s.clock.minute -= 1440; s.clock.day += 1; this.emit("newDay", { day: s.clock.day }); }
    if (before < 19 * 60 && s.clock.minute >= 19 * 60) this.emit("evening", {});
    if (before < 6 * 60 && s.clock.minute >= 6 * 60) this.emit("morning", {});
    this.buildings.tick(dt, speed, this.now());
    this.metrics = this.compute();
    // Zufriedenheit nähert sich langsam dem Zielwert
    s.happiness += (this.metrics.target - s.happiness) * Math.min(1, dt * speed * 0.08);
    this.metrics.happiness = s.happiness;
    this.citizens.tick(dt, speed);
    // Finanzen alle 5 Spielsekunden
    this.moneyAcc += dt * speed;
    if (this.moneyAcc >= 5) {
      this.moneyAcc -= 5;
      const delta = (this.metrics.income - this.metrics.upkeep);
      s.money = Math.round((s.money + delta) * 10) / 10;
      this.emit("money", { delta });
    }
    this.eventAcc += dt;
    if (this.eventAcc >= 1) { this.eventAcc = 0; this.events.check(); }
    if (s.population > (this.eventDefs.milestones[s.milestone] || Infinity)) {
      const reached = this.eventDefs.milestones[s.milestone]; s.milestone++;
      this.log("🎉", `Meilenstein: ${reached} Einwohner`);
      this.emit("milestone", { pop: s.population, reached });
    }
  }

  isNight() { const m = this.state.clock.minute; return m >= 19.5 * 60 || m < 6 * 60; }
  timeText() { const m = Math.floor(this.state.clock.minute); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }

  // ---------- Verlauf ----------
  log(icon, text) {
    const s = this.state;
    s.history.unshift({ at: this.now(), day: s.clock.day, time: this.timeText(), icon, text });
    if (s.history.length > 80) s.history.length = 80;
    this.emit("history", s.history[0]);
  }
  logAction(a) {
    const s = this.state;
    s.actions.unshift({ at: this.now(), ...a });
    if (s.actions.length > 30) s.actions.length = 30;
    this.emit("action", s.actions[0]);
  }
  contributor(user, nick, field) {
    const c = this.state.contributors[user] || (this.state.contributors[user] = { nick, builds: 0, comments: 0 });
    c.nick = nick || c.nick; c[field] = (c[field] || 0) + 1;
    const keys = Object.keys(this.state.contributors);
    if (keys.length > 400) { keys.sort((a, b) => (this.state.contributors[a].builds + this.state.contributors[a].comments) - (this.state.contributors[b].builds + this.state.contributors[b].comments)); delete this.state.contributors[keys[0]]; }
  }
  topContributor() {
    let best = null;
    for (const [u, c] of Object.entries(this.state.contributors)) if (c.builds > 0 && (!best || c.builds > best.builds)) best = { user: u, ...c };
    return best;
  }

  setLights(on) { this.state.lights = !!on; this.metrics = this.compute(); }
  consequence(type) {
    const d = this.defs[type]; if (!d) return "";
    const p = [];
    if (d.residents) p.push(`+${d.residents} Wohnplätze`);
    if (d.jobs) p.push(`+${d.jobs} Jobs`);
    if (d.supply) p.push("bessere Versorgung");
    if (d.health) p.push("bessere Gesundheit");
    if (d.education) p.push(`+${d.education} Schulplätze`);
    if (d.energyProd) p.push(`+${d.energyProd} Strom`);
    if (d.mobility || type === "bus") p.push("weniger Stau");
    if (d.roadCap) p.push("mehr Straßenkapazität");
    if (d.fun) p.push("mehr Freizeit");
    if (d.safety) p.push("mehr Sicherheit");
    if ((d.green || 0) > 0) p.push("mehr Grün");
    if ((d.green || 0) < 0) p.push("weniger Grün");
    if ((d.traffic || 0) >= 3 || type === "auto") p.push("mehr Verkehr");
    return p.slice(0, 3).join(", ");
  }
}
