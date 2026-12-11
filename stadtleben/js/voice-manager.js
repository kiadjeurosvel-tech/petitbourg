// VOICE MANAGER – zentrale Steuerung der Browser-Sprachausgabe (window.speechSynthesis).
// Eine Warteschlange, nie zwei Sätze gleichzeitig, Prioritäten, Ablaufzeiten, Watchdog gegen hängende Browser-Stimmen.
// Ohne deutsche Stimme läuft ein Textmodus mit gleicher Taktung weiter (Untertitel statt Ton).

export function isGermanVoice(v) { return !!(v && v.name && v.lang && !/undefined/i.test(v.name + v.lang) && /^de([-_]|$)/i.test(v.lang)); }

// Bewertet, wie natürlich eine Stimme vermutlich klingt (Edge "Natural"-Stimmen > Google > lokale SAPI)
export function rankVoice(v) {
  let r = 0;
  if (/natural|neural|online/i.test(v.name)) r += 40;
  if (/google/i.test(v.name)) r += 25;
  if (/^de[-_]DE$/i.test(v.lang)) r += 10;
  if (/katja|conrad|seraphina|florian|amala|killian|anna|petra|markus|yannick/i.test(v.name)) r += 5;
  if (/hedda|stefan|desktop/i.test(v.name)) r -= 5;
  if (v.localService === false) r += 2;
  return r;
}

export class VoiceManager {
  constructor({ synth, Utterance, now = () => Date.now(), timers = { set: (f, t) => setTimeout(f, t), clear: id => clearTimeout(id) } } = {}) {
    this.synth = synth || null; this.Utt = Utterance || null; this.now = now; this.timers = timers;
    this.enabled = true; this.textOnly = !this.synth || !this.Utt;
    this.voice = null; this.voices = [];
    this.volume = 1; this.rate = 1.0; this.pitch = 1.0;
    this.queue = []; this.current = null; this.paused = false; this.seq = 0;
    this.onStart = () => {}; this.onEnd = () => {}; this.onStatus = () => {};
    this.lastEnd = 0; this.error = null;
  }

  // Stimmen laden (Chrome liefert sie asynchron)
  async init(prefName) {
    if (!this.synth) { this.error = "Dieser Browser unterstützt keine Sprachausgabe. Die Moderation läuft als Text."; this.textOnly = true; this.onStatus(this.error); return []; }
    const load = () => (this.synth.getVoices() || []).filter(isGermanVoice);
    let list = load();
    for (let i = 0; i < 30 && !list.length; i++) { await new Promise(r => this.timers.set(r, 100)); list = load(); }
    this.voices = list.sort((a, b) => rankVoice(b) - rankVoice(a));
    if (!this.voices.length) {
      this.error = "Keine deutsche Stimme gefunden. Installiere unter Windows: Einstellungen > Zeit und Sprache > Sprache > Deutsch > Sprachausgabe, oder nutze Microsoft Edge bzw. Google Chrome. Die Moderation läuft bis dahin als Text.";
      this.textOnly = true; this.onStatus(this.error); return [];
    }
    this.textOnly = false; this.error = null;
    this.setVoice(prefName && this.voices.find(v => v.name === prefName) ? prefName : this.voices[0].name);
    return this.voices;
  }

  setVoice(name) { const v = this.voices.find(x => x.name === name); if (v) this.voice = v; return this.voice; }
  setVolume(v) { this.volume = Math.max(0, Math.min(1, Number(v))); }
  setRate(r) { this.rate = Math.max(0.6, Math.min(1.6, Number(r))); }
  setPitch(p) { this.pitch = Math.max(0.5, Math.min(1.6, Number(p))); }
  setEnabled(on) { this.enabled = !!on; if (!on) this.stop(); }

  get busy() { return !!this.current; }
  get size() { return this.queue.length; }
  has(pred) { return (this.current && pred(this.current)) || this.queue.some(pred); }

