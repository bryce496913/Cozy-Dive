import sys
from synth import *


def arp_line(tr, prog, beats_per, pattern, inst, octave_shift=1, gain=0.3, step=0.5, pan_spread=0.5, send=0.5):
    b = 0
    for ch in prog:
        fs = chord(ch)
        for i in range(int(beats_per / step)):
            f = fs[pattern[i % len(pattern)] % len(fs)] * 2 ** octave_shift
            tr.put(inst(f), b + i * step, pan=pan_spread * np.sin(i * 1.7), gain=gain, send=send)
        b += beats_per


def pads(tr, prog, beats_per, gain, bright, a=1.5, r=2.5, send=0.6):
    for i, ch in enumerate(prog):
        tr.put(pad(chord(ch), beats_per * tr.beat, bright, a, r, rng=tr.rng), i * beats_per, gain=gain, send=send)


def melody(tr, notes, inst, gain, pan=0.0, send=0.5):
    for beat, n, d in notes:
        tr.put(inst(hz(n), d * tr.beat), beat, pan=pan, gain=gain, send=send)


def office():
    tr = Track(116, 32, seed=11)
    rng = tr.rng
    for b in range(128):  # dull, muffled, slightly hurried drum
        if b % 4 in (0, 2) or (b % 8 == 7):
            tr.put(drum(55, 0.5, 2, 9, 0.2, rng, 500), b, gain=0.9, send=0.1)
        if b % 2 == 1:
            tr.put(drum(140, 0.25, 0.5, 18, 0.6, rng, 1400), b, gain=0.35, send=0.15)
        tr.put(hp(rng.standard_normal(1200), 5000) * np.exp(-np.arange(1200) / 120), b + 0.5, gain=0.12, send=0.0)
    prog = ['D3 F3 A3 C4', 'A#2 D3 F3 A3', 'G2 A#2 D3 F3', 'A2 C#3 E3 G3'] * 2
    pads(tr, prog, 16, 0.35, 700)
    for b in range(0, 128, 2):  # nagging two-note ostinato
        tr.put(pluck(hz('D4' if b % 4 == 0 else 'F4'), 0.4, 9), b + 0.5, pan=0.3, gain=0.12, send=0.3)
    t = 0.0  # keyboard typing bursts
    while t < 124:
        burst = rng.integers(6, 30)
        for k in range(burst):
            tr.put(bp(rng.standard_normal(500), 1500, 7000) * np.exp(-np.arange(500) / 60),
                   t + k * rng.uniform(0.18, 0.4), pan=-0.4, gain=0.25 * rng.uniform(0.5, 1), send=0.05)
        t += burst * 0.3 + rng.uniform(2, 8)
    for b in (10, 58, 98):  # phones ringing (two-tone trill)
        n = int(1.6 * SR)
        tt = np.arange(n) / SR
        ring = (np.sin(2 * np.pi * 440 * tt) + np.sin(2 * np.pi * 480 * tt)) * (np.sin(2 * np.pi * 20 * tt) > 0)
        ring = lp(ring, 2500) * env(n, 0.01, 0.05)
        for rep in range(2):
            tr.put(ring, b + rep * 6, pan=rng.uniform(-0.7, 0.7), gain=0.13, send=0.3)
    for b in (22, 25.5, 70, 71, 112):  # car horns through a window
        n = int(rng.uniform(0.3, 0.8) * SR)
        tt = np.arange(n) / SR
        f = rng.choice([350, 410, 470])
        horn = sum(np.sign(np.sin(2 * np.pi * f * k * tt)) / k for k in (1, 1.26))
        tr.put(lp(horn, 1200) * env(n, 0.02, 0.05), b, pan=0.7, gain=0.08, send=0.6)
    for b in range(40, 52):  # distant jackhammer
        n = int(0.9 * SR)
        hammer = lp(rng.standard_normal(n), 900) * (np.sin(2 * np.pi * 22 * np.arange(n) / SR) > 0.3)
        tr.put(hammer * env(n, 0.02, 0.1), b, pan=0.8, gain=0.09, send=0.5)
    for b in (4, 6, 84, 86, 87):  # construction thumps / clanks
        tr.put(drum(70, 0.8, 1, 5, 1.0, rng, 1800), b + 0.25, pan=0.8, gain=0.25, send=0.7)
        tr.put(bell(rng.uniform(600, 900), 0.8, 6, 2.76), b + 0.27, pan=0.8, gain=0.05, send=0.7)
    tr.layer(noise_bed(tr, 800, 9000, 0.07, 0.3), 0.045)  # rain on the windows
    tr.layer(noise_bed(tr, 60, 400, 0.03, 0.5), 0.2)  # city rumble
    tr.render('office', room=1.2, damp=3000)


