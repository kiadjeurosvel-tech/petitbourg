import bpy, sys, json, math, os, random, time
T0 = time.time()
def lg(m): print(f'[T {time.time()-T0:6.1f}s] {m}', flush=True)
sys.path.insert(0, os.path.dirname(__file__))
import lib3d as L
A = sys.argv[sys.argv.index("--") + 1:]
EP, TM, OUT, MODE = json.load(open(A[0])), json.load(open(A[1])), A[2], A[3]
FPS = int(TM.get("fps", 15)); CELL = 80; SF = FPS / 15.0  # SF : facteur d'échelle des animations (écrites pour 15 im/s)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
    try: sc.render.engine = eng; break
    except Exception: pass
for k, v in (("taa_render_samples", 6), ("use_gtao", True), ("gtao_distance", 2.5), ("use_soft_shadows", True), ("shadow_cascade_size", '1024'), ("shadow_cube_size", '1024')):
    try: setattr(sc.eevee, k, v)
    except Exception: pass
RES = int(EP.get("res", 720 if FPS >= 24 else 540)); sc.render.resolution_x, sc.render.resolution_y = RES, RES * 16 // 9
for _o, _k, _v in ((sc.render, "use_motion_blur", True), (sc.render, "motion_blur_shutter", 0.35), (sc.eevee, "use_motion_blur", True), (sc.eevee, "motion_blur_shutter", 0.35)):
    try: setattr(_o, _k, _v)
    except Exception: pass
sc.render.fps = FPS; sc.render.image_settings.file_format = 'PNG'
try: sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
except Exception: pass

# --- camera, light, sky
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50; cam.data.clip_end = 1500
L.TRACK["cam"] = cam
tgt = bpy.data.objects.new("tgt", None); sc.collection.objects.link(tgt)
tc = cam.constraints.new('TRACK_TO'); tc.target = tgt; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 3.8; sun.color = (1, .94, .82); sun.angle = .08
so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(48), math.radians(8), math.radians(28))
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.3, .6, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .75

def join(rt):
    ms = [o for o in bpy.data.objects if o.parent == rt and o.type == 'MESH']
    if len(ms) > 1:
        try:
            with bpy.context.temp_override(active_object=ms[0], selected_editable_objects=ms, selected_objects=ms): bpy.ops.object.join()
        except Exception as ex: print("join fail", ex)
def joinall():
    for o in [o for o in bpy.data.objects if o.type == 'EMPTY' and o.name not in ("tgt",)]: join(o)

# --- city layout
def P(i, j): return (CELL * i, CELL * j)
def omar_extra(r, by):
    for sx in (-1, 1): L.cyl(r, 9 + sx * 1.6, -7, .15, .1, 3.2, (.5, .3, .15), v=8)
    L.box(r, 9, -7, 3.3, 3.6, .15, .15, (.5, .3, .15)); L.box(r, 8.4, -7, 1.1, .7, .5, .06, (.9, .2, .2)); L.box(r, 9.6, -7, 1.1, .7, .5, .06, (.9, .2, .2))
    L.sph(r, -8, -9, .35, .35, (.95, .6, .2), (1.5, .8, 1)); L.sph(r, -7.3, -9, .75, .25, (.95, .6, .2))
LOTS = {
 "mairie": (L.mairie, 0, 4, {}), "ecole": (L.ecole, -1, 4, {}), "stade": (L.stade, 1, 4, {}),
 "pikta": (L.villa, -3, 2, dict(lake=True, wall=(.98, .96, .9), rf=(.25, .3, .45))),
 "omar": (L.house, -2, 2, dict(wall=(1, .85, .6), rf=(.75, .25, .2), extra=omar_extra)),
 "rose": (L.villa, -1, 2, dict(wall=(1, .72, .82), rf=(.8, .3, .5))),
 "elina": (L.villa, 0, 2, dict(jac=True, wall=(.98, .98, .95), rf=(.2, .22, .3))),
 "keiton": (L.igloo, 1, 2, {}), "raph": (L.modern, 2, 2, {}), "hvk": (L.futur, 3, 2, {}),
 "hopital": (L.chantier, -2, 4, dict(label="HOPITAL ?")), "parc": (L.chantier, 2, 4, dict(label="PARC ?")), "caserne": (L.chantier, 3, 4, dict(label="CASERNE ?")),
 "caserne_b": (L.caserne, 3, 4, {}), "bijou": (L.bijouterie, -3, 8, dict(pink=True)), "gare": (L.gare, -2, 8, {}), "basilique": (L.basilique, -1, 8, {}), "bunker": (L.bunker, 0, 8, {}),
 "tacos": (L.tacos, 1, 8, {}), "chats": (L.chats, 2, 8, {}), "jaune": (L.villa, 3, 8, dict(wall=(1, .88, .3), rf=(.55, .35, .15))), "infirm": (L.infirm, 3, 6, {}),
 "hopital_b": (L.hopital, -2, 4, {}), "parc_b": (L.parc, 2, 4, {}), "port": (L.port, -3, 0, {}), "aeroport": (L.aeroport, -2, 0, {}), "ferme": (L.ferme, -1, 0, {}), "bar": (L.bar, 0, 0, {}), "base": (L.base, 1, 0, {}), "arcade": (L.arcade, 2, 0, {}), "glace": (L.glace, 3, 0, {}),
 "chapelle": (L.chapelle, -3, -1, {}), "commissariat": (L.commissariat, -2, -1, {}), "mosquee": (L.mosquee, -1, -1, {}), "ilyes": (L.maison_ilyes, 0, -1, {}), "lara": (L.maison_lara, 1, -1, {}), "kvn": (L.maison_kvn, 2, -1, {}), "villa23": (L.villa, 3, -1, dict(wall=(.98, .98, .95), rf=(.25, .3, .45))),
 "pain": (L.maison_pain, -3, -2, {}), "napo": (L.maison_napo, -2, -2, {}), "sauciss": (L.maison_sauciss, -1, -2, {}), "lacvilla": (L.villa, 0, -2, dict(lake=True, wall=(.95, .98, 1), rf=(.2, .3, .5))), "popstar": (L.maison_popstar, 1, -2, {}), "licorne": (L.maison_licorne, 2, -2, {}), "banane": (L.maison_banane, 3, -2, {}),
 "cabane": (L.cabane, -3, -3, {}), "chalet": (L.chalet, -2, -3, {}), "choco": (L.fontaine_choco, -1, -3, {}), "capy": (L.maison_capy, 0, -3, {}), "poulet": (L.maison_poulet, 1, -3, {}),
 "statue": (L.statue_or, -4, 4, {}), "singe": (L.maison_singe, -3, -5, {}), "zazy": (L.villa_zazy, -2, -5, {}), "chien": (L.maison_chien, 2, 9, {}), "f1": (L.circuit_f1, 0, -5, {}),
 "basket": (L.basket, -3, -4, {}), "logis": (L.logistique, -2, -4, {}), "luxe": (L.villa, -1, -4, dict(wall=(1, .93, .7), rf=(.25, .22, .2), jac=True)), "bleue": (L.villa_bleue, 0, -4, {}), "terrain": (L.terrain, 1, -4, {}),
 "boul": (L.bakery, -3, 6, {}), "mall": (L.mall, -2, 6, {}), "gaming": (L.gaming, -1, 6, {}), "vet": (L.vet, 0, 6, {}),
 "cine": (L.cinema, 1, 6, {}), "garage": (L.garage, 2, 6, {}),
}
for _d in EP.get("lots_extra", []): LOTS[_d["key"]] = (getattr(L, _d["fn"]), _d["i"], _d["j"], _d.get("kw", {}))
used = {(v[1], v[2]) for v in LOTS.values()}
roots, pos = {}, {}
for k, (fn, i, j, kw) in LOTS.items():
    r = fn(k, **kw); x, y = P(i, j); r.location = (x, y, 0); roots[k] = r; pos[k] = (x, y)
