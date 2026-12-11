// CITIZEN ENGINE – Zuzug, Wegzug, benannte Einwohner (Follower).

export class CitizenEngine {
  constructor(city) { this.city = city; this.growAcc = 0; this.shrinkAcc = 0; }
  get s() { return this.city.state; }

  tick(dt, speed) {
    const m = this.city.metrics;
    this.growAcc += dt * speed; this.shrinkAcc += dt * speed;
    // Zuzug: nur mit freiem Wohnraum und ordentlicher Stimmung. Bessere Stimmung = schnellerer Zuzug.
    const growEvery = m.happiness >= 70 ? 4 : m.happiness >= 55 ? 6 : 9;
    if (this.growAcc >= growEvery) {
      this.growAcc = 0;
      if (m.freeHousing > 0 && m.happiness >= 45) {
        const n = Math.min(m.freeHousing, m.happiness >= 75 && m.freeHousing > 6 ? 2 : 1);
        this.s.population += n;
        this.city.emit("moveIn", { n });
      }
    }
    // Wegzug bei schlechter Stimmung oder Überbelegung
    if (this.shrinkAcc >= 10) {
      this.shrinkAcc = 0;
      const crowded = this.s.population > m.housing + 4;
      if ((m.happiness < 30 || crowded) && this.s.population > 6) {
        this.s.population -= 1;
        this.city.emit("moveOut", { reason: crowded ? "wohnung" : "stimmung" });
      }
    }
  }

  addFollower(name, now) {
    const clean = String(name || "Gast").slice(0, 24);
    const known = this.s.citizens.find(c => c.name.toLowerCase() === clean.toLowerCase());
    if (known) return { added: false, citizen: known };
    const c = { name: clean, since: now };
    this.s.citizens.push(c);
    if (this.s.citizens.length > 500) this.s.citizens.shift();
    this.s.population += 1;
    return { added: true, citizen: c, homeless: this.city.metrics.freeHousing <= 0 };
  }
}
