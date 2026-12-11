// COMMENT PARSER – erkennt deutsche Kommentare (Schlüsselwörter, Synonyme, Kontext) und schützt vor Spam.
import { normalize } from "./util.js";

// Reihenfolge = Priorität bei Mehrdeutigkeit (spezifisch vor allgemein)
export const TYPE_PATTERNS = [
  ["wohnblock", /\b(hochhaus|hochhaeuser|wohnblock|wohnbloecke|wohnblocks|mehrfamilienhaus|mehrfamilienhaeuser|plattenbau|apartments?|wolkenkratzer|wohnturm|wohnanlage)\b/],
  ["krankenhaus", /\b(krankenhaus|krankenhaeuser|klinik|kliniken|klinikum|spital|notaufnahme|hospital|aerzte|arzt|arztpraxis)\b/],
  ["rathaus", /\b(rathaus|rathaeuser|buergermeister)\b/],
  ["supermarkt", /\b(supermarkt|supermaerkte|supermarket|laden|laeden|einkaufen|einkauf|einkaufszentrum|lebensmittel|aldi|lidl|rewe|edeka|netto|penny|kaufland|discounter|shop|geschaeft|geschaefte)\b/],
  ["baeckerei", /\b(baecker|baeckerei|baeckereien|broetchen|brot|konditorei)\b/],
  ["restaurant", /\b(restaurant|restaurants|pizzeria|pizza|doener|doenerladen|imbiss|burger|gaststaette|kneipe|bar|cafe|kaffee|bistro|mcdonalds|mcces|sushi|eisdiele|biergarten)\b/],
  ["kita", /\b(kita|kitas|kindergarten|kindergaerten|kinderkrippe|krippe)\b/],
  ["schule", /\b(schule|schulen|gymnasium|grundschule|gesamtschule|uni|universitaet|hochschule|bildung|lehrer)\b/],
  ["spielplatz", /\b(spielplatz|spielplaetze|rutsche|schaukel|sandkasten)\b/],
  ["solarpark", /\b(solar|solarpark|solarparks|solaranlage|solaranlagen|photovoltaik|strom|energie|kraftwerk|windrad|windraeder|windpark|windkraft|akw)\b/],
  ["park", /\b(park|parks|parkanlage|gruenflaeche|gruenflaechen|wiese|garten|baeume|baum|wald|natur|gruen|blumen|see|teich)\b/],
  ["fabrik", /\b(fabrik|fabriken|industrie|industriegebiet|werk|werkstatt|produktion|lagerhalle)\b/],
  ["buero", /\b(buero|bueros|buerogebaeude|buerohaus|firma|firmen|unternehmen|startup|betrieb|betriebe|arbeitsplaetze|arbeitsplatz|jobs|job|arbeit|office|bank)\b/],
  ["polizei", /\b(polizei|polizeiwache|polizeistation|polizisten|sicherheit)\b/],
  ["feuerwehr", /\b(feuerwehr|feuerwache|feuerwehrhaus)\b/],
  ["kino", /\b(kino|kinos|film|filme|theater)\b/],
  ["bahnhof", /\b(bahnhof|bahnhoefe|hauptbahnhof|zug|zuege|bahn|sbahn|ubahn|tram|strassenbahn|eisenbahn|bahnlinie)\b/],
  ["bus", /\b(bus|busse|bussen|buslinie|buslinien|oepnv|nahverkehr|linienbus|schulbus|busverbindung|busverbindungen|bushaltestelle)\b/],
  ["strasse", /\b(strasse|strassen|weg|wege|autobahn|kreuzung|kreisverkehr|allee|verkehrsweg|bruecke|umgehungsstrasse)\b/],
  ["auto", /\b(auto|autos|wagen|pkw|taxi|taxis|sportwagen)\b/],
  ["haus", /\b(haus|haeuser|haeusern|wohnhaus|wohnhaeuser|wohnung|wohnungen|wohnraum|eigenheim|einfamilienhaus|reihenhaus|villa|villen|zuhause|unterkunft)\b/],
];

const RX = {
  question: /^(wer|wen|wem|was|wie|wieso|warum|weshalb|wann|wo|woher|wohin|welche|welcher|welches|wieviel|wieviele|wozu|wofuer|weisst|kann|koennen|gibt|haben wir|habt|hast|ist|sind|bist|seid|wird|werden|lohnt|bringt|kostet)\b/,
  buildAsk: /\b(koennen|kann|koennt|sollen|sollten|wollen|duerfen|lass|lasst|koenntet|koenntest|wuerdest|baust|baut)\b.*\b(bauen|bau|haben|machen|errichten|hinzufuegen|holen|kaufen|aufstellen|bekommen)\b|\bbaut ihr\b|\bbaust du\b/,
  // "Was bringt …" / "Was kostet …" bleiben Fragen, auch wenn ein Gebäude genannt wird
  infoAsk: /\b(was|wie|warum|wieso|wofuer|wozu|wann|wo)\b.*\b(bringt|bringen|kostet|kosten|teuer|passiert|passieren|nuetzt|nutzt|hilft|helfen|fertig|dauert|viele|viel|gibt|steht|stehen|ist|sind|braucht|macht|machen)\b/,
  demolish: /\b(abreissen|reisst|reiss|abriss|zerstoer\w*|sprengen|sprengt|weg damit|entfern\w*|abbauen|platt machen|plattmachen)\b/,
  lights: /\b(licht|lichter|beleuchtung|strassenbeleuchtung|strassenlaternen|laterne|laternen|lampen|lampe)\b/,
  off: /\b(aus|ausschalten|ausmachen|abschalten|abdrehen|ausknipsen)\b/,
  fest: /\b(party|fest|feier|feiern|feiert|stadtfest|feuerwerk|konzert|festival|disco|tanzen)\b/,
  sturm: /\b(sturm|unwetter|gewitter|tornado|orkan|hagel)\b/,
  blackout: /\b(stromausfall|blackout)\b/,
  greeting: /^(hallo|hallochen|hi|hey|heyy|servus|moin|moinsen|guten (morgen|tag|abend)|gruess\w*|huhu|na|yo|tach|nabend|n abend|abend|morgen|tag|willkommen|gude|griass)\b/,
  chat: /^(lol|haha\w*|hihi|xd|cool|nice|geil|krass|wow|super|top|ok|okay|ja|nein|jo|mega|gut|toll|schoen|danke|thx|bitte|love|❤|gg|omg|sus|digga|bruder|bro|alter|jaa+|neee*)\b/,
};
const NEG = /\b(kein|keine|keinen|keinem|nicht|niemals|bloss nicht|nie|ohne)\b/;

