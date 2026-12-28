"""Builds snd/*.mp3 from recorded CC0 foley and the Salamander Grand Piano (Alexander Holm, CC BY 3.0).
usage: python -I build.py <sources dir> <out dir>      needs numpy, scipy, ffmpeg
sources dir (npm pack + tar x): game-sound-effects@0.2.6, media-cut-workbench-sounds-sfx@0.1.0 (recorded items only),
  @audio-samples/piano-velocity4@1.0.5 (as _audio-samples_piano-velocity4); deb/sp = Ubuntu package sonic-pi-samples
Loops are mixed on a circular buffer and written with PAD seconds of wrap-around on both sides; the game loops
PAD..PAD+length, so encoder delay is never heard."""
import sys, os, re, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from fractions import Fraction
SRC, OUT = sys.argv[1], sys.argv[2]; SR = 44100; PAD = 0.15
G = SRC + '/game-sound-effects/package/public/sounds/'; M = SRC + '/media-cut-workbench-sounds-sfx/package/audio/'
P = SRC + '/_audio-samples_piano-velocity4/package/audio/'; SP = SRC + '/deb/sp/usr/share/sonic-pi/samples/'
rng = np.random.default_rng(7); cache = {}

def load(f):
    if f not in cache:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[f] = np.frombuffer(b, 'f4').reshape(-1, 2).astype('f8')
    return cache[f].copy()
def filt(x, lo=None, hi=None, order=2):
    if lo: x = sosfilt(butter(order, lo, 'hp', fs=SR, output='sos'), x, axis=0)
    if hi: x = sosfilt(butter(order, hi, 'lp', fs=SR, output='sos'), x, axis=0)
    return x
def rate(x, r):
    n = max(2, int(len(x) / r)); i = np.linspace(0, len(x) - 1.001, n); k = i.astype(int); f = (i - k)[:, None]
    return x[k] * (1 - f) + x[k + 1] * f
def trim(x, db=-45):
    e = np.abs(x).max(1); w = np.where(e > e.max() * 10 ** (db / 20))[0]; return x[w[0]:w[-1] + 1]
def fade(x, a=0.004, b=0.03):
    n, m = min(len(x) // 2, int(a * SR)), min(len(x) // 2, int(b * SR)); x = x.copy()
    x[:n] *= np.linspace(0, 1, n)[:, None]; x[len(x) - m:] *= np.linspace(1, 0, m)[:, None]; return x
rms = lambda x: np.sqrt(np.mean(x ** 2)) + 1e-12
def pan(x, p): return x * np.array([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]) * 1.414
def add(buf, x, at):  # circular
    i = (int(at) + np.arange(len(x))) % len(buf); np.add.at(buf, i, x)

class Loop:
    def __init__(s, sec): s.n = int(sec * SR); s.b = np.zeros((s.n, 2))
    def bed(s, f, g, lo=None, hi=None, r=1.0, a=0, b=None):
        """continuous recording, laid end to end with equal-power crossfades round the circle"""
        x = load(f); x = x[int(a * SR):int(b * SR) if b else None]; x = rate(filt(x, lo, hi), r); x /= rms(x)
        k = max(1, int(np.ceil(s.n / (len(x) * 0.8)))); hop = s.n / k; L = min(len(x), int(hop * 1.25)); ov = L - int(hop)
        w = np.ones(L); t = np.linspace(0, np.pi / 2, max(2, ov)); w[:len(t)] = np.sin(t); w[-len(t):] = np.cos(t)
        for i in range(k): add(s.b, x[:L] * w[:, None] * g, i * hop)
        return s
    def grains(s, files, per, g, r=(0.9, 1.1), lo=None, hi=None, cut=None, wide=0.6):
        """scattered one-shots: `per` a second, jittered on an even grid so there are neither gaps nor clumps"""
        X = []
        for f in files:
            x = trim(filt(load(f), lo, hi));
            if cut: x = x[:int(cut * SR)]
            X.append(fade(x / rms(x)))
        n = int(per * s.n / SR)
        for i in range(n):
            x = rate(X[rng.integers(len(X))], rng.uniform(*r))
            add(s.b, pan(x, rng.uniform(-wide, wide)) * g * rng.uniform(0.45, 1), (i + rng.uniform(0, 0.95)) / n * s.n)
        return s
    def slices(s, f, per, g, dur=(0.08, 0.3), r=(0.9, 1.1), lo=None, hi=None, gate=-12, wide=0.6):
        """grains cut out of a longer recording, only from where it is actually sounding"""
        x = filt(load(f), lo, hi); x /= rms(x); w = SR // 20; e = np.array([rms(x[i:i + w]) for i in range(0, len(x) - w, w)])
        ok = np.where(e > 10 ** (gate / 20))[0] * w; n = int(per * s.n / SR)
        for i in range(n):
            d = int(rng.uniform(*dur) * SR); a = min(ok[rng.integers(len(ok))], max(0, len(x) - d)); y = rate(fade(x[a:a + d], 0.02, 0.05), rng.uniform(*r))
            add(s.b, pan(y, rng.uniform(-wide, wide)) * g * rng.uniform(0.45, 1), (i + rng.uniform(0, 0.95)) / n * s.n)
        return s

def limit(x, peak):  # soft knee, so single clicks don't decide the loudness of the whole loop
    return np.tanh(x / peak) * peak
def put(name, x, kbps, ch=2):
    if ch == 1: x = x.mean(1, keepdims=True)
    raw = np.clip(x, -1, 1).astype('f4').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], input=raw, check=True)
