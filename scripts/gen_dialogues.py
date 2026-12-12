"""Génère chaque réplique d'episodes/dialogues/serie10.json (une seule fois, jamais de nouvel essai).
Les fichiers déjà présents sont sautés : relancer ne coûte rien pour eux."""
import json, os, sys, subprocess, urllib.request, urllib.error, urllib.parse
K = os.environ["ELEVENLABS_API_KEY"]; H = {"xi-api-key": K, "Content-Type": "application/json"}
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(SRC), "audio")
d = json.load(open(SRC))
def req(method, url, body=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=H, method=method)
    with urllib.request.urlopen(r, timeout=180) as f: return f.read()
# 1) voix : présentes dans le compte ? sinon on les ajoute depuis la bibliothèque
mine = {v["voice_id"] for v in json.loads(req("GET", "https://api.elevenlabs.io/v1/voices"))["voices"]}
for who, vid in d["voices"].items():
    if vid in mine: continue
    try:
        req("GET", f"https://api.elevenlabs.io/v1/voices/{vid}"); print("voix OK", who); continue
    except urllib.error.HTTPError: pass
    sv = json.loads(req("GET", "https://api.elevenlabs.io/v1/shared-voices?" + urllib.parse.urlencode({"page_size": 100, "language": "fr", "search": vid})))["voices"]
    sv = [v for v in sv if v["voice_id"] == vid]
    if not sv: print("VOIX INTROUVABLE", who, vid); sys.exit(1)
    req("POST", f"https://api.elevenlabs.io/v1/voices/add/{sv[0]['public_owner_id']}/{vid}", {"new_name": "PB " + who}); print("voix ajoutée", who)
# 2) crédits suffisants ?
need = sum(len(l["text"]) for e in d["episodes"] for i, l in enumerate(e["lines"]) if not os.path.exists(f"{OUT}/{e['slug']}/{i:02d}_{l['who']}.mp3"))
u = json.loads(req("GET", "https://api.elevenlabs.io/v1/user/subscription")); left = u["character_limit"] - u["character_count"]
print("à générer", need, "caractères ; crédits restants", left)
if need > left: print("PAS ASSEZ DE CRÉDITS, arrêt"); sys.exit(1)
# 3) génération
idx = {}
for e in d["episodes"]:
    os.makedirs(f"{OUT}/{e['slug']}", exist_ok=True); idx[e["slug"]] = []
    for i, l in enumerate(e["lines"]):
        fn = f"{OUT}/{e['slug']}/{i:02d}_{l['who']}.mp3"
        if not os.path.exists(fn):
            try:
                audio = req("POST", f"https://api.elevenlabs.io/v1/text-to-speech/{l['voice']}?output_format=mp3_44100_128",
                            {"text": l["text"], "model_id": d.get("model", "eleven_v3"), "language_code": "fr", "voice_settings": {"stability": 0.5, "similarity_boost": 0.8}})
            except urllib.error.HTTPError as ex:
                print("ERREUR", e["slug"], i, ex.code, ex.read()[:300]); break
            open(fn, "wb").write(audio)
        dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", fn], capture_output=True, text=True).stdout or 0)
        idx[e["slug"]].append({"file": os.path.basename(fn), "who": l["who"], "text": l["text"], "dur": round(dur, 2)})
    tot = sum(x["dur"] for x in idx[e["slug"]]); print(f"{e['n']:2d} {e['title']} : {len(idx[e['slug']])} répliques, {tot:.1f} s de voix")
json.dump(idx, open(f"{OUT}/index.json", "w"), ensure_ascii=False, indent=1)
