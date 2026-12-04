"""make_audio.py : génère le thème musical et les bruitages de Petitbourg (100 % synthèse, libres de droits).
Sorties dans assets/audio/ : theme.mp3 (boucle), pop.mp3, tick.mp3, whoosh.mp3, stamp.mp3, coins.mp3
Pour utiliser une autre musique : remplace simplement assets/audio/theme.mp3."""
import os, subprocess, wave
import numpy as np

SR = 32000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "audio")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def save(name, x):
    x = np.clip(x / (np.max(np.abs(x)) + 1e-9) * 0.89, -1, 1)
    wav = os.path.join(OUT, name + ".wav")
    with wave.open(wav, "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-b:a", "128k", os.path.join(OUT, name + ".mp3")], check=True)
    os.remove(wav)


def t(d): return np.arange(int(d * SR)) / SR
def hz(n): return 440.0 * 2 ** ((n - 69) / 12)


def pluck(n, d, bright=1.0):
    tt = t(d); f = hz(n)
    env = np.exp(-tt * 5.5) * np.minimum(1, tt * 400)
    return env * (np.sin(2 * np.pi * f * tt) + 0.35 * bright * np.sin(4 * np.pi * f * tt) + 0.12 * bright * np.sin(6 * np.pi * f * tt))


def pad(ns, d):
    tt = t(d); env = np.minimum(1, tt * 3) * np.minimum(1, (d - tt) * 3)
    return env * sum(np.sin(2 * np.pi * hz(n) * tt) + 0.2 * np.sin(2 * np.pi * hz(n) * 1.003 * tt) for n in ns) / len(ns)


def add(buf, x, at):
    i = int(at * SR); j = min(len(buf), i + len(x)); buf[i:j] += x[: j - i]


# --- thème : 112 bpm, 8 mesures (I–V–vi–IV ×2), boucle propre
BPM = 112; B = 60 / BPM; BARS = 8; L = BARS * 4 * B
song = np.zeros(int(L * SR) + SR)
chords = [(60, 64, 67), (55, 59, 62), (57, 60, 64), (53, 57, 60)] * 2
mel = [72, 76, 79, 76, 74, 71, 74, 79, 72, 76, 81, 79, 77, 76, 74, 72,
       72, 76, 79, 81, 79, 74, 71, 74, 76, 72, 69, 72, 77, 76, 74, 72]
for bar, ch in enumerate(chords):
    t0 = bar * 4 * B
    add(song, 0.22 * pad(ch, 4 * B), t0)
    for k in range(4):
        add(song, 0.55 * pluck(ch[0] - 24, B * 0.9, 0.4), t0 + k * B)                       # basse
        add(song, 0.30 * pluck(ch[(k + 1) % 3] + 12, B * 0.5, 0.6), t0 + k * B + B / 2)     # contretemps
    for k in range(4):
        add(song, 0.42 * pluck(mel[bar * 4 + k], B * 1.5), t0 + k * B)                       # mélodie
    for k in range(8):                                                                       # shaker léger
        n = rng.standard_normal(int(0.05 * SR)) * np.exp(-t(0.05) * 90)
        add(song, (0.05 if k % 2 else 0.03) * n, t0 + k * B / 2)
song = song[: int(L * SR)]
save("theme", song)

# --- bruitages
tt = t(0.18); save("pop", np.sin(2 * np.pi * (500 + 1400 * tt / 0.18) * tt) * np.exp(-tt * 22))
tt = t(0.12); save("tick", np.sin(2 * np.pi * 1100 * tt) * np.exp(-tt * 45))
tt = t(0.45); nz = rng.standard_normal(len(tt)); env = np.sin(np.pi * tt / 0.45) ** 2
sm = np.convolve(nz, np.ones(12) / 12, "same"); save("whoosh", sm * env)
tt = t(0.35); save("stamp", (rng.standard_normal(len(tt)) * np.exp(-tt * 30) + 1.5 * np.sin(2 * np.pi * 90 * tt) * np.exp(-tt * 14)))
c = np.zeros(int(0.6 * SR))
for k, n in enumerate((88, 91, 93, 96)): add(c, pluck(n, 0.35, 1.5), k * 0.07)
save("coins", c)
print("ok ->", OUT)
