// Browser-Test mit echtem Chrome (Playwright). Start: lokalen Server auf Port 8123 starten, dann
//   node tests/browser.test.mjs [pfad/zu/chrome]
// Prüft das komplette Spiel im Browser mit simulierter Sprachausgabe (Headless-Chrome hat keine Stimmen).
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
const URL = process.env.URL || "http://localhost:8123/index.html";
const exe = process.argv[2];

// Fake-Sprachausgabe im Browser: protokolliert Start/Ende jedes Satzes und zählt Überschneidungen
const FAKE_TTS = () => {
  const log = []; let cur = null, overlaps = 0;
  window.__tts = { log, get overlaps() { return overlaps; } };
  const synth = {
    speaking: false, paused: false, pending: false, onvoiceschanged: null,
    getVoices: () => [{ name: "Microsoft Katja Online (Natural) - German (Germany)", lang: "de-DE", localService: false }, { name: "Google Deutsch", lang: "de-DE" }],
    speak(u) { if (cur) overlaps++; cur = u; this.speaking = true; const e = { text: u.text, start: performance.now(), voice: u.voice && u.voice.name }; log.push(e);
      setTimeout(() => { if (cur === u) { cur = null; this.speaking = false; e.end = performance.now(); u.onend && u.onend(); } }, 400 + u.text.length * 25); },
    cancel() { cur = null; this.speaking = false; }, pause() {}, resume() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};

const browser = await chromium.launch(exe ? { executablePath: exe } : {});
let pass = 0, fail = 0;
async function ok(name, fn) { try { await fn(); pass++; console.log("✓", name); } catch (e) { fail++; console.log("✗", name, "\n   ", e.message); } }

const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.addInitScript(FAKE_TTS);
const p = await ctx.newPage();
const errors = []; p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
const S = (fn, arg) => p.evaluate(fn, arg);
const comment = (text, nick = "Lea") => S(([t, n]) => window.__stadtleben.handleComment({ user: "u_" + n.toLowerCase(), nick: n, text: t, source: "test" }), [text, nick]);

await ok("Startbildschirm findet deutsche Stimmen und wählt die natürlichste", async () => {
  const info = await p.textContent("#voiceInfo");
  assert.match(info, /2 deutsche Stimme/);
  assert.match(await p.inputValue("#iVoiceSel"), /Katja/);
});

await ok("Testmodus startet ohne Euler-Verbindung, Stadt läuft", async () => {
  await p.click("#bTest"); await p.waitForTimeout(1500);
  assert.equal(await p.isVisible("#setup"), false);
  assert.equal(await p.isVisible("#testBadge"), true);
  const m1 = await S(() => window.__stadtleben.city.state.clock.minute); await p.waitForTimeout(1000);
  const m2 = await S(() => window.__stadtleben.city.state.clock.minute);
  assert.ok(m2 > m1, "Uhr läuft");
});

await ok("Begrüßung wird gesprochen, danach Auto-Moderation nach 2 s Stille", async () => {
  await p.waitForTimeout(9000);
  const log = await S(() => window.__tts.log);
  assert.match(log[0].text, /Willkommen|willkommen/);
  const idle = log.slice(1);
  assert.ok(idle.length >= 1, "Auto-Moderation hat gesprochen");
  const gap = idle[0].start - log[0].end;
  assert.ok(gap >= 1950 && gap < 2700, "Abstand Ende Begrüßung -> erste Moderation: " + Math.round(gap) + " ms");
});

await ok("Kommentar 'Baue einen Supermarkt': Baustelle, Anzeige, Ansage, Fertigstellung", async () => {
  await comment("Baue einen Supermarkt", "Jonas");
  const st = await S(() => { const c = window.__stadtleben.city; return { b: c.state.buildings.filter(b => b.type === "supermarkt").map(b => b.state), feed: document.getElementById("feed").innerText, orders: document.getElementById("orders").innerText }; });
  assert.deepEqual(st.b, ["bau"]); assert.match(st.feed, /Jonas/); assert.match(st.feed, /baut einen Supermarkt/); assert.match(st.orders, /Supermarkt/);
  await p.waitForTimeout(11000);
  const done = await S(() => window.__stadtleben.city.state.buildings.find(b => b.type === "supermarkt").state);
  assert.equal(done, "fertig");
  const said = (await S(() => window.__tts.log)).map(l => l.text).join(" | ");
  assert.match(said, /Supermarkt/);
});

await ok("Frage 'Wie viele Einwohner haben wir?' wird mit der echten Zahl beantwortet", async () => {
  await comment("Wie viele Einwohner haben wir?", "Mia");
  await p.waitForTimeout(6000);
  const pop = await S(() => window.__stadtleben.city.state.population);
  const ans = (await S(() => window.__tts.log)).map(l => l.text).find(t => t.startsWith("Mia, momentan leben"));
  assert.ok(ans, "Antwort gesprochen");
  const n = Number(ans.match(/leben (\d+)/)[1]);
  assert.ok(Math.abs(n - pop) <= 2, `Antwort ${n}, aktuell ${pop}`);
});

await ok("Neue Interaktion verwirft geplante Moderation", async () => {
  const before = await S(() => window.__stadtleben.mod.stats.discarded);
  await S(() => window.__stadtleben.voice.enqueue("geplante Moderation", { kind: "idle", priority: 9 }));
  await comment("Hallo zusammen", "Ben");
  const after = await S(() => window.__stadtleben.mod.stats.discarded);
  assert.ok(after > before);
});

await ok("Follower wird als Einwohner begrüßt; Likes zählen", async () => {
  const p0 = await S(() => window.__stadtleben.city.state.population);
  await S(() => window.__stadtleben.handleFollow({ user: "anna", nick: "Anna", source: "test" }));
  await S(() => window.__stadtleben.handleLike({ user: "x", nick: "X", count: 120, source: "test" }));
  await p.waitForTimeout(9000);
  const st = await S(() => ({ pop: window.__stadtleben.city.state.population, cit: window.__stadtleben.city.state.citizens.map(c => c.name), likes: window.__stadtleben.city.state.stats.likes }));
  assert.ok(st.pop >= p0 + 1); assert.ok(st.cit.includes("Anna")); assert.equal(st.likes, 120);
  const said = (await S(() => window.__tts.log)).map(l => l.text).join(" | ");
  assert.match(said, /Anna/);
});

await ok("20 Test-Zuschauer über den Admin, 60 s: keine Überschneidung, keine Fehler", async () => {
  await S(() => window.__stadtleben.command("bots", { n: 20, rate: 120 }));
  await p.waitForTimeout(60000);
  await S(() => window.__stadtleben.command("bots", null));
  const r = await S(() => ({ ov: window.__tts.overlaps, q: window.__stadtleben.voice.size, comments: window.__stadtleben.city.state.stats.comments, built: window.__stadtleben.city.state.stats.built }));
  assert.equal(r.ov, 0); assert.ok(r.q <= 6, "Warteschlange " + r.q); assert.ok(r.comments > 60, "Kommentare: " + r.comments);
  await p.screenshot({ path: "/tmp/browser_bots.png" });
});

await ok("Nach Neustart des Browsers ist die Stadt noch da", async () => {
  await S(() => window.__stadtleben.command("saveNow"));
  const before = await S(() => ({ pop: window.__stadtleben.city.state.population, n: window.__stadtleben.city.state.buildings.length, day: window.__stadtleben.city.state.clock.day }));
  await p.reload(); await p.waitForTimeout(1500);
  await p.click("#bTest"); await p.waitForTimeout(800);
  const after = await S(() => ({ pop: window.__stadtleben.city.state.population, n: window.__stadtleben.city.state.buildings.length, day: window.__stadtleben.city.state.clock.day, sessions: window.__stadtleben.city.state.stats.sessions }));
  assert.ok(Math.abs(after.pop - before.pop) <= 1); assert.equal(after.n, before.n); assert.equal(after.sessions, 2);
});

await ok("LIVE-Modus ohne erreichbares Euler: Hinweis, Wiederverbindung, Spiel läuft weiter", async () => {
  const p2 = await ctx.newPage();
  await p2.goto(URL); await p2.waitForTimeout(800);
  await p2.fill("#iUser", "testkonto"); await p2.fill("#iKey", "");
  await p2.click("#bStart"); await p2.waitForTimeout(3000);
  const badge = await p2.textContent("#connBadge");
  assert.match(badge, /Chat:/);
  const t1 = await p2.evaluate(() => window.__stadtleben.city.state.clock.minute); await p2.waitForTimeout(1000);
  assert.ok(await p2.evaluate(() => window.__stadtleben.city.state.clock.minute) > t1);
  await p2.close();
});

assert.deepEqual(errors.filter(e => !/WebSocket|ws\.eulerstream/i.test(e)), [], "Konsolenfehler: " + errors.join(" | "));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
await browser.close();
process.exit(fail ? 1 : 0);
