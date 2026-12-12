"""Génère episodes/s3d_serie10_NN.json à partir des dialogues (une scène par réplique)."""
import json
D = json.load(open("episodes/dialogues/serie10.json"))
LOOK = {
 "chloe": dict(tag="Chloé", coat=[.95, .45, .2], hair=[.85, .65, .25], girl=True, skirt=[.1, .6, .6]),
 "bernard": dict(tag="Bernard", coat=[.95, .78, .4], hair=[.35, .22, .12], pants=[.3, .25, .2]),
 "leo": dict(tag="Léo", coat=[.85, .22, .2], hair=[.06, .05, .05], pants=[.15, .2, .35]),
 "lili": dict(tag="Lili", coat=[.7, .5, .95], hair=[.4, .22, .1], girl=True, skirt=[.5, .25, .75]),
 "e": dict(tag="E'", coat=[.95, .5, .72], hair=[.3, .17, .08], girl=True, skirt=[.85, .2, .45]),
 "santa": dict(tag="PÈRE NOËL", coat=[.85, .08, .1], hair=[1, 1, 1], pants=[.85, .08, .1], hat="santa", s=1.12),
 "police": dict(tag="Agent Moreau", coat=[.12, .2, .45], hair=[.1, .08, .06], pants=[.1, .12, .3], hat="cap"),
 "douanier": dict(tag="Douanier Marc", coat=[.15, .3, .6], hair=[.2, .12, .08], pants=[.12, .15, .3], hat="cap"),
 "intrus": dict(tag="???", coat=[.6, .6, .63], hair=[.3, .3, .3], pants=[.4, .4, .42]),
 "grandeville": dict(tag="Maire de Grandeville", coat=[.3, .3, .36], hair=[.2, .2, .2], pants=[.2, .2, .25], mayor_style=True),
}
SUB = {"maire": [255, 255, 255], "femme": [255, 175, 95], "homme": [255, 220, 130], "fille": [255, 165, 225], "jeune": [150, 235, 165], "vieux": [255, 130, 130], "rival": [175, 195, 255], "bizarre": [210, 210, 210]}
def wide(lot, dx=0, dy=-16, d0=24, d1=16, a0=-14, a1=-4, e0=12, e1=8, cz=2.2): return {"lot": lot, "dx": dx, "dy": dy, "cz": cz, "d0": d0, "d1": d1, "a0": a0, "a1": a1, "e0": e0, "e1": e1, "w": 1}
def close(lot, dx, dy, d0=6.5, d1=5, a=15, cz=1.8): return {"lot": lot, "dx": dx, "dy": dy, "cz": cz + .15, "d0": d0 + .6, "d1": d1 + .6, "a0": a, "a1": a * .4, "e0": 9, "e1": 6, "w": 1}
def badge(t, c="red", size=58): return {"type": "badge", "text": t, "color": c, "y": 120, "size": size}
def label(t, c="gold", size=54): return {"type": "label", "text": t, "color": c, "y": 120, "size": size}
CHALET = {"key": "chalet_live", "fn": "chalet_noel", "i": -4, "j": -2}
EPS = {}
# 1 ---------------------------------------------------------------- Qui a volé le sapin ?
EPS[1] = dict(lot="sapin", cast={"maire": "mayor", "femme": "p0", "homme": "p1", "fille": "p2", "jeune": "p3", "vieux": "p4"},
 people=[("chloe", -3.6, -17), ("bernard", 3.6, -17), ("lili", -6.8, -18.6), ("leo", 6.8, -18.6), ("santa", -13, -24)], mayor_at=[0, -15],
 crowd=True, crowd_at="sapin",
 sc={0: dict(shots=[wide("sapin", dy=-16, d0=22, d1=13, e0=12, e1=8)], overlays=[badge("LE SAPIN A DISPARU !")]),
     6: dict(overlays=[label("DES TRACES DANS LA NEIGE…", "blue", 48)]),
     7: dict(shots=[wide("sapin", dy=-20, d0=12, d1=9, a0=-30, a1=-15, e0=22, e1=16, cz=.5)]),
     8: dict(show=["p4"], acts=[{"who": "p4", "do": "walk", "path": [["sapin", -2.6, -20]], "t": [0.2, 2.6], "face": 0}],
             shots=[wide("sapin", dx=-5, dy=-21, d0=12, d1=8, a0=-20, a1=-5, e0=10, e1=7, cz=1.8)], overlays=[badge("LE PÈRE NOËL ?!", "red")]),
     10: dict(new=["sapin"], shots=[wide("sapin", dy=-14, d0=26, d1=34, a0=-8, a1=8, e0=10, e1=16, cz=6)], acts=[{"who": ["p0", "p1", "p2", "p3"], "do": "cheer"}, {"who": "crowd", "do": "clap"}]),
     11: dict(overlays=[label("TU AVAIS DEVINÉ ?", "gold")])},
 desc="Le sapin géant de Petitbourg a disparu… Qui est le voleur ? 🎄🕵️ #petitbourg #village #noel #enquete #pourtoi", pin="Tu avais deviné qui c'était ? 👇")
