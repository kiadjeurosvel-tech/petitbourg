// ADMIN — panneau de contrôle. Fonctionne dans la fenêtre de diffusion (touche A)
// ou dans une fenêtre séparée (?admin=1) reliée par BroadcastChannel.

export const CHANNEL = "archive27-admin";

const PHASES = [["reactivation", "Réactivation"], ["exploration", "Exploration"], ["apprentissage", "Apprentissage"], ["anomalie", "Anomalie"], ["decision", "Décision"], ["archivage", "Archivage"], ["transmission", "Transmission finale"]];

export function createAdminPanel(el, send, { remote = false, onClose } = {}) {
  el.innerHTML = `
  <h2>ADMINISTRATION <button data-c="close" style="padding:2px 10px">${remote ? "↻" : "✕"}</button></h2>
  <div class="status" id="aStatus">${remote ? "En attente de la fenêtre de diffusion…\nOuvre le jeu dans un autre onglet du même navigateur." : "…"}</div>
  <h4>PARTIE</h4>
  <div class="grid">
    <button data-c="start">▶ Démarrer l'épisode</button>
    <button data-c="next">⏭ Phase suivante</button>
    <button data-c="pause">⏸ Pause</button>
    <button data-c="resume">⏯ Reprendre</button>
  </div>
  <h4>ÉVÉNEMENTS</h4>
  <div class="row"><select id="aPhase">${PHASES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select><button data-c="phase">Aller à</button></div>
  <div class="row"><select id="aEp">${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}">Épisode ${i + 1}</option>`).join("")}</select><button data-c="episode">Changer de salle</button></div>
  <div class="grid">
    <button data-c="fragment">Révéler un fragment</button>
    <button data-c="anomaly">Tester une anomalie</button>
  </div>
  <textarea id="aTx" rows="2" placeholder="Texte d'une transmission manuelle de 27"></textarea>
  <button data-c="transmit" style="width:100%">Déclencher la transmission</button>
  <h4>SIMULATION (marquée « SIM », jamais présentée comme TikTok)</h4>
  <div class="row"><input id="aCom" placeholder="commentaire simulé, ex. : amour"><button data-c="simComment">Commentaire</button></div>
  <div class="grid">
    <button data-c="simLike">+50 likes</button>
    <button data-c="simFollow">Abonnement</button>
    <button data-c="simGift">Cadeau</button>
    <button data-c="simBurst">Rafale (10 archivistes)</button>
  </div>
  <h4>AFFICHAGE</h4>
  <div class="grid">
    <button data-c="cinema">Mode cinéma</button>
    <button data-c="emergency" class="warn">Masquage d'urgence</button>
    <button data-c="connect">Reconnecter le chat</button>
    <button data-c="disconnect">Couper le chat</button>
    <button data-c="voice">Voix de 27 on/off</button>
  </div>
  <h4>PARAMÈTRES</h4>
  <div class="row"><select id="aMode"><option value="histoire">Mode histoire</option><option value="continu">Mode continu</option><option value="episode">Mode épisode</option></select><button data-c="timeMode">Appliquer</button></div>
  <div class="row"><label style="flex:2">Cooldown par archiviste (s)<input id="aCd" type="number" min="2" max="60" value="8"></label><button data-c="cooldown">OK</button></div>
  <label><input type="checkbox" id="aAuto" checked style="width:auto"> Phases automatiques</label>
  <h4>ARCHIVES ET SAUVEGARDE</h4>
  <div class="grid">
    <button data-c="archives">Consulter les archives</button>
    <button data-c="export">Exporter (JSON)</button>
    <button data-c="import">Importer (JSON)</button>
    <button data-c="reset" class="warn">Nouvelle partie</button>
  </div>
  <input type="file" id="aFile" accept="application/json,.json" hidden>
  <div class="status" id="aArch" hidden style="margin-top:8px;max-height:320px;overflow:auto"></div>`;

  const $ = s => el.querySelector(s);
  el.addEventListener("click", e => {
    const b = e.target.closest("button[data-c]"); if (!b) return;
    const c = b.dataset.c;
    if (c === "close") { if (remote) send("ping"); else onClose && onClose(); return; }
    if (c === "phase") return send("phase", $("#aPhase").value);
    if (c === "episode") return send("episode", Number($("#aEp").value));
    if (c === "transmit") { const t = $("#aTx").value.trim(); if (t) send("transmit", t); $("#aTx").value = ""; return; }
    if (c === "simComment") { send("simComment", $("#aCom").value.trim() || "amour"); $("#aCom").value = ""; return; }
    if (c === "timeMode") return send("timeMode", $("#aMode").value);
    if (c === "cooldown") return send("cooldown", Number($("#aCd").value));
    if (c === "reset") { if (confirm("Effacer toute la progression et recommencer une nouvelle partie ?\nPense à exporter la sauvegarde avant.")) send("reset"); return; }
    if (c === "import") { $("#aFile").click(); return; }
    if (c === "archives") { const a = $("#aArch"); a.hidden = !a.hidden; send("archives"); return; }
    send(c);
  });
  $("#aAuto").addEventListener("change", e => send("autoPhases", e.target.checked));
  $("#aFile").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = await f.text(); e.target.value = "";
    if (confirm("Remplacer la partie actuelle par cette sauvegarde ?")) send("import", txt);
  });

  return {
    update(s) {
      if (!s) return;
      $("#aStatus").textContent = s.text;
      if (document.activeElement !== $("#aMode")) $("#aMode").value = s.timeMode;
      if (s.archives != null) $("#aArch").textContent = s.archives;
    },
    download(name, text) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
  };
}