def put_loop(name, b, db, kbps, peak=0.7):
    b = b - b.mean(0); b = limit(b / rms(b) * 10 ** (db / 20), peak); p = int(PAD * SR); put(name, np.concatenate([b[-p:], b, b[:p]]), kbps); print(name, round(len(b) / SR, 3))
def shot(name, x, peak=0.5, lo=40, hi=None, cut=None, tail=0.05, r=1.0):
    x = trim(filt(x, lo, hi)); x = x[:int(cut * SR)] if cut else x; x = fade(rate(x, r), 0.002, tail); put(name, x / np.abs(x).max() * peak, 96)

og = lambda n, *i: [f'{G}opengameart/{n}-{k}.mp3' for k in i]
im = lambda n, *i: [f'{G}impact-sounds/{n}_00{k}.mp3' for k in i]
cas = lambda n, *i: [f'{G}casino-audio/{n}-{k}.mp3' for k in i]
only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
if not only or 'tools' in only:
    T = {}
    T['pad']    = Loop(7).slices(G + 'rpg-audio/cloth4.mp3', 9, 1, (0.15, 0.35), (0.7, 1.1), 200, 7000).grains(og('page_turn', 2, 3), 2.2, 0.35, (0.5, 0.7), 500, 5000).slices(M + '166-pencil-write.wav', 7, 0.5, (0.1, 0.3), (0.5, 0.8), 500, 6000)
    T['foam']   = Loop(8).slices(og('bubbles', 1)[0], 7, 0.8, (0.2, 0.5), (1.1, 1.9), 200, 7000).grains(og('pop', 1, 2, 4), 9, 0.4, (0.9, 2.2), 200, 8000).slices(og('leaves', 2)[0], 12, 0.32, (0.1, 0.3), (0.6, 1), 1200, 9000).grains(og('squish', 1, 3, 4, 5), 2.2, 0.5, (0.6, 1), 150, 6000)
    T['scrub']  = Loop(7).slices(og('sprinkle', 1)[0], 10, 0.8, (0.15, 0.4), (0.55, 0.9), 700, 9000).slices(M + '165-pencil-write.wav', 8, 0.7, (0.1, 0.3), (0.6, 1), 400, 7000).slices(og('leaves', 4)[0], 8, 0.4, (0.1, 0.3), (0.5, 0.8), 800, 8000)
    T['water']  = Loop(9).bed(og('water_flow', 2)[0], 0.9, 90, 7500, a=0.3, b=8.4).bed(og('rain', 1)[0], 0.35, 500, 8000, a=1, b=13).grains([f'{G}freesound/drip-4.mp3'], 2, 0.3, (0.8, 1.4), 300, 7000, cut=0.25)
    T['cream']  = Loop(7).grains(og('squish', 1, 3, 4, 5), 7, 0.9, (0.4, 0.75), 120, 4500).slices(og('bubbles', 1)[0], 4, 0.45, (0.15, 0.4), (0.6, 1), 100, 3000).slices(G + 'rpg-audio/cloth4.mp3', 6, 0.35, (0.15, 0.35), (0.5, 0.8), 150, 3500)
    T['serum']  = Loop(7).grains(og('squish', 1, 3, 5), 4.5, 0.7, (0.55, 0.95), 200, 6000).slices(G + 'rpg-audio/cloth4.mp3', 7, 0.5, (0.15, 0.35), (0.7, 1), 250, 5000).grains([f'{G}freesound/drip-4.mp3'], 1.2, 0.3, (0.7, 1.1), 300, 6000, cut=0.3)
    T['stone']  = Loop(7).slices(G + 'rpg-audio/cloth4.mp3', 9, 1, (0.2, 0.45), (0.55, 0.85), 220, 3000).slices(M + '165-pencil-write.wav', 6, 0.3, (0.2, 0.4), (0.4, 0.55), 200, 2500)
    T['peel']   = Loop(7).slices(M + '164-paper-tear.wav', 9, 0.9, (0.1, 0.35), (0.7, 1), 250, 8000).grains(og('plastic', 1, 3), 3, 0.5, (0.6, 0.9), 500, 8000).grains(og('twig_snap', 1, 2), 5, 0.22, (0.6, 1.1), 600, 8000, cut=0.1)
    T['comb']   = Loop(7).grains(cas('card-fan', 1, 2), 3.2, 0.8, (0.8, 1.2), 500, 9000).slices(G + 'casino-audio/card-shuffle.mp3', 6, 0.7, (0.12, 0.35), (0.8, 1.15), 700, 9000).slices(M + '166-pencil-write.wav', 7, 0.35, (0.1, 0.3), (0.7, 1), 900, 8000)
    T['dryer']  = Loop(8).bed(G + 'sci-fi-sounds/thrusterFire_002.mp3', 1, 90, 1800, r=1.6).bed(og('rain', 2)[0], 0.75, 250, 4500, a=0.3, b=10.3).bed(og('water_flow', 3)[0], 0.4, 1500, 7000, a=0.3, b=6.7)
    T['spray']  = Loop(6).slices(og('spray', 2)[0], 9, 1, (0.4, 0.7), (0.55, 0.65), 1500, 11000, gate=-4, wide=0.3)
    T['mbrush'] = Loop(7).slices(M + '166-pencil-write.wav', 9, 0.8, (0.1, 0.35), (0.55, 0.85), 700, 8000).slices(og('leaves', 5)[0], 8, 0.4, (0.1, 0.3), (0.5, 0.75), 900, 8000).slices(G + 'rpg-audio/cloth4.mp3', 7, 0.5, (0.1, 0.3), (0.8, 1.2), 300, 6000)
    T['roller'] = Loop(7).slices(G + 'rpg-audio/cloth4.mp3', 9, 0.8, (0.2, 0.4), (0.6, 0.9), 200, 3000).grains(im('impactWood_light', 0, 2, 4), 6, 0.35, (0.5, 0.75), 100, 2500, cut=0.12, wide=0.2)
    T['curl']   = Loop(8).bed(og('cooking', 1)[0], 0.7, 900, 9000, a=0.2, b=4.6).slices(og('cooking', 4)[0], 7, 0.45, (0.1, 0.3), (0.7, 1), 900, 9000)
    for k, l in T.items(): put_loop('t_' + k, l.b, -23, 96, 0.5)