# 2 ---------------------------------------------------------------- Le maire est arrêté
EPS[2] = dict(lot="mairie", crowd=True, cast={"maire": "mayor", "rival": "p0", "femme": "p1", "jeune": "p2", "homme": "p3"},
 people=[("police", 2.4, -18.6), ("chloe", -4.2, -19.6), ("leo", 6.2, -20.2), ("bernard", -7.2, -20.4)], mayor_at=[-.4, -17.6],
 sc={0: dict(shots=[wide("mairie", dy=-17, d0=26, d1=14, e0=14, e1=8)], overlays=[badge("LE MAIRE EST ARRÊTÉ !")]),
     3: dict(overlays=[label("3 ANS D'IMPÔTS IMPAYÉS", "red", 50)]),
     5: dict(acts=[{"who": "p2", "do": "cheer"}]),
     9: dict(overlays=[label("LES MENOTTES ?!", "red")]),
     11: dict(overlays=[label("PRISON OU PARDON ?", "gold")], shots=[close("mairie", -.4, -17.6, 7, 5.2, 10, 2.0)])},
 desc="Le maire de Petitbourg arrêté devant la mairie ! 🚔 Prison ou pardon ? C'est toi qui décides. #petitbourg #village #vote #pourtoi", pin="PRISON ou PARDON ? Vote ici 👇")
# 3 ---------------------------------------------------------------- Un intrus à la frontière
EPS[3] = dict(lot="frontiere", extra=[{"key": "frontiere", "fn": "frontiere", "i": -4, "j": -3}],
 cast={"homme": "p0", "bizarre": "p1", "maire": "mayor"}, people=[("douanier", -3.2, -2.6), ("intrus", 1.6, -6.5)], mayor_at=[-11, -14],
 sc={0: dict(shots=[wide("frontiere", dy=-3, d0=24, d1=15, e0=12, e1=8)], overlays=[badge("UN INTRUS À LA FRONTIÈRE")]),
     1: dict(overlays=[label("IL N'A PAS DE NOM…", "dark", 50)]),
     6: dict(acts=[{"who": "mayor", "do": "walk", "path": [["frontiere", -2.5, -8.5]], "t": [0, 3.0], "face": -15}], shots=[wide("frontiere", dx=-5, dy=-8, d0=16, d1=11, a0=-25, a1=-10, e0=10, e1=7, cz=1.8)]),
     7: dict(shots=[close("frontiere", -2.5, -8.5, 6.8, 5.2, -15, 2.0)]),
     9: dict(lift=0.4, shots=[wide("frontiere", dy=-3, d0=14, d1=11, a0=10, a1=0, e0=9, e1=7, cz=1.8)], acts=[{"who": "p1", "do": "cheer"}]),
     10: dict(acts=[{"who": "p1", "do": "walk", "path": [["frontiere", 1.4, 5]], "t": [0.3, 3.3]}], shots=[wide("frontiere", dy=1, d0=12, d1=16, a0=-10, a1=5, e0=8, e1=12, cz=1.8)],
              overlays=[label("ET SI L'INTRUS, C'ÉTAIT TOI ?", "gold", 48)])},
 desc="Un habitant sans nom veut entrer à Petitbourg… 🚧 Et si c'était toi ? Abonne-toi pour avoir ton nom ! #petitbourg #village #frontiere #pourtoi", pin="Abonne-toi et ton nom apparaît au-dessus de ta tête 👇")
