// SAVE SYSTEM – automatische Speicherung in localStorage, JSON-Export/-Import.

export const SAVE_VERSION = 1;
export const SLOTS = { back: 4, front: 6 };
export const MAX_DISTRICTS = 6;

export function defaultState(now = Date.now()) {
  return {
    version: SAVE_VERSION,
    game: "STADTLEBEN LIVE",
    cityName: "Neustadt",
    createdAt: now,
    savedAt: null,
    clock: { day: 1, minute: 8 * 60 },
    money: 250,
    happiness: 62,
    population: 12,
    citizens: [],                 // benannte Einwohner (Follower): {name, since}
    districts: 1,
    roads: 0,
    buses: 0,
    cars: 3,
    lights: true,
    buildings: [
      { id: 1, type: "rathaus", district: 0, row: "back", slot: 1, level: 1, state: "fertig", progress: 1, by: "Gründung", at: now },
      { id: 2, type: "haus", district: 0, row: "front", slot: 0, level: 1, state: "fertig", progress: 1, by: "Gründung", at: now },
      { id: 3, type: "haus", district: 0, row: "front", slot: 1, level: 1, state: "fertig", progress: 1, by: "Gründung", at: now },
      { id: 4, type: "haus", district: 0, row: "front", slot: 2, level: 1, state: "fertig", progress: 1, by: "Gründung", at: now },
      { id: 5, type: "baeckerei", district: 0, row: "front", slot: 3, level: 1, state: "fertig", progress: 1, by: "Gründung", at: now },
      { id: 6, type: "park", district: 0, row: "front", slot: 5, level: 1, state: "fertig", progress: 1, by: "Gründung", at: now },
    ],
    orders: [],
    nextId: 7,
    stats: { comments: 0, actions: 0, questions: 0, likes: 0, follows: 0, gifts: 0, built: 0, sessions: 0, liveSeconds: 0 },
    contributors: {},             // user -> {nick, builds, comments}
    history: [],                  // {at, day, time, icon, text}
    actions: [],                  // {at, nick, text, action, result, icon}
    events: { active: [], last: {} },
    milestone: 0,
    likeEnergy: { total: 0, schub: 0, fest: 0 },
  };
}

function storageOk(st) { try { const k = "__slt"; st.setItem(k, "1"); st.removeItem(k); return true; } catch (e) { return false; } }

export class SaveSystem {
  constructor(storage, key) { this.storage = storage && storageOk(storage) ? storage : null; this.key = key; this.mem = null; this.lastError = null; }
  hasSave() { try { return !!(this.storage ? this.storage.getItem(this.key) : this.mem); } catch (e) { return false; } }
  load(now) {
    let raw = null;
    try { raw = this.storage ? this.storage.getItem(this.key) : this.mem; } catch (e) { raw = this.mem; }
    if (!raw) return defaultState(now);
    try { return migrate(JSON.parse(raw), now); }
    catch (e) { this.lastError = "Spielstand beschädigt, neue Stadt gestartet."; try { this.storage && this.storage.setItem(this.key + "_kaputt", raw); } catch (e2) {} return defaultState(now); }
  }
  save(state) {
    state.savedAt = Date.now();
    const raw = JSON.stringify(state);
    try { if (this.storage) this.storage.setItem(this.key, raw); else this.mem = raw; this.lastError = null; return true; }
    catch (e) { this.mem = raw; this.lastError = "Speichern fehlgeschlagen (Speicher voll?)"; return false; }
  }
  exportJSON(state) { return JSON.stringify({ game: "STADTLEBEN LIVE", exportedAt: new Date().toISOString(), state }, null, 1); }
  importJSON(text) {
    let j; try { j = JSON.parse(text); } catch (e) { throw new Error("Die Datei ist kein gültiges JSON."); }
    const st = j && j.state ? j.state : j;
    if (!st || typeof st !== "object" || !Array.isArray(st.buildings) || typeof st.population !== "number") throw new Error("Diese Datei ist kein Spielstand von Stadtleben Live.");
    return migrate(st);
  }
  clear() { try { this.storage && this.storage.removeItem(this.key); } catch (e) {} this.mem = null; }
}

const num = (v, d, a = -Infinity, b = Infinity) => (typeof v === "number" && isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

export function migrate(st, now = Date.now()) {
  const d = defaultState(now);
  const o = { ...d, ...st };
  o.clock = { ...d.clock, ...(st.clock || {}) };
  o.stats = { ...d.stats, ...(st.stats || {}) };
  o.likeEnergy = { ...d.likeEnergy, ...(st.likeEnergy || {}) };
  o.events = { active: Array.isArray(st.events && st.events.active) ? st.events.active : [], last: (st.events && st.events.last) || {} };
  for (const k of ["citizens", "orders", "history", "actions"]) o[k] = Array.isArray(st[k]) ? st[k] : [];
  o.contributors = st.contributors && typeof st.contributors === "object" ? st.contributors : {};
  o.buildings = (Array.isArray(st.buildings) ? st.buildings : d.buildings).filter(b => b && typeof b.type === "string" && typeof b.slot === "number");
  o.population = Math.round(num(st.population, d.population, 0, 100000));
  o.money = num(st.money, d.money, -100000, 1e9);
  o.happiness = num(st.happiness, d.happiness, 0, 100);
  o.districts = Math.round(num(st.districts, 1, 1, MAX_DISTRICTS));
  o.roads = Math.round(num(st.roads, 0, 0, 50));
  o.buses = Math.round(num(st.buses, 0, 0, 30));
  o.cars = Math.round(num(st.cars, 3, 0, 60));
  o.nextId = Math.max(num(st.nextId, 1), ...o.buildings.map(b => b.id + 1), 1);
  // Zeitabhängige Effekte überleben keinen Neustart (verhindert "eingefrorene" Feste).
  o.events.active = [];
  o.version = SAVE_VERSION;
  return o;
}
