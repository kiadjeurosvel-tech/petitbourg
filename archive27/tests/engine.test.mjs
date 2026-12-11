// Tests du moteur (Node 18+) : node tests/engine.test.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { Game, fmtTime } from "../js/core-engine.js";
import { SaveSystem } from "../js/save-system.js";
import { walk } from "../js/euler-connector.js";
import { normalize } from "../js/human-learning.js";

const J = f => JSON.parse(fs.readFileSync(new URL("../data/" + f, import.meta.url)));
const data = { concepts: J("concepts.json"), objects: J("objects.json"), narrative: J("narrative.json"), dialogues: J("dialogues.json") };

class MemStore { constructor() { this.m = {}; } getItem(k) { return this.m[k] ?? null; } setItem(k, v) { this.m[k] = String(v); } removeItem(k) { delete this.m[k]; } }
let T = 1_000_000;
const now = () => T;
let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const store = new MemStore();
const mk = () => new Game({ data, save: new SaveSystem(store, "a27"), now, rand });

let pass = 0; const ok = (name, fn) => { fn(); pass++; console.log("✓", name); };

ok("normalisation et classification", () => {
  const g = mk();
  assert.equal(normalize("ÉMOTION, Amour!!"), "emotion amour");
  assert.deepEqual(g.learn.classify("l'amour"), ["amour"]);
  assert.deepEqual(g.learn.classify("je me sens seul ce soir"), ["solitude"]);
  assert.deepEqual(g.learn.classify("ma maman me manque"), ["mere", "absence"]);
  assert.deepEqual(g.learn.classify("bonjour tout le monde"), []);
  assert.deepEqual(g.learn.classify("son petit chez lui avant"), []); // mots ambigus retirés
});

ok("relation spéciale amour/solitude (ordre indifférent)", () => {
  const g = mk();
  assert.match(g.learn.relationText("solitude", "amour"), /coexister/);
  assert.match(g.learn.relationText("colere", "amour"), /colère/);
});

ok("walk Euler : commentaire, like, cadeau, abonnement", () => {
  const msg = { messages: [
    { type: "WebcastChatMessage", data: { user: { uniqueId: "lea_1", nickname: "Léa" }, comment: "amour" } },
    { type: "WebcastLikeMessage", data: { user: { uniqueId: "max" }, likeCount: 15 } },
    { type: "WebcastGiftMessage", data: { user: { uniqueId: "zoe" }, giftId: 5655 } },
    { type: "WebcastSocialMessage", data: { user: { uniqueId: "tom" }, displayType: "pm_main_follow_message_viewer_2" } },
  ] };
  const out = walk(msg, []);
  assert.deepEqual(out.map(e => e.k), ["comment", "like", "gift", "follow"]);
  assert.equal(out[0].v, "amour"); assert.equal(out[1].v, 15);
});

ok("aucun effet hors session, filtre, cooldown, doublon", () => {
  store.m = {}; const g = mk();
  assert.equal(g.handleComment({ user: "a", text: "amour" }).kind, "idle");
  g.startSession(); g.setPhase("apprentissage");
  assert.equal(g.handleComment({ user: "a", text: "espèce de connard" }).kind, "filtered");
  assert.equal(g.handleComment({ user: "a", text: "amour" }).kind, "concept-new");
  assert.equal(g.handleComment({ user: "a", text: "solitude" }).kind, "cooldown");
  T += 9000;
  assert.equal(g.handleComment({ user: "a", text: "amour" }).kind, "cooldown"); // même texte
  assert.equal(g.handleComment({ user: "b", text: "je suis seul" }).kind, "concept-new");
  assert.ok(g.state.relations["amour|solitude"], "relation créée entre deux archivistes");
});

