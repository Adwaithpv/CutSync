"""Salon Radio: an original song in the manner of 1970s Hindi film music.

Harmonica and a whistle carry the tune over guitars, bass, bongos, congas and
tabla, and violins answer each line. The melody was written for this shop. The
instruments come from the MuseScore General SoundFont (see
public/salon/radio-credits.txt); the whistle and the tabla are computed here.
It all plays through a small old radio.

    python studio/radio.py MuseScore_General.sf3 out.wav
"""
import os
import sys
import wave
from functools import lru_cache
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from font import Font  # noqa: E402

SR = 44100
PULSE = 25920  # samples in a beat, 102 to the minute; a round number keeps the FFT quick
BEAT = PULSE / SR
BARS = 44
LEVEL = 0.062
N = BARS * 4 * PULSE
rng = np.random.default_rng(7)
FONT = Font(sys.argv[1])

@lru_cache(maxsize=600)
def note(program, midi, length, velocity=90, bank=0, release=None):
    """A recorded note at a steady pitch. Repeats are kept, not made again."""
    return FONT.play(program, midi, length, velocity, bank, release)


SA = 57  # A3, a comfortable Sa for a man's voice
STEP = dict(S=0, r=1, R=2, g=3, G=4, m=5, M=6, P=7, d=8, D=9, n=10, N=11)


def pitch(name):
    """`S` is the tonic, `S'` an octave higher, `S,` an octave lower."""
    return SA + STEP[name[0]] + 12 * name.count("'") - 12 * name.count(",")


def hz(midi):
    return 440 * 2 ** ((np.asarray(midi, float) - 69) / 12)


def at(beat):
    """Seconds. The second of each pair of quick notes leans back a little."""
    half = beat * 2
    whole, part = np.floor(half), half % 1
    part = part * 1.12 if part < 0.5 else 0.56 + (part - 0.5) * 0.88
    return float(whole + part) / 2 * BEAT


class Track:
    """A loop: whatever rings on at the end comes back at the start."""

    def __init__(self):
        self.data = np.zeros((N, 2))

    def add(self, start, sound, gain=1.0, pan=0.0):
        i = (int(start * SR) + np.arange(len(sound))) % N
        self.data[i, 0] += sound * gain * np.cos((pan + 1) * np.pi / 4)
        self.data[i, 1] += sound * gain * np.sin((pan + 1) * np.pi / 4)