pos.setdefault("sapin", P(0, 3))
ARM = None
if "frontiere" in roots:
    ARM = L.barriere("barriere_arm"); ARM.location = (pos["frontiere"][0] - 6, pos["frontiere"][1], 1.55)
for i in range(-3, 4):
    for j in range(0, 9):
        if (i, j) in used or (EP.get("xmas") and (i, j) == (0, 3)): continue
        r = L.filler(f"f{i}_{j}", i * 31 + j); r.location = P(i, j) + (0,)
L.roads([CELL * i + CELL / 2 for i in range(-5, 4)], [CELL * j + CELL / 2 for j in range(-14, 10)], -300, 300, -1200, 720)

if EP.get("feux"):
    for _i, _j in ((0, 3), (-1, 3), (0, 4), (1, 4), (-1, 4), (2, 3), (0, 6), (-1, 6)):
        _f = L.feu(f"feu{_i}_{_j}"); _f.location = (CELL * _i + 46, CELL * _j + 46, 0)
# --- characters
def lotp(k, dx=2.6, dy=-7.5): x, y = pos[k]; return (x + dx, y + dy)
C = {}
def mk(cid, tag, at, **kw):
    kw.setdefault("tag", tag)
    if not RIGM: kw.pop("girl", None); kw.pop("skirt", None)
    r = (L.person_rig if RIGM else L.person2d if EP.get("flat") else L.person)(cid, **kw); r.location = (at[0], at[1], 0); C[cid] = r; return r
BLUE, RED, GRN, YEL = (.15, .35, .85), (.85, .15, .15), (.1, .65, .25), (.95, .8, .1)
RIGM = bool(EP.get("rig"))
mayor = (L.person_rig if RIGM else L.person)("mayor", coat=(.48, .29, .17), mayor=True, s=1.0, tag="LE MAIRE"); mayor.location = (0, 0, 0)
def _mayor_at():
    if EP.get("mayor_at"): _m = EP["mayor_at"]; mayor.location = (*lotp(_m[0], _m[1], _m[2]), 0)
hair = lambda i: [(.1, .07, .05), (.45, .25, .1), (.8, .6, .2), (.05, .05, .05)][i % 4]
owners = {"omar": ("@mar_64kk", (.2, .5, .9)), "rose": ("@nd.k601", (.9, .4, .6)), "elina": ("@elina.2286", (.7, .3, .8)), "keiton": ("@keitonakamuraaaalp", (.3, .75, .85)),
          "raph": ("@raph_ikih", (.35, .35, .4)), "pikta": ("@pikta", (.95, .6, .2)), "hvk": ("@hvksilix", (.3, .9, .9)),
          "boul": ("@bhgd.974", (.9, .75, .5)), "mall": ("@theoxtar", (.2, .3, .7)), "gaming": ("@goku25603", (.5, .2, .8)),
          "cine": ("@nathan.2402", (.8, .2, .3)), "garage": ("@gabibel803", (.95, .5, .1)), "vet": ("@raph_ikih", (.2, .7, .4)),
          "ecole": ("@la.vie.en.couleur69", (.95, .8, .2)), "parc": ("@lacsorbx", (.2, .7, .3)), "hopital": ("@i.abdhi", (.9, .9, .95)), "caserne": ("@cindydoudie", (.4, .5, .3)), "caserne_b": ("@cindydoudie", (.4, .5, .3)), "bijou": ("@elina.2286", (.7, .3, .8)), "gare": ("@bourgogne_spotteur", (.3, .4, .6)), "basilique": ("@noah_y15", (.9, .85, .7)),
          "bunker": ("@arnaud_6411", (.3, .3, .3)), "tacos": ("@user6767676736466467", (.95, .75, .2)), "chats": ("@ussr.chlo2", (.9, .6, .8)), "jaune": ("@lina1k08", (.95, .85, .3)), "infirm": ("@youyou123101", (.95, .95, .95)),
          "port": ("@p.a.t.o.c.h.e", (.1, .35, .75)), "aeroport": ("@roro_le_boss", (.15, .2, .45)), "ferme": ("@cilian087", (.2, .55, .2)), "bar": ("Barman", (.25, .1, .3)), "base": ("@maxfly6620", (.35, .4, .25)), "arcade": ("@goku25603", (.6, .2, .85)), "glace": ("@nostrgvwmm4", (.7, .9, 1)),
          "chapelle": ("Amau", (.95, .95, .95)), "commissariat": ("@batchess4", (.15, .25, .6)), "ilyes": ("Ilyes", (.95, .6, .3)), "lara": ("Lara", (.7, .4, .9)), "kvn": ("Kvn", (.3, .5, .3)), "villa23": ("@23_fg_29", (.9, .3, .3)),
          "logis": ("@.bysym70", (.2, .4, .8)), "luxe": ("@benjis1708", (.9, .75, .3)), "bleue": ("@in_aya38k", (.4, .6, .95)), "terrain": ("@xyabcw67", (.2, .7, .3)),
          "singe": ("@rioxinvr", (.6, .4, .2)), "zazy": ("@zazyofficiel", (.1, .1, .12)), "chien": ("@user.b95j", (.9, .65, .25)), "f1": ("@dedsec588", (.9, .1, .1))}