def tank():
    tr = Track(60, 16, seed=12)
    prog = ['D3 F#3 A3 C#4', 'B2 D3 F#3 A3 C#4', 'G2 B2 D3 F#3', 'A2 D3 E3 A3']
    pads(tr, prog * 2, 8, 0.6, 900, 3, 4)
    for i, n in enumerate(['A4', 'F#4', 'E4', 'C#5', 'B4', 'A4', 'D5', 'A4']):
        if i % 2 == 0:
            pass
    for i, n in enumerate(['D2', 'B1', 'G1', 'A1'] * 2):
        tr.put(pad([hz(n)], 8, 300, 2, 3), i * 8, gain=0.5, send=0.2)
    tr.layer(noise_bed(tr, 120, 700, 0.05, 0.6), 0.05)
    tr.render('tank', room=5, damp=2500)


def outer():
    tr = Track(56, 16, seed=13)
    prog = ['D3 A3 D4 F4', 'A#2 F3 A#3 D4', 'F2 C3 F3 A3 C4', 'C3 G3 C4 E4']
    pads(tr, prog * 2, 8, 0.6, 1600, 2.5, 4, 0.8)
    for i, n in enumerate(['D2', 'A#1', 'F1', 'C2'] * 2):
        tr.put(pad([hz(n), hz(n) * 2], 8, 400, 1, 4), i * 8, gain=0.6, send=0.3)
        tr.put(drum(45, 2.5, 1, 1.6, 0.05, tr.rng, 300), i * 8, gain=0.7, send=0.7)
    mel = [(8, 'A4', 3), (11, 'D5', 1), (12, 'C5', 2), (14, 'A#4', 2), (16, 'A4', 6), (24, 'G4', 2), (26, 'A4', 2),
           (28, 'C5', 4), (40, 'D5', 3), (43, 'F5', 1), (44, 'E5', 2), (46, 'D5', 2), (48, 'C5', 4), (52, 'D5', 4),
           (56, 'E5', 6)]
    melody(tr, mel, lambda f, d: brass(f, d, 1800), 0.3, -0.15, 0.8)
    melody(tr, [(b, n[:-1] + str(int(n[-1]) - 1), d) for b, n, d in mel], lambda f, d: brass(f, d, 900), 0.18, 0.2, 0.8)
    arp_line(tr, prog * 2, 8, [0, 1, 2, 3], lambda f: bell(f, 3, 1, 2), 1, 0.05, step=0.5, send=0.9)
    tr.layer(noise_bed(tr, 80, 500, 0.04, 0.6), 0.06)
    tr.render('outer_reef', room=6, damp=3500)


def kelp():
    tr = Track(96, 24, seed=14)
    prog = ['G3 B3 D4', 'C4 E4 G4', 'E3 G3 B3 D4', 'D3 F#3 A3 C4', 'G3 B3 D4', 'C4 E4 G4', 'A3 C4 E4', 'D3 F#3 A3']
    for rep in range(3):
        o = rep * 32
        for i, ch in enumerate(prog):
            fs = chord(ch)
            for s, idx in enumerate([0, 2, 1, 2, 0, 2, 1, 2]):
                tr.put(marimba(fs[idx % len(fs)] * 2), o + i * 4 + s * 0.5, pan=0.4 * np.sin(s), gain=0.18, send=0.3)
            root = fs[0] / 2
            tr.put(pluck(root, 0.6, 5), o + i * 4, gain=0.35, send=0.2)
            tr.put(pluck(root * 1.5, 0.5, 5), o + i * 4 + 2.5, gain=0.25, send=0.2)
            for s in range(8):
                tr.put(shaker(tr.rng), o + i * 4 + s * 0.5 + 0.25 * (s % 2 == 1) * 0.3, pan=0.5, gain=0.05 + 0.04 * (s % 2), send=0.1)
            tr.put(pad(fs, 4 * tr.beat, 1400, 0.3, 0.8, rng=tr.rng), o + i * 4, gain=0.2, send=0.5)
    phrase = [(0, 'D5', 0.5), (0.5, 'G5', 0.5), (1, 'B5', 1), (2.5, 'A5', 0.5), (3, 'G5', 1), (4, 'E5', 0.5),
              (4.5, 'G5', 0.5), (5, 'C6', 1.5), (7, 'B5', 1), (8, 'G5', 0.5), (8.5, 'B5', 0.5), (9, 'D6', 1),
              (10.5, 'C6', 0.5), (11, 'B5', 0.5), (11.5, 'A5', 0.5), (12, 'F#5', 1), (13, 'A5', 1), (14, 'D5', 2)]
    for o in (8, 40, 72, 88):
        melody(tr, [(o + b, n, d) for b, n, d in phrase if o + b < 96], lambda f, d: flute(f / 2, d, tr.rng), 0.22, -0.3, 0.5)
    tr.render('kelp_forest', room=2.5, damp=5000)


