from synth import *
from tracks import pads, melody


def epiano(f, dur=2.5):
    n = int(dur * SR); t = np.arange(n) / SR
    m = 1.2 * np.exp(-t * 4) * np.sin(2 * np.pi * f * t)
    x = np.sin(2 * np.pi * f * t + m) * np.exp(-t * 1.2) * (1 + 0.15 * np.sin(2 * np.pi * 4.5 * t))
    return lp(x, 2500) * np.minimum(1, t / 0.004)


def piano(f, dur=4.0):
    n = int(dur * SR); t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * k * t * (1 + 0.0004 * k * k)) / k ** 1.6 * np.exp(-t * (0.7 + 0.5 * k)) for k in range(1, 8))
    return lp(x, 3000) * np.minimum(1, t / 0.003)


def brush(rng, dur=0.25):
    n = int(dur * SR)
    return bp(rng.standard_normal(n), 2000, 7000) * np.exp(-np.arange(n) / SR * 14)


def a_lofi():
    tr = Track(68, 16, seed=31); r = tr.rng
    prog = ['D3 F3 A3 C4 E4', 'G2 B2 D3 F3 A3', 'C3 E3 G3 B3 D4', 'A2 C3 E3 G3 B3']
    for rep in range(4):
        for i, ch in enumerate(prog):
            b = rep * 16 + i * 4
            for k, f in enumerate(chord(ch)):
                tr.put(epiano(f, 3.5), b + k * 0.03 + (2.5 if i % 2 else 0) * 0, gain=0.12, send=0.4)
            tr.put(epiano(chord(ch)[2], 1.5), b + 2.5, gain=0.08, pan=0.3, send=0.4)
            tr.put(pluck(chord(ch)[0] / 2, 1.6, 2.5), b, gain=0.45, send=0.1)
            tr.put(pluck(chord(ch)[0] / 2, 1.0, 3), b + 2.75, gain=0.3, send=0.1)
            for s in range(4):
                tr.put(drum(50, 0.5, 2, 8, 0.1, r, 300), b + s, gain=0.55 if s % 2 == 0 else 0, send=0.05)
                tr.put(brush(r), b + s + 0.5 + 0.08, gain=0.05, pan=0.4, send=0.2)
                if s % 2: tr.put(brush(r, 0.4), b + s, gain=0.09, pan=-0.2, send=0.3)
    tr.layer(noise_bed(tr, 2000, 8000, 0.1, 0.4), 0.012)  # vinyl hush
    tr.render('menu_a_lofi_keys', room=1.8, damp=3000)


def b_musicbox():
    tr = Track(60, 16, seed=32)
    prog = ['F3 A3 C4 E4', 'D3 F3 A3 C4', 'A#2 D3 F3 A3', 'C3 E3 G3 A#3']
    pads(tr, prog * 2, 8, 0.4, 800, 3, 4)
    tune = ['C6', 'A5', 'F5', 'G5', 'A5', 'C6', 'D6', 'C6', 'A5', 'F5', 'D5', 'F5', 'A5', 'G5', 'F5', 'E5']
    for i in range(64):
        if i % 4 == 3: continue
        n = tune[(i * 5 // 4) % len(tune)]
        tr.put(bell(hz(n), 3, 0.5, 5.4), i + (0.5 if i % 2 else 0), pan=0.3 * np.sin(i), gain=0.12, send=0.6)
    tr.render('menu_b_music_box', room=3.5, damp=5000)


def c_guitar():
    tr = Track(66, 16, seed=33)
    prog = ['G2 D3 G3 B3 D4', 'E2 B2 E3 G3 B3', 'C3 G3 C4 E4 G4', 'D3 A3 D4 F#4 A4']
    for rep in range(4):
        for i, ch in enumerate(prog):
            fs = chord(ch); b = rep * 16 + i * 4
            for s, idx in enumerate([0, 2, 3, 4, 1, 3, 2, 4]):
                tr.put(pluck(fs[idx], 2.2, 2.2), b + s * 0.5, pan=-0.2 + 0.05 * idx, gain=0.2, send=0.4)
            tr.put(pad([fs[0] / 2], 4 * tr.beat, 250, 0.3, 1.5), b, gain=0.35, send=0.1)
    mel = [(16, 'B4', 2), (18, 'D5', 2), (20, 'E5', 3), (24, 'D5', 1), (25, 'B4', 1), (26, 'A4', 2), (28, 'F#4', 4),
           (48, 'G4', 2), (50, 'B4', 2), (52, 'C5', 3), (56, 'B4', 2), (58, 'A4', 2), (60, 'G4', 4)]
    melody(tr, mel, lambda f, d: flute(f, d, tr.rng, 4.5), 0.1, 0.3, 0.6)
    tr.render('menu_c_soft_guitar', room=2.5, damp=4000)


def d_piano():
    tr = Track(52, 16, seed=34); r = tr.rng
    prog = ['E3 B3 D#4 G#4', 'C#3 G#3 B3 E4', 'A2 E3 G#3 C#4', 'B2 F#3 A3 D#4']
    pads(tr, prog * 2, 8, 0.3, 600, 4, 5, 0.8)
    for i, ch in enumerate(prog * 2):
        fs = chord(ch)
        tr.put(piano(fs[0] / 2, 6), i * 8, gain=0.35, send=0.5)
        for k in range(4):
            tr.put(piano(fs[(k + 1) % len(fs)] * 2, 4), i * 8 + 1 + k * 1.5 + r.uniform(0, 0.2), pan=r.uniform(-0.4, 0.4), gain=0.12, send=0.7)
    tr.render('menu_d_quiet_piano', room=5, damp=3500)


for f in (a_lofi, b_musicbox, c_guitar, d_piano):
    f()
