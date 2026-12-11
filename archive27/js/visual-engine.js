// VISUAL ENGINE — rendu Canvas 2D (1920×1080) : musée, objet, 27, particules, brouillard, anomalies.
const W = 1920, H = 1080;
const CORE = { x: 330, y: 455 };
const OBJ = { x: 880, y: 440 };
const AXIS_COL = { LIEN: "#e8a25a", PERTE: "#7d9cc8", ESPOIR: "#7fd6d0", CONFLIT: "#d0603f" };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mixCol = (c1, c2, t) => `rgb(${c1.map((v, i) => Math.round(lerp(v, c2[i], t))).join(",")})`;

function mkCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

// ---------- dessins des objets (lignes lumineuses, repère centré, ~±170 px) ----------
const DRAW = {
  montre(c) {
    c.beginPath(); c.arc(0, 0, 120, 0, 7); c.stroke();
    c.beginPath(); c.arc(0, 0, 104, 0, 7); c.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * 88, Math.sin(a) * 88); c.lineTo(Math.cos(a) * 98, Math.sin(a) * 98); c.stroke(); }
    const ah = ((3 + 17 / 60) / 12) * Math.PI * 2 - Math.PI / 2, am = (17 / 60) * Math.PI * 2 - Math.PI / 2;
    c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(ah) * 52, Math.sin(ah) * 52); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(am) * 80, Math.sin(am) * 80); c.stroke();
    c.beginPath(); c.rect(-30, -205, 60, 82); c.rect(-30, 123, 60, 82); c.stroke();
    c.beginPath(); c.rect(-12, -138, 24, 16); c.stroke();
  },
  photo(c) {
    c.beginPath(); c.moveTo(-150, -110); c.lineTo(20, -110);
    const z = [[0, -80], [30, -50], [5, -20], [35, 10], [8, 40], [28, 75], [10, 110]];
    z.forEach(p => c.lineTo(p[0], p[1])); c.lineTo(-150, 110); c.closePath(); c.stroke();
    c.beginPath(); c.arc(-75, -30, 26, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(-120, 70); c.quadraticCurveTo(-75, -5, -30, 70); c.stroke();
    c.save(); c.translate(48, 22); c.rotate(0.12); c.globalAlpha *= 0.55;
    c.beginPath(); c.moveTo(25, -132); c.lineTo(150, -132); c.lineTo(150, 88); c.lineTo(15, 88);
    [[33, 55], [8, 20], [37, -8], [10, -38], [38, -68], [12, -100]].forEach(p => c.lineTo(p[0], p[1])); c.closePath(); c.stroke();
    c.beginPath(); c.arc(92, -50, 24, 0, 7); c.stroke(); c.restore();
  },
  telephone(c) {
    rr(c, -80, -160, 160, 320, 24); c.stroke();
    rr(c, -66, -130, 132, 250, 6); c.stroke();
    c.beginPath(); c.moveTo(-22, -146); c.lineTo(22, -146); c.stroke();
    c.beginPath(); c.arc(0, 140, 9, 0, 7); c.stroke();
    c.globalAlpha *= 0.6; c.beginPath(); c.moveTo(-48, 40); c.lineTo(30, 40); c.moveTo(-48, 62); c.lineTo(-2, 62); c.moveTo(-48, 62); c.stroke();
    c.beginPath(); c.moveTo(2, 54); c.lineTo(2, 70); c.stroke();
  },
  chaise(c) {
    c.beginPath(); c.moveTo(-70, -190); c.lineTo(-70, 170); c.moveTo(70, -190); c.lineTo(70, 20);
    c.moveTo(-70, -190); c.lineTo(70, -190); c.moveTo(-70, -130); c.lineTo(70, -130); c.moveTo(-70, -70); c.lineTo(70, -70);
    c.moveTo(-90, 20); c.lineTo(110, 20); c.lineTo(110, 36); c.lineTo(-90, 36); c.closePath();
    c.moveTo(100, 36); c.lineTo(100, 170); c.moveTo(-60, 36); c.lineTo(-60, 170); c.stroke();
  },
  lettre(c) {
    c.beginPath(); c.rect(-160, -100, 320, 200); c.stroke();
    c.beginPath(); c.moveTo(-160, -100); c.lineTo(0, 20); c.lineTo(160, -100); c.stroke();
    c.beginPath(); c.moveTo(-160, 100); c.lineTo(-40, 0); c.moveTo(160, 100); c.lineTo(40, 0); c.stroke();
    c.beginPath(); c.arc(0, 22, 20, 0, 7); c.stroke();
    c.beginPath(); c.rect(100, -86, 44, 54); c.stroke();
  },
  miroir(c) {
    c.beginPath(); c.ellipse(0, 0, 115, 165, 0, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(0, 0, 100, 150, 0, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(-10, -150); c.lineTo(8, -90); c.lineTo(-14, -40); c.lineTo(12, 10); c.lineTo(-6, 60); c.lineTo(10, 150); c.stroke();
    c.beginPath(); c.moveTo(-14, -40); c.lineTo(-60, -20); c.moveTo(12, 10); c.lineTo(58, 36); c.moveTo(8, -90); c.lineTo(40, -110); c.stroke();
  },
  fleur(c) {
    c.beginPath(); c.moveTo(0, 190); c.bezierCurveTo(-10, 100, 20, 20, -10, -40); c.stroke();
    c.beginPath(); c.moveTo(4, 110); c.quadraticCurveTo(60, 80, 70, 120); c.quadraticCurveTo(40, 125, 4, 110); c.stroke();
    c.save(); c.translate(-10, -60); c.rotate(0.5);
    for (let i = 0; i < 5; i++) { c.save(); c.rotate((i / 5) * Math.PI * 2); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-34, -30, -26, -86, 0, -96); c.bezierCurveTo(22, -80, 30, -30, 0, 0); c.stroke(); c.restore(); }
    c.beginPath(); c.arc(0, 0, 10, 0, 7); c.stroke(); c.beginPath(); c.moveTo(0, 0); c.lineTo(48, -70); c.stroke(); c.restore();
  },
  jouet(c) {
    c.beginPath(); c.arc(0, -70, 70, 0, 7); c.stroke();
    c.beginPath(); c.arc(-58, -128, 24, 0, 7); c.stroke();
    c.save(); c.setLineDash([6, 6]); c.beginPath(); c.arc(58, -128, 24, 0, 7); c.stroke(); c.restore();
    c.beginPath(); c.ellipse(0, 70, 80, 90, 0, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(-80, 40, 26, 44, 0.6, 0, 7); c.ellipse(80, 40, 26, 44, -0.6, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(-48, 160, 32, 26, 0, 0, 7); c.ellipse(48, 160, 32, 26, 0, 0, 7); c.stroke();
    c.beginPath(); c.arc(-24, -84, 5, 0, 7); c.arc(24, -84, 5, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(0, -48, 22, 15, 0, 0, 7); c.stroke();
  },
  cle(c) {
    c.beginPath(); c.arc(-110, 0, 56, 0, 7); c.stroke(); c.beginPath(); c.arc(-110, 0, 26, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(-54, -10); c.lineTo(160, -10); c.lineTo(160, 10); c.lineTo(-54, 10); c.stroke();
    c.beginPath(); c.moveTo(150, 10); c.lineTo(150, 50); c.lineTo(126, 50); c.lineTo(126, 26); c.lineTo(108, 26); c.lineTo(108, 44); c.lineTo(88, 44); c.lineTo(88, 10); c.stroke();
    c.globalAlpha *= 0.6; c.beginPath(); c.moveTo(-110, -56); c.quadraticCurveTo(-60, -170, 0, -190); c.stroke();
  },
  livre(c) {
    c.beginPath(); c.moveTo(0, -120); c.quadraticCurveTo(-90, -150, -190, -118); c.lineTo(-190, 120); c.quadraticCurveTo(-90, 90, 0, 120); c.stroke();
    c.beginPath(); c.moveTo(0, -120); c.quadraticCurveTo(70, -146, 120, -124); c.lineTo(120, 118); c.quadraticCurveTo(70, 100, 0, 120); c.stroke();
    c.beginPath(); c.moveTo(0, -120); c.lineTo(0, 120); c.stroke();
    c.globalAlpha *= 0.5; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-170, -80 + i * 32); c.lineTo(-30, -80 + i * 32); c.stroke(); }
    c.beginPath(); c.moveTo(128, -110); [[140, -80], [132, -50], [146, -20], [134, 10], [148, 40], [136, 80], [146, 110]].forEach(p => c.lineTo(p[0], p[1])); c.stroke();
  },
};
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

export class Visual {
  constructor(canvas, game) {
    this.cv = canvas; this.c = canvas.getContext("2d");
    canvas.width = W; canvas.height = H;
    this.g = game;
    this.t = 0;
    this.objImg = null; this.objId = null; this.room = null; this.bg = null;
    this.revealShown = 0;
    this.parts = Array.from({ length: 150 }, () => this.newPart(true));
    this.words = []; this.ripples = []; this.sparks = [];
    this.glitch = 0; this.blackout = 0; this.mirror = 0; this.whisper = 0; this.flash = 0; this.aurora = 0; this.archiveFx = 0;
    this.speaking = 0; this.stageCol = 0;
    this.fogTex = this.makeFog();
    this.overlay = this.makeOverlay();
  }

  // ---------- précalculs ----------
  makeFog() {
    const s = 512, cv = mkCanvas(s, s), c = cv.getContext("2d");
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 60 + Math.random() * 160;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(170,190,220,0.10)"); g.addColorStop(1, "rgba(170,190,220,0)");
      c.fillStyle = g; c.fillRect(0, 0, s, s);
    }
    // bords fondus : aucune arête rectangulaire visible
    c.globalCompositeOperation = "destination-in";
    const m = c.createRadialGradient(s / 2, s / 2, s * 0.15, s / 2, s / 2, s / 2);
    m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = m; c.fillRect(0, 0, s, s);
    return cv;
  }
  makeOverlay() {
    const cv = mkCanvas(W, H), c = cv.getContext("2d");
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.78)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(0,0,0,0.13)"; for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
    return cv;
  }
  makeRoom(room) {
    const cv = mkCanvas(W, H), c = cv.getContext("2d");
    const [r, g, b] = room ? room.tint : [30, 40, 60];
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#020307"); bg.addColorStop(0.55, `rgb(${r * 0.32 | 0},${g * 0.32 | 0},${b * 0.32 | 0})`); bg.addColorStop(1, "#010103");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    // architecture : arches et piliers en contre-jour
    c.strokeStyle = `rgba(${r + 40},${g + 40},${b + 50},0.10)`; c.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const x = 80 + i * 300, w = 220;
      c.beginPath(); c.moveTo(x, H * 0.78); c.lineTo(x, 330); c.arc(x + w / 2, 330, w / 2, Math.PI, 0); c.lineTo(x + w, H * 0.78); c.stroke();
    }
    c.fillStyle = "rgba(0,0,0,0.35)"; for (let i = 0; i < 8; i++) c.fillRect(40 + i * 300, 150, 26, H * 0.66);
    // sol réfléchissant
    const fl = c.createLinearGradient(0, H * 0.7, 0, H);
    fl.addColorStop(0, `rgba(${r},${g},${b},0.16)`); fl.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = fl; c.fillRect(0, H * 0.7, W, H * 0.3);
    c.strokeStyle = `rgba(${r + 60},${g + 60},${b + 60},0.06)`; c.lineWidth = 1;
    for (let i = -20; i <= 20; i++) { c.beginPath(); c.moveTo(W / 2 + i * 40, H * 0.72); c.lineTo(W / 2 + i * 220, H); c.stroke(); }
    // socle
    c.fillStyle = "rgba(8,10,16,0.9)"; c.beginPath(); c.ellipse(OBJ.x, 690, 210, 34, 0, 0, 7); c.fill();
    c.strokeStyle = "rgba(200,140,90,0.25)"; c.lineWidth = 2; c.beginPath(); c.ellipse(OBJ.x, 690, 210, 34, 0, 0, 7); c.stroke();
    c.fillStyle = "rgba(5,6,10,0.95)"; c.fillRect(OBJ.x - 170, 690, 340, 160);
    c.strokeStyle = "rgba(200,140,90,0.12)"; c.strokeRect(OBJ.x - 170, 690, 340, 160);
    return cv;
  }
  makeObject(id) {
    const s = 520, cv = mkCanvas(s, s), c = cv.getContext("2d");
    const f = DRAW[id]; if (!f) return cv;
    c.translate(s / 2, s / 2); c.lineCap = "round"; c.lineJoin = "round";
    c.strokeStyle = "#f0b27a"; c.shadowColor = "rgba(240,150,80,0.9)";
    c.lineWidth = 6; c.shadowBlur = 26; c.globalAlpha = 0.5; f(c);
    c.lineWidth = 3; c.shadowBlur = 8; c.globalAlpha = 1; c.strokeStyle = "#ffd8b0"; f(c);
    return cv;
  }

  setObject(obj, room) {
    if (!obj) return;
    if (this.objId !== obj.id) { this.objImg = this.makeObject(obj.draw); this.objId = obj.id; this.revealShown = 0; }
    if (this.room !== room) { this.room = room; this.bg = this.makeRoom(room); }
  }

  newPart(init) {
    return { x: Math.random() * W, y: init ? Math.random() * H : H + 10, vy: -(6 + Math.random() * 18), vx: (Math.random() - 0.5) * 6, r: Math.random() * 1.8 + 0.4, a: Math.random() * 0.5 + 0.15, ph: Math.random() * 7 };
  }

  // ---------- réactions ----------
  onComment(fb) {
    const fromX = 1450 + Math.random() * 80, fromY = 160 + Math.random() * 500;
    if (fb.kind === "concept" || fb.kind === "concept-new") {
      fb.concepts.forEach((cc, i) => this.words.push({ text: cc.label, x: fromX, y: fromY + i * 40, tx: CORE.x, ty: CORE.y, t: 0, dur: 1.6, col: AXIS_COL[cc.axis] || "#fff", big: cc.isNew, kind: "fly" }));
      this.ripples.push({ r: 30, a: 0.9, col: AXIS_COL[fb.concepts[0].axis] });
      if (fb.concepts.some(c => c.isNew)) this.flash = Math.max(this.flash, 0.35);
    } else if (fb.kind === "unknown") {
      const word = (fb.text || "").split(/\s+/).slice(0, 3).join(" ").slice(0, 24);
      if (word) this.words.push({ text: word, x: OBJ.x + (Math.random() - 0.5) * 500, y: 760 + Math.random() * 60, t: 0, dur: 3.2, col: "#8fa3bf", kind: "drift" });
      this.ripples.push({ r: 20, a: 0.35, col: "#8fa3bf" });
    } else if (fb.kind === "cooldown" || fb.kind === "idle") {
      this.ripples.push({ r: 14, a: 0.18, col: "#6b7891" });
    }
  }
  onAnomaly(a) {
    const v = a && a.visual;
    if (v === "blackout") this.blackout = 3.2; else if (v === "mirror") this.mirror = 6; else if (v === "whisper") this.whisper = 7;
    this.glitch = Math.max(this.glitch, v === "glitch" ? 3.5 : 1.2);
  }
  onEnergy(level) { this.flash = Math.max(this.flash, 0.25 + level * 0.12); if (level >= 3) this.glitch = Math.max(this.glitch, 1); }
  onGift() { this.aurora = 4; }
  onArchived() { this.archiveFx = 3; this.flash = 0.6; }
  onDecision() { this.flash = 0.5; this.glitch = Math.max(this.glitch, 0.5); }
  speak(sec) { this.speaking = Math.max(this.speaking, sec); }

  // ---------- rendu ----------
  frame(dt) {
    const c = this.c, g = this.g, st = g.state, t = (this.t += dt);
    const stage = g.stage; this.stageCol = lerp(this.stageCol, stage / 3, dt * 0.5);
    const energy = st.energyLevel || 0;

    if (this.bg) c.drawImage(this.bg, 0, 0); else { c.fillStyle = "#020307"; c.fillRect(0, 0, W, H); }

    // brouillard dérivant
    c.globalAlpha = 0.55 + energy * 0.06;
    for (let i = 0; i < 3; i++) {
      const ox = ((t * (12 + i * 7)) % 1024) - 512 + i * 300;
      c.drawImage(this.fogTex, ox - 200, 380 + i * 90, 1400, 520);
      c.drawImage(this.fogTex, ox + 1100, 360 + i * 110, 1400, 520);
    }
    c.globalAlpha = 1;

    // faisceau volumétrique sur l'objet
    const flick = 0.85 + Math.sin(t * 2.1) * 0.05 + (Math.random() < 0.02 ? -0.25 : 0);
    c.save(); c.globalCompositeOperation = "lighter";
    const beam = c.createLinearGradient(0, 0, 0, 700);
    beam.addColorStop(0, `rgba(255,190,130,${0.22 * flick + energy * 0.03})`); beam.addColorStop(1, "rgba(255,170,110,0)");
    c.fillStyle = beam; c.beginPath(); c.moveTo(OBJ.x - 40, -20); c.lineTo(OBJ.x + 40, -20); c.lineTo(OBJ.x + 260, 700); c.lineTo(OBJ.x - 260, 700); c.closePath(); c.fill();
    const pool = c.createRadialGradient(OBJ.x, 690, 10, OBJ.x, 690, 260);
    pool.addColorStop(0, `rgba(255,180,120,${0.22 * flick})`); pool.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = pool; c.fillRect(OBJ.x - 300, 560, 600, 260);
    c.restore();

    this.drawObject(dt);
    this.drawCore(dt, stage);
    this.drawParticles(dt);
    this.drawWords(dt);

    if (this.aurora > 0) { this.aurora -= dt; const a = clamp(this.aurora / 4, 0, 1); c.save(); c.globalCompositeOperation = "lighter"; for (let i = 0; i < 3; i++) { const gr = c.createLinearGradient(0, 0, W, 0); const o = (t * 0.2 + i * 0.3) % 1; gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(o, `rgba(120,220,210,${0.12 * a})`); gr.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = gr; c.fillRect(0, 90 + i * 40 + Math.sin(t + i) * 20, W, 60); } c.restore(); }

    if (this.mirror > 0) { this.mirror -= dt; c.save(); c.globalAlpha = 0.18 * clamp(this.mirror, 0, 1); c.translate(W, 0); c.scale(-1, 1); c.drawImage(this.cv, 0, 0); c.restore(); }
    if (this.whisper > 0) { this.whisper -= dt; c.save(); c.font = "italic 26px 'Cormorant Garamond', serif"; c.fillStyle = `rgba(160,190,220,${0.25 * clamp(this.whisper, 0, 1)})`; const ws = ["ensemble", "reviens", "apprenez-lui", "27", "nous partons"]; for (let i = 0; i < 6; i++) c.fillText(ws[(i + Math.floor(t * 0.7)) % ws.length], 140 + ((i * 331 + t * 30) % 1500), 200 + ((i * 197) % 600)); c.restore(); }
    if (this.flash > 0) { this.flash -= dt * 0.9; c.fillStyle = `rgba(255,220,190,${clamp(this.flash, 0, 1) * 0.18})`; c.fillRect(0, 0, W, H); }
    if (this.glitch > 0) { this.glitch -= dt; this.drawGlitch(); }
    if (this.blackout > 0) { this.blackout -= dt; const a = this.blackout > 2.6 ? (3.2 - this.blackout) / 0.6 : this.blackout < 0.6 ? this.blackout / 0.6 : 1; c.fillStyle = `rgba(0,0,0,${clamp(a, 0, 1) * 0.96})`; c.fillRect(0, 0, W, H); }

    c.drawImage(this.overlay, 0, 0);
  }

  drawObject(dt) {
    const c = this.c, g = this.g, st = g.state, o = g.currentObject;
    if (!this.objImg || !o) return;
    const rec = st.objects[o.id] || {};
    const discovered = rec.discovered || ["exploration", "apprentissage", "anomalie", "decision", "archivage", "transmission"].includes(st.phase);
    const target = rec.archived ? 100 : discovered ? rec.progress || 0 : 0;
    this.revealShown = lerp(this.revealShown, target, Math.min(1, dt * 1.5));
    const bob = Math.sin(this.t * 0.9) * 8, x = OBJ.x - 260, y = OBJ.y - 260 + bob;
    // hologramme fantôme
    c.save();
    c.globalAlpha = discovered ? 0.16 + 0.05 * Math.sin(this.t * 3) : 0.05;
    c.drawImage(this.objImg, x, y);
    // partie analysée, révélée du bas vers le haut
    const p = clamp(this.revealShown / 100, 0, 1);
    if (p > 0.001) {
      const hh = 520 * (0.15 + 0.85 * p);
      c.globalAlpha = 0.95;
      c.drawImage(this.objImg, 0, 520 - hh, 520, hh, x, y + 520 - hh, 520, hh);
      if (p < 0.999) { c.globalCompositeOperation = "lighter"; const ly = y + 520 - hh; const sg = c.createLinearGradient(0, ly - 14, 0, ly + 14); sg.addColorStop(0, "rgba(120,230,230,0)"); sg.addColorStop(0.5, "rgba(120,230,230,0.55)"); sg.addColorStop(1, "rgba(120,230,230,0)"); c.fillStyle = sg; c.fillRect(x + 40, ly - 14, 440, 28); }
    }
    c.restore();
    if (this.archiveFx > 0) { this.archiveFx -= dt; const k = 1 - this.archiveFx / 3; c.save(); c.strokeStyle = `rgba(127,214,208,${0.7 * (1 - k)})`; c.lineWidth = 3; c.beginPath(); c.ellipse(OBJ.x, 690, 210 + k * 300, 34 + k * 50, 0, 0, 7); c.stroke(); c.restore(); }
  }

  drawCore(dt, stage) {
    const c = this.c, t = this.t;
    const col = mixCol([110, 220, 230], [240, 150, 80], this.stageCol);
    const sp = this.speaking > 0 ? 1 : 0; this.speaking = Math.max(0, this.speaking - dt);
    c.save(); c.translate(CORE.x, CORE.y);
    c.globalCompositeOperation = "lighter";
    const halo = c.createRadialGradient(0, 0, 10, 0, 0, 260);
    halo.addColorStop(0, col.replace("rgb", "rgba").replace(")", ",0.35)")); halo.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = halo; c.fillRect(-260, -260, 520, 520);
    c.strokeStyle = col; c.lineWidth = 2;
    const rings = [[150, 0.12, 1.4], [120, -0.25, 0.9], [92, 0.4, 1.9], [178, -0.07, 0.6]];
    rings.forEach(([r, sp2, len], i) => { c.globalAlpha = 0.35 + 0.15 * i / 3; for (let k = 0; k < 3; k++) { c.beginPath(); const a0 = t * sp2 + k * 2.1; c.arc(0, 0, r, a0, a0 + len); c.stroke(); } });
    // onde de parole
    c.globalAlpha = 0.8; c.beginPath();
    for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2; const amp = sp ? 10 * Math.sin(a * 8 + t * 9) * Math.sin(t * 13 + a * 3) : 1.5 * Math.sin(a * 5 + t); const r = 66 + amp; const px = Math.cos(a) * r, py = Math.sin(a) * r; i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.closePath(); c.stroke();
    // œil
    const pulse = 1 + Math.sin(t * 2) * 0.06 + sp * 0.08;
    const eye = c.createRadialGradient(0, 0, 0, 0, 0, 40 * pulse);
    eye.addColorStop(0, "rgba(255,255,255,0.95)"); eye.addColorStop(0.3, col); eye.addColorStop(1, "rgba(0,0,0,0)");
    c.globalAlpha = 1; c.fillStyle = eye; c.beginPath(); c.arc(0, 0, 40 * pulse, 0, 7); c.fill();
    c.globalCompositeOperation = "source-over";
    // ondulations des commentaires
    this.ripples = this.ripples.filter(r => (r.a -= dt * 0.6) > 0);
    this.ripples.forEach(r => { r.r += dt * 160; c.globalAlpha = r.a; c.strokeStyle = r.col; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, r.r, 0, 7); c.stroke(); });
    c.restore();
    c.globalAlpha = 1;
    c.font = "500 22px 'JetBrains Mono', monospace"; c.fillStyle = "rgba(200,215,230,0.75)"; c.textAlign = "center";
    c.fillText("27", CORE.x, CORE.y + 228);
    c.font = "13px 'JetBrains Mono', monospace"; c.fillStyle = "rgba(150,165,185,0.6)";
    c.fillText("ÉTAT : " + (this.g.dlg.stages[stage] || ""), CORE.x, CORE.y + 252);
    c.textAlign = "left";
  }

  drawParticles(dt) {
    const c = this.c; c.save(); c.globalCompositeOperation = "lighter";
    for (const p of this.parts) {
      p.y += p.vy * dt; p.x += (p.vx + Math.sin(this.t + p.ph) * 4) * dt;
      if (p.y < -10) Object.assign(p, this.newPart(false));
      const inBeam = Math.abs(p.x - OBJ.x) < 40 + (p.y / 700) * 220 && p.y < 700;
      c.globalAlpha = p.a * (inBeam ? 1.8 : 0.6);
      c.fillStyle = inBeam ? "#ffd2a0" : "#9fb4d0";
      c.fillRect(p.x, p.y, p.r, p.r);
    }
    c.restore();
  }

  drawWords(dt) {
    const c = this.c; c.save();
    this.words = this.words.filter(w => (w.t += dt) < w.dur);
    for (const w of this.words) {
      const k = w.t / w.dur;
      if (w.kind === "fly") {
        const e = k < 0.25 ? 0 : (k - 0.25) / 0.75, ee = e * e * (3 - 2 * e);
        const x = lerp(w.x, w.tx, ee), y = lerp(w.y, w.ty, ee) - Math.sin(ee * Math.PI) * 120;
        c.globalAlpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.85) / 0.15);
        c.font = (w.big ? "600 34px" : "500 24px") + " 'JetBrains Mono', monospace";
        c.fillStyle = w.col; c.shadowColor = w.col; c.shadowBlur = 14;
        c.fillText(w.text, x - c.measureText(w.text).width / 2, y);
      } else {
        c.globalAlpha = Math.sin(k * Math.PI) * 0.6; c.shadowBlur = 0;
        c.font = "italic 24px 'Cormorant Garamond', serif"; c.fillStyle = w.col;
        const jx = (Math.random() - 0.5) * 3 * k;
        c.fillText(w.text, w.x + jx, w.y - k * 120);
      }
    }
    c.restore();
  }

  drawGlitch() {
    const c = this.c, n = 7;
    for (let i = 0; i < n; i++) {
      const y = Math.random() * H, h = 6 + Math.random() * 50, dx = (Math.random() - 0.5) * 80;
      c.drawImage(this.cv, 0, y, W, h, dx, y, W, h);
    }
    c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.08; c.fillStyle = "#3ff"; c.fillRect(0, Math.random() * H, W, 2 + Math.random() * 6); c.fillStyle = "#f60"; c.fillRect(0, Math.random() * H, W, 2 + Math.random() * 4); c.restore();
  }
}
