// Tests ohne Browser (Node 18+): node tests/engine.test.mjs
// Simulierte Uhr, simulierte Sprachausgabe -> deterministisch und schnell.
import fs from "node:fs";
import assert from "node:assert/strict";
import { CityEngine } from "../js/city-engine.js";
import { SaveSystem, defaultState } from "../js/save-system.js";
import { parseComment, SpamGuard } from "../js/comment-parser.js";
import { QuestionEngine } from "../js/question-engine.js";
import { VoiceManager, isGermanVoice, rankVoice, splitText } from "../js/voice-manager.js";
import { VoiceModerator } from "../js/voice-moderator.js";
import { walk } from "../js/euler-connector.js";
import { seededRand } from "../js/util.js";

const J = f => JSON.parse(fs.readFileSync(new URL("../data/" + f, import.meta.url)));
const DATA = { buildings: J("buildings.json"), events: J("events.json"), phrases: J("german-phrases.json"), questions: J("questions.json") };

// ---------- Testumgebung: Uhr, Timer, Fake-Sprachausgabe ----------
function env(seed = 1) {
  let T = 1_000_000;
  const timers = [];
  const clock = {
    now: () => T,
    set: (f, ms) => { const t = { at: T + ms, f, id: Symbol() }; timers.push(t); return t.id; },
    clear: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    advance(ms, step = 50, onStep) { const end = T + ms; while (T < end) { T = Math.min(end, T + step); timers.sort((a, b) => a.at - b.at); while (timers.length && timers[0].at <= T) timers.shift().f(); onStep && onStep(step); } },
  };
  // Fake speechSynthesis: spricht 60 ms pro Zeichen, meldet Überschneidungen
  const synth = { speaking: false, paused: false, log: [], overlaps: 0, cur: null,
    speak(u) { if (this.cur) this.overlaps++; this.cur = u; this.speaking = true; this.log.push({ at: T, text: u.text }); clock.set(() => { if (this.cur === u) { this.cur = null; this.speaking = false; u.onend && u.onend(); } }, u.text.length * 60); },
    cancel() { this.cur = null; this.speaking = false; }, pause() {}, resume() {},
    getVoices: () => [{ name: "Microsoft Katja Online (Natural) - German (Germany)", lang: "de-DE", localService: false }, { name: "Google Deutsch", lang: "de-DE" }, { name: "Microsoft undefined Online (Natural) - undefined", lang: "undefined" }, { name: "Samantha", lang: "en-US" }] };
  class Utt { constructor(t) { this.text = t; } }
  const rand = seededRand(seed);
  const state = defaultState(T);
  const city = new CityEngine({ defs: DATA.buildings, events: DATA.events, state, now: clock.now, rand });
  const voice = new VoiceManager({ synth, Utterance: Utt, now: clock.now, timers: { set: clock.set, clear: clock.clear } });
  const mod = new VoiceModerator({ voice, city, phrases: DATA.phrases, now: clock.now, rand });
  voice.onEnd = it => mod.onSpeechEnd(it);
  const qe = new QuestionEngine({ city, topics: DATA.questions.topics, hostName: "Stadtfunk" });
  const run = sec => clock.advance(sec * 1000, 100, () => { city.tick(0.1); mod.tick(); });
  return { clock, synth, city, voice, mod, qe, run, get T() { return T; } };
}

let pass = 0, fail = 0;
async function ok(name, fn) { try { await fn(); pass++; console.log("✓", name); } catch (e) { fail++; console.log("✗", name, "\n   ", e.message); } }

// 1 ---------------------------------------------------------------
await ok("Stadt läuft 20 Minuten ohne Zuschauer stabil (keine NaN, Wachstum, Zahlen plausibel)", async () => {
  const E = env(); await E.voice.init();
  E.run(20 * 60);
  const s = E.city.state, m = E.city.metrics;
  for (const k of ["population", "money", "happiness"]) assert.ok(Number.isFinite(s[k]), k + " ist keine Zahl");
  assert.ok(s.population >= 12 && s.population <= m.housing + 4, "Einwohner " + s.population + " / Wohnraum " + m.housing);
  assert.ok(s.happiness >= 0 && s.happiness <= 100);
  assert.ok(s.clock.day >= 5, "Stadttage laufen (Tag " + s.clock.day + ")");
  assert.ok(E.mod.stats.idle >= 40, "Auto-Moderation hat gesprochen: " + E.mod.stats.idle);
  assert.equal(E.synth.overlaps, 0, "nie zwei Sätze gleichzeitig");
});