# 4 ---------------------------------------------------------------- La nuit où tout s'est éteint
EPS[4] = dict(lot="sapin", night=True, lamps=["p3"], cast={"maire": "mayor", "femme": "p0", "homme": "p1", "jeune": "p2", "fille": "p3"},
 people=[("chloe", -3.6, -17), ("bernard", 3.6, -17), ("leo", 6.8, -18.6), ("lili", -1.4, -19.4)], mayor_at=[1.6, -15.4], crowd=True, crowd_at="sapin",
 sc={0: dict(shots=[wide("sapin", dy=-12, d0=30, d1=20, e0=16, e1=10, cz=4)], overlays=[badge("PANNE LA VEILLE DE NOËL", "dark", 54)]),
     4: dict(shots=[close("sapin", -1.4, -19.4, 5, 3.8, 10, 1.4)]),
     7: dict(lights_on=True, lights_dt=0.3, shots=[wide("sapin", dy=-14, d0=18, d1=32, a0=0, a1=10, e0=8, e1=16, cz=5)], acts=[{"who": ["p0", "p1", "p2"], "do": "cheer"}, {"who": "crowd", "do": "clap"}]),
     11: dict(overlays=[label("PARTAGE À QUELQU'UN QUI BRILLE ✨"[:-2], "gold", 46)])},
 desc="La veille de Noël, tout Petitbourg s'éteint… jusqu'à ce qu'une petite lumière change tout ✨ #petitbourg #noel #emotion #pourtoi", pin="Tague quelqu'un qui illumine ta vie 💛")
# 5 ---------------------------------------------------------------- Le jacuzzi de la discorde
EPS[5] = dict(lot="chalet_live", extra=[dict(CHALET, kw={"label": "CHALET DU VILLAGE"}), {"key": "toboggan", "fn": "toboggan", "i": -4, "j": -2}],
 cast={"homme": "p0", "jeune": "p1", "femme": "p2", "maire": "mayor"}, people=[("bernard", 6.2, -8.8), ("leo", 9.6, -3.8), ("chloe", 3.0, -10.2)], mayor_at=[-1, -16],
 acts_all=[{"who": "p1", "do": "sit"}],
 sc={0: dict(shots=[wide("chalet_live", dx=7, dy=-6, d0=20, d1=12, a0=-20, a1=-8, e0=16, e1=11, cz=1.6)], overlays=[badge("LE JACUZZI DE LA DISCORDE")]),
     1: dict(shots=[close("chalet_live", 9.6, -3.8, 6, 4.6, 15, 1.2)]), 3: dict(shots=[close("chalet_live", 9.6, -3.8, 5.5, 4.4, -12, 1.2)]),
     2: dict(overlays=[label("UN PRUNEAU ?!", "orange")]),
     6: dict(acts=[{"who": "mayor", "do": "walk", "path": [["chalet_live", 4.2, -11]], "t": [0, 2.6], "face": 10}], shots=[wide("chalet_live", dx=3, dy=-11, d0=15, d1=10, a0=-20, a1=-8, e0=10, e1=7, cz=1.8)]),
     7: dict(new=["toboggan"], shots=[wide("chalet_live", dx=13, dy=-1, d0=30, d1=24, a0=12, a1=22, e0=24, e1=18, cz=4)], overlays=[label("TOBOGGAN GÉANT !", "green")]),
     8: dict(shots=[close("chalet_live", 9.6, -3.8, 6, 4.6, 15, 1.2)], acts=[{"who": "p1", "do": "cheer"}]),
     11: dict(overlays=[label("TEAM PRUNEAU OU TEAM TOBOGGAN ?", "gold", 44)], shots=[close("chalet_live", 4.2, -11, 7, 5.4, 10, 2.0)])},
 desc="Deux voisins se battent pour le jacuzzi… le maire a une idée de génie 🛝 #petitbourg #village #jacuzzi #pourtoi", pin="Team pruneau 🫐 ou team toboggan 🛝 ?")
