"""mux3d.py work_dir frames_dir out.mp4 : assemble images + surcouches + sous-titres + voix + musique + bruitages"""
import sys, json, subprocess, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
AUD = os.path.join(ROOT, "assets", "audio")
w, fr, out = sys.argv[1:4]
ov = json.load(open(w + "/overlays.json")); tm = json.load(open(w + "/timing.json")); dur = tm["dur"]
fps = int(tm.get("fps", 15)); ofps = fps if fps >= 24 else 30
sfx = json.load(open(w + "/sfx.json")) if os.path.exists(w + "/sfx.json") else {"events": []}

cmd = ["ffmpeg", "-loglevel", "error", "-y", "-framerate", str(fps), "-i", fr + "/f_%04d.png"]
for o in ov: cmd += ["-i", w + "/" + o["png"]]
ia = len(ov) + 1
cmd += ["-i", w + "/voice.mp3"]
music = os.path.join(AUD, sfx.get("music", "theme") + ".mp3")
has_music = os.path.exists(music)
if has_music: cmd += ["-stream_loop", "-1", "-i", music]
song = sfx.get("song")
if song: cmd += ["-i", os.path.join(AUD, song["file"] + ".mp3")]
ev = [e for e in sfx.get("events", []) if os.path.exists(os.path.join(AUD, e["s"] + ".mp3"))]
for e in ev: cmd += ["-i", os.path.join(AUD, e["s"] + ".mp3")]

CLEAN = os.environ.get("PB_CLEAN") == "1"   # version sans textes (surcouches + sous-titres)
if CLEAN: ov = []
f = [f"[0:v]scale=1080:1920:flags=lanczos,fps={ofps},eq=saturation=1.6:contrast=1.15:brightness=-0.03:gamma=1.05[b0]"]
for i, o in enumerate(ov):
    f.append(f"[b{i}][{i+1}:v]overlay={o['x']}:{o['y']}:enable='between(t,{o['t0']:.2f},{o['t1']:.2f})'[b{i+1}]")
f.append(f"[b{len(ov)}]format=yuv420p[v]" if CLEAN else f"[b{len(ov)}]ass={w}/subs.ass:fontsdir=assets,format=yuv420p[v]")

# audio : voix devant, musique en fond (baisse automatiquement sous la voix), bruitages par-dessus
mix = [f"[{ia}:a]aresample=44100,volume=1.0,asplit=2[voice][key]"]
parts = ["[voice]"]
n = ia + 1
if has_music:
    mv = float(sfx.get("music_vol", 0.13))
    mend = float(sfx.get("music_until") or dur)
    mix.append(f"[{n}:a]aresample=44100,volume={mv},atrim=0:{dur:.2f},afade=t=in:d=0.6,afade=t=out:st={max(0, mend-1.5):.2f}:d=1.5[mraw]")
    mix.append("[mraw][key]sidechaincompress=threshold=0.04:ratio=4:attack=20:release=400[music]")
    parts.append("[music]"); n += 1
else:
    mix.append("[key]anullsink")
if song:
    d = int(song["t"] * 1000); st = float(song.get("start", 0)); sdur = float(song["dur"])
    mix.append(f"[{n}:a]aresample=44100,atrim={st}:{st + sdur},asetpts=PTS-STARTPTS,volume={song.get('vol', 1.0)},afade=t=in:d=0.3,afade=t=out:st={max(0, sdur - 1.2)}:d=1.2,adelay={d}|{d}[song]")
    parts.append("[song]"); n += 1
for k, e in enumerate(ev):
    d = int(max(0, e["t"]) * 1000)
    mix.append(f"[{n+k}:a]aresample=44100,volume={e.get('v', 0.7)},adelay={d}|{d}[s{k}]")
    parts.append(f"[s{k}]")
mix.append("".join(parts) + f"amix=inputs={len(parts)}:duration=longest:normalize=0,alimiter=limit=0.95[a]")
f += mix

OUT_X = float(os.environ.get("PB_OUTRO", "0"))   # prolonge la fin (dernière image + fondu) pour atteindre la durée minimale
if OUT_X > 0:
    f = [x.replace("format=yuv420p[v]", f"format=yuv420p,tpad=stop_mode=clone:stop_duration={OUT_X},fade=t=out:st={dur + OUT_X - 1.2:.2f}:d=1.2[v]") if x.endswith("format=yuv420p[v]") else x for x in f]
    f = [x.replace("alimiter=limit=0.95[a]", f"alimiter=limit=0.95,apad=pad_dur={OUT_X},afade=t=out:st={dur + OUT_X - 1.5:.2f}:d=1.5[a]") for x in f]
    dur += OUT_X
cmd += ["-filter_complex", ";".join(f), "-map", "[v]", "-map", "[a]", "-t", f"{dur:.2f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-r", str(ofps), "-c:a", "aac", "-b:a", "160k", out]
subprocess.run(cmd, check=True)
