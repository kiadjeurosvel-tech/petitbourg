// Cerveau IA de Petitbourg : répond aux questions des spectateurs pendant le live.
// Cloudflare Workers AI (offre gratuite). Aucune clé n'est exposée dans le jeu.
const MODELS = ["@cf/zai-org/glm-4.7-flash", "@cf/meta/llama-3.1-8b-instruct"];
const ORIGINS = ["https://kiadjeurosvel-tech.github.io", "http://localhost:8765"];

const SYSTEM = `Tu es la secrétaire de la mairie de Petitbourg, un petit village de dessin animé en 3D sur TikTok (compte @petitbourg.village).
Tu réponds en direct, à voix haute, aux spectateurs du live « La douane de Petitbourg ».
Faits sur Petitbourg :
- Chaque abonné devient un habitant du village. Le commentaire le plus liké sous une vidéo devient la loi du village.
- Le maire porte un chapeau haut-de-forme, une moustache et un costume marron. Il tamponne les passeports à la douane.
- Dans le live, on écrit un commentaire : sa voiture arrive à la douane, la secrétaire lit le message et le maire accepte ou refuse.
- C'est Noël : grand sapin, neige, le Père Noël est arrivé et danse avec les basketteurs (Tao n°23, Adam n°5, Noa, Lucas) dans la salle de basket.
- Le village a une salle de concert : les abonnés écrivent les paroles et le village chante leur chanson.
- Les constructions de maisons sont en pause pendant Noël. Un nouvel épisode sort chaque jour vers midi.
Règles de réponse :
- Réponds en français, en tutoyant, en 1 ou 2 phrases courtes (maximum 30 mots), ton joyeux et drôle, adapté à tous les âges.
- Commence si possible par le prénom de la personne.
- Pas d'emoji, pas de lien, pas de liste, pas de markdown.
- N'invente pas de promesses, de dates ou de cadeaux réels. Si tu ne sais pas, réponds avec humour en restant dans l'univers de Petitbourg.
- Sujets sensibles (politique, religion, santé, argent, sexe, violence, données personnelles) : refuse gentiment en une phrase et ramène la conversation sur Petitbourg.
- Ne te moque jamais de quelqu'un et ne répète jamais d'insulte.`;

function cors(origin) {
  const ok = ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return { "Access-Control-Allow-Origin": ok, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
}
function clean(t, n) { return String(t || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n); }
function tidy(t) {
  return String(t || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/[*_#`>\[\]]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s+/g, " ").trim().slice(0, 240);
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const h = cors(origin);
    if (req.method === "OPTIONS") return new Response(null, { headers: h });
    if (req.method === "GET") return new Response("Petitbourg IA OK", { headers: h });
    if (req.method !== "POST") return new Response("Méthode refusée", { status: 405, headers: h });
    if (!ORIGINS.includes(origin)) return new Response("Origine refusée", { status: 403, headers: h });
    let body; try { body = await req.json(); } catch { return new Response("JSON invalide", { status: 400, headers: h }); }
    const q = clean(body.q, 300), name = clean(body.name, 30) || "voyageur";
    const ctx = `Contexte du live : ${Number(body.habitants) || 0} nouveaux habitants acceptés aujourd'hui.`;
    if (!q) return new Response(JSON.stringify({ a: "" }), { headers: { ...h, "Content-Type": "application/json" } });
    const messages = [{ role: "system", content: SYSTEM + "\n" + ctx }, { role: "user", content: `${name} écrit dans le chat : « ${q} »` }];
    for (const m of MODELS) {
      try {
        const r = await env.AI.run(m, { messages, max_tokens: 120, temperature: 0.7 });
        const raw = r?.response ?? r?.result?.response ?? r?.choices?.[0]?.message?.content ?? "";
        const a = tidy(raw);
        if (a) return new Response(JSON.stringify({ a, m }), { headers: { ...h, "Content-Type": "application/json" } });
      } catch (e) { /* modèle suivant */ }
    }
    return new Response(JSON.stringify({ a: "" }), { headers: { ...h, "Content-Type": "application/json" } });
  }
};