# 6 ---------------------------------------------------------------- Petitbourg contre la ville voisine
EPS[6] = dict(lot="mairie", crowd=True, cast={"rival": "p0", "maire": "mayor", "femme": "p1", "homme": "p2", "jeune": "p3"},
 people=[("grandeville", 14, -26), ("chloe", -4.6, -19.6), ("bernard", -7.6, -20.6), ("leo", 6.6, -20.2)], mayor_at=[-1.4, -18],
 sc={0: dict(acts=[{"who": "p0", "do": "walk", "path": [["mairie", 3.2, -19]], "t": [0, 3.4], "face": -20}], shots=[wide("mairie", dx=4, dy=-20, d0=24, d1=13, a0=10, a1=-4, e0=12, e1=7)], overlays=[badge("LE MAIRE DE GRANDEVILLE ARRIVE")]),
     1: dict(shots=[close("mairie", -1.4, -18, 7, 5.4, -15, 2.0)]), 2: dict(shots=[close("mairie", 3.2, -19, 7, 5.4, 15, 2.0)], overlays=[label("1 000 000 €", "gold", 70)]),
     5: dict(shots=[close("mairie", -1.4, -18, 6.8, 5.2, 12, 2.0)], overlays=[label("PAS À VENDRE !", "red")]), 6: dict(shots=[close("mairie", -1.4, -18, 6.2, 5, -10, 2.0)]),
     7: dict(acts=[{"who": "crowd", "do": "cheer"}, {"who": "p3", "do": "cheer"}]), 8: dict(acts=[{"who": "crowd", "do": "clap"}]),
     9: dict(shots=[close("mairie", 3.2, -19, 6.5, 5, 18, 2.0)]),
     10: dict(acts=[{"who": "p0", "do": "walk", "path": [["mairie", 15, -27]], "t": [1.0, 4.5]}], shots=[wide("mairie", dx=4, dy=-21, d0=18, d1=22, a0=5, a1=15, e0=10, e1=12)], overlays=[label("LA GUERRE DES VILLAGES", "red", 50)]),
     11: dict(overlays=[label("ON SE BAT ?", "gold", 66)], shots=[close("mairie", -1.4, -18, 7.2, 5.4, -8, 2.0)])},
 desc="Le maire de Grandeville veut racheter Petitbourg pour un million… 💰 Réponse du maire ? #petitbourg #village #guerre #pourtoi", pin="Écris « on se bat » 👇")
# 7 ---------------------------------------------------------------- Le trésor sous la mairie
EPS[7] = dict(lot="mairie", extra=[{"key": "coffre", "fn": "coffre", "i": 0, "j": 4, "kw": {"dx": 0, "dy": -14}}, {"key": "cartes", "fn": "cartes", "i": 0, "j": 4, "kw": {"dx": 0, "dy": -14}}],
 cast={"homme": "p0", "maire": "mayor", "femme": "p1", "jeune": "p2"}, people=[("bernard", 2.6, -15.8), ("chloe", -4.6, -17.6), ("leo", 4.9, -17.2)], mayor_at=[-2.2, -16.6],
 sc={0: dict(shots=[wide("mairie", dy=-14, d0=22, d1=12, e0=16, e1=10, cz=1.5)], overlays=[badge("UN COFFRE SOUS LA MAIRIE !")]),
     4: dict(shots=[close("mairie", 0, -14, 8, 6.5, 20, 1.3)]),
     5: dict(new=["cartes"], shots=[close("mairie", 0, -14, 7.5, 6, -15, 1.4)]),
     6: dict(overlays=[label("LES NOMS DE TOUS NOS ABONNÉS", "gold", 46)]),
     10: dict(overlays=[label("TON NOM EST DANS LE COFFRE ?", "gold", 48)])},
 desc="On a trouvé un coffre sous la mairie de Petitbourg… et ce qu'il y a dedans 🥹 #petitbourg #village #tresor #pourtoi", pin="Ton nom est dans le coffre ? 👇")