ok("un seul archiviste ne monopolise pas l'analyse", () => {
  store.m = {}; const g = mk(); g.startSession(); g.setPhase("apprentissage");
  const words = ["amour", "peur", "espoir", "famille", "argent", "reve", "mort", "joie", "colere", "vie", "temps", "pardon", "exil", "liberte", "musique"];
  words.forEach(w => { T += 9000; g.handleComment({ user: "solo", text: w }); });
  const p1 = g.state.objects.montre.progress;
  store.m = {}; const g2 = mk(); g2.startSession(); g2.setPhase("apprentissage");
  words.forEach((w, i) => { T += 9000; g2.handleComment({ user: "u" + i, text: w }); });
  const p2 = g2.state.objects.montre.progress;
  assert.ok(p2 > p1 * 1.5, `plusieurs archivistes (${p2}) > un seul (${p1})`);
  assert.ok(g2.state.objects.montre.fragments.some(Boolean), "fragments débloqués");
});

ok("cycle complet d'un épisode avec décision et archivage + sauvegarde", () => {
  store.m = {}; const g = mk(); g.startSession();
  const seen = []; g.on("phase", p => seen.push(p.id));
  for (let i = 0; i < 5000 && g.state.phase !== "veille"; i++) {
    T += 1000;
    if (i % 3 === 0) g.handleComment({ user: "x" + (i % 7), text: ["amour", "espoir", "solitude", "lumière", "rêve", "joie"][i % 6] });
    if (i % 2 === 0) g.handleLike({ user: "l", count: 10 });
    g.tick(1);
  }
  assert.deepEqual(seen, ["exploration", "apprentissage", "anomalie", "decision", "archivage", "transmission", "veille"]);
  assert.equal(g.state.episode, 2);
  assert.equal(g.state.objects.montre.archived, true);
  assert.equal(g.state.decisions.length, 1);
  assert.ok(g.state.energyLevel >= 1, "énergie de mémoire");
  const tl = g.state.timeLeft;
  assert.ok(tl < 86400 && tl > 86400 - 4 * 3600, "temps fictif consommé en mode histoire : " + fmtTime(tl));
  const g2 = mk(); // rechargement
  assert.equal(g2.state.episode, 2); assert.equal(g2.state.objects.montre.archived, true);
});

ok("le temps n'avance pas hors live en mode histoire, mais avance en mode continu", () => {
  const g = mk(); const t0 = g.state.timeLeft;
  T += 3600_000; g.tick(1); assert.equal(g.state.timeLeft, t0);
  g.setTimeMode("continu"); T += 86400_000; g.tick(1);
  assert.ok(Math.abs(t0 - g.state.timeLeft - 7200) < 5, "2 h fictives par jour réel");
  g.setTimeMode("histoire");
});

ok("export / import JSON", () => {
  const g = mk(); const txt = g.saveSys.exportJSON(g.state);
  const st = g.saveSys.importJSON(txt); assert.equal(st.episode, g.state.episode);
  assert.throws(() => g.saveSys.importJSON('{"hello":1}'));
});

ok("fin narrative au compte à rebours zéro", () => {
  store.m = {}; const g = mk(); let end = null; g.on("ending", e => (end = e));
  g.startSession(); g.state.timeLeft = 2; T += 1000; g.tick(1); T += 1000; g.tick(1);
  assert.ok(end, "fin déclenchée"); assert.equal(end.key, "INCOMPRISE");
  assert.equal(g.handleComment({ user: "z", text: "amour" }).kind, "idle");
});

ok("fin LIEN avec une mémoire riche", () => {
  store.m = {}; const g = mk(); g.startSession(); g.setPhase("apprentissage");
  const words = ["amour", "amitié", "famille", "maman", "papa", "confiance", "partage", "pardon", "maison", "musique", "rire", "solitude", "espoir", "rêve", "peur", "joie", "colère", "vie", "courage", "liberté", "exil", "oubli", "mort", "silence", "beauté", "voyage", "futur", "lumière", "attente", "regret"];
  words.forEach((w, i) => { T += 9000; g.handleComment({ user: "u" + i, text: w }); });
  words.slice(0, 12).forEach((w, i) => { T += 9000; g.handleComment({ user: "v" + i, text: w + " encore" }); });
  g.state.timeLeft = 0.5; let end; g.on("ending", e => (end = e)); T += 1000; g.tick(1);
  assert.ok(g.state.understanding >= 35, "compréhension " + g.state.understanding);
  assert.equal(end.key, "LIEN");
});

console.log(`\n${pass} tests réussis`);