for _d in EP.get("lots_extra", []):
    if _d.get("owner"): owners[_d["key"]] = (_d["owner"], tuple(_d.get("coat", (.5, .5, .85))))
for n, (k, (tag, coat)) in enumerate(owners.items()):
    off = (2.6, -7.5)
    if k in ("mall", "cine", "garage", "gaming", "boul", "caserne_b", "gare", "basilique", "bunker", "bijou", "tacos", "port", "aeroport", "ferme", "bar", "base", "arcade", "glace", "commissariat", "mosquee", "logis", "terrain", "singe", "zazy", "f1"): off = (4, -9)
    if k in ("hopital", "parc", "caserne"): off = (0, -19)
    mk("o_" + k, tag, lotp(k, *off), coat=coat, hair=hair(n), pants=(.2, .2, .3))
mk("o_louh", "Louh", lotp("commissariat", -3, -9), coat=(.15, .25, .6), hair=hair(2), pants=(.1, .1, .2)); mk("o_kenzo", "Kenzo K9", lotp("commissariat", 9, -9), coat=(.15, .25, .6), hair=hair(3), pants=(.1, .1, .2)); mk("o_matemat", "@matemat734", lotp("ilyes", -1.5, -9), coat=(.3, .7, .5), hair=hair(1), pants=(.2, .2, .3))
sx, sy = pos["stade"]
TEAM = [("gaetan", "Gaetan  GK", 1, GRN, (-8, -3)), ("timeo", "Timeo  GK", 16, GRN, (-4, -3)), ("dan", "Dan  GK", 12, GRN, (0, -3)),
        ("robin", "Robin  LD", 2, BLUE, (-8, -8)), ("brjc", "Brjc  MDC", 6, BLUE, (-4, -8)), ("sidy", "Sidy  CAPITAINE", 10, BLUE, (0, -8)),
        ("eden", "Eden  AD", 11, RED, (4, -8)), ("mak", "Mak  ATT", 9, RED, (8, -8)), ("marlon", "Marlon  ATT", 7, RED, (12, -8))]
for n, (cid, tag, num, col, (dx, dy)) in enumerate(TEAM):
    mk(cid, tag, (sx + dx, sy + dy - 4), coat=col, hair=hair(n), pants=(1, 1, 1), number=num)
for _n, (_c, _t, _no, _col, _dx, _dy) in enumerate([("tm1", "Noa", 7, (.95, .5, .1), -6, 0), ("tm2", "Ilan", 11, (.95, .5, .1), 4, 4), ("tm3", "Adam", 5, (.2, .3, .8), 8, -2), ("tm4", "Lucas", 9, (.2, .3, .8), -3, 5)]):
    mk(_c, _t, lotp("basket", _dx, _dy + 2), coat=_col, hair=hair(_n), pants=(.15, .15, .2), number=_no)
mk("tao", "Tao", lotp("basket", 1, 0), coat=(.95, .5, .1), hair=hair(3), pants=(.15, .15, .2), number=23)
mk("coach_kvn", "Coach @kvnmlt30", (sx - 7, sy - 12), coat=(.1, .1, .12), pants=(.1, .1, .12), hair=hair(2))
if EP.get("santa_at"):   # le Père Noël (avec sa hotte)
    _sa = mk("santa", "PERE NOEL", EP["santa_at"], coat=(.85, .08, .1), hair=(1, 1, 1), pants=(.85, .08, .1), hat="santa", s=1.15)
    L.sph(_sa, 1.3, .35, 1.9, .9, (.45, .28, .12), seg=10)
mk("xy", "Xy", lotp("terrain", -2, 0), coat=(.2, .7, .3), hair=hair(0), pants=(1, 1, 1), number=10)
for _k, _d in enumerate(EP.get("people", [])):
    _r, _c = divmod(_k % 12, 6)
    _at = lotp(_d["at"][0], _d["at"][1], _d["at"][2]) if _d.get("at") else lotp(_d.get("lot", "mairie"), -13 + _c * 5.2 + (_r % 2) * 2.2, -11.5 - _r * 4.2)[:2]
    _p = mk("p%d" % _k, _d["tag"], _at, coat=tuple(_d["coat"]), hair=tuple(_d["hair"]) if _d.get("hair") else hair(_k), pants=tuple(_d.get("pants", (.2, .2, .3))), s=_d.get("s", 1.0), girl=bool(_d.get("girl")), skirt=tuple(_d.get("skirt", (.85, .2, .45))), hat=_d.get("hat"), mayor=bool(_d.get("mayor_style")))
    if _d.get("girl") and not RIGM: L.girl(_p, tuple(_d["hair"]) if _d.get("hair") else hair(_k), tuple(_d.get("skirt", (.85, .2, .45))), s=_d.get("s", 1.0))
    if _d.get("crown"): C["crown%d" % _k] = L.crown(L.RIG["p%d" % _k]["head"], .62 * _d.get("s", 1.0), _d.get("s", 1.0)) if RIGM else L.crown(_p, 1.84 * _d.get("s", 1.0), _d.get("s", 1.0))
for _d in EP.get("creatures", []):   # créatures articulées (T-Rex, chien...)
    _fn = {"trex": L.trex_rig, "dog": L.dog_rig, "pompom": L.pompom_rig}[_d["kind"]]; _r = _fn(_d["id"], tag=_d.get("tag"), s=_d.get("s", 1.0))
    _r.location = (*lotp(_d["at"][0], _d["at"][1], _d["at"][2]), 0); C[_d["id"]] = _r