# 8 ---------------------------------------------------------------- Le maire démissionne ?
EPS[8] = dict(lot="mairie", crowd=True, cast={"maire": "mayor", "femme": "p0", "homme": "p1", "jeune": "p2"},
 people=[("chloe", -4.2, -19.6), ("bernard", 4.2, -19.6), ("leo", -7.4, -20.6)], mayor_at=[0, -17.2],
 sc={0: dict(shots=[wide("mairie", dy=-17, d0=24, d1=14, e0=12, e1=8)], overlays=[badge("ANNONCE OFFICIELLE DU MAIRE", "dark", 52)]),
     4: dict(shots=[close("mairie", 0, -17.2, 5.6, 4.4, 0, 2.2)], overlays=[label("JE DÉMISSIONNE.", "red", 66)]),
     5: dict(shots=[close("mairie", -7.4, -20.6, 6, 4.6, -15, 1.8)]),
     7: dict(overlays=[label("…D'ARBITRE DE BASKET !", "orange", 56)], acts=[{"who": ["p0", "p1", "p2"], "do": "cheer"}, {"who": "crowd", "do": "clap"}]),
     12: dict(overlays=[label("IL RESTE VOTRE MAIRE !", "gold")], acts=[{"who": "crowd", "do": "cheer"}])},
 desc="Le maire de Petitbourg annonce sa démission… 😱 (attends la fin) #petitbourg #village #annonce #pourtoi", pin="Tu y as cru ? 😅")
# 9 ---------------------------------------------------------------- Le dernier habitant
EPS[9] = dict(lot="sapin", empty=True, cast={"jeune": "p0", "maire": "mayor", "femme": "p1", "homme": "p2"},
 people=[("leo", -6, -26), ("chloe", -3.8, -17.4), ("bernard", 3.8, -17.4)], mayor_at=[0, -15.8], crowd=True, crowd_at="sapin",
 hide0=["mayor", "p1", "p2", "@fans"],
 sc={0: dict(acts=[{"who": "p0", "do": "tp", "path": [["boul", 0, -16]]}, {"who": "p0", "do": "walk", "path": [["boul", 0, -18.5]], "t": [0.4, 3.2]}], shots=[wide("boul", dy=-14, d0=20, d1=12, e0=12, e1=8, cz=1.8)], overlays=[badge("OÙ SONT LES HABITANTS ?", "dark", 54)]),
     1: dict(shots=[close("boul", 0, -18.5, 6.5, 5, 20, 1.8)]),
     2: dict(acts=[{"who": "p0", "do": "tp", "path": [["mairie", 3, -16]]}, {"who": "p0", "do": "walk", "path": [["mairie", 0, -19]], "t": [0.3, 3.4], "face": 0}], shots=[wide("mairie", dy=-16, d0=22, d1=14, e0=12, e1=8)]),
     3: dict(acts=[{"who": "p0", "do": "tp", "path": [["sapin", -3, -24]]}, {"who": "p0", "do": "walk", "path": [["sapin", -1, -21.5]], "t": [0.2, 3.0], "face": 0}], shots=[wide("sapin", dx=-2, dy=-22.5, d0=12, d1=9, a0=-20, a1=-8, e0=10, e1=7, cz=1.8)]),
     4: dict(shots=[wide("sapin", dy=-17, d0=12, d1=9, a0=20, a1=10, e0=8, e1=6, cz=2)]),
     5: dict(show=["mayor", "p1", "p2", "@crowd"], shots=[wide("sapin", dy=-15, d0=16, d1=20, a0=-5, a1=5, e0=10, e1=12, cz=2)], acts=[{"who": ["mayor", "p1", "p2"], "do": "cheer"}, {"who": "crowd", "do": "cheer"}], overlays=[badge("SURPRISE !", "gold", 80)]),
     6: dict(acts=[{"who": "crowd", "do": "clap"}]),
     11: dict(overlays=[label("TU FAIS PARTIE DU VILLAGE", "gold", 48)], shots=[wide("sapin", dx=0, dy=-17, d0=14, d1=18, a0=25, a1=35, e0=20, e1=24, cz=2)])},
 desc="Un matin, tout Petitbourg a disparu… sauf un habitant 😨 #petitbourg #village #surprise #pourtoi", pin="Tu aurais fait quoi à sa place ? 👇")
