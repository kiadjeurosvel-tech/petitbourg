// VISUAL ENGINE – animierte Miniaturstadt im Canvas (1920×1080, flacher 2D-Stil mit dicken Konturen).
import { seededRand, clamp } from "./util.js";
import { SLOTS, MAX_DISTRICTS } from "./save-system.js";

const W = 1920, H = 1080, DW = 1200;
const INK = "#2d2a32";
const Y = { back: 560, road0: 582, road1: 690, front: 885, walkBack: 575, walkFront: 708 };
const LANES = [616, 662];
const SKIN = ["#f6d2b4", "#e8b48f", "#c98e62", "#8d5a3b", "#f3c9a6"];
const SHIRT = ["#ef6f6c", "#7fb6e8", "#8fd3a8", "#f4b630", "#c7b3ec", "#f6a35c", "#5c7fd1", "#e78fb3"];
const CAR = ["#ef6f6c", "#7fb6e8", "#f4b630", "#8fd3a8", "#c7b3ec", "#f6a35c", "#ffffff", "#5ab3b0"];
const HOUSE = ["#f6b4b4", "#b9e3c6", "#c7b3ec", "#ffd9a8", "#bfe0f5", "#f8e29a"];

// Gebäudemaße (Breite, Höhe) – Höhe von Wohnhäusern wächst mit Stockwerken
const SIZE = { haus: [130, 110], wohnblock: [200, 285], supermarkt: [170, 112], baeckerei: [140, 112], restaurant: [150, 112], kita: [150, 100], schule: [230, 205], krankenhaus: [232, 255], park: [170, 60], spielplatz: [160, 70], buero: [190, 305], fabrik: [240, 170], solarpark: [240, 85], polizei: [150, 122], feuerwehr: [160, 130], kino: [220, 190], bahnhof: [240, 175], rathaus: [230, 225] };