def cave():
    tr = Track(100, 24, seed=15)
    prog = ['E3 G3 B3', 'C3 E3 G3', 'G3 B3 D4', 'D3 F#3 A3']
    for rep in range(6):
        for i, ch in enumerate(prog):
            b = rep * 16 + i * 4
            fs = chord(ch)
            for s, idx in enumerate([0, 0, 2, 0, 1, 0, 2, 1]):  # driving pizzicato ostinato
                tr.put(pluck(fs[idx] , 0.5, 9), b + s * 0.5, pan=-0.3, gain=0.22, send=0.3)
            tr.put(drum(80, 0.6, 1.5, 7, 0.2, tr.rng, 1200), b, pan=0.1, gain=0.55, send=0.4)
            tr.put(drum(110, 0.4, 1, 9, 0.2, tr.rng, 1500), b + 1.5, pan=-0.2, gain=0.35, send=0.4)
            tr.put(drum(80, 0.6, 1.5, 7, 0.2, tr.rng, 1200), b + 2.5, pan=0.1, gain=0.4, send=0.4)
            if rep >= 1:
                tr.put(pad(fs, 4 * tr.beat, 1300, 0.6, 1.5, rng=tr.rng), b, gain=0.3, send=0.6)
    theme = [(0, 'B4', 1.5), (1.5, 'E5', 0.5), (2, 'F#5', 1), (3, 'G5', 1), (4, 'E5', 2), (6, 'G5', 1), (7, 'C6', 1),
             (8, 'B5', 2), (10, 'A5', 1), (11, 'G5', 1), (12, 'F#5', 2.5), (14.5, 'D5', 0.5), (15, 'F#5', 1)]
    for o in (32, 48, 64, 80):
        melody(tr, [(o + b, n, d) for b, n, d in theme], lambda f, d: brass(f / 2, d, 2200), 0.28, 0.2, 0.6)
    for o in (64, 80):
        melody(tr, [(o + b, n, d) for b, n, d in theme], lambda f, d: flute(f, d, tr.rng), 0.12, -0.3, 0.6)
    tr.layer(noise_bed(tr, 100, 600, 0.05, 0.5), 0.05)
    tr.render('cave', room=3.5, damp=3500)


def wreck():
    tr = Track(66, 16, seed=16)
    prog = ['A2 E3 C4', 'A2 D#3 F#3 C4', 'F2 C3 A3 E4', 'E2 B2 G#3 D4']
    pads(tr, prog * 2, 8, 0.5, 600, 3, 4, 0.7)
    for i in range(8):
        tr.put(pad([hz('A1'), hz('A1') * 1.002], 8, 220, 2, 3), i * 8, gain=0.6, send=0.2)
    notes = ['E5', 'C5', 'D#5', 'B4', 'A4', 'F5', 'G#4', 'E5', 'C6', 'B5', 'F#5', 'D#5']
    r = tr.rng
    for k in range(18):
        b = k * 3.5 + r.uniform(0, 1.5)
        tr.put(bell(hz(notes[k % len(notes)]), 5, 3.5, 3.01), b, pan=r.uniform(-0.8, 0.8), gain=0.1, send=0.9)
    for b in (6, 30, 47):  # creaking hull
        n = int(1.6 * SR)
        tt = np.arange(n) / SR
        f = 70 + 25 * np.sin(2 * np.pi * 0.6 * tt)
        creak = lp(np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)), 1500) * env(n, 0.3, 0.5)
        creak = bp(creak + 0.3 * r.standard_normal(n), 300, 1800)
        tr.put(creak, b, pan=r.uniform(-0.6, 0.6), gain=0.06, send=0.8)
    for b in (16, 48):
        tr.put(drum(38, 3, 0.5, 1.2, 0.02, r, 200), b, gain=0.6, send=0.6)
    tr.layer(noise_bed(tr, 60, 350, 0.03, 0.7), 0.1)
    tr.render('shipwreck', room=7, damp=2000)