def edges(n, attack, release):
    env = np.ones(n)
    a, r = min(n, int(attack * SR)), min(n, int(release * SR))
    env[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    env[n - r :] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return env


def band(x, low, high, order=2):
    return sosfilt(butter(order, [low, min(high, SR * 0.45)], "band", fs=SR, output="sos"), x)


def lowpass(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x)


def smooth(x, seconds):
    """A running average without corners, so nothing in a line can click."""
    size = int(seconds * SR)
    kernel = np.hanning(size) / np.hanning(size).sum()
    return fftconvolve(np.pad(x, size, "edge"), kernel, "same")[size:-size]


# ---------- instruments ----------
def glide(notes, slide=0.055, depth=0.3, rate=5.6, dip=0.45):
    """One line of pitch through [(beat, length, name)], sliding like a voice."""
    first, last = notes[0][0], notes[-1][0] + notes[-1][1]
    t0, n = at(first), int((at(last) - at(first)) * SR)
    midi, loud, age = np.zeros(n), np.zeros(n), np.zeros(n)
    for beat, length, name in notes:
        a, b = int((at(beat) - t0) * SR), int((at(beat + length) - t0) * SR)
        midi[a:] = pitch(name)
        loud[a:b] = edges(b - a, 0.035, 0.05) * dip + 1 - dip
        age[a:b] = np.arange(b - a) / SR
    midi = smooth(midi, slide)
    # The vibrato opens up on the held notes.
    t = np.arange(n) / SR
    shake = smooth(np.clip((age - 0.22) / 0.4, 0, 1), 0.06) * depth * np.sin(2 * np.pi * rate * t)
    return t0, midi + shake, loud * edges(n, 0.04, 0.14), age


def whistle(track, notes, gain, pan=0.0):
    t0, midi, loud, _ = glide(notes, 0.07)
    phase = 2 * np.pi * np.cumsum(hz(midi + 12)) / SR
    air = rng.standard_normal(len(midi))
    breath = band(air, 1200, 5200) * 0.05 + lowpass(air, 60) * np.sin(phase) * 0.9
    body = np.sin(phase) + 0.045 * np.sin(2 * phase) + 0.015 * np.sin(3 * phase)
    track.add(t0, (body + breath) * loud, gain, pan)


def legato(track, program, notes, gain, pan=0.0, octave=0, bank=0, attack=0.03, scoop=0.0, slide=0.055, depth=0.12, off=0.0):
    """A recorded instrument that slides from note to note in one breath."""
    t0, midi, loud, age = glide(notes, slide, depth, 5.4, 0.3)
    midi = midi + 12 * octave + off - scoop * smooth(np.exp(-age / 0.045), 0.02)
    for i, (beat, length, _) in enumerate(notes):
        lap = 0.045 if i else 0.0
        a = max(0, int((at(beat) - t0 - lap) * SR))
        b = int((at(beat + length) - t0) * SR)
        seconds = (b - a) / SR
        sound = FONT.play(program, midi[a : b + int(0.12 * SR)], seconds, 92, bank, 0.12, attack + lap / 2)
        level = np.interp(np.arange(len(sound)) + a, np.arange(len(loud)), loud, right=loud[b - 1] if b else 0)
        track.add(t0 + a / SR, sound * np.maximum(level, 0.25), gain, pan)


def harmonica(track, notes, gain, pan=0.0):
    """Bent into each note, as players do."""
    legato(track, 22, notes, gain * 3.6, pan, 1, attack=0.02, scoop=0.45, slide=0.04)


def violins(track, notes, gain, pan=0.0, octave=0):
    for program, side, off in ((48, -0.35, -0.04), (49, 0.35, 0.05)):
        legato(track, program, notes, gain * 1.5, pan + side, octave, attack=0.05, slide=0.08, off=off)


def vibes(track, notes, gain, pan=0.0):
    for beat, length, name in notes:
        track.add(at(beat), FONT.play(11, pitch(name) + 12, length * BEAT + 0.5, 85), gain * 4, pan)


# Open strings, low to high, and the root for the bass.
CHORDS = {
    "Am": ([45, 52, 57, 60, 64], 45),
    "G": ([43, 50, 55, 59, 62], 43),
    "F": ([41, 48, 53, 57, 60], 41),
    "C": ([48, 52, 55, 60, 64], 36),
    "Dm": ([50, 57, 62, 65, 69], 38),
    "E7": ([40, 52, 56, 59, 62], 40),
}


def pluck(track, when, midi, gain, length, pan=0.0):
    sound = note(24, midi + rng.integers(-1, 2) * 0.02, round(length, 3), 88, release=0.18)
    track.add(when, sound, gain * 2.6 * rng.uniform(0.85, 1.1), pan)


def strum(track, beat, chord, gain, up=False, length=0.5, pan=0.0):
    """Down or up across a twelve string guitar."""
    names = CHORDS[chord][0][1:]
    for i, midi in enumerate(names[::-1] if up else names):
        when = at(beat) + i * 0.012 + rng.normal(0, 0.002)
        sound = note(25, midi, length, 88, 8, 0.14)
        track.add(when, sound, gain * rng.uniform(0.8, 1), pan)


def bass(track, beat, length, midi, gain):
    sound = note(33, midi, round(length * BEAT * 0.92, 3), 92, release=0.06)
    track.add(at(beat) + rng.normal(0, 0.002), sound, gain * 0.95)


HANDS = dict(high=60, low=61, slap=62, open=63, deep=64, maraca=70, scrape=73, ring=54)


def hand(track, beat, name, gain, pan):
    """Bongos, congas and the small things that are shaken or scraped."""
    sound = note(0, HANDS[name], 0.35, 96, 128, 0.2)
    track.add(at(beat) + rng.normal(0, 0.003), sound, gain * rng.uniform(0.85, 1.1), pan)


def tabla(track, beat, stroke, gain):
    when = at(beat) + rng.normal(0, 0.003)
    gain *= rng.uniform(0.88, 1.06)
    t = np.arange(int(0.55 * SR)) / SR
    if stroke in ("dha", "ge", "dhin"):  # the bass drum, pressed as it rings
        f = 82 + 34 * np.exp(-(((t - 0.13) / 0.09) ** 2)) + 60 * np.exp(-t / 0.008)
        low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
        low += 0.25 * np.sin(4 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)
        track.add(when, low * edges(len(t), 0.002, 0.1), gain * 0.95, -0.12)
    if stroke in ("dha", "na", "dhin", "tin"):  # the tuned head, with its whole partials
        f = hz(SA + 7.02)
        rim = stroke in ("dha", "na")
        parts = ((1, 0.25, 9), (2, 1, 8), (3, 0.8, 11), (4, 0.4, 16), (5, 0.25, 22)) if rim else ((1, 1, 6), (2, 0.35, 10), (3, 0.12, 16))
        head = sum(a * np.sin(2 * np.pi * f * h * t) * np.exp(-t * d) for h, a, d in parts)
        head += band(rng.standard_normal(len(t)), 1800, 7000) * np.exp(-t * 160) * (0.8 if rim else 0.3)
        track.add(when, head * edges(len(t), 0.0008, 0.1), gain * (0.3 if rim else 0.27), 0.14)
    if stroke in ("ke", "te"):  # a flat slap
        low, high = (250, 1500) if stroke == "ke" else (900, 4200)
        slap = band(rng.standard_normal(len(t)), low, high) * np.exp(-t * (55 if stroke == "ke" else 85))
        track.add(when, slap * edges(len(t), 0.0008, 0.05), gain * 0.55, 0.05)


# ---------- the song ----------
def line(start, text):
    """`P1 d.5` is Pa for a beat and dha for half a beat; `-` rests."""
    out, beat = [], start * 4.0
    for word in text.split():
        cut = next(i for i, c in enumerate(word) if c.isdigit() or c == ".")
        length = float(word[cut:])
        if word[:cut] != "-":
            out.append((beat, length, word[:cut]))
        beat += length
    return out


def phrases(notes):
    """Breaks a line where it rests, so each phrase is one breath."""
    out = [[notes[0]]]
    for note in notes[1:]:
        last = out[-1][-1]
        if note[0] - (last[0] + last[1]) > 0.01:
            out.append([note])
        else:
            out[-1].append(note)
    return out


# Eight bars. Each line falls from the fifth and waits for an answer.
TUNE = (
    "P1.5 m.25 g.25 m1 g1 S.5 R.5 g1 R1.5 -.5 "
    "S.5 g.5 P.5 d1.5 P1 P.5 m.5 g2.5 -.5 "
    "m1.5 g.25 m.25 P1 d1 P.5 g.5 S1.5 -.5 S.5 g.5 "
    "R1 g.5 R.5 N,1 R1 S2.5 -1.5"
)
TUNE_AGAIN = (
    "P1.5 m.25 g.25 m1 g1 S.5 R.5 g1 R1.5 -.5 "
    "S.5 g.5 P.5 d1 n.25 d.25 P1 P.5 m.5 g2.5 -.5 "
    "m1.5 g.25 m.25 P1 d1 S'.5 n.5 P1.5 -.5 S.5 g.5 "
    "R1 g.5 R.5 m.25 g.25 R.5 N,.5 R.5 S2.5 -1.5"
)
VERSE = (
    "P1 P.5 d.5 n1 S'1 n1.5 d.25 P.25 m1.5 -.5 "
    "d1 d.5 n.5 S'1 d1 P2.5 -1.5 "
    "m.5 P.5 d1 d.5 P.5 m1 g.5 m.5 P1 P.5 m.5 g1 "
    "S.5 g.5 d1.5 P.5 m1 P1.5 m.25 g.25 R1.5 -.5"
)
OPENING = "-2 g'.5 R'.5 S'1 d1.5 n.5 S'1.5 -.5 -2 R'.5 S'.5 n1 N1 S'.5 N.5 P1.5 -.5"
STRINGS = (
    "P.25 d.25 P.25 m.25 g1 P.25 d.25 n.25 d.25 P1 m.25 P.25 d.25 P.25 m1 d.25 n.25 S'.25 n.25 d1 "
    "n.5 S'.5 R'1 R'.25 S'.25 n.25 S'.25 n1 P.5 n.5 g'1.5 R'.25 S'.25 n.5 -.5"
)
MOUTH_ORGAN = (
    "d1.5 n.25 S'.25 S'1 d1 P1 n.5 S'.5 P1.5 -.5 "
    "m.5 P.5 d.5 S'.5 d1 m1 N.5 S'.5 R'.5 S'.5 N1.5 -.5"
)
ANSWERS = [
    (1, "-2.5 m'.25 R'.25 n.5 R'.5"),
    (3, "-2.5 P.25 n.25 g'.5 R'.5"),
    (5, "-2 g'.25 R'.25 S'.5 P1"),
    (7, "-1.5 S'.25 R'.25 g'.25 R'.25 S'.5 P.5 S'.5"),
]
PAD = "S'4 S'2 n2 d4 P4 d4 P4 N4 S'2.5 -1.5"

TUNE_CHORDS = "Am Am/G F C Dm Am E7 Am"
SECTIONS = [
    (0, "Am F Dm E7"),
    (4, TUNE_CHORDS),
    (12, TUNE_CHORDS),
    (20, "Am Dm G C F C Dm E7"),
    (28, "C G F C Dm Am F E7"),
    (36, TUNE_CHORDS),
]


def lead():
    t = Track()
    for phrase in phrases(line(0, OPENING)):
        whistle(t, phrase, 0.13, 0.08)
    for start, text in ((4, TUNE), (12, TUNE_AGAIN), (36, TUNE_AGAIN)):
        for phrase in phrases(line(start, text)):
            if start == 12:
                whistle(t, phrase, 0.105)
            else:
                harmonica(t, phrase, 0.17, 0.05)
    for phrase in phrases(line(24, MOUTH_ORGAN)):
        harmonica(t, phrase, 0.17, 0.1)
    for phrase in phrases(line(28, VERSE)):
        harmonica(t, phrase, 0.17, 0.1)
    # A cheerful little leap upwards at the end.
    for phrase in phrases(line(43, "-1.5 S.25 P.25 S'.25 P.25 g'.5 S'.5 -.5")):
        whistle(t, phrase, 0.09)
    return t.data


def back():
    t = Track()
    for start, player, level in ((4, vibes, 0.09), (12, violins, 0.2), (36, violins, 0.2)):
        for bar, text in ANSWERS:
            if start == 36 and bar == 7:
                continue
            player(t, line(start + bar, text), level, 0.3)
    for phrase in phrases(line(20, STRINGS)):
        violins(t, phrase, 0.17, 0.1, 0)
        violins(t, phrase, 0.07, -0.2, 1)
    violins(t, line(12, PAD), 0.085, -0.2)
    violins(t, line(24, "S'4 n4 d4 N4"), 0.08, -0.2)
    violins(t, line(28, "n4 R'4 S'4 n4 d4 S'4 d4 N3.5 -.5"), 0.1, -0.2)
    violins(t, line(36, PAD), 0.095, -0.2)
    for start in (4, 36):  # the guitar walks along under the voice
        for beat, length, name in line(start, TUNE if start == 4 else TUNE_AGAIN):
            pluck(t, at(beat), pitch(name), 0.1, length * BEAT + 0.2, -0.25)
    for bar in (27, 35):
        vibes(t, line(bar, "-3 P.25 N.25 R'.25 P'.25"), 0.05, 0.4)
    return t.data


def floor():
    t = Track()
    bars = []
    for _, text in SECTIONS:
        bars += [bar.split("/") for bar in text.split()]
    for bar, chords in enumerate(bars):
        first, second = chords[0], chords[-1]
        beat = bar * 4
        here, there = CHORDS[first][1], CHORDS[second][1]
        after = CHORDS[bars[(bar + 1) % BARS][0]][1]
        quiet = bar < 2
        if not quiet:
            fifth = here + 7 if here < 43 else here - 5
            step = after - 2 if after >= there else after + 2
            for when, length, midi in ((0, 1.4, here), (1.5, 0.5, fifth), (2, 1.0, there), (3, 0.5, there), (3.5, 0.5, step)):
                bass(t, beat + when, length, midi, 0.36 if when in (0, 2) else 0.27)
        else:
            bass(t, beat, 3.8, here, 0.3)
        # Fingers on the strings, and a soft strum on two and four.
        for i, k in enumerate((0, 2, 3, 4, 3, 2, 3, 2)):
            chord = CHORDS[first if i < 4 else second][0]
            pluck(t, at(beat + i / 2) + rng.normal(0, 0.003), chord[k], 0.15 if i % 4 == 0 else 0.11, 0.8, -0.35)
        if not quiet:
            strum(t, beat + 1, first, 0.17, False, 0.4, 0.3)
            strum(t, beat + 1.75, first, 0.08, True, 0.25, 0.3)
            strum(t, beat + 3, second, 0.18, False, 0.4, 0.3)
            strum(t, beat + 3.5, second, 0.09, True, 0.25, 0.3)
        for i in range(16):
            hand(t, beat + i / 4, "maraca", (0.04, 0.03, 0.085, 0.03)[i % 4], 0.4)
        if quiet:
            continue
        # Bongos all the way, congas under the tune, tabla in between.
        for i, (high, level) in enumerate(((1, 1), (1, 0.35), (1, 0.6), (1, 0.4), (1, 0.85), (1, 0.35), (0, 1), (1, 0.4))):
            hand(t, beat + i / 2, "high" if high else "low", 0.3 * level, 0.35)
        if bar % 4 == 3:
            for i in range(4):
                hand(t, beat + 3 + i / 4, "high" if i < 2 else "low", 0.2 + 0.03 * i, 0.35)
            hand(t, beat + 2.5, "scrape", 0.16, -0.45)
        if 20 <= bar < 36:
            for i, stroke in enumerate(("dha", "ge", "na", "tin", "na", "ke", "dhin", "na")):
                tabla(t, beat + i / 2, stroke, 0.33 if i in (0, 6) else 0.24)
        else:
            for when, low in ((0, 1), (1, 0), (1.5, 1), (2.5, 1), (3, 0), (3.5, 0)):
                hand(t, beat + when, "deep" if low else "open", 0.36 if low else 0.22, -0.15)
    return t.data


def play(part):
    global rng
    rng = np.random.default_rng(len(part))
    return PARTS[part]()


PARTS = dict(lead=lead, back=back, floor=floor)


def song():
    with ProcessPoolExecutor(3) as pool:
        return list(pool.map(play, PARTS))


# ---------- the radio ----------
def room(x, seconds=1.1, level=0.2):
    """A small studio. The sum is circular, so the loop has no seam."""
    t = np.arange(int(seconds * SR)) / SR
    out = np.empty_like(x)
    for c in range(2):
        tail = rng.standard_normal(len(t)) * 10 ** (-3 * t / seconds)
        tail = band(tail, 250, 4500)
        tail[: int(0.012 * SR)] = 0
        tail /= np.sqrt((tail**2).sum())
        out[:, c] = np.fft.irfft(np.fft.rfft(x[:, c]) * np.fft.rfft(tail, N), N)
    return x + out * level


def shape(x, curve):
    """Filters the whole loop at once, so it still has no seam."""
    return np.fft.irfft(np.fft.rfft(x) * curve(np.maximum(np.fft.rfftfreq(N, 1 / SR), 1)), N)


def station(f):
    """What medium wave lets through."""
    return 1 / np.sqrt(1 + (170 / f) ** 4) / np.sqrt(1 + (f / 4200) ** 10)


def speaker(f):
    """A palm-sized paper cone in a wooden box: no deep bass, and a few humps."""
    humps = 0
    for middle, wide, db in ((480, 0.35, 4), (1500, 0.3, 3.5), (2700, 0.22, 5)):
        humps = humps + db * np.exp(-((np.log2(f / middle) / wide) ** 2))
    return 10 ** (humps / 20) / np.sqrt(1 + (240 / f) ** 6) / np.sqrt(1 + (f / 4000) ** 8)


def old_radio(x, drive=0.5, bias=0.35):
    """One worn record, one weak station and one small, overworked amplifier."""
    t = np.arange(N) / N  # everything that sways does so in whole turns
    x = x.mean(1)
    slip = 16 * np.sin(2 * np.pi * 47 * t) + 4 * np.sin(2 * np.pi * 310 * t + 1)
    x = np.interp(np.arange(N) + slip, np.arange(N), x, period=N)
    x = shape(x, station)
    x *= drive / x.std()
    # The valve bends one side of the wave more than the other.
    x = np.tanh(x * (1 + 0.12 * np.sin(2 * np.pi * 9 * t)) + bias)
    x -= x.mean()
    level = x.std()
    hiss = shape(rng.standard_normal(N), lambda f: 1 / np.sqrt(1 + (900 / f) ** 2))
    hiss *= 0.02 * level / hiss.std() * (1 + 0.5 * np.sin(2 * np.pi * 13 * t + 2))
    crackle = np.zeros(N)
    pops = int(N / SR * 6)
    crackle[rng.integers(0, N, pops)] = rng.normal(0, 7, pops) * level * rng.random(pops) ** 3
    return shape(x + hiss + crackle, speaker)


def main(path):
    front, behind, below = song()
    mix = room(front, level=0.24) + room(behind, level=0.36) + room(below, level=0.1)
    mix = old_radio(mix)
    # Quiet in the file too: iPhones ignore the volume a page asks for.
    mix *= LEVEL / mix.std()
    with wave.open(path, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes((np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    main(sys.argv[2])