export function findTypes(norm) {
  const hits = [];
  for (const [type, rx] of TYPE_PATTERNS) { const m = norm.match(rx); if (m) hits.push({ type, index: m.index, word: m[0] }); }
  hits.sort((a, b) => a.index - b.index);
  return hits;
}

export function isQuestion(raw, norm) {
  return /\?\s*$/.test(String(raw).trim()) || String(raw).includes("?") || RX.question.test(norm);
}

export function parseComment(raw) {
  const text = String(raw || "").slice(0, 200);
  const norm = normalize(text).replace(/\?/g, " ").replace(/\s+/g, " ").trim();
  if (!norm) return { kind: "empty", text, norm };
  const types = findTypes(norm);
  const first = types[0];
  const q = isQuestion(text, norm);

  if (q) {
    // "Bahnhof?" / "Noch ein Park?" -> kurzer Vorschlag mit Fragezeichen, keine echte Frage
    if (first && !RX.question.test(norm) && !RX.infoAsk.test(norm) && norm.split(" ").length <= 4) return build(first, text, norm, types);
    if (first && RX.buildAsk.test(norm) && !RX.infoAsk.test(norm.replace(RX.buildAsk, ""))) return build(first, text, norm, types);
    return { kind: "question", text, norm, types: types.map(t => t.type) };
  }
  if (RX.blackout.test(norm)) return { kind: "trigger", id: "stromausfall", text, norm };
  if (RX.demolish.test(norm) && first) return { kind: "demolish", type: first.type, text, norm };
  if (RX.lights.test(norm)) return { kind: "lights", on: !RX.off.test(norm), text, norm };
  if (RX.fest.test(norm)) return { kind: "trigger", id: "fest", text, norm };
  if (RX.sturm.test(norm)) return { kind: "trigger", id: "sturm", text, norm };
  if (first) {
    const before = norm.slice(Math.max(0, first.index - 22), first.index);
    if (NEG.test(before)) return { kind: "negated", type: first.type, text, norm };
    return build(first, text, norm, types);
  }
  if (RX.greeting.test(norm) && norm.split(" ").length <= 6) return { kind: "greeting", text, norm };
  if (RX.chat.test(norm) || norm.length <= 3) return { kind: "chat", text, norm };
  return { kind: "unknown", text, norm };
}

function build(hit, text, norm, types) {
  const infra = ["bus", "strasse", "auto"].includes(hit.type);
  return { kind: infra ? "infra" : "build", type: hit.type, text, norm, also: types.slice(1).map(t => t.type) };
}

// ---------- Spam-Schutz ----------
export class SpamGuard {
  constructor(cfg = {}) {
    this.cfg = { userCooldown: 8, questionCooldown: 5, repeatWindow: 60, maxPerSecond: 5, demolishCooldown: 60, ...cfg };
    this.users = new Map(); this.window = [];
  }
  set(cfg) { Object.assign(this.cfg, cfg); }
  check(user, parsed, now) {
    const c = this.cfg, u = this.users.get(user) || { lastAction: -1e12, lastQ: -1e12, lastDemolish: -1e12, texts: [] };
    this.users.set(user, u);
    if (this.users.size > 3000) this.users.delete(this.users.keys().next().value);
    u.texts = u.texts.filter(t => now - t.at < c.repeatWindow * 1000);
    if (parsed.norm && u.texts.some(t => t.norm === parsed.norm)) return { ok: false, reason: "wiederholt" };
    u.texts.push({ norm: parsed.norm, at: now });
    this.window = this.window.filter(t => now - t < 1000);
    const actionKinds = ["build", "infra", "demolish", "trigger", "lights"];
    if (actionKinds.includes(parsed.kind)) {
      if (this.window.length >= c.maxPerSecond) return { ok: false, reason: "flut" };
      if (now - u.lastAction < c.userCooldown * 1000) return { ok: false, reason: "cooldown", wait: Math.ceil((c.userCooldown * 1000 - (now - u.lastAction)) / 1000) };
      if (parsed.kind === "demolish" && now - u.lastDemolish < c.demolishCooldown * 1000) return { ok: false, reason: "cooldown", wait: Math.ceil((c.demolishCooldown * 1000 - (now - u.lastDemolish)) / 1000) };
      u.lastAction = now; if (parsed.kind === "demolish") u.lastDemolish = now;
      this.window.push(now);
    } else if (parsed.kind === "question") {
      if (now - u.lastQ < c.questionCooldown * 1000) return { ok: false, reason: "cooldown" };
      u.lastQ = now;
    }
    return { ok: true };
  }
}