export class Visual {
  constructor(canvas, city) {
    this.c = canvas; this.g = canvas.getContext("2d"); this.city = city;
    this.t = 0; this.last = 0; this.cam = { x: -360, target: -360, focusUntil: 0, pan: 0 };
    this.walkers = []; this.cars = []; this.clouds = []; this.parts = []; this.bubbles = []; this.bounce = new Map();
    this.hideChat = false; this.speedFx = 1;
    const r = seededRand(7);
    for (let i = 0; i < 7; i++) this.clouds.push({ x: r() * W * 1.5, y: 150 + r() * 260, s: 0.6 + r() * 0.8, v: 6 + r() * 10 });
    this.stars = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * 520, s: r() * 2 + 1 }));
    this.loop = this.loop.bind(this);
  }
  start() { requestAnimationFrame(this.loop); }

  // ---------- Welt ----------
  get open() { return this.city.state.districts; }
  worldW() { return this.open * DW; }
  slotRect(b) {
    const [w0, h0] = SIZE[b.type] || [150, 120];
    const x0 = b.district * DW;
    const cx = b.row === "back" ? x0 + 160 + b.slot * 280 : x0 + 125 + b.slot * 190;
    const h = b.type === "haus" ? h0 + ((b.level || 1) - 1) * 55 : h0;
    return { cx, x: cx - w0 / 2, w: w0, h, base: b.row === "back" ? Y.back : Y.front };
  }
  focus(x, ms = 7000) { this.cam.focusX = x; this.cam.focusUntil = performance.now() + ms; }
  toScreen(wx) { return wx - this.cam.x; }

  // ---------- Effekte (von main.js aufgerufen) ----------
  onBuildStart(b) { const r = this.slotRect(b); this.focus(r.cx, 9000); this.burst(r.cx, r.base - 10, "dust", 14); }
  onBuildDone(b) { const r = this.slotRect(b); this.focus(r.cx, 6000); this.bounce.set(b.id, performance.now()); this.burst(r.cx, r.base - r.h / 2, "confetti", 50); this.burst(r.cx, r.base - r.h - 10, "coin", 8); }
  onDemolish(b) { const r = this.slotRect(b); this.burst(r.cx, r.base - 30, "dust", 30); }
  onDistrict() { this.focus(this.worldW() - DW / 2, 9000); this.burst(this.worldW() - DW / 2, Y.road0 + 50, "confetti", 40); }
  coins(n = 6) { const cx = this.cam.x + W / 2; this.burst(cx + (Math.random() - 0.5) * 600, 520, "coin", n); }
  fireworks(n = 6) { for (let i = 0; i < n; i++) setTimeout(() => this.burst(this.cam.x + 300 + Math.random() * 1300, 200 + Math.random() * 200, "firework", 46), i * 420); }
  hearts(n = 4) { for (let i = 0; i < n; i++) this.parts.push({ k: "heart", x: this.cam.x + W - 380 + Math.random() * 120, y: 980, vx: (Math.random() - 0.5) * 30, vy: -120 - Math.random() * 60, life: 2.2, max: 2.2 }); }
  bubble(text, who, target) {
    if (this.hideChat) return;
    let x = this.cam.x + W / 2, y = 560;
    if (target) { const r = this.slotRect(target); x = r.cx; y = r.base - r.h - 40; }
    // nicht übereinander stapeln: bei Nachbarn nach oben ausweichen
    for (let i = 0; i < 4 && this.bubbles.some(b => Math.abs(b.x - x) < 360 && Math.abs(b.y - y) < 80); i++) y -= 84;
    this.bubbles.push({ text: String(text).slice(0, 34), who: String(who || "").slice(0, 20), x, y, born: performance.now(), life: 5000 });
    if (this.bubbles.length > 4) this.bubbles.shift();
  }
  addCitizen(name) {
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? this.cam.x - 30 : this.cam.x + W + 30;
    this.walkers.push(this.makeWalker(x, fromLeft ? 1 : -1, "front", name));
  }

  burst(x, y, k, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = k === "firework" ? 180 + Math.random() * 120 : k === "dust" ? 40 + Math.random() * 60 : 120 + Math.random() * 200;
      this.parts.push({ k, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (k === "coin" ? 220 : k === "confetti" ? 160 : 0), life: k === "dust" ? 1.2 : k === "firework" ? 1.6 : 2.2, max: k === "dust" ? 1.2 : 2.2, c: SHIRT[i % SHIRT.length], r: k === "dust" ? 10 + Math.random() * 14 : 6, rot: Math.random() * 6 });
    }
    if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500);
  }

  makeWalker(x, dir, lane, name) {
    const r = Math.random;
    return { x, dir, lane, v: 34 + r() * 26, skin: SKIN[Math.floor(r() * SKIN.length)], shirt: SHIRT[Math.floor(r() * SHIRT.length)], hair: ["#3b2a20", "#6b4a2b", "#d9b35b", "#222", "#a0522d"][Math.floor(r() * 5)], ph: r() * 6, name: name || null, labelUntil: name ? performance.now() + 45000 : 0, pause: 0 };
  }

  // ---------- Simulation der Figuren ----------
  syncAgents(dt) {
    const s = this.city.state, m = this.city.metrics, ww = this.worldW();
    const wantWalk = Math.round(clamp(4 + s.population / 2.5, 4, 46));
    while (this.walkers.filter(w => !w.name || w.labelUntil < performance.now()).length < wantWalk) this.walkers.push(this.makeWalker(Math.random() * ww, Math.random() < 0.5 ? 1 : -1, Math.random() < 0.55 ? "front" : "back"));
    if (this.walkers.length > wantWalk + 12) this.walkers.splice(0, this.walkers.length - wantWalk - 12);
    const wantCars = Math.round(clamp(s.cars + s.population / 9 + (m.trafficLoad > 1 ? 6 : 0), 2, 30));
    const nCars = this.cars.filter(c => c.type !== "bus").length, nBus = this.cars.filter(c => c.type === "bus").length;
    if (nCars < wantCars) this.cars.push(this.makeCar("car"));
    else if (nCars > wantCars + 2) { const i = this.cars.findIndex(c => c.type !== "bus"); if (i >= 0) this.cars.splice(i, 1); }
    if (nBus < Math.min(10, s.buses)) this.cars.push(this.makeCar("bus"));
    else if (nBus > s.buses) { const i = this.cars.findIndex(c => c.type === "bus"); if (i >= 0) this.cars.splice(i, 1); }

    const fx = this.city.effects, speed = this.speedFx = fx.speed;
    const jam = clamp(m.trafficLoad - 0.75, 0, 1.2);
    const minX = -260, maxX = ww + 260;
    // Fahrzeuge: Abstand halten -> echter Stau, wenn die Straßen voll sind
    for (const lane of [0, 1]) {
      const list = this.cars.filter(c => c.lane === lane).sort((a, b) => lane === 0 ? b.x - a.x : a.x - b.x);
      list.forEach((c, i) => {
        const dir = lane === 0 ? 1 : -1;
        let v = c.base * (1 - jam * 0.75) * speed;
        if (c.type === "bus") {
          const stop = this.busStops().find(sx => Math.abs(sx - c.x) < 8 && c.cool <= 0);
          if (stop !== undefined) { c.wait = 2.2; c.cool = 6; }
          c.cool -= dt;
          if (c.wait > 0) { c.wait -= dt; v = 0; }
        }
        const ahead = list[i - 1];
        if (ahead) { const gap = (ahead.x - c.x) * dir - (ahead.len + c.len) / 2; if (gap < 18) v = Math.min(v, Math.max(0, gap) * 2); }
        c.brake = v < c.base * 0.5;
        c.x += v * dir * dt;
        if (c.x > maxX) c.x = minX; if (c.x < minX) c.x = maxX;
      });
    }
    for (const w of this.walkers) {
      if (w.pause > 0) { w.pause -= dt; continue; }
      w.x += w.dir * w.v * dt * Math.min(speed, 1.6); w.ph += dt * 9;
      if (Math.random() < 0.002) w.pause = 1 + Math.random() * 2;
      if (w.x < -60) w.x = ww + 50; if (w.x > ww + 60) w.x = -50;
    }
  }
  makeCar(type) {
    const lane = Math.random() < 0.5 ? 0 : 1, ww = this.worldW();
    let x = Math.random() * ww;
    for (let tries = 0; tries < 10 && this.cars.some(c => c.lane === lane && Math.abs(c.x - x) < 120); tries++) x = Math.random() * ww;
    return { type, lane, x, base: type === "bus" ? 70 : 95 + Math.random() * 50, color: type === "bus" ? "#f4c430" : CAR[Math.floor(Math.random() * CAR.length)], len: type === "bus" ? 150 : 84, wait: 0, cool: 0, taxi: type === "car" && Math.random() < 0.08 };
  }
  busStops() { const out = []; if (!this.city.state.buses) return out; for (let d = 0; d < this.open; d++) out.push(d * DW + 600); return out; }

  // ---------- Hauptschleife ----------
  loop(ts) {
    const dt = Math.min(0.05, (ts - (this.last || ts)) / 1000); this.last = ts; this.t += dt;
    try { this.update(dt, ts); this.draw(ts); } catch (e) { console.error("[Visual]", e); }
    requestAnimationFrame(this.loop);
  }
  update(dt, ts) {
    this.syncAgents(dt);
    // Kamera: Fokus auf Ereignis, sonst langsame Fahrt über die ganze Stadt
    const ww = this.worldW();
    let target;
    if (ww <= W - 200) target = ww / 2 - W / 2;
    else if (ts < this.cam.focusUntil) target = this.cam.focusX - W / 2;
    else { this.cam.pan += dt * 0.12; const span = ww - W + 300; target = -150 + (Math.sin(this.cam.pan) * 0.5 + 0.5) * span; }
    if (ww > W - 200) target = clamp(target, -300, ww - W + 300);
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 1.4);
    for (const c of this.clouds) { c.x += c.v * dt * this.speedFx; if (c.x > W + 300) c.x = -300; }
    for (const p of this.parts) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === "coin" || p.k === "confetti") p.vy += 420 * dt;
      if (p.k === "firework") { p.vy += 60 * dt; p.vx *= 0.98; }
      if (p.k === "smoke") { p.vx += 8 * dt; p.r += dt * 10; }
      if (p.k === "rain") { if (p.y > Y.front) p.life = 0; }
      p.rot += dt * 6;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    this.bubbles = this.bubbles.filter(b => ts - b.born < b.life);
    // Wetter
    const fx = this.city.effects;
    if (fx.weather === "regen" || fx.weather === "sturm") for (let i = 0; i < (fx.weather === "sturm" ? 9 : 5); i++) this.parts.push({ k: "rain", x: this.cam.x + Math.random() * (W + 200), y: -20, vx: fx.weather === "sturm" ? -260 : -60, vy: 900, life: 2, max: 2, r: 1, rot: 0 });
    if (fx.weather === "fest" && Math.random() < dt * 0.9) this.burst(this.cam.x + 300 + Math.random() * 1300, 180 + Math.random() * 220, "firework", 36);
  }

  // ---------- Zeichnen ----------
  draw(ts) {
    const g = this.g, s = this.city.state, m = this.city.metrics, fx = this.city.effects;
    const minute = s.clock.minute, night = nightAmount(minute);
    g.save();
    this.drawSky(g, minute, night, fx);
    g.translate(-Math.round(this.cam.x), 0);
    this.drawHills(g);
    this.drawGround(g);
    this.drawTreesBack(g);
    const blds = s.buildings.slice().sort((a, b) => (a.row === "back" ? 0 : 1) - (b.row === "back" ? 0 : 1));
    for (const b of blds) if (b.row === "back") this.drawBuilding(g, b, ts);
    this.drawRoad(g);
    for (const w of this.walkers) if (w.lane === "back") this.drawWalker(g, w, Y.walkBack);
    for (const c of this.cars.filter(c => c.lane === 0)) this.drawCar(g, c, LANES[0], night);
    for (const c of this.cars.filter(c => c.lane === 1)) this.drawCar(g, c, LANES[1], night);
    for (const w of this.walkers) if (w.lane === "front") this.drawWalker(g, w, Y.walkFront);
    this.drawLamps(g, false);
    this.drawFrontGround(g);
    for (const b of blds) if (b.row === "front") this.drawBuilding(g, b, ts);
    this.drawFutureLand(g);
    // Nacht: abdunkeln, danach Lichter darüber
    const dark = fx.blackout ? Math.max(night, 0.25) : night;
    if (dark > 0.01) {
      g.fillStyle = `rgba(20,24,64,${0.55 * dark})`; g.fillRect(this.cam.x - 10, 0, W + 20, H);
      this.drawLights(g, dark, fx, m, ts);
    }
    this.drawParticles(g);
    this.drawWalkerLabels(g);
    this.drawBubbles(g, ts);
    g.restore();
  }

  drawSky(g, minute, night, fx) {
    const day = 1 - night;
    const grd = g.createLinearGradient(0, 0, 0, Y.back);
    grd.addColorStop(0, mix("#9fd6f2", "#1b2350", night)); grd.addColorStop(1, mix("#e3f4fb", "#3a3f75", night));
    if (fx.weather === "regen" || fx.weather === "sturm") { grd.addColorStop(0, mix("#a9b6c2", "#1b2350", night)); }
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    if (night > 0.3) { g.fillStyle = `rgba(255,255,255,${(night - 0.3) * 1.2})`; for (const st of this.stars) g.fillRect(st.x, st.y, st.s, st.s); }
    // Sonne/Mond auf einem Bogen
    const p = ((minute - 360 + 1440) % 1440) / 1440;            // 0 = 6 Uhr
    const isSun = minute >= 360 && minute < 1170;
    const a = isSun ? (minute - 360) / 810 : ((minute - 1170 + 1440) % 1440) / 630;
    const sx = 260 + a * 1400, sy = 470 - Math.sin(a * Math.PI) * 330;
    g.lineWidth = 4; g.strokeStyle = INK;
    if (isSun) { g.fillStyle = "rgba(255,230,120,.35)"; circle(g, sx, sy, 70); g.fill(); g.fillStyle = "#ffd76a"; circle(g, sx, sy, 48); g.fill(); }
    else { g.fillStyle = "#f6f1d5"; circle(g, sx, sy, 40); g.fill(); g.fillStyle = mix("#9fd6f2", "#1b2350", night); circle(g, sx + 18, sy - 10, 34); g.fill(); }
    void p;
    // Wolken (Parallaxe ohne Kamera)
    for (const c of this.clouds) this.drawCloud(g, c.x, c.y, c.s, fx.weather === "regen" || fx.weather === "sturm" ? "#c9d1da" : mix("#ffffff", "#8c90b5", night));
  }
  drawCloud(g, x, y, s, col) {
    g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.strokeStyle = "rgba(45,42,50,.18)"; g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 34, Math.PI * 0.5, Math.PI * 1.5); g.arc(40, -26, 40, Math.PI, 0); g.arc(92, -8, 32, Math.PI * 1.3, Math.PI * 0.5); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  drawHills(g) {
    const x0 = this.cam.x * 0.6 - 400; // Parallaxe
    g.save(); g.translate(this.cam.x - x0 - 400 + 400, 0);
    g.restore();
    const from = Math.floor((this.cam.x - 400) / 520) * 520;
    for (let x = from; x < this.cam.x + W + 600; x += 520) {
      const off = (x / 520) % 2 ? 40 : 0;
      g.fillStyle = "#b5dfa8"; g.beginPath(); g.ellipse(x + 260, Y.back + 20 - off * 0.3, 380, 150 - off, 0, Math.PI, 0); g.fill();
    }
    g.fillStyle = "#cfe9c0"; g.fillRect(this.cam.x - 10, Y.back - 22, W + 20, 30);
  }
  drawGround(g) {
    const L = this.cam.x - 10, R = W + 20;
    g.fillStyle = "#d9d2c5"; g.fillRect(L, Y.back - 2, R, Y.road0 - Y.back + 2);            // hinterer Gehweg
    g.fillStyle = "#c9c1b3"; for (let x = Math.floor(L / 60) * 60; x < L + R; x += 60) g.fillRect(x, Y.back - 2, 3, Y.road0 - Y.back);
  }
  drawRoad(g) {
    const L = this.cam.x - 10, R = W + 20;
    g.fillStyle = "#5d5f6a"; g.fillRect(L, Y.road0, R, Y.road1 - Y.road0);
    g.fillStyle = "#4c4e58"; g.fillRect(L, Y.road0, R, 6); g.fillRect(L, Y.road1 - 6, R, 6);
    g.fillStyle = "#f5f0e0"; const mid = (Y.road0 + Y.road1) / 2;
    for (let x = Math.floor(L / 80) * 80; x < L + R; x += 80) g.fillRect(x, mid - 3, 44, 6);
    // Zebrastreifen / Ampeln für zusätzliche Straßen
    const s = this.city.state, extra = Math.max(0, s.roads - (s.districts - 1));
    for (let i = 0; i < Math.min(extra, this.open * 2); i++) {
      const x = (i % this.open) * DW + (i < this.open ? 410 : 790);
      g.fillStyle = "#f5f0e0"; for (let k = 0; k < 6; k++) g.fillRect(x + k * 14, Y.road0 + 10, 8, Y.road1 - Y.road0 - 20);
      this.drawTrafficLight(g, x - 14, Y.road0 - 2);
    }
    // Querstraßen an Viertelgrenzen
    for (let d = 1; d < this.open; d++) { const x = d * DW; g.fillStyle = "#5d5f6a"; g.fillRect(x - 32, Y.road1, 64, Y.front + 20 - Y.road1); g.fillStyle = "#f5f0e0"; for (let y = Y.road1 + 30; y < Y.front; y += 50) g.fillRect(x - 3, y, 6, 26); }
    // Bushaltestellen
    for (const x of this.busStops()) { line(g, x, Y.back - 8, x, Y.back - 80, INK, 5); g.fillStyle = "#59b36f"; g.strokeStyle = INK; g.lineWidth = 3; roundRect(g, x - 22, Y.back - 112, 44, 36, 8); g.fill(); g.stroke(); txt(g, "H", x, Y.back - 86, 26, "#ffd76a"); }
  }
  drawTrafficLight(g, x, y) { line(g, x, y, x, y - 70, INK, 5); g.fillStyle = INK; roundRect(g, x - 11, y - 112, 22, 50, 6); g.fill(); const red = (this.t % 8) < 4; g.fillStyle = red ? "#ff5a5a" : "#4b3a3a"; circle(g, x, y - 100, 6); g.fill(); g.fillStyle = red ? "#2e4b33" : "#58e07a"; circle(g, x, y - 76, 6); g.fill(); }
  drawFrontGround(g) {
    const L = this.cam.x - 10, R = W + 20;
    g.fillStyle = "#d9d2c5"; g.fillRect(L, Y.road1, R, 32);
    g.fillStyle = "#c9c1b3"; for (let x = Math.floor(L / 60) * 60; x < L + R; x += 60) g.fillRect(x, Y.road1, 3, 32);
    g.fillStyle = "#9fd58f"; g.fillRect(L, Y.road1 + 32, R, H - Y.road1);
    g.fillStyle = "#8cc77c"; for (let x = Math.floor(L / 40) * 40; x < L + R; x += 40) { g.fillRect(x + ((x / 40) % 3) * 6, Y.front + 26 + ((x / 40) % 2) * 30, 14, 4); }
    // Querstraßen über das Gras neu zeichnen
    for (let d = 1; d < this.open; d++) { const x = d * DW; g.fillStyle = "#5d5f6a"; g.fillRect(x - 32, Y.road1 + 32, 64, H); g.fillStyle = "#f5f0e0"; for (let y = Y.road1 + 50; y < H; y += 50) g.fillRect(x - 3, y, 6, 26); }
  }
  drawTreesBack(g) {
    // Bäume zwischen den Gebäuden; Anzahl folgt der Grünfläche (Straßen und Fabriken kosten Bäume)
    const m = this.city.metrics, n = Math.round(clamp(m.green, 0, 60));
    let k = 0;
    for (let d = 0; d < this.open && k < n; d++) for (const off of [20, 300, 580, 860, 1140, 160, 440, 720, 1000]) {
      if (k >= n) break; k++;
      this.drawTree(g, d * DW + off, Y.back - 2, 0.75 + ((off * 7 + d) % 5) * 0.06, (off + d) % 3);
    }
  }
  drawTree(g, x, y, s, kind = 0) {
    const sway = Math.sin(this.t * 1.6 + x * 0.05) * 3 * (this.city.effects.weather === "sturm" ? 4 : 1);
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = "#8a5a3b"; g.strokeStyle = INK; g.lineWidth = 4; g.fillRect(-7, -46, 14, 46); g.strokeRect(-7, -46, 14, 46);
    g.fillStyle = ["#6cc06f", "#59b36f", "#83cf7a"][kind];
    g.beginPath();
    if (kind === 1) { g.moveTo(-36 + sway, -40); g.lineTo(sway * 1.4, -140); g.lineTo(36 + sway, -40); g.closePath(); }
    else { g.arc(sway, -84, 40, 0, Math.PI * 2); }
    g.fill(); g.stroke(); g.restore();
  }
  drawFutureLand(g) {
    // noch nicht erschlossene Viertel: Wiese mit Schild "Bauland"
    const ww = this.worldW();
    if (this.open >= MAX_DISTRICTS) return;
    const x = ww + 230;
    if (x > this.cam.x - 200 && x < this.cam.x + W + 200) {
      line(g, x, Y.front - 10, x, Y.front - 90, "#8a5a3b", 8);
      g.fillStyle = "#fffaf0"; g.strokeStyle = INK; g.lineWidth = 4; roundRect(g, x - 85, Y.front - 150, 170, 64, 10); g.fill(); g.stroke();
      txt(g, "BAULAND", x, Y.front - 108, 26, INK);
    }
  }

  drawLamps(g) {
    for (let x = Math.floor((this.cam.x - 100) / 300) * 300 + 150; x < this.cam.x + W + 100; x += 300) {
      line(g, x, Y.road1 + 6, x, Y.road1 - 92, INK, 5); g.fillStyle = "#3e3b45"; roundRect(g, x - 14, Y.road1 - 104, 28, 16, 6); g.fill();
    }
  }
  drawLights(g, dark, fx, m, ts) {
    const s = this.city.state;
    const lit = s.lights && !fx.blackout && (m.energyRatio >= 1 || Math.sin(ts / 90) > -0.2);
    g.save(); g.globalCompositeOperation = "lighter";
    if (lit) for (let x = Math.floor((this.cam.x - 100) / 300) * 300 + 150; x < this.cam.x + W + 100; x += 300) {
      const r = g.createRadialGradient(x, Y.road1 - 90, 4, x, Y.road1 - 40, 150);
      r.addColorStop(0, `rgba(255,220,130,${0.85 * dark})`); r.addColorStop(1, "rgba(255,220,130,0)");
      g.fillStyle = r; g.beginPath(); g.moveTo(x - 18, Y.road1 - 96); g.lineTo(x + 18, Y.road1 - 96); g.lineTo(x + 110, Y.road1 + 30); g.lineTo(x - 110, Y.road1 + 30); g.closePath(); g.fill();
    }
    for (const c of this.cars) {
      if (c.x < this.cam.x - 200 || c.x > this.cam.x + W + 200) continue;
      const y = LANES[c.lane] - 14, dir = c.lane === 0 ? 1 : -1, hx = c.x + dir * c.len / 2;
      const r = g.createRadialGradient(hx, y, 2, hx, y, 110);
      r.addColorStop(0, `rgba(255,240,190,${0.55 * dark})`); r.addColorStop(1, "rgba(255,240,190,0)");
      g.fillStyle = r; g.beginPath(); g.moveTo(hx, y - 4); g.lineTo(hx + dir * 110, y - 26); g.lineTo(hx + dir * 110, y + 22); g.closePath(); g.fill();
    }
    g.restore();
    // Fenster (warmes Licht, normale Deckkraft)
    if (!fx.blackout && this.windows) for (const b of s.buildings) {
      if (b.state !== "fertig" || !this.windows[b.id]) continue;
      g.fillStyle = `rgba(255,206,100,${0.95 * dark})`;
      for (const w of this.windows[b.id]) if (((b.id * 13 + w[4]) % 7) < 5) g.fillRect(w[0], w[1], w[2], w[3]);
    }
    if (lit) for (let x = Math.floor((this.cam.x - 100) / 300) * 300 + 150; x < this.cam.x + W + 100; x += 300) { g.fillStyle = "#ffe9a0"; roundRect(g, x - 12, Y.road1 - 92, 24, 10, 4); g.fill(); }
  }

  // ---------- Gebäude ----------
  drawBuilding(g, b, ts) {
    const r = this.slotRect(b);
    if (r.x + r.w < this.cam.x - 50 || r.x > this.cam.x + W + 50) return;
    const def = this.city.defs[b.type] || {};
    g.save();
    if (b.state === "bau") { this.drawConstruction(g, b, r, ts); g.restore(); return; }
    const bt = this.bounce.get(b.id);
    if (bt && ts - bt < 700) { const k = (ts - bt) / 700, sc = 1 + Math.sin(k * Math.PI) * 0.12; g.translate(r.cx, r.base); g.scale(1 / sc + 0.1 * (1 - k) * 0, sc); g.translate(-r.cx, -r.base); }
    // Weg zum Gehweg für die vordere Reihe
    if (b.row === "front") { g.fillStyle = "#e6dfd1"; g.fillRect(r.cx - 14, Y.road1 + 30, 28, r.base - Y.road1 - 30); }
    const draw = DRAW[b.type] || DRAW._;
    this.windows = this.windows || {};
    const wins = [];
    draw.call(this, g, r, b, def, wins);
    this.windows[b.id] = wins;
    g.restore();
  }
  drawConstruction(g, b, r, ts) {
    const p = b.progress, h = r.h * Math.max(0.08, p);
    // Fundament + Bauzaun
    g.fillStyle = "#b8a58c"; g.fillRect(r.x - 8, r.base - 10, r.w + 16, 10);
    // Rohbau wächst von unten
    g.save(); g.beginPath(); g.rect(r.x - 20, r.base - h, r.w + 40, h); g.clip();
    g.globalAlpha = 0.55; (DRAW[b.type] || DRAW._).call(this, g, r, b, this.city.defs[b.type] || {}, []); g.globalAlpha = 1;
    g.restore();
    // Gerüst
    g.strokeStyle = "#c98b3a"; g.lineWidth = 4;
    for (let x = r.x; x <= r.x + r.w + 1; x += r.w / 4) line(g, x, r.base, x, r.base - h - 10, "#c98b3a", 4);
    for (let y = r.base; y > r.base - h - 10; y -= 36) line(g, r.x - 4, y, r.x + r.w + 4, y, "#c98b3a", 3);
    // Bauzaun gelb-schwarz
    for (let x = r.x - 10; x < r.x + r.w + 10; x += 24) { g.fillStyle = (x / 24) % 2 < 1 ? "#f4c430" : INK; g.fillRect(x, r.base - 22, 12, 22); }
    // Kran (nur hintere Reihe)
    if (b.row === "back") {
      const cx = r.x + r.w + 30, top = r.base - r.h - 90;
      line(g, cx, r.base, cx, top, "#e2a72e", 8);
      for (let y = r.base; y > top; y -= 26) line(g, cx - 8, y, cx + 8, y - 26, "#e2a72e", 3);
      const arm = r.w + 60, sw = Math.sin(ts / 900) * 0.15;
      g.save(); g.translate(cx, top); g.rotate(sw); line(g, 30, 0, -arm, 0, "#e2a72e", 8);
      const hx = -arm * (0.4 + 0.3 * Math.sin(ts / 1300)); line(g, hx, 0, hx, 80 + h * 0.2, INK, 2); g.fillStyle = "#c98b3a"; g.fillRect(hx - 14, 80 + h * 0.2, 28, 16); g.restore();
    }
    // Fortschritt
    g.fillStyle = "#fffaf0"; g.strokeStyle = INK; g.lineWidth = 4; roundRect(g, r.cx - 52, r.base - h - 64, 104, 42, 12); g.fill(); g.stroke();
    txt(g, Math.round(p * 100) + " %", r.cx, r.base - h - 34, 26, INK);
    if (Math.random() < 0.08) this.parts.push({ k: "dust", x: r.cx + (Math.random() - 0.5) * r.w, y: r.base - 10, vx: (Math.random() - 0.5) * 30, vy: -30, life: 1, max: 1, r: 10, rot: 0 });
  }

  drawCar(g, c, y, night) {
    const x = c.x, dir = c.lane === 0 ? 1 : -1;
    if (x < this.cam.x - 200 || x > this.cam.x + W + 200) return;
    g.save(); g.translate(x, y); g.scale(dir, 1);
    g.strokeStyle = INK; g.lineWidth = 4;
    if (c.type === "bus") {
      g.fillStyle = c.color; roundRect(g, -75, -58, 150, 54, 12); g.fill(); g.stroke();
      g.fillStyle = "#cfeaf7"; for (let i = 0; i < 5; i++) { roundRect(g, -64 + i * 25, -50, 20, 20, 4); g.fill(); g.stroke(); }
      g.fillStyle = INK; g.fillRect(48, -50, 16, 40);
      g.save(); g.scale(dir, 1); txt(g, "BUS", -10 * dir, -14, 16, INK); g.restore();
      this.wheel(g, -46, -4); this.wheel(g, 46, -4);
    } else {
      g.fillStyle = c.taxi ? "#f6d33c" : c.color;
      roundRect(g, -42, -30, 84, 26, 10); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-24, -30); g.lineTo(-14, -50); g.lineTo(16, -50); g.lineTo(28, -30); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#cfeaf7"; g.beginPath(); g.moveTo(-16, -32); g.lineTo(-10, -46); g.lineTo(0, -46); g.lineTo(0, -32); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(4, -32); g.lineTo(4, -46); g.lineTo(13, -46); g.lineTo(21, -32); g.closePath(); g.fill();
      if (c.taxi) { g.fillStyle = INK; g.fillRect(-8, -58, 16, 8); }
      this.wheel(g, -24, -4); this.wheel(g, 24, -4);
    }
    if (c.brake || night > 0.3) { g.fillStyle = c.brake ? "#ff4040" : "#a33"; g.fillRect(c.type === "bus" ? -78 : -45, -26, 6, 10); }
    g.restore();
  }
  wheel(g, x, y) { g.fillStyle = INK; circle(g, x, y, 11); g.fill(); g.fillStyle = "#bbb"; circle(g, x, y, 4); g.fill(); }

  drawWalker(g, w, y) {
    if (w.x < this.cam.x - 40 || w.x > this.cam.x + W + 40) return;
    const step = w.pause > 0 ? 0 : Math.sin(w.ph);
    g.save(); g.translate(w.x, y); g.strokeStyle = INK; g.lineWidth = 3;
    line(g, -3, -14, -3 - step * 6, 0, INK, 4); line(g, 3, -14, 3 + step * 6, 0, INK, 4);
    g.fillStyle = w.shirt; roundRect(g, -9, -36, 18, 24, 7); g.fill(); g.stroke();
    g.fillStyle = w.skin; circle(g, 0, -46, 10); g.fill(); g.stroke();
    g.fillStyle = w.hair; g.beginPath(); g.arc(0, -48, 10, Math.PI, 0); g.fill();
    if (w.name && w.labelUntil > performance.now()) { g.fillStyle = "#ffd76a"; circle(g, 0, -66, 6); g.fill(); g.stroke(); }
    g.restore();
  }
  drawWalkerLabels(g) {
    if (this.hideChat) return;
    const now = performance.now();
    for (const w of this.walkers) if (w.name && w.labelUntil > now) {
      const y = w.lane === "back" ? Y.walkBack : Y.walkFront;
      const x = clamp(w.x, this.cam.x + 460, this.cam.x + W - 460);
      g.font = "800 24px Nunito, Segoe UI, sans-serif"; const tw = g.measureText(w.name).width + 30;
      g.fillStyle = "#fffaf0"; g.strokeStyle = INK; g.lineWidth = 3; roundRect(g, x - tw / 2, y - 112, tw, 36, 12); g.fill(); g.stroke();
      txt(g, w.name, x, y - 85, 24, INK);
    }
  }
  drawBubbles(g, ts) {
    for (const b of this.bubbles) {
      const k = (ts - b.born) / b.life, a = k < 0.1 ? k * 10 : k > 0.85 ? (1 - k) / 0.15 : 1;
      const x = clamp(b.x, this.cam.x + 470, this.cam.x + W - 470), y = Math.max(140, b.y - k * 30);
      g.save(); g.globalAlpha = a; g.font = "800 26px Nunito, Segoe UI, sans-serif";
      const tw = Math.max(g.measureText(b.text).width, g.measureText(b.who).width * 0.85) + 40;
      g.fillStyle = "#fffaf0"; g.strokeStyle = INK; g.lineWidth = 4; roundRect(g, x - tw / 2, y - 76, tw, 72, 18); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x - 12, y - 6); g.lineTo(x, y + 14); g.lineTo(x + 12, y - 6); g.fill(); g.stroke();
      g.fillStyle = "#fffaf0"; g.fillRect(x - 14, y - 9, 28, 6);
      txt(g, b.who, x, y - 50, 21, "#3767b5"); txt(g, b.text, x, y - 20, 26, INK);
      g.restore();
    }
  }
  drawParticles(g) {
    for (const p of this.parts) {
      const a = clamp(p.life / (p.max || 1));
      g.save(); g.globalAlpha = a;
      if (p.k === "dust" || p.k === "smoke") { g.fillStyle = p.k === "dust" ? "#d8cbb5" : "#b9b9c2"; circle(g, p.x, p.y, p.r); g.fill(); }
      else if (p.k === "confetti") { g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.fillRect(-6, -3, 12, 6); }
      else if (p.k === "coin") { g.translate(p.x, p.y); g.scale(Math.abs(Math.cos(p.rot)), 1); g.fillStyle = "#f4b630"; g.strokeStyle = INK; g.lineWidth = 3; circle(g, 0, 0, 13); g.fill(); g.stroke(); g.fillStyle = "#ffe9a3"; circle(g, -3, -3, 5); g.fill(); }
      else if (p.k === "firework") { g.fillStyle = p.c; circle(g, p.x, p.y, 4); g.fill(); }
      else if (p.k === "rain") { line(g, p.x, p.y, p.x + p.vx * 0.02, p.y + 22, "rgba(120,150,200,.7)", 3); }
      else if (p.k === "heart") { g.font = "40px sans-serif"; g.fillText("❤️", p.x, p.y); }
      g.restore();
    }
  }
}

