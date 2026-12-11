// UTIL – kleine Helfer ohne DOM (in Node testbar).

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Deutsche Normalisierung: klein, Umlaute -> ae/oe/ue, ß -> ss, Satzzeichen weg.
export function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9?\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Platzhalter {x} ersetzen. Unbekannte Platzhalter bleiben sichtbar (fällt in Tests auf).
export function fill(tpl, vars = {}) {
  return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

// Zufallsauswahl ohne direkte Wiederholung (merkt sich die letzten n Texte pro Topf).
export class Picker {
  constructor(rand = Math.random, memory = 12) { this.rand = rand; this.recent = []; this.memory = memory; }
  pick(list) {
    if (!list || !list.length) return "";
    const fresh = list.filter(x => !this.recent.includes(x));
    const pool = fresh.length ? fresh : list.filter(x => x !== this.recent[this.recent.length - 1]);
    const choice = (pool.length ? pool : list)[Math.floor(this.rand() * (pool.length ? pool : list).length)];
    this.remember(choice);
    return choice;
  }
  remember(text) { this.recent.push(text); if (this.recent.length > this.memory) this.recent.shift(); }
}

export class Emitter {
  constructor() { this.h = {}; }
  on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return () => this.off(ev, fn); }
  off(ev, fn) { this.h[ev] = (this.h[ev] || []).filter(f => f !== fn); }
  emit(ev, ...a) { (this.h[ev] || []).slice().forEach(f => { try { f(...a); } catch (e) { console.error("[Stadtleben]", ev, e); } }); (this.h["*"] || []).forEach(f => { try { f(ev, ...a); } catch (e) {} }); }
}

export function seededRand(seed = 1) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export const fmtInt = n => Math.round(n).toLocaleString("de-DE");
