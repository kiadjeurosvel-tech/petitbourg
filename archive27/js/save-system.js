// SAVE SYSTEM — sauvegarde automatique localStorage + export/import JSON.

export const SAVE_VERSION = 1;
export const TOTAL_TIME = 24 * 3600; // 24 heures fictives

export function defaultState() {
  return {
    version: SAVE_VERSION,
    cycle: 1,
    episode: 1,
    timeLeft: TOTAL_TIME,
    timeMode: "histoire",          // histoire | continu | episode
    lastRealTs: Date.now(),
    phase: "veille",
    phaseElapsed: 0,
    objects: {},                    // id -> {discovered, progress, fragments:[bool], tally:{}, archived, reading, contributors:{}}
    concepts: {},                   // id -> {count, firstBy, ep, ts}
    relations: {},                  // "a|b" -> {strength, text, ep}
    axes: { LIEN: 0, PERTE: 0, ESPOIR: 0, CONFLIT: 0 },
    decisions: [],                  // {ep, axis, text, voters}
    anomalies: [],
    archivists: {},                 // id -> {nick, since, contrib}
    triggered: [],
    flags: {},
    branch: null,
    ending: null,
    energy: 0,
    energyLevel: 0,
    understanding: 0,
    emotionRule: false,
    savedAt: null,
  };
}

function storageOk(st) { try { const k = "__a27t"; st.setItem(k, "1"); st.removeItem(k); return true; } catch (e) { return false; } }

export class SaveSystem {
  constructor(storage, key) {
    this.storage = storage && storageOk(storage) ? storage : null;
    this.key = key;
    this.mem = null; // repli si localStorage indisponible
  }
  load() {
    let raw = null;
    try { raw = this.storage ? this.storage.getItem(this.key) : this.mem; } catch (e) { raw = this.mem; }
    if (!raw) return defaultState();
    try { return migrate(JSON.parse(raw)); } catch (e) { console.warn("Sauvegarde illisible, nouvelle partie", e); return defaultState(); }
  }
  save(state) {
    state.savedAt = new Date().toISOString();
    const raw = JSON.stringify(state);
    try { if (this.storage) this.storage.setItem(this.key, raw); else this.mem = raw; } catch (e) { this.mem = raw; return false; }
    return true;
  }
  exportJSON(state) {
    return JSON.stringify({ game: "ARCHIVE 27", exportedAt: new Date().toISOString(), state }, null, 2);
  }
  importJSON(text) {
    const j = JSON.parse(text);
    const st = j && j.state ? j.state : j;
    if (!st || typeof st !== "object" || typeof st.timeLeft !== "number" || typeof st.episode !== "number") {
      throw new Error("Ce fichier n'est pas une sauvegarde ARCHIVE 27.");
    }
    return migrate(st);
  }
  clear() { try { if (this.storage) this.storage.removeItem(this.key); } catch (e) {} this.mem = null; }
}

export function migrate(st) {
  const d = defaultState();
  const out = { ...d, ...st };
  out.axes = { ...d.axes, ...(st.axes || {}) };
  for (const k of ["objects", "concepts", "relations", "archivists", "flags"]) out[k] = st[k] && typeof st[k] === "object" ? st[k] : {};
  for (const k of ["decisions", "anomalies", "triggered"]) out[k] = Array.isArray(st[k]) ? st[k] : [];
  out.timeLeft = typeof st.timeLeft === "number" && isFinite(st.timeLeft) ? Math.max(0, Math.min(TOTAL_TIME, st.timeLeft)) : TOTAL_TIME;
  out.version = SAVE_VERSION;
  return out;
}
