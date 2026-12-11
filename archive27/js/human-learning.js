// HUMAN LEARNING ENGINE — interprétation déterministe des commentaires.
// Aucune IA externe : dictionnaire de mots-clés, règles de classification, relations.

export const AXES = ["CONFLIT", "ESPOIR", "LIEN", "PERTE"];

export function normalize(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' -]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export class HumanLearning {
  constructor(conceptData, dialogues) {
    this.axes = conceptData.axes;
    this.concepts = conceptData.concepts.map(c => ({
      ...c,
      exact: c.stems.filter(s => s.startsWith("=")).map(s => normalize(s.slice(1))),
      prefix: c.stems.filter(s => !s.startsWith("=")).map(s => normalize(s)),
    }));
    this.byId = Object.fromEntries(this.concepts.map(c => [c.id, c]));
    // les paires spéciales sont stockées triées (a|b avec a < b)
    this.special = {};
    for (const [k, v] of Object.entries(dialogues.relationSpecial || {})) this.special[pairKey(...k.split("|"))] = v;
    this.axisTpl = dialogues.relationAxis || {};
  }

  // Retourne les concepts reconnus dans un texte (2 au maximum, dans l'ordre d'apparition).
  classify(text) {
    const norm = normalize(text);
    if (!norm) return [];
    const words = norm.split(/[ ']+/).filter(Boolean);
    const found = [];
    words.forEach((w, i) => {
      for (const c of this.concepts) {
        if (found.some(f => f.id === c.id)) continue;
        if (c.exact.includes(w) || c.prefix.some(p => p.length >= 3 && w.startsWith(p))) {
          found.push({ id: c.id, pos: i });
        }
      }
    });
    // expressions de plusieurs mots (ex. « au-revoir », « grand-mere ») déjà gérées par les tirets conservés
    return found.sort((a, b) => a.pos - b.pos).slice(0, 2).map(f => f.id);
  }

  concept(id) { return this.byId[id]; }

  // Texte de la relation entre deux concepts (déterministe).
  relationText(a, b) {
    const k = pairKey(a, b);
    if (this.special[k]) return this.special[k];
    const ca = this.byId[a], cb = this.byId[b];
    const [x, y] = [ca, cb].sort((p, q) => (p.axis < q.axis ? -1 : p.axis > q.axis ? 1 : 0));
    const tpl = this.axisTpl[x.axis + "|" + y.axis] || "Relation établie entre {a} et {b}.";
    return tpl.replace("{a}", x.label).replace("{b}", y.label);
  }
}

export function pairKey(a, b) { return a < b ? a + "|" + b : b + "|" + a; }

// Indice de compréhension global (0–100), recalculé à partir de la mémoire.
export function computeUnderstanding(st) {
  const nC = Object.keys(st.concepts).length;
  const relStrength = Object.values(st.relations).reduce((s, r) => s + Math.min(3, r.strength), 0);
  const archived = Object.values(st.objects).filter(o => o.archived).length;
  const v = nC * 1.2 + relStrength * 0.8 + archived * 4 + st.decisions.length * 2;
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function stageOf(u) { return u >= 70 ? 3 : u >= 45 ? 2 : u >= 20 ? 1 : 0; }

export function dominantAxis(tally, fallback = null) {
  let best = null, bv = 0;
  // en cas d'égalité : LIEN > ESPOIR > PERTE > CONFLIT (ordre fixe, donc déterministe)
  for (const a of ["LIEN", "ESPOIR", "PERTE", "CONFLIT"]) { const v = tally[a] || 0; if (v > bv) { bv = v; best = a; } }
  return best || fallback;
}