def ice():
    tr = Track(64, 16, seed=17)
    prog = ['F3 A3 C4 E4', 'G3 B3 D4 F#4', 'D3 F3 A3 C4', 'A#2 D3 F3 A3', 'F3 A3 C4 E4', 'G3 B3 D4', 'A3 C4 E4', 'C3 E3 G3 A#3']
    pads(tr, prog, 8, 0.45, 1500, 2, 3, 0.7)
    for i, ch in enumerate(prog):
        tr.put(pad([chord(ch)[0] / 2], 8 * tr.beat, 350, 1.5, 2), i * 8, gain=0.4, send=0.2)
    arp_line(tr, prog, 8, [0, 1, 2, 3, 2, 1, 3, 2], lambda f: bell(f, 2.5, 0.8, 4), 2, 0.09, step=0.5, send=0.6)
    mel = [(4, 'C6', 2), (6, 'A5', 1), (7, 'B5', 1), (8, 'D6', 3), (12, 'B5', 2), (14, 'A5', 2), (16, 'F5', 4),
           (20, 'A5', 1), (21, 'C6', 1), (22, 'D6', 2), (24, 'F6', 3), (28, 'E6', 4), (36, 'C6', 2), (38, 'B5', 2),
           (40, 'G5', 4), (44, 'E5', 2), (46, 'G5', 2), (48, 'A5', 6), (56, 'G5', 2), (58, 'A#5', 2), (60, 'C6', 4)]
    melody(tr, mel, lambda f, d: bell(f, d * tr.beat + 2, 0.4, 1), 0.16, 0.2, 0.7)
    melody(tr, mel, lambda f, d: flute(f / 2, d, tr.rng, 4.5), 0.1, -0.2, 0.6)
    tr.render('ice', room=4, damp=6000)


def sfx():
    rng = np.random.default_rng(99)
    clips = []
    for k in range(4):  # soft bubbles: a few rising sine "bloops"
        out = np.zeros(int(1.8 * SR))
        t0 = 0.0
        for j in range(rng.integers(3, 7)):
            d = rng.uniform(0.04, 0.12)
            n = int(d * SR)
            tt = np.arange(n) / SR
            f = rng.uniform(400, 1100) * (1 + 1.5 * tt / d)
            s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2
            p = int(t0 * SR)
            out[p:p + n] += s * rng.uniform(0.4, 1)
            t0 += rng.uniform(0.05, 0.3)
        clips.append(lp(out, 2200) * 0.5)
    for k, c in enumerate(clips):
        st = np.stack([c * 0.8, c * 0.6]) if k % 2 else np.stack([c * 0.6, c * 0.8])
        wavfile.write(f'{OUT}/bubbles_{k + 1}.wav', SR, (st.T / np.max(np.abs(st)) * 0.5 * 32767).astype(np.int16))
    tr = Track(120, 2, tail=0.01, seed=5)  # discovery chime: rising sparkle + warm resolve
    for i, n in enumerate(['G5', 'B5', 'D6', 'G6']):
        tr.put(bell(hz(n), 2.5, 1.2, 3.5), i * 0.25, pan=-0.4 + 0.27 * i, gain=0.3, send=0.6)
    tr.put(pad(chord('G4 B4 D5'), 1.2, 2500, 0.3, 1.5), 1, gain=0.25, send=0.7)
    tr.put(bell(hz('D7'), 3, 0.3, 2), 1, gain=0.08, send=0.9)
    tr.dry, tr.wet = np.pad(tr.dry, ((0, 0), (0, SR * 3))), np.pad(tr.wet, ((0, 0), (0, SR * 3)))
    tr.bed = np.zeros_like(tr.dry)
    tr.L = tr.dry.shape[1] - tr.T
    tr.render('discovery', room=2.5, damp=6000, level=0.6)


for name in sys.argv[1:] or ['office', 'tank', 'outer', 'kelp', 'cave', 'wreck', 'ice', 'sfx']:
    globals()[name]()