// 2 ---------------------------------------------------------------
await ok("30 Zuschauer, 10 Minuten Dauerfeuer: Grenzen halten, keine Überschneidungen", async () => {
  const E = env(3); await E.voice.init();
  const guard = new SpamGuard();
  const texts = ["Baue einen Supermarkt", "Wir brauchen mehr Wohnungen", "Mach einen Park", "Füge einen Bus hinzu", "Krankenhaus!", "Schule", "Wie viele Einwohner haben wir?", "Was bringt ein Park?", "lol", "Hallo", "Fabrik bauen", "Straße", "Reiß die Fabrik ab", "Licht an", "Party", "Hochhaus", "Was kostet ein Kino?", "asdf"];
  const r = seededRand(9); let handled = 0, blocked = 0;
  for (let i = 0; i < 600; i++) {
    for (let k = 0; k < 2; k++) {
      const u = "user" + Math.floor(r() * 30), t = texts[Math.floor(r() * texts.length)];
      const p = parseComment(t); const g = guard.check(u, p, E.clock.now());
      if (!g.ok) { blocked++; continue; }
      handled++;
      if (p.kind !== "chat") E.mod.interaction();
      if (p.kind === "build" || p.kind === "infra") { const res = E.city.buildings.request(p.type, u, u, E.clock.now()); E.mod.buildResult(res, DATA.buildings[p.type], u); }
      else if (p.kind === "question") E.mod.answer(E.qe.answer(t, u).text, u);
      else if (p.kind === "demolish") E.city.buildings.demolish(p.type);
      else if (p.kind === "trigger") E.city.events.trigger(p.id, u);
      if (r() < 0.3) E.city.events.addLikes(10, u);
    }
    E.run(1);
  }
  const s = E.city.state;
  assert.ok(handled > 300 && blocked > 100, `verarbeitet ${handled}, blockiert ${blocked}`);
  assert.ok(s.history.length <= 80 && s.actions.length <= 30 && s.orders.length <= 8, "Listen begrenzt");
  assert.ok(E.voice.size <= E.mod.cfg.maxQueue + 2, "Sprachwarteschlange begrenzt: " + E.voice.size);
  assert.equal(E.synth.overlaps, 0, "nie zwei Sätze gleichzeitig");
  assert.ok(s.stats.built > 10, "es wurde gebaut: " + s.stats.built);
  assert.ok(Number.isFinite(s.money) && Number.isFinite(s.happiness));
  // keine identischen Sätze direkt hintereinander
  for (let i = 1; i < E.synth.log.length; i++) assert.notEqual(E.synth.log[i].text, E.synth.log[i - 1].text, "Wiederholung: " + E.synth.log[i].text);
});

// 3 ---------------------------------------------------------------
await ok("Deutsche Kommentare werden erkannt (Synonyme, Kontext, Verneinung)", () => {
  const cases = {
    "Baue einen Supermarkt.": ["build", "supermarkt"], "Wir brauchen mehr Wohnungen.": ["build", "haus"], "Mach einen Park.": ["build", "park"],
    "Füge einen Bus hinzu.": ["infra", "bus"], "Schalte die Straßenbeleuchtung ein.": ["lights", true], "Licht aus!": ["lights", false],
    "Die Stadt braucht ein Krankenhaus.": ["build", "krankenhaus"], "Wir brauchen mehr Arbeitsplätze.": ["build", "buero"],
    "Können wir einen Bahnhof bauen?": ["build", "bahnhof"], "keine Fabrik bitte": ["negated", "fabrik"], "Was bringt ein Park?": ["question"],
    "Wie viele Einwohner haben wir?": ["question"], "Reiß die Fabrik ab": ["demolish", "fabrik"], "Party!!": ["trigger", "fest"],
    "HOCHHAUS": ["build", "wohnblock"], "döner laden": ["build", "restaurant"], "ÖPNV ausbauen": ["infra", "bus"], "Straße bauen": ["infra", "strasse"],
    "hallo zusammen": ["greeting"], "lol": ["chat"], "qwertz uiop": ["unknown"], "Kita für die Kleinen": ["build", "kita"], "Grün!": ["build", "park"],
    "Strom": ["build", "solarpark"], "Bahnhof?": ["build", "bahnhof"], "Noch ein Park?": ["build", "park"], "Was kostet ein Park?": ["question"], "Stromausfall!": ["trigger", "stromausfall"], "Bäckerei": ["build", "baeckerei"], "ein Taxi": ["infra", "auto"],
  };
  for (const [t, [kind, x]] of Object.entries(cases)) {
    const p = parseComment(t);
    assert.equal(p.kind, kind, `"${t}" -> ${p.kind}`);
    if (x !== undefined) assert.equal(p.type ?? p.id ?? p.on, x, `"${t}" -> ${p.type ?? p.id ?? p.on}`);
  }
});

