# Animation des personnages articulés (exécuté dans render3d.py quand l'épisode a "rig": true)
# Actions par scène : "acts": [{"who": "mayor" | "p0" | ["p0","p1"] | "fans", "do": "walk|wave|clap|talk|cheer|dance|sit|idle",
#                              "t": [début, fin] en s depuis le début de la scène (fin absente = fin de scène),
#                              "path": [[lot, dx, dy], ...] (walk), "face": angle en degrés à la fin (0 = face caméra)}]
STRIDE = 1.5            # longueur d'un cycle de marche (2 pas) en m, liée à la distance parcourue -> pas de glissement
SMP = 2                 # une clé toutes les 2 images (courbes lissées entre les clés)
ALL = dict(C); ALL["mayor"] = mayor
def _who(w):
    if w == "fans": return [k for k in ALL if k.startswith("fan")]
    if w == "crowd": return [k for k in ALL if k.startswith("crowd")]
    return w if isinstance(w, list) else [w]
def _sm(x): x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)

ACTS = {}
for si, sc_ in enumerate(scenes):
    t0s, t1s = TS[si]["t0"], TS[si]["t1"]
    for a in sc_.get("acts", []):
        tt = a.get("t", [0, None]); ta = t0s + tt[0]; tb = t0s + tt[1] if len(tt) > 1 and tt[1] is not None else t1s
        for cid in _who(a["who"]):
            if cid in ALL and cid in L.RIG: ACTS.setdefault(cid, []).append(dict(a, ta=ta, tb=tb))
for a in EP.get("acts_all", []):   # actions sur tout l'épisode (temps absolus)
    tt = a.get("t", [0, None]); ta = tt[0]; tb = tt[1] if len(tt) > 1 and tt[1] is not None else TM["dur"]
    for cid in _who(a["who"]):
        if cid in ALL and cid in L.RIG: ACTS.setdefault(cid, []).append(dict(a, ta=ta, tb=tb))
DUR_ = TM["dur"]; NF_ = F(DUR_)
TALKS = {}   # répliques : le personnage parle (bouche + gestes)
for seg in TM.get("talk", []):
    cid = EP.get("cast", {}).get(seg["who"])
    if cid in ALL and cid in L.RIG:
        TALKS.setdefault(cid, []).append((seg["t0"], seg["t1"]))
        if not any(a["ta"] < seg["t1"] and a["tb"] > seg["t0"] and a["do"] in ("cheer", "dance", "sit", "clap", "wave") for a in ACTS.get(cid, [])):
            ACTS.setdefault(cid, []).append({"do": "talk", "ta": seg["t0"], "tb": seg["t1"]})

def _route(cid, o):
    """positions au cours du temps : liste de segments (t0, t1, [points], longueurs)"""
    x, y = o.location.x, o.location.y; segs = []
    for a in sorted(ACTS.get(cid, []), key=lambda a: a["ta"]):
        if a["do"] == "tp": a = dict(a, tb=a["ta"] + .001)   # téléportation (changement de lieu à une coupe)
        elif a["do"] != "walk": continue
        pts = [(x, y)] + [lotp(p[0], p[1], p[2]) for p in a["path"]]
        ls = [math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)]
        segs.append((a["ta"], a["tb"], pts, ls)); x, y = pts[-1]
    return segs
def _pos(segs, base, t):
    """(x, y, distance parcourue cumulée, cap) à l'instant t"""
    x, y = base; d_acc = 0.0; head = None
    for (ta, tb, pts, ls) in segs:
        tot = sum(ls) or 1e-6
        if t <= ta: return x, y, d_acc, head
        u = min(1.0, (t - ta) / max(.01, tb - ta)); u = u * u * (3 - 2 * u) if tot < 3 else min(1.0, u)   # courte marche : départ et arrivée en douceur
        dd = u * tot; acc = 0.0
        for i, l in enumerate(ls):
            if dd <= acc + l or i == len(ls) - 1:
                f = 0 if l == 0 else (dd - acc) / l; f = min(1.0, f)
                x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f; y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f
                head = math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); break
            acc += l
        d_acc += dd
        if t < tb and tb - ta > .01: return x, y, d_acc, ("walk", head)
    return x, y, d_acc, head

