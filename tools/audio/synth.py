"""Offline numpy synth for Cozy Diver area loops. Renders seamless WAV loops."""
import numpy as np, sys, os
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 32000
OUT = os.path.dirname(os.path.abspath(__file__)) + '/out'
os.makedirs(OUT, exist_ok=True)
NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}


def hz(n):
    name, octv = n[:-1], int(n[-1])
    return 440 * 2 ** ((NOTE[name] + 12 * (octv + 1) - 69) / 12)


def lp(x, f, order=2):
    return sosfilt(butter(order, min(f, SR / 2.2), 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def env(n, a, r, sustain=True):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4))
    if sustain:
        rel = int(r * SR)
        if rel and rel < n:
            e[-rel:] *= np.linspace(1, 0, rel) ** 2
    else:
        e *= np.exp(-t / r)
    return e


class Track:
    def __init__(self, bpm, bars, beats=4, tail=6.0, seed=1):
        self.bpm, self.beat = bpm, 60 / bpm
        self.L = int(round(bars * beats * self.beat * SR))
        self.T = int(tail * SR)
        self.dry = np.zeros((2, self.L + self.T))
        self.wet = np.zeros((2, self.L + self.T))
        self.bed = np.zeros((2, self.L + self.T))
        self.rng = np.random.default_rng(seed)

    def at(self, beat):
        return int(beat * self.beat * SR)

    def put(self, sig, beat, pan=0.0, gain=1.0, send=0.4, start=None):
        s = self.at(beat) if start is None else start
        sig = sig * gain
        n = min(len(sig), self.dry.shape[1] - s)
        if n <= 0:
            return
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        for ch, g in ((0, l), (1, r)):
            self.dry[ch, s:s + n] += sig[:n] * g * (1 - send * 0.5)
            self.wet[ch, s:s + n] += sig[:n] * g * send

    def layer(self, stereo, gain=1.0):
        n = min(stereo.shape[1], self.bed.shape[1])
        self.bed[:, :n] += stereo[:, :n] * gain

    def render(self, name, room=3.0, damp=4000, level=0.8):
        n = int(room * SR)
        t = np.arange(n) / SR
        irs = [lp(self.rng.standard_normal(n), damp) * np.exp(-t * 6.9 / room) for _ in range(2)]
        mix = self.dry.copy()
        for ch in range(2):
            w = fftconvolve(self.wet[ch], irs[ch])[:mix.shape[1]]
            mix[ch] += w / np.sqrt(np.sum(irs[ch] ** 2)) * 0.35
        L, T = self.L, self.T
        mix[:, :T] += mix[:, L:L + T]  # event tails wrap: seamless
        bed = self.bed
        fade = np.sin(np.linspace(0, np.pi / 2, T))
        bed[:, :T] = bed[:, :T] * fade + bed[:, L:L + T] * np.cos(np.linspace(0, np.pi / 2, T))
        out = mix[:, :L] + bed[:, :L]
        out = np.tanh(out / np.max(np.abs(out)) * 1.2) / np.tanh(1.2) * level
        wavfile.write(f'{OUT}/{name}.wav', SR, (out.T * 32767).astype(np.int16))
        print(name, f'{L / SR:.1f}s')


# ---------- instruments ----------
def pad(freqs, dur, bright=1200, a=1.5, r=2.0, voices=3, rng=None):
    n = int((dur + r) * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for f in freqs:
        for v in range(voices):
            d = 1 + (v - (voices - 1) / 2) * 0.004
            ph = rng.random() if rng is not None else 0
            x += 2 * ((t * f * d + ph) % 1) - 1
    x = lp(x, bright) / (len(freqs) * voices)
    e = np.minimum(1, t / a) * np.clip((dur + r - t) / r, 0, 1) ** 1.5
    return x * e


def bell(f, dur=3.0, idx=2.0, ratio=3.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    m = idx * np.exp(-t * 3) * np.sin(2 * np.pi * f * ratio * t)
    return np.sin(2 * np.pi * f * t + m) * env(n, 0.003, dur / 4, False)


def pluck(f, dur=1.2, bright=6.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * k * t) / k ** 1.3 * np.exp(-t * bright * k ** 0.7) for k in range(1, 7))
    return x * np.minimum(1, t / 0.002)


def marimba(f, dur=0.9):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 5) + 0.3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 18)
    return x * np.minimum(1, t / 0.002)


def flute(f, dur, rng, vib=5.0):
    n = int((dur + 0.15) * SR)
    t = np.arange(n) / SR
    fm = f * (1 + 0.006 * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.4))
    ph = np.cumsum(fm) / SR
    x = np.sin(2 * np.pi * ph) + 0.25 * np.sin(4 * np.pi * ph) + 0.08 * np.sin(6 * np.pi * ph)
    x += lp(rng.standard_normal(n), 3000) * 0.05
    return x * env(n, 0.06, 0.15)


def brass(f, dur, bright=1500):
    n = int((dur + 0.3) * SR)
    t = np.arange(n) / SR
    x = sum(2 * ((t * f * d) % 1) - 1 for d in (1, 1.003, 0.997)) / 3
    sweep = lp(x, bright) * 0.6 + lp(x, bright * 0.5) * 0.4
    return sweep * env(n, 0.25, 0.3)


def drum(f0, dur=0.6, drop=3.0, decay=6.0, noise=0.1, rng=None, muffle=900):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 * (1 + drop * np.exp(-t * 30))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * decay)
    if rng is not None:
        x += lp(rng.standard_normal(n), 3000) * np.exp(-t * 40) * noise
    return lp(x, muffle)


def shaker(rng, dur=0.08):
    n = int(dur * SR)
    return hp(rng.standard_normal(n), 6000) * np.exp(-np.arange(n) / SR * 60)


def noise_bed(tr, lo, hi, mod_hz=0.0, depth=0.0, order=2):
    n = tr.bed.shape[1]
    out = np.zeros((2, n))
    t = np.arange(n) / SR
    for ch in range(2):
        x = bp(tr.rng.standard_normal(n), lo, hi, order)
        if depth:
            x *= 1 - depth + depth * (0.5 + 0.5 * np.sin(2 * np.pi * mod_hz * t + ch * 1.3 + tr.rng.random() * 6))
        out[ch] = x
    return out / np.max(np.abs(out))


def chord(names):
    return [hz(n) for n in names.split()]