# ---------- piano ----------
NOTE = {'C': 0, 'D#': 3, 'F#': 6, 'A': 9}
KEYS = {}
for f in os.listdir(P):
    m = re.match(r'([A-G]#?)(\d)v', f)
    if m: KEYS[NOTE[m[1]] + 12 * (int(m[2]) + 1)] = P + f
def piano(midi, dur, vel, soft=5000):
    k = min(KEYS, key=lambda q: abs(q - midi)); x = trim(load(KEYS[k]), -60)[:int((dur + 1.4) * SR * 1.12)]
    x = rate(x, 2 ** ((midi - k) / 12))[:int((dur + 1.2) * SR)]
    return filt(fade(x, 0.002, 1.1), 30, soft) * vel * 4
def glass(midi, dur, vel):  # bowed glass from the sonic-pi samples (A3), a quiet sustained layer
    x = load(SP + 'ambi_glass_hum.flac'); x = rate(x[int(2.5 * SR):int(8 * SR)], 2 ** ((midi - 57) / 12))[:int(dur * SR)]
    n = len(x) // 2; w = np.sin(np.linspace(0, np.pi, len(x)))[:, None] ** 1.2; return filt(x, 120, 2500) / rms(x) * w * vel
def room(b, sec=2.6, wet=0.32):
    n = int(sec * SR); t = np.arange(n) / SR; h = rng.standard_normal((n, 2)) * np.exp(-t / (sec / 5.5))[:, None]; h = filt(h, 180, 3800); h /= np.sqrt((h ** 2).sum(0))
    y = np.zeros_like(b); W = np.concatenate([b[-n:], b])  # one lap of run-in keeps the tail circular
    for c in range(2): y[:, c] = fftconvolve(W[:, c], h[:, c])[n:n + len(b)]
    return b + y * wet