// 4 ---------------------------------------------------------------
await ok("Fragen werden mit echten Spielwerten beantwortet; Unbekanntes ehrlich", async () => {
  const E = env();
  E.city.state.population = 42; E.city.metrics = E.city.compute();
  assert.match(E.qe.answer("Wie viele Einwohner haben wir?", "Lea").text, /^Lea, momentan leben 42 Menschen/);
  E.city.state.money = 123;
  assert.match(E.qe.answer("Wie viel Geld haben wir?").text, /123 Münzen/);
  assert.match(E.qe.answer("Was kostet ein Krankenhaus?").text, /280 Münzen.*fehlen also noch 157/);
  assert.match(E.qe.answer("Was bringt ein Park?").text, /Lebensqualität/);
  assert.match(E.qe.answer("Was können wir noch bauen?").text, /Krankenhaus.*Schule.*Supermarkt/);
  const traffic = E.qe.answer("Warum ist hier so viel Verkehr?").text;
  assert.match(traffic, new RegExp(Math.round(E.city.metrics.trafficLoad * 100) + " Prozent"));
  const u = E.qe.answer("Was ist der Sinn des Lebens?");
  assert.equal(u.known, false); assert.match(u.text, /kann ich momentan noch nicht genau beantworten/);
  assert.match(E.qe.answer("Wie viele Busse gibt es?").text, /noch keine Busse/);
  E.city.state.buses = 3; assert.match(E.qe.answer("Wie viele Busse gibt es?").text, /3 Busse/);
  // Kategorien
  assert.equal(E.qe.classify("Wie viele Einwohner?").cat, "stadt");
  assert.equal(E.qe.classify("Was kostet eine Schule?").cat, "simulation");
});

// 5 ---------------------------------------------------------------
await ok("Auto-Moderation startet nach exakt 2 s Inaktivität – nicht früher", async () => {
  const E = env(); await E.voice.init();
  E.mod.set({ idleCooldown: 0 });
  E.mod.interaction(); const t0 = E.clock.now();
  E.clock.advance(1950, 50, () => E.mod.tick());
  assert.equal(E.voice.busy || E.voice.size > 0, false, "nach 1,95 s noch still");
  E.clock.advance(50, 50, () => E.mod.tick());
  assert.ok(E.voice.busy, "nach 2,0 s spricht die Moderation");
  assert.equal(E.voice.current.kind, "idle");
  assert.equal(E.voice.current.startedAt - t0, 2000);
});

await ok("Laufende Sprache wird nicht unterbrochen; Interaktion verwirft geplante Moderation", async () => {
  const E = env(); await E.voice.init();
  E.mod.set({ idleCooldown: 0 });
  E.mod.say("info", "Ein langer Satz, der eine ganze Weile dauert, damit wir sehen, dass nichts dazwischenfunkt.", { force: true });
  E.clock.advance(3000, 50, () => E.mod.tick());
  assert.equal(E.voice.current.kind, "info", "Info-Satz läuft noch");
  assert.equal(E.voice.size, 0, "keine Moderation dazwischen eingeplant");
  // eingeplante Moderation in der Warteschlange wird bei Interaktion gelöscht
  E.voice.enqueue("geplant", { kind: "idle", priority: 9 });
  E.mod.interaction();
  assert.equal(E.voice.queue.filter(q => q.kind === "idle").length, 0);
  assert.ok(E.mod.stats.discarded >= 1);
});

await ok("Während einer Antwort startet keine Moderation; Antworten haben Vorrang", async () => {
  const E = env(); await E.voice.init();
  E.mod.set({ idleCooldown: 0 });
  E.mod.say("buildStart", "Baustelle eins.", { force: true });
  E.mod.say("greet", "Hallo Max!", { force: true });
  E.mod.answer("Lea, momentan leben 12 Menschen in unserer Stadt.", "Lea");
  assert.equal(E.voice.queue[0].kind, "answer", "Antwort steht vorne in der Warteschlange");
  E.clock.advance(20000, 50, () => { E.mod.tick(); if (E.voice.current && E.voice.current.kind === "answer") assert.equal(E.voice.queue.some(q => q.kind === "idle"), false); });
});