// ---------- Zeichenfunktionen je Gebäudetyp ----------
function body(g, r, color, wins, { rows = 2, cols = 2, top = 0, sign = null, signColor = "#fffaf0", door = true, winColor = "#cfeaf7" } = {}) {
  g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 4;
  g.fillRect(r.x, r.base - r.h + top, r.w, r.h - top); g.strokeRect(r.x, r.base - r.h + top, r.w, r.h - top);
  const pad = 16, wh = Math.min(34, (r.h - top - 60) / rows - 12), ww = (r.w - pad * 2 - (cols - 1) * 12) / cols;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const x = r.x + pad + j * (ww + 12), y = r.base - r.h + top + 22 + (sign ? 34 : 0) + i * (wh + 12);
    if (y + wh > r.base - 46) continue;
    g.fillStyle = winColor; g.fillRect(x, y, ww, wh); g.strokeRect(x, y, ww, wh);
    wins.push([x + 3, y + 3, ww - 6, wh - 6, i * 3 + j]);
  }
  if (door) { g.fillStyle = "#8a5a3b"; g.fillRect(r.cx - 14, r.base - 40, 28, 40); g.strokeRect(r.cx - 14, r.base - 40, 28, 40); }
  if (sign) { g.fillStyle = signColor; roundRect(g, r.x + 10, r.base - r.h + top + 8, r.w - 20, 30, 8); g.fill(); g.stroke(); txt(g, sign, r.cx, r.base - r.h + top + 31, sign.length > 9 ? 17 : 20, INK); }
}
function gable(g, r, color, over = 12) { g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(r.x - over, r.base - r.h + 40); g.lineTo(r.cx, r.base - r.h - 22); g.lineTo(r.x + r.w + over, r.base - r.h + 40); g.closePath(); g.fill(); g.stroke(); }
function awning(g, r, c1, c2, y) { const n = 7, w = (r.w + 16) / n; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(r.x - 8 + i * w, y, w, 22); } g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(r.x - 8, y, r.w + 16, 22); }

