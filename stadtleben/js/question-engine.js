// QUESTION ENGINE – lokale deutsche Frageerkennung und Antworten aus dem echten Spielzustand.
// Unbekanntes wird ehrlich als unbekannt beantwortet. Keine erfundenen Zahlen.
import { normalize, cap, fmtInt } from "./util.js";
import { findTypes } from "./comment-parser.js";
import { FACTOR_LABELS } from "./city-engine.js";

const NEED_TO_TYPE = { housing: "haus", jobs: "buero", supply: "supermarkt", health: "krankenhaus", education: "schule", energy: "solarpark", traffic: "bus", green: "park", fun: "kino", safety: "polizei" };
const NEED_TEXT = { housing: "Wohnraum", jobs: "Arbeitsplätze", supply: "Einkaufsmöglichkeiten", health: "medizinische Versorgung", education: "Schulplätze", energy: "Strom", traffic: "bessere Verkehrswege", green: "Grünflächen", fun: "Freizeitangebote", safety: "Sicherheit" };

export class QuestionEngine {
  constructor({ city, topics, hostName = "eure Stadtstimme" }) {
    this.city = city; this.hostName = hostName;
    this.topics = (topics || []).map(t => ({ ...t, rx: t.patterns.map(p => new RegExp(p)) }));
  }
  get s() { return this.city.state; }
  get m() { return this.city.metrics; }
  def(t) { return this.city.defs[t]; }

  classify(raw) {
    const norm = normalize(raw).replace(/\?/g, " ").replace(/\s+/g, " ").trim();
    const types = findTypes(norm).map(t => t.type);
    // spezifische Simulationsfragen zuerst (sie enthalten oft Stadtwörter)
    const order = ["passiert", "kostet", "bringt", "wann_fertig", "zufrieden_warum", "wachstum", "bedarf", "baubar", "anzahl_typ"];
    const sorted = [...this.topics].sort((a, b) => (order.includes(b.id) ? 1 : 0) - (order.includes(a.id) ? 1 : 0) || order.indexOf(a.id) - order.indexOf(b.id));
    for (const t of sorted) if (t.rx.some(r => r.test(norm))) {
      if (["bringt", "kostet", "passiert"].includes(t.id) && !types.length) continue;
      return { id: t.id, cat: t.cat, types, norm };
    }
    return { id: null, cat: "unbekannt", types, norm };
  }

  answer(raw, name = "") {
    const c = this.classify(raw);
    const fn = c.id && this["a_" + c.id];
    const text = fn ? fn.call(this, c) : null;
    if (text) return { known: true, topic: c.id, cat: c.cat, text: (name ? name + ", " : "") + lowerFirst(text) };
    return { known: false, topic: null, cat: "unbekannt", text: (name ? name + ", " : "") + "das kann ich momentan noch nicht genau beantworten. Vielleicht finden wir es gemeinsam heraus." };
  }