await ok("Sprach-Cooldown: Abstand zwischen zwei Auto-Moderationen, keine identischen Sätze in Folge", async () => {
  const E = env(); await E.voice.init();
  E.mod.set({ idleCooldown: 7000 });
  E.run(180);
  const idle = E.synth.log;
  assert.ok(idle.length >= 8, "genug Moderation: " + idle.length);
  for (let i = 1; i < idle.length; i++) assert.notEqual(idle[i].text, idle[i - 1].text);
  // Ende eines Satzes bis Beginn des nächsten >= 7 s (bei reiner Auto-Moderation)
  const items = idle.map(x => x.at);
  for (let i = 1; i < items.length; i++) { const prevLen = idle[i - 1].text.length * 60; assert.ok(items[i] - (items[i - 1] + prevLen) >= 6900, "Abstand " + (items[i] - items[i - 1] - prevLen)); }
});

// 6 ---------------------------------------------------------------
await ok("Voice Manager: deutsche Stimmen, beste zuerst, kaputte Edge-Einträge ignoriert, Ablaufzeit, Textmodus", async () => {
  const E = env(); const list = await E.voice.init();
  assert.equal(list.length, 2); assert.match(list[0].name, /Katja/);
  assert.equal(isGermanVoice({ name: "Microsoft undefined Online (Natural) - undefined", lang: "undefined" }), false);
  assert.ok(rankVoice({ name: "Microsoft Conrad Online (Natural)", lang: "de-DE" }) > rankVoice({ name: "Microsoft Hedda Desktop", lang: "de-DE" }));
  E.voice.speak("jetzt sofort, ein längerer Satz"); E.voice.enqueue("alt", { ttl: 100, priority: 5 }); E.clock.advance(5000);
  assert.ok(E.synth.log.some(l => l.text.startsWith("jetzt sofort")));
  assert.ok(!E.synth.log.some(l => l.text === "alt"), "abgelaufene Ansage wird verworfen");
  // ohne Stimme: Textmodus mit Fehlermeldung
  const v2 = new VoiceManager({ synth: { getVoices: () => [], speak() {}, cancel() {} }, Utterance: class {}, now: E.clock.now, timers: { set: E.clock.set, clear: E.clock.clear } });
  const p = v2.init(); for (let i = 0; i < 40; i++) { E.clock.advance(100); await new Promise(r => setImmediate(r)); } await p;
  assert.equal(v2.textOnly, true); assert.match(v2.error, /Keine deutsche Stimme/);
  let ended = 0; v2.onEnd = () => ended++; v2.enqueue("Hallo"); E.clock.advance(3000); assert.equal(ended, 1, "Textmodus taktet trotzdem");
  assert.deepEqual(splitText("A. B! " + "x".repeat(200) + "."), ["A. B!", "x".repeat(200) + "."]);
  assert.equal(typeof E.voice.pause, "function"); assert.equal(typeof E.voice.resume, "function"); assert.equal(typeof E.voice.setVolume, "function");
});

// 7 ---------------------------------------------------------------
await ok("Gebäude werden gebaut und verändern die Kennzahlen (Konsequenzen)", async () => {
  const E = env(); const c = E.city;
  const before = c.compute();
  const r = c.buildings.request("supermarkt", "u", "Lea", E.clock.now());
  assert.equal(r.status, "started"); assert.equal(c.state.money, 250 - 110);
  E.run(5); assert.equal(c.state.buildings.find(b => b.type === "supermarkt").state, "bau");
  E.run(6);
  const after = c.compute();
  assert.equal(after.jobs, before.jobs + 8); assert.ok(after.traffic.demand > before.traffic.demand); assert.ok(after.factors.supply >= before.factors.supply);
  // Stimmenbündelung: zweiter Wunsch nach gleichem Typ zählt als Stimme
  c.state.money = 0;
  const a = c.buildings.request("schule", "a", "A", E.clock.now()), b = c.buildings.request("schule", "b", "B", E.clock.now());
  assert.equal(a.status, "queued"); assert.equal(b.status, "merged"); assert.equal(b.count, 2);
  // einzigartige Gebäude
  assert.equal(c.buildings.request("rathaus", "x", "X", E.clock.now()).status, "invalid");
  c.state.money = 1000; c.buildings.request("bahnhof", "x", "X", E.clock.now());
  assert.equal(c.buildings.request("bahnhof", "y", "Y", E.clock.now() + 60000).status, "unique");
  // Straße senkt Grün, Bus senkt Stau
  const g0 = c.compute().green; c.traffic.apply("strasse"); assert.ok(c.compute().green < g0);
  c.state.population = 120; const l0 = c.compute().trafficLoad; c.traffic.apply("bus"); assert.ok(c.compute().trafficLoad < l0);
  // kein Bauland -> neues Viertel
  c.state.money = 99999; const d0 = c.state.districts;
  for (let i = 0; i < 6; i++) c.buildings.request("park", "p" + i, "P", E.clock.now() + i * 50000);
  assert.ok(c.state.districts > d0, "neues Viertel erschlossen");
});

