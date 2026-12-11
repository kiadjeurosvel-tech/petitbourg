// BUILDING ENGINE – Grundstücke, Bauaufträge, Baustellen, Aufstockung, Abriss.
import { SLOTS, MAX_DISTRICTS } from "./save-system.js";

export const MAX_PARALLEL = 2;
export const MAX_ORDERS = 8;

export class BuildingEngine {
  constructor(city) { this.city = city; }
  get s() { return this.city.state; }
  get defs() { return this.city.defs; }
  def(type) { return this.defs[type]; }

  count(type, { finished = false } = {}) { return this.s.buildings.filter(b => b.type === type && (!finished || b.state === "fertig")).length; }
  finished() { return this.s.buildings.filter(b => b.state === "fertig"); }
  underConstruction() { return this.s.buildings.filter(b => b.state === "bau"); }

  freeSlot(row) {
    for (let d = 0; d < this.s.districts; d++) {
      // Mitte zuerst bebauen, damit die Stadt kompakt wirkt
      const order = row === "back" ? [1, 2, 0, 3] : [2, 3, 1, 4, 0, 5];
      for (const slot of order) if (!this.s.buildings.some(b => b.district === d && b.row === row && b.slot === slot)) return { district: d, slot };
    }
    return null;
  }
  freeSlots() { let n = 0; for (const row of ["back", "front"]) for (let d = 0; d < this.s.districts; d++) for (let i = 0; i < SLOTS[row]; i++) if (!this.s.buildings.some(b => b.district === d && b.row === row && b.slot === i)) n++; return n; }

  // Bauwunsch eines Zuschauers. Gibt ein Ergebnisobjekt zurück, verändert den Zustand.
  request(type, user, nick, now) {
    const def = this.def(type);
    if (!def || def.buildable === false) return { status: "invalid" };
    const exists = this.count(type) > 0 || this.s.orders.some(o => o.type === type);
    if (def.unique && exists) return { status: "unique" };
    // Gleicher Wunsch kürzlich von jemand anderem? -> Stimmen bündeln statt doppelt bauen
    const recent = this.s.orders.find(o => o.type === type && now - o.at < 45000);
    if (recent) {
      if (!recent.voters.includes(user)) { recent.voters.push(user); recent.votes++; }
      return { status: "merged", order: recent, count: recent.votes };
    }
    let upgrade = null, expanded = false;
    if (!def.infra && !this.freeSlot(def.row)) {
      if (type === "haus") upgrade = this.finished().find(b => b.type === "haus" && b.level < (def.maxLevel || 1));
      if (!upgrade) {
        // Kein Bauland: das Bauamt erschließt automatisch ein neues Viertel (= neue Straße, kostet Grün)
        if (this.s.districts >= MAX_DISTRICTS) return { status: "noSpace" };
        this.s.districts += 1; this.s.roads += 1; expanded = true;
        this.city.emit("district", { auto: true, districts: this.s.districts });
      }
    }
    if (this.s.orders.length >= MAX_ORDERS) return { status: "queueFull" };
    const order = { id: this.s.nextId++, type, by: user, nick, at: now, votes: 1, voters: [user], upgrade: upgrade ? upgrade.id : null };
    const started = this.tryStart(order, now);
    if (started) return { status: upgrade ? "upgrade" : "started", building: started, order, expanded };
    this.s.orders.push(order);
    return { status: "queued", order, expanded, missing: Math.max(0, Math.ceil(def.cost - this.s.money)) };
  }

  tryStart(order, now) {
    const def = this.def(order.type);
    if (def.infra) {
      if (this.s.money < def.cost) return null;
      this.s.money -= def.cost;
      const info = this.city.traffic.apply(order.type);
      const fake = { id: order.id, type: order.type, infra: true, by: order.nick, user: order.by, ...info };
      this.city.emit("infraDone", { building: fake, order });
      return fake;
    }
    if (this.underConstruction().length >= MAX_PARALLEL) return null;
    if (this.s.money < def.cost) return null;
    if (order.upgrade) {
      const b = this.s.buildings.find(x => x.id === order.upgrade && x.state === "fertig");
      if (!b) return null;
      this.s.money -= def.cost;
      b.state = "bau"; b.progress = 0; b.upgrading = true; b.by = order.nick; b.startedAt = now;
      this.city.emit("buildStart", { building: b, order, upgrade: true });
      return b;
    }
    const spot = this.freeSlot(def.row);
    if (!spot) return null;
    this.s.money -= def.cost;
    const b = { id: order.id, type: order.type, district: spot.district, row: def.row, slot: spot.slot, level: 1, state: "bau", progress: 0, by: order.nick, user: order.by, at: now, startedAt: now };
    this.s.buildings.push(b);
    this.city.emit("buildStart", { building: b, order, upgrade: false });
    return b;
  }

  tick(dt, speed, now) {
    for (const b of this.underConstruction()) {
      const def = this.def(b.type);
      b.progress = Math.min(1, b.progress + (dt * speed) / Math.max(1, def.build));
      if (b.progress >= 1) {
        b.state = "fertig"; b.progress = 1; b.finishedAt = now;
        if (b.upgrading) { b.level = Math.min(def.maxLevel || 1, b.level + 1); b.upgrading = false; }
        this.s.stats.built++;
        this.city.emit("buildDone", { building: b });
      }
    }
    // Warteliste abarbeiten: meiste Stimmen zuerst, dann ältester Auftrag
    if (this.s.orders.length) {
      this.s.orders.sort((a, b) => b.votes - a.votes || a.at - b.at);
      for (const o of this.s.orders.slice()) {
        const def = this.def(o.type);
        if (!def) { this.s.orders.splice(this.s.orders.indexOf(o), 1); continue; }
        if (!def.infra && !o.upgrade && !this.freeSlot(def.row)) continue;
        if (this.tryStart(o, now)) this.s.orders.splice(this.s.orders.indexOf(o), 1);
      }
    }
  }

  demolish(type) {
    if (type === "rathaus") return { status: "forbidden" };
    const list = this.finished().filter(b => b.type === type);
    if (!list.length) return { status: "none" };
    if (list.length === 1 && ["supermarkt", "krankenhaus", "schule", "solarpark", "baeckerei"].includes(type)) return { status: "last" };
    const b = list[list.length - 1];
    this.s.buildings.splice(this.s.buildings.indexOf(b), 1);
    this.s.money += Math.round(this.def(type).cost * 0.2);
    this.city.emit("demolished", { building: b });
    return { status: "ok", building: b };
  }

  cancelOrders() { const n = this.s.orders.length; this.s.orders = []; return n; }

  // Admin: sofort bauen, ohne Kosten und Wartezeit
  adminPlace(type, now) {
    const def = this.def(type); if (!def || def.infra) return null;
    if (!this.freeSlot(def.row) && this.s.districts < MAX_DISTRICTS) { this.s.districts += 1; this.s.roads += 1; this.city.emit("district", { auto: true, districts: this.s.districts }); }
    const spot = this.freeSlot(def.row); if (!spot) return null;
    const b = { id: this.s.nextId++, type, district: spot.district, row: def.row, slot: spot.slot, level: 1, state: "bau", progress: 0.9, by: "Admin", user: "admin", at: now, startedAt: now };
    this.s.buildings.push(b);
    this.city.emit("buildStart", { building: b, order: { nick: "Admin", by: "admin", type }, upgrade: false, admin: true });
    return b;
  }
}