  // ---------- Antworten (jede liest den aktuellen Zustand) ----------
  a_einwohner() {
    const p = this.s.population, f = this.m.freeHousing;
    const tail = f > 1 ? ` Es gibt noch ${f} freie Wohnplätze.` : f === 1 ? " Es gibt noch einen freien Wohnplatz." : " Alle Wohnungen sind belegt.";
    return `Momentan leben ${fmtInt(p)} Menschen in unserer Stadt.` + tail;
  }
  a_gebaeude() {
    const n = this.m.buildings, b = this.m.building;
    return `Wir haben ${n} fertige Gebäude` + (b ? ` und ${b} Baustelle${b > 1 ? "n" : ""}.` : ".");
  }
  a_anzahl_typ(c) {
    const t = c.types[0]; if (!t) return null;
    const d = this.def(t);
    const n = t === "bus" ? this.s.buses : t === "auto" ? this.s.cars : t === "strasse" ? this.s.roads + 1 : this.city.buildings.count(t, { finished: true });
    if (n === 0) return `Wir haben noch keine ${d.plural}. Schreib einfach ${d.name}, dann bauen wir ${d.akk}.`;
    if (n === 1) return `Wir haben genau ${d.akk}.`;
    return `Wir haben ${n} ${d.plural}.`;
  }
  a_zufrieden() {
    const h = Math.round(this.s.happiness);
    const mood = h >= 75 ? "Die Leute sind richtig glücklich." : h >= 55 ? "Die Stimmung ist ordentlich." : h >= 35 ? "Da ist noch Luft nach oben." : "Die Leute sind ziemlich unzufrieden.";
    const low = this.m.lowest[0];
    return `Die Zufriedenheit liegt bei ${h} Prozent. ${mood}` + (h < 85 && this.m.factors[low] < 0.8 ? ` Am meisten fehlen ${NEED_TEXT[low]}.` : "");
  }
  a_zufrieden_warum() {
    const [a, b] = this.m.lowest;
    if (this.m.factors[a] > 0.85) return `Eigentlich sind die Leute ganz zufrieden, ${Math.round(this.s.happiness)} Prozent. Kleine Schwächen gibt es bei ${NEED_TEXT[a]}.`;
    return `Weil es an ${NEED_TEXT[a]} und ${NEED_TEXT[b]} fehlt. ${cap(this.def(NEED_TO_TYPE[a]).akk.replace(/^einen /, "ein "))} würde am meisten helfen.`;
  }
  a_verkehr() {
    const l = this.m.trafficLoad, pct = Math.round(l * 100);
    if (l > 1) return `Weil wir inzwischen ${this.s.population} Einwohner haben, aber noch nicht genügend Verkehrsverbindungen. Die Straßen sind zu ${pct} Prozent ausgelastet. ${this.s.buses ? "Noch ein Bus" : "Ein Bus"} oder eine neue Straße würde helfen.`;
    if (l > 0.7) return `Der Verkehr ist dicht, etwa ${pct} Prozent Auslastung. Noch läuft es, aber ein Bus wäre bald sinnvoll.`;
    return `Der Verkehr fließt gut, die Straßen sind zu ${pct} Prozent ausgelastet. Wir haben ${this.s.buses} Bus${this.s.buses === 1 ? "" : "se"} und ${this.s.cars} Autos.`;
  }
  a_geld() {
    const d = this.m.income - this.m.upkeep;
    return `In der Stadtkasse liegen ${fmtInt(this.s.money)} Münzen. Alle fünf Sekunden kommen etwa ${fmtInt(Math.max(0, d))} Münzen dazu` + (d < 0 ? ", allerdings geben wir gerade mehr aus, als reinkommt." : ". Jedes Like bringt auch ein bisschen Geld.");
  }
  a_arbeit() {
    const m = this.m;
    return `Es gibt ${m.jobs} Arbeitsplätze. ${m.employed} Menschen arbeiten` + (m.unemployed > 0 ? `, ${m.unemployed} suchen noch einen Job.` : " und niemand ist arbeitslos.");
  }
  a_strom() {
    const m = this.m, r = m.energyRatio;
    return `Wir erzeugen ${Math.round(m.energyProd)} Einheiten Strom und verbrauchen ${Math.round(m.energyUse)}.` + (r < 1 ? " Das reicht nicht! Ein Solarpark würde helfen." : r < 1.2 ? " Das wird langsam knapp." : " Das reicht locker.");
  }
  a_wohnen() {
    const m = this.m;
    return m.freeHousing > 0 ? `Es gibt noch ${m.freeHousing === 1 ? "einen freien Wohnplatz" : m.freeHousing + " freie Wohnplätze"} bei ${m.housing} insgesamt.` : `Alle ${m.housing} Wohnplätze sind belegt. Neue Wohnhäuser würden helfen.`;
  }
  a_wachstum() {
    const m = this.m;
    if (m.freeHousing <= 0) return "Weil alle Wohnungen belegt sind. Ohne neue Wohnhäuser kann niemand zuziehen.";
    if (this.s.happiness < 45) return `Weil die Stimmung zu schlecht ist. Menschen ziehen nur in eine Stadt, in der sie zufrieden sind. Am meisten fehlen ${NEED_TEXT[m.lowest[0]]}.`;
    return "Wir wachsen doch! Freie Wohnungen gibt es und die Stimmung passt. Neue Einwohner kommen alle paar Sekunden.";
  }
  a_bedarf() {
    const m = this.m, need = m.lowest.find(k => m.factors[k] < 0.85);
    if (!need) return "Ehrlich gesagt läuft gerade alles ziemlich gut. Wie wäre es mit etwas für die Freizeit, zum Beispiel einem Kino?";
    const t = NEED_TO_TYPE[need];
    return `Am dringendsten fehlen gerade ${NEED_TEXT[need]}. Ich würde ${this.def(t).akk} bauen.`;
  }
  a_baubar() {
    const free = this.city.buildings.freeSlots();
    return `Wir könnten zum Beispiel ein Krankenhaus, eine Schule, einen Supermarkt, einen Park, ein Kino oder einen Bahnhof bauen. Auch Busse und Straßen gehen. Gerade sind ${free} Grundstücke frei.`;
  }
  a_bringt(c) { const d = this.def(c.types[0]); return d ? d.desc : null; }
  a_kostet(c) {
    const t = c.types[0], d = this.def(t); if (!d) return null;
    if (!d.cost) return `${cap(d.akk)} kostet die Stadtkasse nichts.`;
    const ok = this.s.money >= d.cost;
    return `${cap(d.akk)} kostet ${d.cost} Münzen. Wir haben ${fmtInt(this.s.money)}` + (ok ? ", das reicht!" : `, es fehlen also noch ${Math.ceil(d.cost - this.s.money)}.`);
  }
  a_passiert(c) {
    const t = c.types[0], d = this.def(t); if (!d) return null;
    const cons = this.city.consequence(t);
    if (/abreiss|abriss|zerstoer|weg/.test(c.norm)) return `Wenn wir ${d.akk} abreißen, verlieren wir genau das, was es bringt: ${cons || "seinen Nutzen"}. Ein Teil der Baukosten kommt zurück.`;
    return `Wenn wir ${d.akk} bauen, bekommen wir: ${cons}. ${d.desc.split(". ").slice(-1)[0]}`;
  }
  a_wann_fertig() {
    const b = this.city.buildings.underConstruction(), o = this.s.orders;
    if (!b.length && !o.length) return "Gerade wird nichts gebaut. Schreibt einfach, was als Nächstes kommen soll!";
    const parts = b.map(x => `${this.def(x.type).name} zu ${Math.round(x.progress * 100)} Prozent`);
    return (parts.length ? `Im Bau: ${parts.join(", ")}.` : "") + (o.length ? ` In der Warteliste stehen ${o.length} Aufträge, als Nächstes ${this.def(o[0].type).name}.` : "");
  }
  a_wie_spielen() { return "Ihr baut die Stadt mit euren Kommentaren. Schreibt zum Beispiel Supermarkt, Park, Bus oder Krankenhaus. Jedes Gebäude hat Folgen für Arbeit, Verkehr und Zufriedenheit. Ihr könnt mich auch alles über die Stadt fragen."; }
  a_wer_bist_du() { return `Ich bin ${this.hostName}, die Stimme dieser Stadt. Ich bin ein Computerprogramm und spreche mit der Sprachausgabe des Browsers. Ich kenne alle Zahlen der Stadt, aber ich bin kein Mensch.`; }
  a_wer_gebaut() {
    const t = this.city.topContributor();
    return t ? `Unser fleißigster Stadtplaner ist ${t.nick} mit ${t.builds} Bauaufträgen.` : "Bisher hat noch niemand einen Bauauftrag gegeben. Du könntest der Erste sein!";
  }
  a_zeit() { return `In der Stadt ist es ${this.city.timeText()} Uhr am Tag ${this.s.clock.day}. ${this.city.isNight() ? "Es ist Nacht." : "Es ist Tag."} Ein Stadttag dauert vier echte Minuten.`; }
  a_alter() { return `Unsere Stadt ist ${this.s.clock.day} Stadttage alt und hat schon ${this.s.stats.sessions} Live-Sendungen erlebt.`; }
  a_ereignisse() {
    const h = this.s.history.slice(0, 2);
    return h.length ? `Zuletzt: ${h.map(x => x.text).join(". Davor: ")}.` : "Bisher ist noch nicht viel passiert. Das können wir ändern!";
  }
  a_name_stadt() { return `Unsere Stadt heißt ${this.s.cityName}.`; }
  a_wo(c) {
    const t = c.types[0]; if (!t) return null;
    const b = this.s.buildings.find(x => x.type === t && x.state === "fertig");
    if (!b) return `${cap(this.def(t).akk)} haben wir noch nicht.`;
    return `${cap(this.def(t).der)} steht im ${["ersten", "zweiten", "dritten", "vierten", "fünften", "sechsten"][b.district]} Viertel, ${b.row === "back" ? "in der hinteren Reihe" : "vorne an der Straße"}.`;
  }
  a_licht() { return this.s.lights ? "Die Straßenbeleuchtung ist an." + (this.m.energyRatio < 1 ? " Leider reicht der Strom gerade nicht für alle Lampen." : "") : "Die Straßenbeleuchtung ist aus. Schreibt Licht an, dann schalte ich sie ein."; }
}

const SMALL = /^(Momentan|Wir|Es|Die|Der|Das|Ein|Eine|Einen|In|Im|Am|Weil|Unser|Unsere|Ich|Ehrlich|Zuletzt|Bisher|Gerade|Wenn|Ihr|Eigentlich|Alle|Da|Dafür)\b/;
function lowerFirst(t) { return SMALL.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }

export { NEED_TO_TYPE, NEED_TEXT, FACTOR_LABELS };
