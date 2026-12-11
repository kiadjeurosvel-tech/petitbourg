// TRAFFIC ENGINE – Busse, Autos, Straßen, neue Viertel und die Verkehrsbelastung.
import { MAX_DISTRICTS } from "./save-system.js";

export class TrafficEngine {
  constructor(city) { this.city = city; }
  get s() { return this.city.state; }

  // Wird vom Building Engine bei Infrastruktur-Aufträgen aufgerufen.
  apply(type) {
    if (type === "bus") { this.s.buses = Math.min(30, this.s.buses + 1); return { n: this.s.buses }; }
    if (type === "auto") { this.s.cars = Math.min(60, this.s.cars + 1); return { n: this.s.cars }; }
    if (type === "strasse") {
      this.s.roads += 1;
      let district = false;
      // Kein Bauland mehr? Dann erschließt die Straße ein neues Viertel.
      if (this.city.buildings.freeSlots() <= 1 && this.s.districts < MAX_DISTRICTS) { this.s.districts += 1; district = true; }
      return { n: this.s.roads, district };
    }
    return {};
  }

  // Verkehrsmodell: Nachfrage (Einwohner, Autos, Gebäude) minus Entlastung (Bus, Bahn) gegen Straßenkapazität.
  compute(sum, pop, extra = 0) {
    const demand = pop * 0.35 + this.s.cars * 1.5 + sum.traffic + extra * pop;
    const relief = Math.min(demand * 0.7, this.s.buses * 8 + sum.mobility * 0.5);
    const capacity = 30 + this.s.roads * 35 + (this.s.districts - 1) * 10;
    const load = Math.max(0, demand - relief) / capacity;
    return { demand, relief, capacity, load };
  }
}