if EP.get("fans"):   # public qui applaudit de chaque côté du tapis rouge
    _fl, _fx, _fy = EP["fans"]["at"]; _cc = [(.9, .3, .3), (.3, .6, .9), (.95, .8, .2), (.4, .8, .4), (.8, .4, .8), (.95, .55, .2), (.3, .85, .85)]
    for i in range(EP["fans"].get("n", 12)):
        _sd = -1 if i % 2 else 1; _row = i // 2
        mk("fan%d" % i, None, lotp(_fl, _fx + _sd * (4.2 + (_row % 2) * 1.6), _fy - _row * 2.4), coat=_cc[i % 7], hair=hair(i + 1), pants=(.2, .2, .3))
mk("evan", "Coach Evan", (sx - 11, sy - 12), coat=(.1, .1, .12), pants=(.1, .1, .12), hair=hair(1))
mk("archi", "Architecte @fan_2napoleon", (-6, 311), coat=(.3, .3, .35), hair=hair(3))
mk("gilet", "@billiejean130", (6, 311), coat=(1, .85, .1), hair=hair(2))

if EP.get("crowd"):
    _cc = [(.9, .3, .3), (.3, .6, .9), (.95, .8, .2), (.4, .8, .4), (.8, .4, .8), (.95, .55, .2), (.3, .85, .85)]
    for i in range(18):
        r_, c_ = divmod(i, 9)
        mk("crowd%d" % i, None, lotp(EP.get("crowd_at", "mairie"), -17 + c_ * 4.2 + (r_ % 2) * 2, -11.5 - r_ * 4)[:2], coat=_cc[i % 7], hair=hair(i + 1), pants=(.2, .2, .3))
    _t = lotp("mairie", 7.5, -9.5)[:2]
    C["o_mall"].location = (_t[0], _t[1], 0)
_mayor_at()

# --- CONCERT : scène, lumières, foule qui danse, confettis (épisodes avec une scène "concert": true)
CONC_I = next((i for i, s_ in enumerate(EP["scenes"]) if s_.get("concert")), None)
DANCERS, CONF, LEDM, SPOTS = [], [], [], []
if CONC_I is not None:
    ck = EP["concert_lot"]; cx, cy = pos[ck]; SY = cy + EP.get("concert_dy", -13)
    for k_, o_ in list(C.items()):   # on libère le terrain du concert
        _hz = (abs(o_.location.x - cx) < 15 and abs(o_.location.y - SY) < 6) if EP.get("concert_arena") else (abs(o_.location.x - cx) < 30 and abs(o_.location.y - cy) < 25)
        if _hz and k_ != "mayor":
            for q_ in [o_] + list(o_.children_recursive): q_.hide_render = True; q_.hide_viewport = True
    def emis(c, st):
        m = bpy.data.materials.new("em"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (c[0], c[1], c[2], 1); e.inputs[1].default_value = st
        o = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0], o.inputs[0]); return m
    def setm(ob, m): ob.data.materials.clear(); ob.data.materials.append(m); return ob
    stg = L.root("stage")
    L.box(stg, cx, SY, 0, 26, 9, 1.1, (.1, .1, .13)); L.box(stg, cx, SY + 4.2, 1.1, 26, .6, 10, (.08, .05, .14))
    L.box(stg, cx, SY, 11, 28, 1, .8, (.2, .2, .22))
    for sx_ in (-13.5, 13.5): L.box(stg, cx + sx_, SY, 0, .8, .8, 11.5, (.2, .2, .22))
    LEDC = [(1, .1, .6), (.1, .8, 1), (1, .85, .1), (.3, 1, .3), (.7, .2, 1), (1, .4, .1)]
    for k in range(6):
        m = emis(LEDC[k], 6); LEDM.append(m); setm(L.box(stg, cx - 10 + k * 4, SY + 3.8, 1.6, 2.2, .3, 8.8, LEDC[k]), m)
    setm(L.box(stg, cx, SY - 4.6, 1.0, 26, .3, .25, (1, .85, .3)), emis((1, .85, .3), 8))
    for k, (sx_, col) in enumerate(((-11, (1, .2, .7)), (-4, (.2, .8, 1)), (4, (1, .85, .2)), (11, (.4, 1, .3)))):
        ld = bpy.data.lights.new("spot%d" % k, 'SPOT'); ld.energy = 9000; ld.color = col; ld.spot_size = math.radians(38); ld.spot_blend = .4
        lo = bpy.data.objects.new("spot%d" % k, ld); sc.collection.objects.link(lo); lo.location = (cx + sx_, SY - 1, 11)
        SPOTS.append(lo)
    for k, col in enumerate(((1, .3, .8), (.3, .7, 1))):
        ld = bpy.data.lights.new("wash%d" % k, 'POINT'); ld.energy = 25000; ld.color = col
        lo = bpy.data.objects.new("wash%d" % k, ld); sc.collection.objects.link(lo); lo.location = (cx + (-12 if k == 0 else 12), SY - 22, 9)
    tags = EP.get("concert_crowd", [])
    _cc = [(.9, .3, .3), (.3, .6, .9), (.95, .8, .2), (.4, .8, .4), (.8, .4, .8), (.95, .55, .2), (.3, .85, .85)]
    n_ = 0
    _arena = EP.get("concert_arena")
    for r_ in range(2 if _arena else 4):
        for c_ in range(12 if _arena else 10):
            t_ = tags[n_] if n_ < len(tags) else None
            o = L.person2d("dz%d" % n_, coat=_cc[n_ % 7], hair=hair(n_ + 2), pants=(.2, .2, .3), tag=t_)
            if _arena: o.location = (cx - 22 + c_ * 4 + (r_ % 2) * 2 + random.uniform(-.4, .4), cy - 9.5 - r_ * 3.6, 0)
            else: o.location = (cx - 22 + c_ * 4.8 + (r_ % 2) * 2.4 + random.uniform(-.6, .6), SY - 10 - r_ * 4.6, 0)
            DANCERS.append((o, r_)); n_ += 1
    if _arena:   # les basketteurs dansent sur le parquet
        for k_ in [k for k in C if k.startswith("tm") or k == "tao"]: DANCERS.append((C[k_], 0))
    sg = EP.get("concert_singer", {"tag": "Marius", "coat": [.3, .3, .8]})
    o = L.person2d("singer", coat=tuple(sg["coat"]), hair=tuple(sg.get("hair", hair(1))), pants=(.1, .1, .15), tag=sg["tag"], s=1.25)
    o.location = (cx, SY - 1.5, 1.1); DANCERS.append((o, -1))
    if EP.get("santa"):   # le Père Noël danse au premier rang, à côté de la scène
        o = L.person2d("santa_dz", coat=(.85, .08, .1), hair=(1, 1, 1), pants=(.85, .08, .1), hat="santa", tag="PERE NOEL", s=1.15)
        o.location = (cx + 3, cy + 1, 0) if EP.get("concert_arena") else (cx + 5.5, SY - 1.5, 1.1); DANCERS.append((o, 0 if EP.get("concert_arena") else -1))
    if EP.get("deco_basket") and "basket" in pos:   # salle de basket décorée
        bx, by = pos["basket"]; db = L.root("deco_basket"); GC = [(1, .1, .15), (.1, .9, .3), (1, .85, .2), (.3, .6, 1)]
        gm = [emis(c, 10) for c in GC]
        for k in range(21):
            o = L.sph(db, bx - 20 + k * 2, by + 2 + 14.5, 9.7, .38, (1, 1, 1), seg=6); setm(o, gm[k % 4])
        for sx_ in (-20, 20):
            for k in range(13):
                o = L.sph(db, bx + sx_, by + 2 - 10 + k * 2, 9.4, .38, (1, 1, 1), seg=6); setm(o, gm[(k + 1) % 4])
        L.sign(db, "JOYEUX NOEL", bx, SY - .6, 12.3, 10, 2.4, (.05, .35, .12), (1, .9, .2))
        for tx_ in (-26, 26):
            for kk, (r1, z0, hh) in enumerate(((3.2, 0, 3.5), (2.4, 2.6, 3), (1.5, 4.8, 2.6))):
                L.cone4(db, bx + tx_, by - 18, z0, r1 * 2, r1 * 2, hh, (.05, .35, .12)) if hasattr(L, "cone4") else None
    for k in range(140):
        ob = L._fin(L._obj('cube', 0, (0, 0, 0), (.55, .08, .35)), None, LEDC[k % 6], .5)
        ob.location = (cx + random.uniform(-24, 24), SY - 6 - random.uniform(0, 24), 18); CONF.append(ob)