def song(name, bpm, bars, chords, tune, arp, sec_glass, db, kbps):
    beat = 60 / bpm; L = Loop(bars * 4 * beat)
    hum = lambda: rng.normal(0, 0.009)  # human timing
    for bar in range(bars):
        root, tones = chords[bar % len(chords)]; t0 = bar * 4 * beat
        add(L.b, pan(piano(root, 4 * beat, 0.42, 2500), -0.15), (t0 + hum()) * SR)
        for k, (at, i) in enumerate(arp[bar % len(arp)]):
            add(L.b, pan(piano(tones[i], 2.2 * beat, 0.2 * rng.uniform(0.8, 1.1), 3200), -0.25 + 0.12 * i), (t0 + at * beat + hum()) * SR)
        for i, m in enumerate(tones[:3]): add(L.b, pan(glass(m, min(5.4, 4.2 * beat), 0.0045 * sec_glass), (i - 1) * 0.5), (t0 - 0.3) * SR)
    for at, m, d, v in tune: add(L.b, pan(piano(m, d * beat, 0.36 * v * rng.uniform(0.93, 1.05), 5500), 0.12), (at * beat + hum()) * SR)
    put_loop(name, room(L.b), db, kbps, 0.75)

F7, Am, Dm, Bb, Gm, C7 = (41, (57, 60, 64, 65)), (45, (55, 60, 64, 67)), (38, (57, 60, 65, 69)), (46, (57, 62, 65, 69)), (43, (58, 62, 65, 69)), (36, (58, 62, 64, 67))
if not only or 'music' in only:
    # menu: light waltz-free 4/4 in F, 76 bpm, 20 bars (63 s): A A' B A''
    a1, a2 = [(0, 0), (1, 1), (1.5, 2), (2.5, 3), (3, 2)], [(0, 0), (0.5, 1), (1.5, 3), (2, 2), (3, 1)]
    A = [(0, 72, 1.5, 1), (1.5, 74, .5, .8), (2, 76, 2, 1), (4, 74, 1, .9), (5, 72, 1, .8), (6, 67, 2, .9), (8, 69, 1.5, 1), (9.5, 72, .5, .8), (10, 77, 2, 1), (12, 76, 1, .9), (13, 74, 3, .9)]
    B = [(0, 81, 1.5, 1), (1.5, 79, .5, .8), (2, 77, 2, .9), (4, 76, 1, .9), (5, 77, 1, .8), (6, 79, 2, .9), (8, 77, 1, .9), (9, 76, 1, .8), (10, 74, 2, .9), (12, 72, 1, .8), (13, 74, 1, .8), (14, 76, 2, .8)]
    E1 = [(0, 72, 2, .9), (2, 69, 2, .8), (4, 70, 1, .8), (5, 74, 1, .8), (6, 76, 2, .8), (8, 77, 4, .8)]
    sh = lambda t, o, v=1: [(p + o * 4, m, d, q * v) for p, m, d, q in t]
    song('m_menu', 76, 20, [F7, Am, Dm, Bb, F7, Am, Dm, Bb, Bb, Am, Gm, C7, F7, Am, Dm, Bb, Gm, C7, F7, F7], sh(A, 0) + sh(A, 4, .9)[:-1] + sh(B, 8) + sh(A, 12) + sh(E1, 16), [a1, a2], 1, -21, 112)
    # treatment room: 58 bpm, 24 bars (99 s), wide gaps so the tools stay in front
    s1, s2 = [(0, 0), (1.5, 2), (3, 1)], [(0, 1), (2, 3)]
    c = [(38, (53, 57, 60, 64)), (46, (53, 57, 62, 65)), (41, (53, 57, 60, 67)), (36, (52, 55, 62, 67)), (43, (53, 58, 62, 65)), (45, (52, 55, 60, 64)), (46, (53, 57, 62, 69)), (36, (53, 58, 60, 67))]
    m1 = [(1, 69, 2, .8), (3, 72, 1, .7), (5, 74, 3, .8), (9, 72, 2, .8), (11, 69, 1, .7), (13, 67, 3, .8)]
    m2 = [(1, 70, 2, .8), (3, 74, 1, .7), (5, 72, 3, .8), (9, 77, 2, .8), (11, 76, 1, .7), (13, 74, 1.5, .7), (14.5, 72, 1.5, .7)]
    m3 = [(2, 81, 2, .6), (6, 77, 2, .6), (10, 79, 2, .6), (13, 76, 3, .6)]
    song('m_play', 58, 24, c, sh(m1, 0) + sh(m2, 4) + sh(m3, 8) + sh(m1, 16, .9) + sh(m2, 20, .8), [s1, s2, s1, s1], 1.5, -23, 96)

