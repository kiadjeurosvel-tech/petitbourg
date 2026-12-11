// ADMIN – Steuerpult. Im Sendefenster (Taste A) oder als eigenes Fenster (?admin=1, per BroadcastChannel verbunden).
// Während der Sendung unsichtbar, solange es nicht geöffnet wird.

export const CHANNEL = "stadtleben-admin";

export function createAdminPanel(el, send, { remote = false, defs = {}, events = {} } = {}) {
  const types = Object.entries(defs).filter(([, d]) => d.buildable !== false).map(([k, d]) => `<option value="${k}">${d.name}</option>`).join("");
  const evOpts = [
    ...Object.entries(events.problems || {}).map(([k, d]) => `<option value="problem:${k}">Problem: ${d.title}</option>`),
    ...Object.entries(events.random || {}).map(([k, d]) => `<option value="random:${k}">Zufall: ${d.title}</option>`),
    ...Object.entries(events.triggered || {}).map(([k, d]) => `<option value="random:${k}">Ausgelöst: ${d.title}</option>`),
    `<option value="milestone:">Meilenstein-Ansage</option>`,
  ].join("");
  const prioRows = ["answer", "problem", "milestone", "buildDone", "event", "follow", "buildStart", "likes", "greet", "unknown", "idle"]
    .map(k => `<label>${({ answer: "Antworten", problem: "Probleme", milestone: "Meilensteine", buildDone: "Gebäude fertig", event: "Ereignisse", follow: "Neue Follower", buildStart: "Baubeginn", likes: "Likes", greet: "Begrüßung", unknown: "Unverstanden", idle: "Auto-Moderation" })[k]}<input type="number" min="0" max="9" data-prio="${k}"></label>`).join("");

  el.innerHTML = `
  <h2>ADMIN <button data-c="close">${remote ? "↻" : "✕"}</button></h2>
  <div class="status" id="aStatus">${remote ? "Warte auf das Sendefenster …\nÖffne das Spiel in einem anderen Tab desselben Browsers." : "…"}</div>
  <h4>Simulation</h4>
  <div class="grid3">
    <button data-c="resume">▶ Start</button><button data-c="pause">⏸ Pause</button><button data-c="saveNow">💾 Speichern</button>
  </div>
  <div class="row"><label>Tempo<select id="aSpeed"><option value="1">normal</option><option value="2">2×</option><option value="4">4×</option></select></label><button data-c="speed">Übernehmen</button></div>
  <h4>Gebäude & Ereignisse</h4>
  <div class="row"><select id="aType">${types}</select><button data-c="place">Sofort bauen (gratis)</button></div>
  <div class="row"><select id="aEvent">${evOpts}</select><button data-c="event">Ereignis testen</button></div>
  <div class="grid"><button data-c="money">+200 Münzen</button><button data-c="clearOrders">Bauliste leeren</button></div>
  <h4>Zuschauer simulieren (als TEST markiert)</h4>
  <div class="row"><input id="aCom" placeholder="z. B. Baue einen Supermarkt"><input id="aNick" placeholder="Name" value="Testzuschauer" style="flex:.6"><button data-c="simComment" style="flex:.5">Senden</button></div>
  <div class="grid3"><button data-c="simLike">+25 Likes</button><button data-c="simFollow">Follower</button><button data-c="simGift">Geschenk</button></div>
  <div class="row"><label>Test-Zuschauer<input id="aBots" type="number" min="1" max="60" value="15"></label><label>Kommentare/min<input id="aRate" type="number" min="5" max="400" value="40"></label><button data-c="bots" id="aBotsBtn">Starten</button></div>
  <h4>Moderatorenstimme</h4>
  <div class="grid"><button data-c="voiceToggle" id="aVoiceBtn">Stimme an/aus</button><button data-c="voiceTest">🔊 Test</button></div>
  <div class="row"><select id="aVoice"></select><button data-c="voiceSel" style="flex:.4">Wählen</button></div>
  <div class="row"><label>Lautstärke <input id="aVol" type="range" min="0" max="1" step="0.05"></label><label>Tempo <input id="aRateV" type="range" min="0.7" max="1.4" step="0.05"></label><label>Tonhöhe <input id="aPitch" type="range" min="0.6" max="1.4" step="0.05"></label></div>
  <div class="row"><label><input type="checkbox" id="aAuto"> Automatische Moderation</label></div>
  <div class="row"><label>Inaktivität bis Moderation (ms)<input id="aIdle" type="number" min="500" max="60000" step="100"></label><label>Sprach-Cooldown (ms)<input id="aCool" type="number" min="0" max="120000" step="500"></label></div>
  <div class="row"><input id="aSay" placeholder="Eigenen Satz sprechen lassen"><button data-c="say" style="flex:.4">Sprechen</button></div>
  <div class="grid"><button data-c="voiceStop">⏹ Stimme stoppen</button><button data-c="voicePause">⏯ Pause/Weiter</button></div>
  <h4>Ereignisprioritäten (0 = am wichtigsten)</h4>
  <div class="grid3">${prioRows}</div>
  <button data-c="prio" style="width:100%;margin-top:8px">Prioritäten übernehmen</button>
  <h4>Chat & Spam-Schutz</h4>
  <div class="row"><label>Cooldown je Zuschauer (s)<input id="aCd" type="number" min="1" max="120"></label><label>Likes für Schub<input id="aLikeSchub" type="number" min="10" max="5000"></label><label>Likes für Fest<input id="aLikeFest" type="number" min="50" max="50000"></label></div>
  <button data-c="chatCfg" style="width:100%">Übernehmen</button>
  <div class="grid" style="margin-top:10px"><button data-c="connect">Chat neu verbinden</button><button data-c="disconnect">Chat trennen</button><button data-c="hideChat" class="warn">Chat-Inhalte ausblenden (H)</button><button data-c="hint">Hinweiszeile an/aus</button></div>
  <h4>Spielstand</h4>
  <div class="row"><label>Name der Stadt<input id="aCity"></label><button data-c="cityName" style="flex:.4">OK</button></div>
  <div class="grid3"><button data-c="export">Exportieren</button><button data-c="import">Importieren</button><button data-c="reset" class="warn">Zurücksetzen</button></div>
  <input type="file" id="aFile" accept="application/json,.json" hidden>`;

  const $ = s => el.querySelector(s);
  let filled = false, botsOn = false;
  el.addEventListener("click", e => {
    const b = e.target.closest("button[data-c]"); if (!b) return;
    const c = b.dataset.c;
    const map = {
      speed: () => send("speed", Number($("#aSpeed").value)),
      place: () => send("place", $("#aType").value),
      event: () => send("event", $("#aEvent").value),
      simComment: () => { const t = $("#aCom").value.trim(); if (t) send("simComment", { text: t, nick: $("#aNick").value.trim() || "Testzuschauer" }); $("#aCom").value = ""; },
      bots: () => { botsOn = !botsOn; b.textContent = botsOn ? "Stoppen" : "Starten"; b.classList.toggle("on", botsOn); send("bots", botsOn ? { n: Number($("#aBots").value), rate: Number($("#aRate").value) } : null); },
      voiceSel: () => send("voiceSel", $("#aVoice").value),
      say: () => { const t = $("#aSay").value.trim(); if (t) send("say", t); $("#aSay").value = ""; },
      prio: () => { const p = {}; el.querySelectorAll("[data-prio]").forEach(i => { if (i.value !== "") p[i.dataset.prio] = Number(i.value); }); send("prio", p); },
      chatCfg: () => send("chatCfg", { cooldown: Number($("#aCd").value), schub: Number($("#aLikeSchub").value), fest: Number($("#aLikeFest").value) }),
      cityName: () => send("cityName", $("#aCity").value.trim()),
      import: () => $("#aFile").click(),
      reset: () => { if (confirm("Die ganze Stadt löschen und neu anfangen?\nTipp: vorher exportieren.")) if (confirm("Wirklich zurücksetzen? Das kann nicht rückgängig gemacht werden.")) send("reset"); },
    };
    (map[c] || (() => send(c)))();
  });
  el.addEventListener("change", e => {
    const id = e.target.id;
    if (id === "aVol") send("volume", Number(e.target.value));
    if (id === "aRateV") send("rate", Number(e.target.value));
    if (id === "aPitch") send("pitch", Number(e.target.value));
    if (id === "aAuto") send("auto", e.target.checked);
    if (id === "aIdle") send("idleDelay", Number(e.target.value));
    if (id === "aCool") send("idleCooldown", Number(e.target.value));
    if (id === "aFile") { const f = e.target.files[0]; if (!f) return; f.text().then(t => send("import", t)); e.target.value = ""; }
  });
  return {
    update(st) {
      $("#aStatus").textContent = st.text || "";
      if (st.voices && $("#aVoice").options.length !== st.voices.length) $("#aVoice").innerHTML = st.voices.map(v => `<option>${v}</option>`).join("") || "<option>keine deutsche Stimme</option>";
      if (st.voice) $("#aVoice").value = st.voice;
      $("#aVoiceBtn").classList.toggle("on", !!st.voiceOn);
      if (!filled && st.cfg) {
        filled = true; const c = st.cfg;
        $("#aVol").value = c.volume; $("#aRateV").value = c.rate; $("#aPitch").value = c.pitch; $("#aAuto").checked = c.auto;
        $("#aIdle").value = c.idleDelay; $("#aCool").value = c.idleCooldown; $("#aCd").value = c.cooldown;
        $("#aLikeSchub").value = c.schub; $("#aLikeFest").value = c.fest; $("#aCity").value = c.cityName || "";
        el.querySelectorAll("[data-prio]").forEach(i => { i.value = c.prio[i.dataset.prio] ?? ""; });
      }
    },
    download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); },
  };
}