  // In die Warteschlange (niedrige Zahl = wichtiger). Gibt das Element zurück.
  enqueue(text, opts = {}) {
    if (!text) return null;
    const item = { id: ++this.seq, text: String(text), priority: opts.priority ?? 5, kind: opts.kind || "info", expiresAt: opts.ttl ? this.now() + opts.ttl : Infinity, meta: opts.meta || null, at: this.now() };
    const i = this.queue.findIndex(q => q.priority > item.priority);
    if (i < 0) this.queue.push(item); else this.queue.splice(i, 0, item);
    this.pump();
    return item;
  }
  // Sofort sprechen: aktuelle Ausgabe abbrechen, Satz an die Spitze
  speak(text, opts = {}) { this.cancelCurrent(); const it = this.enqueue(text, { priority: -1, ...opts }); return it; }
  remove(pred) { const n = this.queue.length; this.queue = this.queue.filter(q => !pred(q)); return n - this.queue.length; }
  stop() { this.queue = []; this.cancelCurrent(); }
  pause() { this.paused = true; try { this.synth && this.synth.pause(); } catch (e) {} }
  resume() { this.paused = false; try { this.synth && this.synth.resume(); } catch (e) {} this.pump(); }

  cancelCurrent() {
    const c = this.current; if (!c) return;
    this.current = null; c.cancelled = true;
    this.timers.clear(c.watchdog); this.timers.clear(c.fake);
    try { this.synth && !this.textOnly && this.synth.cancel(); } catch (e) {}
    this.finish(c, true);
  }

  pump() {
    if (this.current || this.paused) return;
    const now = this.now();
    while (this.queue.length && this.queue[0].expiresAt < now) this.queue.shift();
    const item = this.queue.shift(); if (!item) return;
    this.current = item; item.startedAt = now; this.lastText = item.text;
    this.onStart(item);
    const est = estimateMs(item.text, this.rate);
    if (!this.enabled || this.textOnly) { item.fake = this.timers.set(() => this.done(item), est); return; }
    item.chunks = splitText(item.text); item.part = 0;
    item.watchdog = this.timers.set(() => { try { this.synth.cancel(); } catch (e) {} this.done(item); }, est * 1.6 + 4000);
    this.speakChunk(item);
  }

  speakChunk(item) {
    if (item !== this.current) return;
    const u = new this.Utt(item.chunks[item.part]);
    u.lang = this.voice ? this.voice.lang : "de-DE"; if (this.voice) u.voice = this.voice;
    u.volume = this.volume; u.rate = this.rate; u.pitch = this.pitch;
    u.onend = () => { if (item !== this.current) return; item.part++; if (item.part < item.chunks.length) this.speakChunk(item); else this.done(item); };
    u.onerror = e => { if (item !== this.current) return; this.error = "Sprachausgabe-Fehler: " + (e && e.error || "unbekannt"); this.onStatus(this.error); this.done(item); };
    item.utt = u;                                 // Referenz halten (Chrome verliert sonst onend)
    try { if (this.synth.paused) this.synth.resume(); this.synth.speak(u); } catch (e) { this.done(item); }
  }

  done(item) {
    if (item !== this.current) return;
    this.timers.clear(item.watchdog); this.timers.clear(item.fake);
    this.current = null;
    this.finish(item, false);
    this.timers.set(() => this.pump(), 350);       // kurze Atempause zwischen zwei Sätzen
  }
  finish(item, cancelled) { this.lastEnd = this.now(); item.endedAt = this.lastEnd; this.onEnd(item, cancelled); }
}

export function estimateMs(text, rate = 1) { return Math.max(1200, (String(text).length * 62) / rate + 600); }

// Lange Texte in Sätze teilen (Chrome bricht Äußerungen > ~15 s teilweise ab)
export function splitText(t) {
  const parts = String(t).match(/[^.!?]+[.!?]*/g) || [t];
  const out = []; let buf = "";
  for (const p of parts) { if ((buf + p).length > 180 && buf) { out.push(buf.trim()); buf = p; } else buf += p; }
  if (buf.trim()) out.push(buf.trim());
  return out;
}