if not only or 'shots' in only:
    def run(notes, step, dur, vel=0.5):
        b = np.zeros((int((step * len(notes) + dur + 1.3) * SR) + 9, 2))
        for i, n in enumerate(notes): x = piano(n, dur, vel, 9000); a = int(i * step * SR); b[a:a + len(x)] += pan(x, -0.3 + 0.6 * i / max(1, len(notes)))[:len(b) - a]
        n = np.zeros((len(b) + SR, 2)); n[:len(b)] = b; return room(n, 1.6, 0.25)
    shot('star', run([84, 88, 91], .09, .7), .45, cut=1.8, tail=.6); shot('step', run([72, 77, 81, 84], .11, .9), .5, cut=2.2, tail=.8)
    shot('level', run([65, 72, 77, 81, 84, 89], .13, 1.4), .6, cut=3.4, tail=1.2); shot('pick', run([84, 89], .06, .4), .35, cut=1.1, tail=.5)
    shot('coin', load(G + 'rpg-audio/handleCoins2.mp3'), .4); shot('click', load(G + 'ui-audio/rollover2.mp3'), .35, 80, 6000)
    shot('deny', load(im('impactWood_light', 1)[0]), .5, r=.7, hi=3000); shot('tap', load(im('footstep_carpet', 1)[0]), .5, hi=6000)
    shot('drop1', load(G + 'interface-sounds/drop_002.mp3'), .35); shot('drop2', load(G + 'interface-sounds/drop_004.mp3'), .35)
    shot('pluck', load(G + 'interface-sounds/pluck_001.mp3'), .4, 150, 9000)
    shot('squish1', load(og('squish', 4)[0]), .5, hi=6000, r=.75); shot('squish2', load(og('squish', 5)[0]), .5, hi=6000, r=.7)
    shot('spritz', load(og('spray', 1)[0]), .35, 800, 11000, r=.7); shot('swish', load(og('page_turn', 4)[0]), .45, 150, 7000, r=.75)
    x = load(og('cooking', 4)[0]); shot('sizzle', x[int(1 * SR):int(1.6 * SR)], .4, 600, 9000, tail=.3)
