// EULER STREAM CONNECTOR — même format de connexion que Petitbourg LIVE.
// URL : wss://ws.eulerstream.com?uniqueId=<pseudo>&apiKey=<clé>
// Les messages sont du JSON ; on parcourt l'arbre comme dans Petitbourg (walk) :
//   objet avec user/author/sender + comment|content   -> commentaire
//   type contenant "like" ou likeCount/count           -> likes
//   type contenant "gift" ou clé "gift..."             -> cadeau
//   type contenant "follow"/"social" + displayType follow -> abonnement
//     (la détection d'abonnement est une heuristique : Petitbourg ne la traitait pas.
//      Vérifie-la en direct avec le panneau de diagnostic.)

const CLOSE_REASONS = {
  4404: "tu n'es pas (encore) en LIVE sur ce compte",
  4401: "clé ou pseudo refusé (vérifie la clé Euler)",
  4429: "trop de connexions, attends 1 minute",
  4005: "le live est terminé",
  4500: "TikTok a coupé la connexion",
  4556: "TikTok ne répond pas",
  4557: "live introuvable",
  1011: "erreur du serveur Euler",
  1006: "connexion bloquée (réseau ou clé)",
};

export function userOf(o) {
  const u = o && (o.user || o.author || o.sender);
  if (u && typeof u === "object" && (u.uniqueId || u.unique_id || u.nickname)) return { id: u.uniqueId || u.unique_id || u.nickname, nick: u.nickname || "" };
  return null;
}

// Extrait les événements d'un message Euler (fonction pure, testable).
export function walk(o, out, d = 0, type = "") {
  if (!o || typeof o !== "object" || d > 8) return out;
  if (Array.isArray(o)) { o.forEach(x => walk(x, out, d + 1, type)); return out; }
  const t = String(o.type || o.event || type || "");
  const u = userOf(o);
  if (u) {
    const keys = Object.keys(o).join(",");
    if (typeof o.comment === "string" || typeof o.content === "string") out.push({ k: "comment", u, v: o.comment || o.content });
    else if (/follow/i.test(t) || (typeof o.displayType === "string" && /follow/i.test(o.displayType)) || (/social/i.test(t) && /follow/i.test(JSON.stringify(o.common || o.displayType || "")))) out.push({ k: "follow", u });
    else if (/like/i.test(t) || o.likeCount != null || (o.count != null && /like/i.test(keys))) out.push({ k: "like", u, v: Number(o.likeCount || o.count || 1) });
    else if (/gift/i.test(t) || /gift/i.test(keys)) out.push({ k: "gift", u });
  }
  for (const key in o) if (o[key] && typeof o[key] === "object" && key !== "user" && key !== "author" && key !== "sender") walk(o[key], out, d + 1, t);
  return out;
}

export class EulerConnector {
  constructor(h) { this.h = h; this.ws = null; this.manualClose = false; this.nMsg = 0; this.nEv = 0; this.timer = null; }
  connect(user, key) {
    user = String(user || "").trim().replace(/^@/, "");
    if (!user) { this.h.onStatus("pseudo manquant", "warn"); return; }
    this.user = user; this.key = String(key || "").trim();
    this.manualClose = false;
    try { this.ws && this.ws.close(); } catch (e) {}
    this.h.onStatus("connexion…", "wait");
    let ws;
    try { ws = new WebSocket("wss://ws.eulerstream.com?uniqueId=" + encodeURIComponent(user) + (this.key ? "&apiKey=" + encodeURIComponent(this.key) : "")); }
    catch (e) { this.h.onStatus("erreur", "bad"); return; }
    this.ws = ws;
    ws.onopen = () => { this.h.onStatus("chat connecté", "ok"); this.h.onDebug("connecté à @" + user + ", en attente des messages…"); };
    ws.onmessage = async ev => {
      this.nMsg++;
      let t = ev.data; if (t instanceof Blob) t = await t.text();
      let j; try { j = JSON.parse(t); } catch (e) { this.h.onDebug("message non lisible"); return; }
      const out = walk(j, []);
      this.nEv += out.length;
      const types = (j && j.messages ? j.messages.map(m => m.type || m.event || "?") : [Object.keys(j || {}).join(",")]).join(" ");
      this.h.onDebug("messages : " + this.nMsg + " · événements lus : " + this.nEv + "\ndernier : " + types.slice(0, 120));
      out.forEach(e => {
        const p = { user: e.u.id, nick: e.u.nick || e.u.id, source: "live" };
        if (e.k === "comment") this.h.onComment({ ...p, text: e.v });
        else if (e.k === "like") this.h.onLike({ ...p, count: e.v });
        else if (e.k === "follow") this.h.onFollow(p);
        else if (e.k === "gift") this.h.onGift(p);
      });
    };
    ws.onclose = e => {
      if (this.ws !== ws) return;
      this.h.onStatus("coupé (" + (e.code || "") + ")", "bad");
      if (this.manualClose) return;
      this.h.onDebug("code " + e.code + " : " + (CLOSE_REASONS[e.code] || "raison inconnue") + (e.reason ? " – " + e.reason : "") + "\nnouvel essai dans 5 s…");
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.connect(this.user, this.key), 5000);
    };
    ws.onerror = () => this.h.onStatus("erreur de connexion", "bad");
  }
  close() { this.manualClose = true; clearTimeout(this.timer); try { this.ws && this.ws.close(); } catch (e) {} this.ws = null; this.h.onStatus("déconnecté", "idle"); }
}
