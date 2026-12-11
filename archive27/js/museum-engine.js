// MUSEUM ENGINE — salles, objets, analyse collective et interprétations.

export const FRAGMENT_STEPS = [30, 65, 100];

export class Museum {
  constructor(data) {
    this.rooms = data.rooms;
    this.objects = data.objects;
    this.roomById = Object.fromEntries(this.rooms.map(r => [r.id, r]));
    this.objById = Object.fromEntries(this.objects.map(o => [o.id, o]));
  }
  get count() { return this.objects.length; }
  objectForEpisode(ep) { return this.objects[ep - 1] || null; }
  room(id) { return this.roomById[id]; }
  object(id) { return this.objById[id]; }

  ensure(st, id) {
    if (!st.objects[id]) st.objects[id] = { discovered: false, raw: 0, progress: 0, fragments: [false, false, false], tally: {}, archived: false, reading: null, contributors: {} };
    return st.objects[id];
  }

  // Une contribution d'un archiviste à l'analyse de l'objet.
  // distinct = nombre d'archivistes différents actifs pendant l'épisode (indicateur d'activité).
  contribute(st, id, userId, axis, recognized, distinct) {
    const rec = this.ensure(st, id);
    const n = rec.contributors[userId] || 0;
    rec.contributors[userId] = n + 1;
    // rendements décroissants : un seul archiviste ne peut pas tout faire avancer
    let w = (recognized ? 1 : 0.35) / (1 + 0.35 * n);
    // plafond : un archiviste ne peut apporter que 25 % de l'analyse
    rec.userW = rec.userW || {};
    const used = rec.userW[userId] || 0, cap = need(distinct) * 0.25;
    w = Math.max(0, Math.min(w, cap - used));
    rec.userW[userId] = used + w;
    rec.raw += w;
    if (axis) rec.tally[axis] = (rec.tally[axis] || 0) + w;
    const before = rec.progress;
    rec.progress = Math.min(100, Math.round((rec.raw / need(distinct)) * 100));
    const newFragments = [];
    FRAGMENT_STEPS.forEach((t, i) => { if (!rec.fragments[i] && rec.progress >= t) { rec.fragments[i] = true; newFragments.push(i); } });
    return { before, progress: rec.progress, newFragments };
  }

  // Débloque le fragment suivant (outil administrateur ou fin d'analyse forcée).
  forceFragment(st, id) {
    const rec = this.ensure(st, id);
    const i = rec.fragments.indexOf(false);
    if (i < 0) return null;
    rec.fragments[i] = true;
    rec.progress = Math.max(rec.progress, FRAGMENT_STEPS[i]);
    return i;
  }

  archive(st, id, axis) {
    const rec = this.ensure(st, id);
    const o = this.object(id);
    rec.archived = true;
    rec.reading = o.readings[axis] || o.readings.LIEN;
    rec.readingAxis = axis;
    return rec.reading;
  }

  topContributors(st, id, k = 3, names = {}) {
    const rec = this.ensure(st, id);
    return Object.entries(rec.contributors).sort((a, b) => b[1] - a[1]).slice(0, k).map(([u]) => names[u] || u);
  }
}

// Seuil adaptatif : avec peu d'archivistes, il faut moins de contributions.
export function need(distinct) { return Math.max(8, Math.min(40, Math.round(distinct * 2.5))); }