const DRAW = {
  _(g, r, b, d, w) { body(g, r, "#e6e0f0", w, { sign: (d.name || "").toUpperCase() }); },
  haus(g, r, b, d, w) { const lv = b.level || 1; body(g, { ...r, h: r.h - 30 }, HOUSE[b.id % HOUSE.length], w, { rows: lv + 1, cols: 2 }); gable(g, { ...r, h: r.h - 30 }, ["#d9695f", "#9b6b4e", "#6c7fb5"][b.id % 3]); if (lv > 1) { g.fillStyle = INK; txt(g, "★".repeat(lv - 1), r.cx, r.base - r.h + 8, 18, "#f4b630"); } },
  wohnblock(g, r, b, d, w) { body(g, r, ["#c9d6ea", "#e9cfc0", "#d6e6c8"][b.id % 3], w, { rows: 6, cols: 4 }); g.fillStyle = "#9aa7bd"; g.fillRect(r.x - 6, r.base - r.h - 10, r.w + 12, 12); g.strokeRect(r.x - 6, r.base - r.h - 10, r.w + 12, 12); },
  supermarkt(g, r, b, d, w) { body(g, r, "#ffffff", w, { rows: 1, cols: 3, sign: "SUPERMARKT", signColor: "#8fd3a8" }); line(g, r.x + r.w + 10, r.base - 4, r.x + r.w + 26, r.base - 22, INK, 3); g.strokeRect(r.x + r.w + 6, r.base - 26, 22, 14); },
  baeckerei(g, r, b, d, w) { body(g, r, "#f7d9a8", w, { rows: 1, cols: 2, sign: "BÄCKEREI" }); awning(g, r, "#d9695f", "#fffaf0", r.base - r.h + 46); },
  restaurant(g, r, b, d, w) { body(g, r, "#f6b4b4", w, { rows: 1, cols: 2, sign: "RESTAURANT" }); awning(g, r, "#ef6f6c", "#fffaf0", r.base - r.h + 46); line(g, r.x + r.w + 18, r.base, r.x + r.w + 18, r.base - 46, INK, 3); g.fillStyle = "#7fb6e8"; g.beginPath(); g.moveTo(r.x + r.w - 6, r.base - 44); g.lineTo(r.x + r.w + 18, r.base - 62); g.lineTo(r.x + r.w + 42, r.base - 44); g.closePath(); g.fill(); g.stroke(); },
  kita(g, r, b, d, w) { body(g, r, "#ffe08a", w, { rows: 1, cols: 2, sign: "KITA" }); g.fillStyle = "#ff9f43"; circle(g, r.x + r.w - 18, r.base - r.h - 14, 14); g.fill(); g.stroke(); },
  schule(g, r, b, d, w) { body(g, { ...r, h: r.h - 20 }, "#f2c48d", w, { rows: 3, cols: 4, sign: "SCHULE" }); g.fillStyle = "#d9695f"; g.fillRect(r.cx - 26, r.base - r.h - 28, 52, 48); g.strokeRect(r.cx - 26, r.base - r.h - 28, 52, 48); g.fillStyle = "#fffaf0"; circle(g, r.cx, r.base - r.h - 4, 14); g.fill(); g.stroke(); line(g, r.cx, r.base - r.h - 4, r.cx + 8, r.base - r.h - 8, INK, 3); },
  krankenhaus(g, r, b, d, w) { body(g, r, "#f4f7fb", w, { rows: 4, cols: 4, sign: "KRANKENHAUS" }); g.fillStyle = "#ef4f4f"; g.fillRect(r.cx - 10, r.base - r.h - 46, 20, 52); g.fillRect(r.cx - 26, r.base - r.h - 30, 52, 20); g.strokeRect(r.cx - 10, r.base - r.h - 46, 20, 52); },
  park(g, r, b, d, w) {
    g.fillStyle = "#7fcf74"; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.ellipse(r.cx, r.base, r.w / 2 + 10, 34, 0, Math.PI, 0); g.fill(); g.stroke();
    this.drawTree(g, r.x + 28, r.base - 8, 0.85, 0); this.drawTree(g, r.x + r.w - 28, r.base - 6, 0.9, 1); this.drawTree(g, r.cx + 8, r.base - 18, 0.7, 2);
    g.fillStyle = "#8a5a3b"; g.fillRect(r.cx - 50, r.base - 26, 40, 8); g.strokeRect(r.cx - 50, r.base - 26, 40, 8);
    for (let i = 0; i < 5; i++) { g.fillStyle = SHIRT[(i + b.id) % SHIRT.length]; circle(g, r.x + 20 + i * 32, r.base - 6, 6); g.fill(); }
  },
  spielplatz(g, r, b, d, w) {
    g.fillStyle = "#f2dfa6"; g.strokeStyle = INK; g.lineWidth = 4; g.fillRect(r.x, r.base - 14, r.w, 14); g.strokeRect(r.x, r.base - 14, r.w, 14);
    line(g, r.x + 20, r.base, r.x + 20, r.base - 70, INK, 5); line(g, r.x + 70, r.base, r.x + 70, r.base - 70, INK, 5); line(g, r.x + 14, r.base - 70, r.x + 76, r.base - 70, INK, 5);
    const sw = Math.sin(this.t * 2) * 10; line(g, r.x + 45, r.base - 70, r.x + 45 + sw, r.base - 28, INK, 2); g.fillStyle = "#ef6f6c"; g.fillRect(r.x + 35 + sw, r.base - 30, 20, 6);
    g.fillStyle = "#7fb6e8"; g.beginPath(); g.moveTo(r.x + 100, r.base - 70); g.lineTo(r.x + r.w - 6, r.base - 2); g.lineTo(r.x + r.w - 22, r.base - 2); g.lineTo(r.x + 100, r.base - 56); g.closePath(); g.fill(); g.stroke(); line(g, r.x + 100, r.base, r.x + 100, r.base - 70, INK, 5);
  },
  buero(g, r, b, d, w) { body(g, r, "#9cc7e8", w, { rows: 7, cols: 4, sign: "BÜRO", winColor: "#dff1fb" }); line(g, r.cx, r.base - r.h, r.cx, r.base - r.h - 34, INK, 4); },
  fabrik(g, r, b, d, w) {
    const tooth = r.w / 4; g.fillStyle = "#c8b9a6"; g.strokeStyle = INK; g.lineWidth = 4;
    g.beginPath(); g.moveTo(r.x, r.base); g.lineTo(r.x, r.base - r.h + 40); for (let i = 0; i < 4; i++) { g.lineTo(r.x + i * tooth, r.base - r.h); g.lineTo(r.x + (i + 1) * tooth, r.base - r.h + 40); } g.lineTo(r.x + r.w, r.base); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#a56b5b"; g.fillRect(r.x + r.w - 46, r.base - r.h - 70, 28, 110); g.strokeRect(r.x + r.w - 46, r.base - r.h - 70, 28, 110);
    body(g, { ...r, h: r.h - 40 }, "#c8b9a6", w, { rows: 1, cols: 4, sign: "FABRIK" });
    if (Math.random() < 0.12) this.parts.push({ k: "smoke", x: r.x + r.w - 32, y: r.base - r.h - 76, vx: 10, vy: -40, life: 3, max: 3, r: 10, rot: 0 });
  },
  solarpark(g, r, b, d, w) {
    for (let i = 0; i < 4; i++) { const x = r.x + i * 60; line(g, x + 24, r.base, x + 24, r.base - 34, INK, 4); g.fillStyle = "#3b5c9e"; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(x, r.base - 30); g.lineTo(x + 14, r.base - 70); g.lineTo(x + 56, r.base - 70); g.lineTo(x + 44, r.base - 30); g.closePath(); g.fill(); g.stroke(); line(g, x + 7, r.base - 50, x + 50, r.base - 50, "#8fb4ff", 2); }
  },
  polizei(g, r, b, d, w) { body(g, r, "#a9c4ef", w, { rows: 1, cols: 2, sign: "POLIZEI", signColor: "#2f5aa8" }); const on = Math.floor(this.t * 3) % 2; g.fillStyle = on ? "#3b8bff" : "#8fb4ff"; roundRect(g, r.cx - 14, r.base - r.h - 18, 28, 18, 6); g.fill(); g.stroke(); },
  feuerwehr(g, r, b, d, w) { body(g, r, "#ef8a7d", w, { rows: 1, cols: 2, sign: "FEUERWEHR", door: false }); g.fillStyle = "#fffaf0"; for (let i = 0; i < 2; i++) { g.fillRect(r.x + 18 + i * 66, r.base - 56, 56, 56); g.strokeRect(r.x + 18 + i * 66, r.base - 56, 56, 56); } },
  kino(g, r, b, d, w) { body(g, r, "#c7b3ec", w, { rows: 2, cols: 3, sign: "KINO", signColor: "#ffd76a" }); for (let i = 0; i < 8; i++) { g.fillStyle = (Math.floor(this.t * 4) + i) % 2 ? "#fff3a0" : "#e0a400"; circle(g, r.x + 16 + i * ((r.w - 32) / 7), r.base - r.h + 52, 4); g.fill(); } },
  bahnhof(g, r, b, d, w) { body(g, r, "#e8d3a8", w, { rows: 1, cols: 3, sign: "BAHNHOF" }); g.fillStyle = "#fffaf0"; circle(g, r.cx, r.base - r.h - 18, 22); g.fill(); g.stroke(); line(g, r.cx, r.base - r.h - 18, r.cx, r.base - r.h - 32, INK, 3); line(g, r.cx, r.base - r.h - 18, r.cx + 10, r.base - r.h - 18, INK, 3); },
  rathaus(g, r, b, d, w) {
    body(g, { ...r, h: r.h - 30 }, "#f3e3c3", w, { rows: 2, cols: 4, sign: "RATHAUS" });
    g.fillStyle = "#e7cfa0"; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(r.x - 10, r.base - r.h + 32); g.lineTo(r.cx, r.base - r.h - 30); g.lineTo(r.x + r.w + 10, r.base - r.h + 32); g.closePath(); g.fill(); g.stroke();
    line(g, r.cx, r.base - r.h - 30, r.cx, r.base - r.h - 90, INK, 4); g.fillStyle = "#ef6f6c"; g.beginPath(); const f = Math.sin(this.t * 4) * 4; g.moveTo(r.cx, r.base - r.h - 90); g.lineTo(r.cx + 42, r.base - r.h - 80 + f); g.lineTo(r.cx, r.base - r.h - 66); g.closePath(); g.fill(); g.stroke();
    for (let i = 0; i < 4; i++) { g.fillStyle = "#fffaf0"; g.fillRect(r.x + 22 + i * ((r.w - 56) / 3), r.base - 70, 12, 70); g.strokeRect(r.x + 22 + i * ((r.w - 56) / 3), r.base - 70, 12, 70); }
  },
};

// ---------- Hilfsfunktionen ----------
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }
function line(g, x1, y1, x2, y2, c, w) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function txt(g, t, x, y, size, color) { g.font = `900 ${size}px Nunito, "Segoe UI", sans-serif`; g.fillStyle = color; g.textAlign = "center"; g.fillText(t, x, y); }
function mix(a, b, k) { const pa = hex(a), pb = hex(b); return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(",")})`; }
function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function nightAmount(min) {
  // 0 = Tag, 1 = tiefe Nacht; weiche Übergänge in der Dämmerung
  if (min >= 7 * 60 && min <= 18.5 * 60) return 0;
  if (min > 18.5 * 60 && min < 20.5 * 60) return (min - 18.5 * 60) / 120;
  if (min >= 5 * 60 && min < 7 * 60) return 1 - (min - 5 * 60) / 120;
  return 1;
}