# --- NOËL : neige au sol, flocons, sapin géant, guirlandes lumineuses, lumière du soir
XM = []  # matériaux qui scintillent
if EP.get("xmas"):
    def emis2(c, st):
        m = bpy.data.materials.new("xm"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (c[0], c[1], c[2], 1); e.inputs[1].default_value = st
        o = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0], o.inputs[0]); return m
    for key_, m_ in list(L._M.items()):   # herbe et feuillages -> neige
        r_, g_, b_ = key_[:3]
        if key_ in L.NOSNOW: continue
        if g_ > .45 and g_ > r_ + .12 and g_ > b_ + .12:
            m_.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.9, .93, 1, 1)
    def prim(kind, **kw):
        getattr(bpy.ops.mesh, "primitive_%s_add" % kind)(**kw); return bpy.context.active_object
    tx, ty = P(0, 3); tr = L.root("sapin"); tr.location = (tx, ty, 0); roots["sapin"] = tr; pos["sapin"] = (tx, ty)
    dg = L.mat((.04, .3, .1), .6)
    o = prim("cylinder", vertices=12, radius=1.2, depth=3, location=(0, 0, 1.5)); o.data.materials.append(L.mat((.35, .2, .1))); o.parent = tr
    for k, (r1, z0, h) in enumerate(((10, 2.5, 10), (8, 8.5, 9), (6, 14, 8), (4, 19, 7))):
        o = prim("cone", vertices=24, radius1=r1, radius2=0, depth=h, location=(0, 0, z0 + h / 2)); o.data.materials.append(dg); o.parent = tr
    star = prim("ico_sphere", subdivisions=1, radius=1.6, location=(0, 0, 27)); star.data.materials.append(emis2((1, .85, .2), 18)); star.parent = tr
    BC = [(1, .1, .15), (1, .8, .1), (.2, .5, 1), (1, .3, .8), (.9, .9, 1)]
    for k in range(3): XM.append(emis2(BC[k], 10))
    for k in range(150):   # guirlande en spirale + boules
        t_ = k / 150.0; z = 3 + t_ * 22; rad = 10 * (1 - (z - 2.5) / 24.5) + .3; an = t_ * 6 * 2 * math.pi
        o = L.sph(tr, rad * math.cos(an), rad * math.sin(an), z, .28 if k % 3 else .55, BC[(k // 3) % 5], seg=8)
        if k % 3: o.data.materials.clear(); o.data.materials.append(XM[k % 3])
    for b_ in range(6):   # cadeaux
        a_ = b_ * 1.05; L.box(tr, 13 * math.cos(a_), 13 * math.sin(a_), 0, 2, 2, 2, BC[b_ % 5])
    # lampadaires décorés aux carrefours
    lp = L.root("deco"); xs_ = [CELL * i + CELL / 2 for i in range(-5, 4)]; ys_ = [CELL * j + CELL / 2 for j in range(-14, 10)]
    pm = L.mat((.15, .15, .18)); bms = [emis2(c, 12) for c in ((1, .15, .2), (1, .8, .2), (.2, .9, .3), (.3, .6, 1))]
    for xi, x_ in enumerate(xs_):
        for yi, y_ in enumerate(ys_):
            for dx_, dy_ in ((-7, -7), (7, 7)):
                L.cyl(lp, x_ + dx_, y_ + dy_, 0, .18, 6, (.15, .15, .18), v=6)
                for q in range(3):
                    o = L.sph(lp, x_ + dx_, y_ + dy_, 4.6 + q * .9, .45, (1, 1, 1), seg=6); o.data.materials.clear(); o.data.materials.append(bms[(xi + yi + q) % 4])
    # flocons attachés à la caméra
    sn = L.mat((1, 1, 1), .3)
    for k in range(260):
        d_ = random.uniform(5, 45); o = L.sph(cam, 0, 0, 0, random.uniform(.035, .09) * (1 + d_ / 25), (1, 1, 1), seg=6)
        o.location = (random.uniform(-.45, .45) * d_, random.uniform(-.9, .9) * d_, -d_); XM.append(("flake", o, d_))
    # lumière de fin d'après-midi
    sun.energy = 3.2; sun.color = (1, .82, .65); so.rotation_euler = (math.radians(72), math.radians(8), math.radians(35))
    w.node_tree.nodes["Background"].inputs[0].default_value = (.35, .5, .9, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .7
    try:   # halo lumineux (glow) sur les lumières
        sc.use_nodes = True; nt = sc.node_tree; rl = nt.nodes.get("Render Layers") or nt.nodes.new("CompositorNodeRLayers")
        cp = nt.nodes.get("Composite") or nt.nodes.new("CompositorNodeComposite"); gl = nt.nodes.new("CompositorNodeGlare")
        gl.glare_type = 'FOG_GLOW'; gl.threshold = 1.0; gl.size = 7
        nt.links.new(rl.outputs[0], gl.inputs[0]); nt.links.new(gl.outputs[0], cp.inputs[0])
    except Exception as ex: lg("glare: %s" % ex)

if EP.get("empty"):   # village vide : seuls le maire et les acteurs de l'épisode restent
    import re as _re
    for k_, o_ in C.items():
        if not _re.match(r"^(p\d+|fan\d+|crown\d+|crowd\d+)$", k_):
            for q_ in [o_] + list(o_.children_recursive): q_.hide_render = True; q_.hide_viewport = True
# --- NUIT : lune, village sombre ; "lights_on" sur une scène = tout se rallume ; "torch" = lampe torche
if EP.get("night"):
    sun.energy = float(EP.get("moon", .55)); sun.color = (.6, .7, 1); w.node_tree.nodes["Background"].inputs[0].default_value = (.04, .07, .2, 1); w.node_tree.nodes["Background"].inputs[1].default_value = float(EP.get("night_sky", .35))
    for _c in EP.get("torch", []):
        _ld = bpy.data.lights.new("torch_" + _c, 'SPOT'); _ld.energy = 2200; _ld.spot_size = math.radians(40); _ld.color = (1, .92, .7)
        _lo = bpy.data.objects.new("torch_" + _c, _ld); sc.collection.objects.link(_lo); _lo.parent = C.get(_c, mayor) if _c != "mayor" else mayor
        _lo.location = (.4, -.6, 1.6); _lo.rotation_euler = (math.radians(80), 0, 0)
    for _c in EP.get("lamps", []):   # petite lampe dans la main
        _hand = L.RIG[_c]["armR"] if _c in L.RIG else (C.get(_c) or mayor); L.glow(_hand, 0, -.12, -.72, .1, (1, .85, .45), 8)
        _pl = bpy.data.lights.new("lamp_" + _c, 'POINT'); _pl.energy = 12; _pl.color = (1, .8, .5); _po = bpy.data.objects.new("lamp_" + _c, _pl); sc.collection.objects.link(_po); _po.parent = _hand; _po.location = (0, -.3, -.7)
lg('built'); joinall(); lg('joined')

# --- animation helpers
def F(t): return int(round(t * FPS)) + 1
def fcs(o):
    ad = o.animation_data
    if not ad or not ad.action: return []
    a = ad.action
    if hasattr(a, "fcurves"): return a.fcurves
    try:
        out = []
        for ly in a.layers:
            for st in ly.strips:
                cb = st.channelbag(ad.action_slot)
                if cb: out += list(cb.fcurves)
        return out
    except Exception as ex:
        print("fcs fail", ex); return []
def kf(o, prop, f, v=None, interp='LINEAR', idx=-1):
    if v is not None: setattr(o, prop, v)
    o.keyframe_insert(prop, frame=f, index=idx)
    ad = o.animation_data
    if ad and ad.action:
        for fc in fcs(o):
            if fc.data_path == prop:
                for p in fc.keyframe_points:
                    if p.co[0] == f: p.interpolation = interp
def pop(o, f0):
    for p in (f0 - 1, ):
        kf(o, "scale", 1, (.001, .001, .001)); kf(o, "scale", f0 - 1, (.001, .001, .001))
    kf(o, "scale", f0 + round(4 * SF), (1.12, 1.12, 1.12), 'BEZIER'); kf(o, "scale", f0 + round(8 * SF), (1, 1, 1), 'BEZIER')
def hide0(o): o.scale = (.001, .001, .001)

scenes = EP["scenes"]; TS = TM["scenes"]; NF = F(TM["dur"])
_FANS = [k for k in C if k.startswith("fan")]
for s_ in scenes:
    for key_ in ("show", "hide"):
        if "@fans" in s_.get(key_, []): s_[key_] = [k for k in s_[key_] if k != "@fans"] + _FANS
        if "@crowd" in s_.get(key_, []): s_[key_] = [k for k in s_[key_] if k != "@crowd"] + [k for k in C if k.startswith("crowd")]
CAST = EP.get("cast", {})
for si_, s_ in enumerate(scenes):   # plan automatique : gros plan sur la personne qui parle, angle alterné
    if s_.get("shots"): continue
    tk = TM.get("talk", []); cid_ = s_.get("focus") or (CAST.get(tk[si_]["who"]) if si_ < len(tk) else None) or "mayor"
    sg = 1 if si_ % 2 else -1; o_ = C.get(cid_, mayor); big = 1.12 if cid_ == "mayor" else 1.0
    s_["shots"] = [{"who": cid_, "d0": 7.0 * big, "d1": 5.6 * big, "a0": sg * 22, "a1": sg * 10, "e0": 9, "e1": 6, "cz": 2.0 * big, "w": 1}]
CAM_I = 'BEZIER' if FPS >= 24 else 'LINEAR'  # caméra adoucie (accélère / ralentit) en mode fluide
sc.frame_start, sc.frame_end = 1, NF
pend = {}
for s in scenes:
    for k in s.get("new", []): pend[k] = True; hide0(roots[k])
    for k in s.get("show", []): pend[k] = True; hide0(C[k] if k in C else mayor)
for si, s in enumerate(scenes):
    f0 = F(TS[si]["t0"]); f1 = F(TS[si]["t1"])
    for k in s.get("new", []): pop(roots[k], f0 + round(6 * SF))
    for k in s.get("gone", []): kf(roots[k], "scale", f0 + 5, (1, 1, 1)); kf(roots[k], "scale", f0 + 6, (.001, .001, .001))
    for k in s.get("show", []): pop(C.get(k, mayor) if k != "mayor" else mayor, f0 + round(4 * SF))
    for k in s.get("hide", []):
        o = C.get(k, mayor); kf(o, "scale", f0, (1, 1, 1)); kf(o, "scale", f0 + 1, (.001, .001, .001))
    shots = s["shots"]; wts = [sh.get("w", 1) for sh in shots]; tot = sum(wts); acc = 0; fr = f0
    for n, sh in enumerate(shots):
        a = fr; acc += wts[n]; b = f1 - 1 if n == len(shots) - 1 else f0 + int((f1 - f0) * acc / tot) - 1
        fr = b + 1
        if "lot" in sh: x, y = pos[sh["lot"]]; c0 = c1 = (x + sh.get("dx", 0), y + sh.get("dy", -4), sh.get("cz", 2.5))
        elif "who" in sh:
            o = C.get(sh["who"], mayor); c0 = c1 = (o.location.x + sh.get("dx", 0), o.location.y, sh.get("cz", 1.3))
        else: c0, c1 = sh["c0"], sh.get("c1", sh["c0"])
        if "c1z" in sh: c1 = (c1[0], c1[1], sh["c1z"])
        for e, c, kk in ((a, c0, "0"), (b, c1, "1")):
            d = sh["d" + kk] if "d" + kk in sh else sh["d0"]; az = math.radians(sh.get("a" + kk, sh.get("a0", 0))); el = math.radians(sh.get("e" + kk, sh.get("e0", 8)))
            kf(cam, "location", e, (c[0] + d * math.sin(az) * math.cos(el), c[1] - d * math.cos(az) * math.cos(el), c[2] + d * math.sin(el)), CAM_I)
            kf(tgt, "location", e, c, CAM_I)
        mp = sh.get("mayor")
        if mp:
            if isinstance(mp, str): mx, my = lotp(mp, -2.6, -7.5)
            else: mx, my = mp[0], mp[1]
            mayor.location = (mx, my, 0); kf(mayor, "location", a, None, 'CONSTANT', 0); kf(mayor, "location", a, None, 'CONSTANT', 1)
for si, s in enumerate(scenes):
    if s.get("lights_on") and EP.get("night"):
        f0 = F(TS[si]["t0"]) + int(s.get("lights_dt", 1.0) * FPS); f1 = f0 + int(3.0 * FPS); bg = w.node_tree.nodes["Background"]
        for ob_, at_, v0, v1 in ((sun, "energy", sun.energy, 3.0), (bg.inputs[1], "default_value", .35, .7)):
            setattr(ob_, at_, v0); ob_.keyframe_insert(at_, frame=f0); setattr(ob_, at_, v1); ob_.keyframe_insert(at_, frame=f1)
        for i_, v_ in enumerate((.35, .5, .9, 1)):
            pass
        bg.inputs[0].default_value = (.03, .05, .16, 1); bg.inputs[0].keyframe_insert("default_value", frame=f0)
        bg.inputs[0].default_value = (.3, .45, .85, 1); bg.inputs[0].keyframe_insert("default_value", frame=f1)
        sun.color = (.55, .65, 1); sun.keyframe_insert("color", frame=f0); sun.color = (1, .85, .7); sun.keyframe_insert("color", frame=f1)
# déplacements (téléportation à une coupe de plan) et barrière
_moved = {}
for si, s in enumerate(scenes):
    f0 = F(TS[si]["t0"]); f1 = F(TS[si]["t1"])
    for cid, mv in list(s.get("move", {}).items()) + [(m_[0], m_[1:]) for m_ in s.get("moves", [])]:
        o = C[cid]
        if cid not in _moved:
            _moved[cid] = 1; kf(o, "location", 1, None, 'CONSTANT', 0); kf(o, "location", 1, None, 'CONSTANT', 1)
        if len(mv) > 3 and mv[3] == "shot2":   # au début du 2e plan de la scène
            _w = [sh.get("w", 1) for sh in s["shots"]]; fm = f0 + int((f1 - f0) * _w[0] / sum(_w))
        else: fm = f0 + int(round(mv[3] * FPS)) if len(mv) > 3 else f0
        x_, y_ = lotp(mv[0], mv[1], mv[2]); o.location.x, o.location.y = x_, y_
        kf(o, "location", fm, None, 'CONSTANT', 0); kf(o, "location", fm, None, 'CONSTANT', 1)
    if s.get("lift") and ARM is not None:
        t_ = s["lift"] if not isinstance(s["lift"], bool) else 1.0
        kf(ARM, "rotation_euler", 1, (0, 0, 0), 'CONSTANT'); kf(ARM, "rotation_euler", f0 + int(t_ * FPS), (0, 0, 0), 'BEZIER')
        kf(ARM, "rotation_euler", f0 + int((t_ + 1.1) * FPS), (0, math.radians(-82), 0), 'BEZIER')
_mayor_at()
if RIGM:
    exec(open(os.path.join(os.path.dirname(__file__), "anim_rig.py")).read())
# idle bobbing
for o in ([] if RIGM else list(C.values()) + [mayor]):
    ph = random.randint(0, round(8 * SF))
    for f, z in ((1 + ph, 0), (1 + ph + round(4 * SF), .07), (1 + ph + round(8 * SF), 0)):
        o.location.z = z; o.keyframe_insert("location", frame=f, index=2)
    try:
        fc = [c for c in fcs(o) if c.data_path == "location" and c.array_index == 2][0]; fc.modifiers.new('CYCLES')
    except Exception: pass

# --- animation du concert (sur le tempo du morceau)
if CONC_I is not None:
    cf0 = F(TS[CONC_I]["t0"]); cf1 = F(TM["dur"]); BPM_ = float(EP.get("song", {}).get("bpm", 105)); BF = FPS * 60.0 / BPM_
    for o, r_ in DANCERS:
        kf(o, "scale", 1, (.001, .001, .001), 'CONSTANT'); kf(o, "scale", cf0 - 1, (.001, .001, .001), 'CONSTANT')
        ph = 0 if r_ < 0 else (BF / 2 if r_ % 2 else 0) + random.uniform(0, 1.5)
        hop = .9 if r_ < 0 else random.uniform(.5, 1.1); f = cf0 + ph
        while f < cf1:
            o.location.z = (1.1 if r_ < 0 else 0); o.keyframe_insert("location", frame=int(f), index=2)
            o.scale = (1.08, 1.08, .9); o.keyframe_insert("scale", frame=int(f))
            o.location.z = (1.1 if r_ < 0 else 0) + hop; o.keyframe_insert("location", frame=int(f + BF / 2), index=2)
            o.scale = (.93, .93, 1.12); o.keyframe_insert("scale", frame=int(f + BF / 2))
            f += BF
    for m in LEDM:
        inp = m.node_tree.nodes["Emission"].inputs[1]; f = cf0; k = 0
        inp.default_value = 0.3; inp.keyframe_insert("default_value", frame=1); inp.keyframe_insert("default_value", frame=cf0 - 1)
        while f < cf1:
            inp.default_value = 14 if k % 2 == 0 else 3; inp.keyframe_insert("default_value", frame=int(f)); f += BF / 2; k += 1
    for k, lo in enumerate(SPOTS):
        lo.data.energy = 0; lo.data.keyframe_insert("energy", frame=cf0 - 1); lo.data.energy = 9000; lo.data.keyframe_insert("energy", frame=cf0 + 2)
        f = cf0; s_ = 1 if k % 2 else -1
        while f < cf1:
            lo.rotation_euler = (math.radians(35), math.radians(28 * s_), 0); lo.keyframe_insert("rotation_euler", frame=int(f))
            s_ = -s_; f += BF * 2
    for w_ in ("wash0", "wash1"):
        ld = bpy.data.lights[w_]; e0 = ld.energy; ld.energy = 0; ld.keyframe_insert("energy", frame=cf0 - 1); ld.energy = e0; ld.keyframe_insert("energy", frame=cf0 + 6)
    so.data.keyframe_insert("energy", frame=cf0 - 1); so.data.energy = .35; so.data.keyframe_insert("energy", frame=cf0 + 8)
    bg = sc.world.node_tree.nodes["Background"]
    bg.inputs[1].keyframe_insert("default_value", frame=cf0 - 1); bg.inputs[0].keyframe_insert("default_value", frame=cf0 - 1)
    bg.inputs[1].default_value = .18; bg.inputs[0].default_value = (.08, .05, .22, 1)
    bg.inputs[1].keyframe_insert("default_value", frame=cf0 + 8); bg.inputs[0].keyframe_insert("default_value", frame=cf0 + 8)
    PER = int(FPS * 3.2)
    for ob in CONF:
        x_, y_ = ob.location.x, ob.location.y; off = random.randint(0, PER)
        ob.scale = (.001, .001, .001); ob.keyframe_insert("scale", frame=cf0 - 1); ob.scale = (.55, .08, .35); ob.keyframe_insert("scale", frame=cf0)
        for fr_, z_, rr_ in ((cf0 + off, 20, 0), (cf0 + off + PER, -1, 9)):
            ob.location = (x_ + random.uniform(-2, 2), y_, z_); ob.keyframe_insert("location", frame=fr_)
            ob.rotation_euler = (rr_, rr_ * .7, rr_ * 1.3); ob.keyframe_insert("rotation_euler", frame=fr_)
        try:
            for fc_ in fcs(ob):
                if fc_.data_path in ("location", "rotation_euler"): fc_.modifiers.new('CYCLES')
        except Exception: pass

# --- animation Noël : guirlandes qui scintillent, flocons qui tombent
if EP.get("xmas"):
    NF_ = F(TM["dur"]); per = max(4, int(FPS * .7))
    for k, m in enumerate([x for x in XM if not isinstance(x, tuple)]):
        inp = m.node_tree.nodes["Emission"].inputs[1]; f = 1 + k * per // 3; on = True
        while f < NF_:
            inp.default_value = 14 if on else 2; inp.keyframe_insert("default_value", frame=f); on = not on; f += per
    for x in XM:
        if not isinstance(x, tuple): continue
        _, o, d_ = x; per2 = int(FPS * random.uniform(4, 7))
        o.location.y = .9 * d_; o.keyframe_insert("location", frame=1, index=1)
        o.location.y = -.9 * d_; o.keyframe_insert("location", frame=1 + per2, index=1)
        try:
            for fc_ in fcs(o):
                if fc_.data_path == "location":
                    for p_ in fc_.keyframe_points: p_.interpolation = 'LINEAR'
                    fc_.modifiers.new('CYCLES')
        except Exception: pass
        # décalage de phase aléatoire
        try:
            for fc_ in fcs(o):
                for p_ in fc_.keyframe_points: p_.co.x += random.randint(0, per2); p_.handle_left.x = p_.co.x; p_.handle_right.x = p_.co.x
        except Exception: pass

if os.environ.get("PB_ENGINE"):
    sc.render.engine = os.environ["PB_ENGINE"]; sc.render.resolution_percentage = int(os.environ.get("PB_PCT", "100"))
if os.environ.get("PB_FRAMES"):   # test local : images choisies
    for f in map(int, os.environ["PB_FRAMES"].split(",")):
        sc.frame_set(f); sc.render.filepath = f"{OUT}/t_{f:04d}.png"; bpy.ops.render.render(write_still=True)
    MODE = "none"
if MODE == "preview":
    fl = []
    for si, s in enumerate(scenes):
        f0 = F(TS[si]["t0"]); f1 = F(TS[si]["t1"]); n = len(s["shots"]); wts = [sh.get("w", 1) for sh in s["shots"]]; tot = sum(wts); acc = 0
        for k in range(n): fl.append(f0 + int((f1 - f0) * (acc + wts[k] * .45) / tot)); acc += wts[k]
    for k, f in enumerate(fl):
        sc.frame_set(f); bpy.context.view_layer.update(); sc.render.filepath = f"{OUT}/p_{k:03d}.png"
        lg(f"frame {f} cam={tuple(round(v,1) for v in cam.matrix_world.translation)} tgt={tuple(round(v,1) for v in tgt.matrix_world.translation)}")
        bpy.ops.render.render(write_still=True); lg("rendered")
elif MODE != "none":
    _ch = os.environ.get("PB_CHUNK", "")  # "k/N" : ne rendre qu'une tranche (rendu parallèle)
    if _ch:
        _k, _n = map(int, _ch.split("/")); _sz = -(-NF // _n)
        sc.frame_start, sc.frame_end = 1 + _k * _sz, min(NF, (_k + 1) * _sz)
        lg(f"tranche {_k}/{_n} : images {sc.frame_start}-{sc.frame_end}")
    if sc.frame_start <= sc.frame_end:
        sc.render.filepath = OUT + "/f_"; bpy.ops.render.render(animation=True)