# 10 --------------------------------------------------------------- Le chalet hanté
EPS[10] = dict(lot="chalet_live", night=True, moon=1.3, night_sky=.6, torch=["mayor"], extra=[dict(CHALET, kw={"label": "CHALET D'E'"})],
 cast={"fille": "p0", "maire": "mayor", "femme": "p1", "vieux": "p2"}, people=[("e", -4, -15), ("chloe", -6.8, -15.6), ("santa", 10, -3.8)], mayor_at=[-1.4, -14.4],
 acts_all=[{"who": "p2", "do": "sit"}], hide0=["p2"],
 sc={0: dict(shots=[wide("chalet_live", dy=-8, d0=28, d1=16, e0=14, e1=9, cz=3)], overlays=[badge("LE CHALET HANTÉ ?", "dark", 58)]),
     3: dict(acts=[{"who": "mayor", "do": "walk", "path": [["chalet_live", 2, -9], ["chalet_live", 5.6, -7.6]], "t": [0, 4.2], "face": -50}], shots=[wide("chalet_live", dx=3, dy=-9, d0=10, d1=7, a0=-35, a1=-20, e0=9, e1=7, cz=1.8)]),
     4: dict(shots=[close("chalet_live", 5.6, -7.6, 5.5, 4.3, -40, 2.0)]),
     5: dict(show=["p2"], shots=[close("chalet_live", 10, -3.8, 5.5, 4.4, 15, 1.4)]),
     6: dict(shots=[close("chalet_live", 5.6, -7.6, 5, 4, -30, 2.0)], overlays=[label("LE PÈRE NOËL ?!", "red")]),
     7: dict(shots=[close("chalet_live", 10, -3.8, 5.5, 4.4, -12, 1.4)]),
     10: dict(shots=[close("chalet_live", 10, -3.8, 5, 4.2, 18, 1.4)]),
     11: dict(overlays=[label("TU AURAIS EU PEUR ?", "gold")], shots=[wide("chalet_live", dx=7, dy=-6, d0=12, d1=17, a0=-25, a1=-10, e0=12, e1=15, cz=2)])},
 desc="Des lumières bougent la nuit dans le chalet d'E'… le maire mène l'enquête 🔦👻 #petitbourg #village #mystere #pourtoi", pin="Tu aurais eu peur ? 👻")
for e in D["episodes"]:
    n = e["n"]; X = EPS[n]; L = X["lot"]; nl = len(e["lines"])
    sc = []
    for i in range(nl):
        s = {"line": i}; s.update(X["sc"].get(i, {}))
        sc.append(s)
    ppl = []
    for (look, dx, dy) in X["people"]:
        d = dict(LOOK[look]); d["at"] = [L, dx, dy]; ppl.append(d)
    ep = {"out_name": "petitbourg_serie10_%02d_%s" % (n, e["slug"]), "day": 20 + n, "date": "2026-12-12", "rev": 1, "rig": True, "xmas": True, "fps": 24,
          "dialogue": e["slug"], "min_dur": 56, "cast": X["cast"], "subcol": SUB, "music": "jinglebells", "music_vol": 0.1,
          "mayor_at": [L] + X["mayor_at"], "people": ppl, "scenes": sc, "description": X["desc"], "pinned_comment": X["pin"],
          "highlight": ["petitbourg", "maire", "père", "noël", "abonne-toi", "commentaire"]}
    for k in ("moon", "night_sky", "crowd", "crowd_at", "night", "torch", "lamps", "empty", "fans", "acts_all"):
        if k in X: ep[k] = X[k]
    if "extra" in X: ep["lots_extra"] = X["extra"]
    json.dump(ep, open("episodes/s3d_serie10_%02d.json" % n, "w"), ensure_ascii=False, indent=1)
    print(n, e["title"], nl, "scènes")