def _pose(cid, t, ph, walking, dist):
    """angles des pivots (rx, ry, rz) + hauteur/inclinaison du buste"""
    br = math.sin(2 * math.pi * (t / 3.2) + ph)
    P = {"legL": [0, 0, 0], "legR": [0, 0, 0], "armL": [.04 * br, .12, 0], "armR": [-.04 * br, -.12, 0],
         "head": [.03 * math.sin(t * 1.3 + ph), 0, .12 * math.sin(t * .55 + ph * 2)], "bz": .012 * (br + 1), "blean": 0.0, "root_dz": 0.0}
    acts = [a for a in ACTS.get(cid, []) if a["ta"] - .3 <= t <= a["tb"] + .3]
    for a in acts:
        w = _sm((t - a["ta"]) / .3) * _sm((a["tb"] - t) / .3)
        if w <= 0: continue
        d = a["do"]; Q = None; tl = t - a["ta"]
        if d == "walk" and walking:
            phi = 2 * math.pi * dist / L.RIG[cid].get("stride", STRIDE); A = .5
            Q = {"legL": [A * math.sin(phi), 0, 0], "legR": [-A * math.sin(phi), 0, 0],
                 "armL": [-.45 * math.sin(phi), .1, 0], "armR": [.45 * math.sin(phi), -.1, 0],
                 "head": [.04, 0, 0], "bz": .05 * abs(math.cos(phi)), "blean": .07}
        elif d == "wave":
            Q = {"armR": [-.15, -2.55 - .3 * math.sin(2 * math.pi * 2.0 * tl), 0], "head": [-.05, .1, 0]}
        elif d == "clap":
            c = (1 + math.sin(2 * math.pi * 2.6 * tl + ph)) / 2
            Q = {"armL": [-1.25, 0, .25 + .3 * c], "armR": [-1.25, 0, -.25 - .3 * c], "head": [-.06, 0, 0], "bz": .02 * c}
        elif d == "talk":
            Q = {"armR": [-.7 + .25 * math.sin(2 * math.pi * 1.1 * tl), -.35, -.2], "armL": [-.25, .2, 0],
                 "head": [.07 * math.sin(2 * math.pi * 1.6 * tl), 0, .1 * math.sin(tl * 1.2)]}
        elif d == "cheer":
            j = abs(math.sin(2 * math.pi * 1.6 * tl + ph))
            Q = {"armL": [0, 2.7 + .15 * j, 0], "armR": [0, -2.7 - .15 * j, 0], "root_dz": .35 * j, "legL": [-.3 * j, 0, 0], "legR": [-.3 * j, 0, 0], "head": [-.1, 0, 0]}
        elif d == "dance":
            b = math.sin(2 * math.pi * 1.9 * tl + ph)
            Q = {"armL": [0, 1.6 + .9 * b, 0], "armR": [0, -1.6 + .9 * b, 0], "bz": .07 * abs(b), "head": [0, .15 * b, 0], "blean": .1 * b,
                 "legL": [.25 * max(0, b), 0, 0], "legR": [.25 * max(0, -b), 0, 0]}
        elif d == "roar":   # rugissement : tête en arrière, bras écartés, buste en arrière
            e = _sm(tl / .35) * (1 - .3 * _sm((tl - .9) / .4))
            Q = {"head": [-.5 * e, 0, .12 * math.sin(2 * math.pi * 5 * tl) * e], "armL": [-.3, .9 * e, 0], "armR": [-.3, -.9 * e, 0], "blean": -.14 * e, "bz": .06 * e}
        elif d == "sit":
            Q = {"legL": [-1.45, 0, .05], "legR": [-1.45, 0, -.05], "root_dz": -.55, "armL": [-.3, .5, 0], "armR": [-.3, -.5, 0], "blean": -.08}
        if Q:
            for k_, v in Q.items():
                if isinstance(v, list): P[k_] = [P[k_][i] * (1 - w) + v[i] * w for i in range(3)]
                else: P[k_] = P[k_] * (1 - w) + v * w
    return P

