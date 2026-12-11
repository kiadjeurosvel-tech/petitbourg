// NARRATIVE ENGINE — phases, anomalies conditionnelles, décisions collectives, fins.
import { dominantAxis } from "./human-learning.js";

export class Narrative {
  constructor(data) {
    this.data = data;
    this.phases = data.phases;
    this.phaseIds = data.phases.map(p => p.id);
  }
  phase(id) { return this.phases.find(p => p.id === id); }
  nextPhaseId(id) {
    const i = this.phaseIds.indexOf(id);
    return i >= 0 && i < this.phaseIds.length - 1 ? this.phaseIds[i + 1] : null;
  }
  revelation(ep) { return this.data.revelations[Math.min(ep, this.data.revelations.length) - 1]; }
  dilemma(ep) { return this.data.dilemmas[ep - 1] || this.data.dilemmas[this.data.dilemmas.length - 1]; }
  branchName(axis) { return axis ? this.data.branches[axis] : "Indéterminée"; }

  // Première anomalie non déclenchée dont la condition est remplie.
  chooseAnomaly(st) {
    const nC = Object.keys(st.concepts).length, nR = Object.keys(st.relations).length;
    for (const a of this.data.anomalies) {
      if (st.anomalies.includes(a.id)) continue;
      const c = a.cond || {};
      if (c.minEpisode && st.episode < c.minEpisode) continue;
      if (c.minConcepts && nC < c.minConcepts) continue;
      if (c.minRelations && nR < c.minRelations) continue;
      if (c.concept && !st.concepts[c.concept]) continue;
      return a;
    }
    return this.data.anomalyFallback;
  }

  // votes : Map(userId -> {axis, w}). Chaque archiviste pèse au plus 1.
  resolveDecision(st, votes) {
    const tally = { LIEN: 0, PERTE: 0, ESPOIR: 0, CONFLIT: 0 };
    for (const v of votes.values()) {
      const tot = Object.values(v).reduce((s, x) => s + x, 0) || 1;
      for (const [a, x] of Object.entries(v)) tally[a] += x / tot;
    }
    const voters = votes.size;
    const axis = voters ? dominantAxis(tally) : dominantAxis(st.axes, "ESPOIR");
    const d = this.dilemma(st.episode);
    return { axis, text: d.options[axis], voters, tally };
  }

  endingKey(st) {
    if (st.understanding < 35) return "INCOMPRISE";
    return dominantAxis(st.axes, "ESPOIR");
  }
  ending(key) { return this.data.endings[key]; }
}
