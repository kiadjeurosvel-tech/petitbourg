// EULER STREAM CONNECTOR – exakt dieselbe Verbindung wie Petitbourg LIVE / ARCHIVE 27 (Repo kiadjeurosvel-tech/petitbourg).
// URL: wss://ws.eulerstream.com?uniqueId=<TikTok-Name>&apiKey=<Schlüssel>
// Nachrichten sind JSON. Wie in Petitbourg wird der Baum durchlaufen (walk):
//   Objekt mit user/author/sender + comment|content  -> Kommentar
//   type enthält "like" oder likeCount/count         -> Likes
//   type enthält "gift" oder Schlüssel "gift…"       -> Geschenk
//   type enthält "follow"/"social" + displayType follow -> Follow
//     (Follow-Erkennung ist eine Heuristik aus ARCHIVE 27; im Diagnosefeld live prüfen.)

export const CLOSE_REASONS = {
  4404: "du bist (noch) nicht LIVE auf diesem Konto",
  4401: "Schlüssel oder Name abgelehnt (Euler-Schlüssel prüfen)",
  4429: "zu viele Verbindungen, 1 Minute warten",
  4005: "der LIVE ist beendet",
  4500: "TikTok hat die Verbindung getrennt",
  4556: "TikTok antwortet nicht",
  4557: "LIVE nicht gefunden",
  1011: "Fehler beim Euler-Server",
  1006: "Verbindung blockiert (Netzwerk oder Schlüssel)",
};

export function userOf(o) {
  const u = o && (o.user || o.author || o.sender);
  if (u && typeof u === "object" && (u.uniqueId || u.unique_id || u.nickname)) return { id: u.uniqueId || u.unique_id || u.nickname, nick: u.nickname || "" };
  return null;
}

// Reine Funktion (testbar): extrahiert Ereignisse aus einer Euler-Nachricht.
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
  constructor(h) { this.h = h; this.ws = null; this.manualClose = true; this.nMsg = 0; this.nEv = 0; this.timer = null; this.retries = 0; this.seen = new Map(); }
  get connected() { return !!(this.ws && this.ws.readyState === 1); }
  connect(user, key) {
    user = String(user || "").trim().replace(/^@/, "");
    if (!user) { this.h.onStatus("TikTok-Name fehlt", "warn"); return; }
    this.user = user; this.key = String(key || "").trim();
    this.manualClose = false;
    clearTimeout(this.timer);
    // Nie zwei Verbindungen gleichzeitig: alte Verbindung sauber schließen
    if (this.ws) { const old = this.ws; this.ws = null; try { old.onclose = old.onmessage = old.onerror = null; old.close(); } catch (e) {} }
    this.h.onStatus("verbinde…", "wait");
    let ws;
    try { ws = new WebSocket("wss://ws.eulerstream.com?uniqueId=" + encodeURIComponent(user) + (this.key ? "&apiKey=" + encodeURIComponent(this.key) : "")); }
    catch (e) { this.h.onStatus("Fehler", "bad"); this.retry(); return; }
    this.ws = ws;
    ws.onopen = () => { if (this.ws !== ws) return; this.retries = 0; this.h.onStatus("Chat verbunden", "ok"); this.h.onDebug("verbunden mit @" + user + ", warte auf Nachrichten…"); };
    ws.onmessage = async ev => {
      if (this.ws !== ws) return;
      this.nMsg++;
      let t = ev.data; if (t instanceof Blob) t = await t.text();
      let j; try { j = JSON.parse(t); } catch (e) { this.h.onDebug("Nachricht nicht lesbar"); return; }
      const out = walk(j, []);
      this.nEv += out.length;
      const types = (j && j.messages ? j.messages.map(m => m.type || m.event || "?") : [Object.keys(j || {}).join(",")]).join(" ");
      this.h.onDebug("Nachrichten: " + this.nMsg + " · Ereignisse: " + this.nEv + "\nletzte: " + types.slice(0, 120));
      const now = Date.now();
      out.forEach(e => {
        // gleiche Nachricht doppelt im Baum? (manche Pakete enthalten Kopien) -> nur einmal verarbeiten
        const sig = e.k + "|" + e.u.id + "|" + (e.k === "comment" ? e.v : "");
        if (e.k === "comment" && now - (this.seen.get(sig) || 0) < 1500) return;
        this.seen.set(sig, now); if (this.seen.size > 500) this.seen.delete(this.seen.keys().next().value);
        const p = { user: e.u.id, nick: e.u.nick || e.u.id, source: "live" };
        if (e.k === "comment") this.h.onComment({ ...p, text: e.v });
        else if (e.k === "like") this.h.onLike({ ...p, count: e.v });
        else if (e.k === "follow") this.h.onFollow(p);
        else if (e.k === "gift") this.h.onGift(p);
      });
    };
    ws.onclose = e => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.h.onStatus("getrennt (" + (e.code || "") + ")", "bad");
      if (this.manualClose) return;
      this.h.onDebug("Code " + e.code + ": " + (CLOSE_REASONS[e.code] || "unbekannter Grund") + (e.reason ? " – " + e.reason : ""));
      this.retry(e.code);
    };
    ws.onerror = () => { if (this.ws === ws) this.h.onStatus("Verbindungsfehler", "bad"); };
  }
  retry(code) {
    if (this.manualClose) return;
    clearTimeout(this.timer);
    const wait = code === 4429 ? 60000 : Math.min(30000, 5000 * Math.pow(1.5, this.retries++));
    this.h.onDebug("neuer Versuch in " + Math.round(wait / 1000) + " s…");
    this.timer = setTimeout(() => this.connect(this.user, this.key), wait);
  }
  close() { this.manualClose = true; clearTimeout(this.timer); const w = this.ws; this.ws = null; try { w && w.close(); } catch (e) {} this.h.onStatus("getrennt", "idle"); }
}