def _key(o, prop, f, v, idx=-1):
    setattr(o, prop, v); o.keyframe_insert(prop, frame=f, index=idx)

for cid, o in ALL.items():
    if cid not in L.RIG: continue
    R_ = L.RIG[cid]; ph = random.uniform(0, 6.28); body = R_["body"]; bz0 = body.location.z
    if cid not in ACTS:   # habitant qui ne joue pas : respiration et petits mouvements en boucle
        per = int(FPS * 3.2)
        for f in range(1, per + 2, max(2, per // 4)):
            P = _pose(cid, (f - 1) / FPS, ph, False, 0)
            _key(body, "location", f, (0, 0, bz0 + P["bz"]), 2)
            for k_ in ("armL", "armR", "head"): _key(R_[k_], "rotation_euler", f, tuple(P[k_]))
            if "tail" in R_: _key(R_["tail"], "rotation_euler", f, (0, 0, .3 * math.sin(2 * math.pi * (f - 1) / per)))
        for ob in (body, R_["armL"], R_["armR"], R_["head"]) + ((R_["tail"],) if "tail" in R_ else ()):
            for fc_ in fcs(ob):
                try: fc_.modifiers.new('CYCLES')
                except Exception: pass
        sh = random.randint(0, per)
        for ob in (body, R_["armL"], R_["armR"], R_["head"]):
            for fc_ in fcs(ob):
                for p_ in fc_.keyframe_points: p_.co.x += sh; p_.handle_left.x += sh; p_.handle_right.x += sh
        continue
    segs = _route(cid, o); base = (o.location.x, o.location.y)
    face = 0.0; yaw_prev = None; last_head = None
    for a in sorted(ACTS[cid], key=lambda a: a["ta"]):
        pass
    for f in range(1, NF_ + 1, SMP):
        t = (f - 1) / FPS
        x, y, dist, hd = _pos(segs, base, t)
        walking = isinstance(hd, tuple)
        # cap : sens de la marche, sinon l'angle "face" de la dernière action commencée (0 = face caméra)
        fa = [a for a in ACTS[cid] if a["ta"] <= t and "face" in a]
        tgt_face = math.radians(fa[-1]["face"]) if fa else 0.0
        if walking: yaw_t = hd[1] + math.pi / 2   # le personnage regarde -y quand yaw = 0
        else: yaw_t = tgt_face
        if yaw_prev is None: yaw = yaw_t
        else:
            dy_ = (yaw_t - yaw_prev + math.pi) % (2 * math.pi) - math.pi
            yaw = yaw_prev + max(-.35, min(.35, dy_))   # demi-tour progressif (~0,3 s)
        yaw_prev = yaw
        P = _pose(cid, t, ph, walking, dist)
        _key(o, "location", f, (x, y, P["root_dz"]))
        _key(o, "rotation_euler", f, (0, 0, yaw))
        _key(body, "location", f, (0, 0, bz0 + P["bz"]))
        _key(body, "rotation_euler", f, (P["blean"], 0, 0))
        for k_ in ("legL", "legR", "armL", "armR", "head"): _key(R_[k_], "rotation_euler", f, tuple(P[k_]))
        if "legBL" in R_: _key(R_["legBL"], "rotation_euler", f, tuple(P["legR"])); _key(R_["legBR"], "rotation_euler", f, tuple(P["legL"]))
        if "tail" in R_: _key(R_["tail"], "rotation_euler", f, (0, 0, (.45 if walking else .3) * math.sin(2 * math.pi * (2.2 if walking else 1.1) * t + ph)))
        if "mouth" in R_:
            sp_ = any(a <= t <= b for a, b in TALKS.get(cid, []))
            op = (.5 + .5 * abs(math.sin(2 * math.pi * 4.3 * t + ph)) * (.6 + .4 * math.sin(2 * math.pi * 1.7 * t))) if sp_ else 0.0
            _key(R_["mouth"], "scale", f, (1 - .15 * op, 1, 1 + 1.8 * op))
lg("rig : %d personnages animés, %d en boucle" % (len(ACTS), sum(1 for k in ALL if k in L.RIG) - len(ACTS)))