await ok("Follower werden zu Einwohnern; Likes laden Schub und Fest", async () => {
  const E = env(); const c = E.city;
  const p0 = c.state.population;
  const r = c.citizens.addFollower("Anna_92", E.clock.now());
  assert.equal(r.added, true); assert.equal(c.state.population, p0 + 1); assert.equal(c.state.citizens[0].name, "Anna_92");
  assert.equal(c.citizens.addFollower("anna_92", E.clock.now()).added, false, "kein Doppel-Einwohner");
  let ev = []; c.on("event", e => ev.push(e.id));
  c.events.addLikes(99); assert.deepEqual(ev, []);
  c.events.addLikes(1); assert.deepEqual(ev, ["schub"]);
  assert.equal(c.effects.speed, 2);
  c.events.addLikes(900); assert.ok(ev.includes("fest"));
});

await ok("Probleme entstehen aus der Simulation und werden als gelöst gemeldet", async () => {
  const E = env(); const c = E.city; const seen = [];
  c.on("problem", p => seen.push("P:" + p.id)); c.on("solved", p => seen.push("S:" + p.id));
  c.state.population = 200; E.run(20);
  assert.ok(seen.includes("P:stau"), "Stau erkannt: " + seen);
  c.state.population = 12; c.state.roads = 10; E.run(25);
  assert.ok(seen.includes("S:stau"), "Stau gelöst: " + seen);
});

// 8 ---------------------------------------------------------------
await ok("Speichern, Laden, Export, Import, kaputter Spielstand", () => {
  const mem = { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } };
  const sv = new SaveSystem(mem, "slt");
  const st = defaultState(); st.population = 77; st.buildings.push({ id: 99, type: "kino", district: 0, row: "back", slot: 0, level: 1, state: "fertig", progress: 1 });
  st.events.active.push({ id: "fest", until: Date.now() + 1e9, effect: { happy: 8 } });
  sv.save(st);
  const back = sv.load(); assert.equal(back.population, 77); assert.ok(back.buildings.some(b => b.type === "kino")); assert.equal(back.events.active.length, 0);
  const imp = sv.importJSON(sv.exportJSON(back)); assert.equal(imp.population, 77);
  assert.throws(() => sv.importJSON('{"foo":1}'), /kein Spielstand/);
  assert.throws(() => sv.importJSON("kein json"), /kein gültiges JSON/);
  mem.setItem("slt", "{kaputt"); const fresh = sv.load(); assert.equal(fresh.population, 12); assert.ok(mem.getItem("slt_kaputt"));
});

// 9 ---------------------------------------------------------------
await ok("Euler-Nachrichten: Kommentar, Like, Follow, Geschenk (gleiches Format wie Petitbourg)", () => {
  const msg = { messages: [
    { type: "WebcastChatMessage", data: { user: { uniqueId: "lea_1", nickname: "Léa" }, comment: "Baue einen Supermarkt" } },
    { type: "WebcastLikeMessage", data: { user: { uniqueId: "max" }, likeCount: 15 } },
    { type: "WebcastSocialMessage", data: { user: { uniqueId: "neu", nickname: "Neu" }, displayType: "pm_main_follow_message_viewer_2" } },
    { type: "WebcastGiftMessage", data: { user: { uniqueId: "g" }, giftId: 5655 } },
  ] };
  const out = walk(msg, []);
  assert.deepEqual(out.map(e => e.k), ["comment", "like", "follow", "gift"]);
  assert.equal(out[0].v, "Baue einen Supermarkt"); assert.equal(out[1].v, 15); assert.equal(out[0].u.nick, "Léa");
});

await ok("Spam-Schutz: Cooldown je Zuschauer, Wiederholungen, Flut", () => {
  const g = new SpamGuard({ userCooldown: 8 }); const T = 1e6;
  const b = parseComment("Baue einen Park");
  assert.equal(g.check("a", b, T).ok, true);
  assert.equal(g.check("a", parseComment("Supermarkt"), T + 2000).reason, "cooldown");
  assert.equal(g.check("a", b, T + 20000).reason, "wiederholt");
  assert.equal(g.check("a", parseComment("Schule"), T + 20000).ok, true);
  let blocked = 0; for (let i = 0; i < 20; i++) if (!g.check("u" + i, parseComment("Kino " + i), T + 30000).ok) blocked++;
  assert.ok(blocked >= 14, "Flutschutz greift: " + blocked);
});

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
