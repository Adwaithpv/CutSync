"""Salon Radio: an original instrumental in the style of old Hindi film songs.

A whistled tune with accordion, mandolin, sitar, violins, guitar, bass and
tabla. Every sound is computed here, so there is no recording to license.

    python studio/radio.py out.wav
"""
import sys
import wave

import numpy as np
from scipy.signal import butter, lfilter, sosfilt

SR = 44100
BPM = 118
BEAT = 60 / BPM
BARS = 44
N = int(round(BARS * 4 * BEAT * SR))
rng = np.random.default_rng(7)

SA = 67  # G4
STEP = dict(S=0, r=1, R=2, g=3, G=4, m=5, M=6, P=7, d=8, D=9, n=10, N=11)


def pitch(name):
    """`S` is the tonic, `S'` an octave higher, `S,` an octave lower."""
    return SA + STEP[name[0]] + 12 * name.count("'") - 12 * name.count(",")


def hz(midi):
    return 440 * 2 ** ((np.asarray(midi, float) - 69) / 12)


def swing(beat):
    """The second half of a beat comes a little late."""
    whole, part = np.floor(beat), beat % 1
    return whole + np.where(part < 0.5, part * 1.16, 0.58 + (part - 0.5) * 0.84)


def at(beat):
    return float(swing(beat)) * BEAT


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


# ---------- instruments ----------
def glide(notes, slide=0.055):
    """One line of pitch through [(beat, length, name)], sliding like a voice."""
    first, last = notes[0][0], notes[-1][0] + notes[-1][1]
    t0, n = at(first), int((at(last) - at(first)) * SR)
    midi, loud = np.zeros(n), np.zeros(n)
    for beat, length, name in notes:
        a, b = int((at(beat) - t0) * SR), int((at(beat + length) - t0) * SR)
        midi[a:] = pitch(name)
        loud[a:b] = edges(b - a, 0.035, 0.05) * 0.45 + 0.55
    size = int(slide * SR)
    kernel = np.hanning(size) / np.hanning(size).sum()
    midi = np.convolve(np.pad(midi, size, "edge"), kernel, "same")[size:-size]
    # The vibrato opens up on the held notes.
    age = np.zeros(n)
    for beat, length, _ in notes:
        a, b = int((at(beat) - t0) * SR), int((at(beat + length) - t0) * SR)
        age[a:b] = np.arange(b - a) / SR
    depth = np.clip((age - 0.18) / 0.35, 0, 1) * 0.32
    t = np.arange(n) / SR
    return t0, midi + depth * np.sin(2 * np.pi * 5.6 * t), loud * edges(n, 0.04, 0.12)


def whistle(track, notes, gain, pan=0.0):
    t0, midi, loud = glide(notes)
    phase = 2 * np.pi * np.cumsum(hz(midi + 12)) / SR
    air = rng.standard_normal(len(midi))
    breath = band(air, 1200, 5200) * 0.05 + lowpass(air, 60) * np.sin(phase) * 0.9
    body = np.sin(phase) + 0.045 * np.sin(2 * phase) + 0.015 * np.sin(3 * phase)
    track.add(t0, (body + breath) * loud, gain, pan)


def violins(track, notes, gain, pan=0.0, octave=0, soft=3400):
    for k in range(7):
        late = rng.uniform(0, 0.022)
        t0, midi, loud = glide(notes, 0.075)
        t = np.arange(len(midi)) / SR
        off = rng.normal(0, 0.06) + 0.1 * np.sin(2 * np.pi * rng.uniform(4.8, 6.2) * t + rng.uniform(0, 6))
        f = hz(midi + off + 12 * octave)
        phase = np.cumsum(f) / SR + rng.uniform()
        saw = np.zeros(len(midi))
        for h in range(1, 13):
            saw += np.sin(2 * np.pi * h * phase) / h * (h * f < 9000)
        sound = band(saw, 220, soft) * loud * edges(len(saw), 0.07, 0.14)
        track.add(t0 + late, sound, gain / 4, pan + (k - 3) * 0.16)


def accordion(track, notes, gain, pan=0.0):
    for beat, length, names in notes:
        n = int((at(beat + length) - at(beat)) * SR * 0.95)
        t = np.arange(n) / SR
        sound = np.zeros(n)
        for name in names.split("+"):
            f = hz(pitch(name))
            # Two reeds a little apart make the tremble of a musette.
            for cents, level in ((-7, 0.8), (6, 0.8), (-1200, 0.32)):
                ff = f * 2 ** (cents / 1200)
                start = rng.uniform(0, 6)
                for h in range(1, 15):
                    if h * ff > 7500:
                        break
                    reed = (1.0 if h % 2 else 0.72) / h**0.85 * (1 + 0.9 * np.exp(-(((h * ff - 1500) / 700) ** 2)))
                    sound += level * reed * np.sin(2 * np.pi * h * ff * t + start * h)
        swell = 0.85 + 0.15 * np.sin(np.pi * np.linspace(0, 1, n))
        track.add(at(beat), sound * edges(n, 0.02, 0.05) * swell, gain * 0.16, pan)


def string(f, seconds, bright, decay):
    """A plucked string: a burst of noise going round and losing its edge."""
    n = int(seconds * SR)
    period = SR / f - 0.5
    whole = int(period)
    part = period - whole
    burst = np.zeros(n)
    length = whole + 1
    pick = lowpass(rng.uniform(-1, 1, length), bright, 1)
    pick -= np.roll(pick, max(1, int(length * 0.17)))  # plucked near the bridge
    burst[:length] = pick[: min(length, n)]
    loss = 10 ** (-3 / (f * decay))
    a = np.zeros(whole + 3)
    a[0] = 1
    a[whole : whole + 3] -= loss * np.convolve([0.5, 0.5], [1 - part, part])
    sound = lfilter([1.0], a, burst)
    return sound / (np.abs(sound).max() + 1e-9)


def mandolin(track, notes, gain, pan=0.0):
    for beat, length, name in notes:
        f = hz(pitch(name))
        picks = max(1, int(round(length * 6))) if length >= 1 else 1
        for i in range(picks):
            when = at(beat) + i * length * BEAT / picks + rng.normal(0, 0.003)
            level = (1 if i == 0 else 0.62 + 0.25 * i / picks) * rng.uniform(0.9, 1.05)
            for cents in (-4, 5):
                sound = string(f * 2 ** (cents / 1200), 0.5 if picks > 1 else 0.9, 7000, 1.1)
                track.add(when + rng.uniform(0, 0.002), sound * edges(len(sound), 0.0005, 0.08), gain * level / 2, pan)


def sitar(track, notes, gain, pan=0.0):
    """Partials light up from high to low, which is the buzz of its bridge."""
    for beat, length, name in notes:
        bend = None
        if "~" in name:
            name, bend = name.split("~")
        n = int((length * BEAT + 0.55) * SR)
        t = np.arange(n) / SR
        midi = np.full(n, float(pitch(name)))
        if bend:
            midi += (pitch(bend) - pitch(name)) * (1 / (1 + np.exp(-(t - length * BEAT * 0.4) / 0.028)))
        f = hz(midi - 12)
        phase = 2 * np.pi * np.cumsum(f) / SR
        sound = np.zeros(n)
        for h in range(1, 28):
            if h * f.max() > 9500:
                break
            peak = 4 + 15 * np.exp(-t / 0.16)
            shine = 0.35 + 1.5 * np.exp(-(((h - peak) / 3.2) ** 2))
            sound += shine / h**0.55 * np.exp(-t * (1.5 + 0.17 * h)) * np.sin(h * phase + h * 0.6)
        track.add(at(beat), sound * edges(n, 0.002, 0.25), gain * 0.2, pan)
        for free in ("S", "P"):  # the sympathetic strings
            ring = string(hz(pitch(free)), 1.4, 5000, 1.8)
            track.add(at(beat) + 0.01, ring * edges(len(ring), 0.05, 0.6), gain * 0.045, -pan)


def chime(track, beat, name, gain, pan=0.0):
    t = np.arange(int(1.3 * SR)) / SR
    f = hz(pitch(name) + 12)
    sound = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in ((1, 1, 3.5), (2.76, 0.35, 9), (5.4, 0.12, 20)))
    track.add(at(beat), sound * edges(len(t), 0.001, 0.2), gain, pan)


CHORDS = {
    "G": ("S,,", ["S,", "P,", "S", "G", "P"]),
    "Em": ("D,,", ["D,", "G,", "P,", "S", "G"]),
    "Am": ("R,,", ["R,", "D,", "R", "m", "D"]),
    "C": ("m,,", ["m,", "S", "m", "D", "S'"]),
    "D7": ("P,,", ["P,", "R", "m", "N", "R'"]),
}


def guitar(track, beat, chord, gain, short, pan=0.0):
    names = CHORDS[chord][1]
    for i, name in enumerate(names):
        sound = string(hz(pitch(name) - 12 * (pitch(name) > 74)), 0.16 if short else 0.9, 3600, 0.5 if short else 1.6)
        track.add(at(beat) + i * 0.007, sound * edges(len(sound), 0.0005, 0.06), gain * rng.uniform(0.85, 1.0) / 3, pan)


def bass(track, beat, length, midi, gain):
    n = int(length * BEAT * SR * 0.92)
    t = np.arange(n) / SR
    f = hz(midi)
    sound = sum(a * np.sin(2 * np.pi * f * h * t) * np.exp(-t * (1.6 + h * 1.1)) for h, a in ((1, 1), (2, 0.5), (3, 0.22), (4, 0.1)))
    thump = lowpass(rng.standard_normal(n), 900) * np.exp(-t * 90) * 0.6
    track.add(at(beat), (sound + thump) * edges(n, 0.004, 0.05), gain)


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
        f = hz(SA + 0.02)
        rim = stroke in ("dha", "na")
        parts = ((1, 0.25, 9), (2, 1, 8), (3, 0.8, 11), (4, 0.4, 16), (5, 0.25, 22)) if rim else ((1, 1, 6), (2, 0.35, 10), (3, 0.12, 16))
        head = sum(a * np.sin(2 * np.pi * f * h * t) * np.exp(-t * d) for h, a, d in parts)
        head += band(rng.standard_normal(len(t)), 1800, 7000) * np.exp(-t * 160) * (0.8 if rim else 0.3)
        track.add(when, head * edges(len(t), 0.0008, 0.1), gain * (0.3 if rim else 0.27), 0.14)
    if stroke in ("ke", "te"):  # a flat slap
        low, high = (250, 1500) if stroke == "ke" else (900, 4200)
        slap = band(rng.standard_normal(len(t)), low, high) * np.exp(-t * (55 if stroke == "ke" else 85))
        track.add(when, slap * edges(len(t), 0.0008, 0.05), gain * 0.55, 0.05)


def shaker(track, beat, gain):
    t = np.arange(int(0.09 * SR)) / SR
    sound = band(rng.standard_normal(len(t)), 4200, 11000) * np.exp(-t * 48)
    track.add(at(beat), sound * edges(len(t), 0.006, 0.02), gain, 0.35)


# ---------- the song ----------
def line(start, text):
    """`P1 D.5` is Pa for a beat and Dha for half a beat; `-` rests."""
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
        if note[0] - (last[0] + last[1]) > 0.01 or (last[1] >= 2 and len(out[-1]) > 5):
            out.append([note])
        else:
            out[-1].append(note)
    return out


INTRO = "S.5 G.5 P.5 G.5 S'1 P1 D.5 P.5 m.5 P.5 G2 m.5 D.5 S'.5 D.5 S'1 D1 N.5 D.5 P.5 m.5 P1.5 -.5"
TUNE = (
    "P1 D.5 P.5 G1.5 R.5 G.5 m.5 P1 S'2 N.5 D.5 P.5 D.5 G2 R.5 G.5 m.5 G.5 R1 S1 "
    "R1 m.5 R.5 m1 D1 P.5 m.5 G.5 m.5 P2 S'.75 n.25 D1 P.5 m.5 G.5 R.5 S2.5 -1.5"
)
TUNE_AGAIN = (
    "P1 D.5 P.5 G1.5 R.5 G.5 m.5 P1 S'2 N.5 D.5 P.5 D.5 G2 R.5 G.5 m.5 G.5 R1 S1 "
    "R1 m.5 R.5 m1 D1 P.5 D.5 N.5 S'.5 R'2 S'.5 G'.5 R'.5 S'.5 N.5 D.5 P.5 N.5 S'2.5 -1.5"
)
VERSE = (
    "S'1 S'.5 R'.5 S'1 D1 m.5 D.5 S'.5 D.5 S'2 P.5 D.5 N.5 R'.5 S'1.5 N.5 P3 -1 "
    "D1 D.5 N.5 S'1 R'1 G'.5 R'.5 S'.5 D.5 S'2 R'.5 S'.5 N.5 D.5 P.5 D.5 N.5 D.5 P2 m.5 G.5 R1"
)
YODEL = "P.33 S'.33 G'.34 P.33 S'.33 G'.34 R'1 S'1"
SITAR = "S.5 R.5 G.5 m.5 P~D1 P1 n.5 D.5 P.5 m.5 G~m1 G1 m.5 P.5 D.5 n.5 S'~n1 D1 P.5 m.5 G.5 m.5 R1.5 -.5"
ANSWER = "S'.25 N.25 D.25 P.25 D.25 P.25 m.25 G.25 m.5 P.5 S'1"

TUNE_CHORDS = "G G Em Em Am D7 C/D7 G"
SECTIONS = [
    (0, "G G C D7"),
    (4, TUNE_CHORDS),
    (12, TUNE_CHORDS),
    (20, "G G C D7"),
    (24, "G G C G/D7"),
    (28, "C C G G Am C D7 D7"),
    (36, TUNE_CHORDS),
]


def song():
    lead, back, floor = Track(), Track(), Track()

    # Accordion and violins open, and again half way.
    for start in (0, 20):
        accordion(lead, line(start, INTRO), 0.5, -0.2)
        violins(back, line(start + 1, "- 2 S'.5 R'.5 S'1".replace("- 2", "-2")), 0.16, 0.3, 0)
        violins(back, line(start + 3, "-2.5 P.25 D.25 N.25 S'.25 R'.5"), 0.17, 0.3)

    # The tune, whistled.
    for start, text, level in ((4, TUNE, 0.145), (12, TUNE_AGAIN, 0.145), (36, TUNE, 0.145)):
        for phrase in phrases(line(start, text)):
            whistle(lead, phrase, level, 0.04)
    accordion(back, line(7, "-2 G+P1 G+S'1"), 0.16, -0.3)
    accordion(back, line(11, "-2.5 P.5 D.5 N.5"), 0.2, -0.3)
    violins(back, line(12, "G4 G4 G4 G2 S'2 D4 R'2 N2 D2 m2 G3 -1"), 0.1, 0.2)
    mandolin(back, line(15, "-2 P1 D1"), 0.16, 0.35)
    mandolin(back, line(19, "-2.5 S'.5 N.5 D.5"), 0.2, 0.35)

    # A sitar answers, with a short yodel in between.
    sitar(lead, line(24, SITAR), 0.66, 0.12)
    whistle(back, line(27, "-2 " + "P.33 S'.33 G'.34 R'1"), 0.12, -0.1)

    # The verse on mandolin, the violins behind it.
    mandolin(lead, line(28, VERSE), 1.05, 0.1)
    violins(back, line(28, "D4 D4 N4 P4 D4 S'4 N4 P2 m1 R1"), 0.085, 0.2)
    violins(back, line(31, ANSWER), 0.12, 0.3)
    for phrase in phrases(line(32, VERSE.split("P3 -1 ")[1])):
        whistle(back, phrase, 0.08, -0.08)

    # Everybody for the last round.
    accordion(back, line(36, TUNE), 0.13, -0.28)
    violins(back, line(36, "S'4 S'4 G4 G2 S'2 D4 R'2 N2 D2 m2 G2"), 0.1, 0.25)
    for phrase in phrases(line(43, "-1.5 " + YODEL.split(" R'1")[0] + " R'.5")):
        whistle(back, phrase, 0.11, -0.1)
    for beat, name in ((16, "S'"), (17, "G'"), (48, "S'"), (112, "S'"), (113, "D"), (144, "S'"), (145, "G'"), (174, "P'")):
        chime(back, beat, name, 0.05, 0.4)

    # Rhythm: bass on one and three, guitar between, tabla in keherwa.
    for start, text in SECTIONS:
        for i, bar in enumerate(text.split()):
            two = bar.split("/")
            for half in range(2):
                chord = two[half] if len(two) > 1 else two[0]
                beat = (start + i) * 4 + half * 2
                root = pitch(CHORDS[chord][0])
                fifth = root - 5 if root > 45 else root + 7
                low = root if half == 0 or len(two) > 1 else fifth
                bass(floor, beat, 1.7, low, 0.4)
                guitar(floor, beat + 1, chord, 0.3, True, -0.32)
                guitar(floor, beat + 1.5, chord, 0.15, True, -0.32)
    keherwa = ["dha", "ge", "na", "tin", "na", "ke", "dhin", "na"]
    fill = ["dha", "te", "te", "dha", "te", "te", "dha", "na"]
    for bar in range(BARS):
        last = bar in (3, 11, 19, 23, 27, 35, 43)
        for i, stroke in enumerate(fill if last else keherwa):
            tabla(floor, bar * 4 + i * 0.5, stroke, 0.5 if i in (0, 6) else 0.38)
            if last and i > 3:
                tabla(floor, bar * 4 + i * 0.5 + 0.25, "te", 0.26)
        for i in range(8):
            shaker(floor, bar * 4 + i * 0.5, 0.11 if i % 2 else 0.05)
    return lead.data, back.data, floor.data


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


def tone(x, low, high):
    f = np.fft.rfftfreq(N, 1 / SR)
    curve = 1 / np.sqrt(1 + (low / np.maximum(f, 1)) ** 4) / np.sqrt(1 + (f / high) ** 6)
    curve *= 1 + 0.2 * np.exp(-((np.log2(np.maximum(f, 1) / 1300)) ** 2) / 0.6)
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c]) * curve, N) for c in range(2)], 1)


def old_record(x):
    # The turntable is not quite even: whole turns only, to close the loop.
    t = np.arange(N) / N
    slip = 16 * np.sin(2 * np.pi * 47 * t) + 4 * np.sin(2 * np.pi * 310 * t + 1)
    where = np.arange(N) + slip
    x = np.stack([np.interp(where, np.arange(N), x[:, c], period=N) for c in range(2)], 1)
    x = np.tanh(x * 1.25) / 1.25
    x = tone(x, 95, 5000)
    middle = x.mean(1, keepdims=True)
    x = middle + (x - middle) * 0.6
    dust = np.zeros(N)
    dust[rng.integers(0, N, int(N / SR * 5))] = rng.normal(0, 0.02, int(N / SR * 5))
    dust = tone(np.stack([dust, dust], 1), 600, 5000)
    return x + dust


def main(path):
    lead, back, floor = song()
    mix = room(lead, level=0.26) + room(back, level=0.34) + room(floor, level=0.1)
    mix = old_record(mix / np.abs(mix).max() * 1.1)
    mix *= min(0.11 / mix.std(), 0.84 / np.abs(mix).max())
    with wave.open(path, "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes((mix * 32767).astype("<i2").tobytes())
    print(f"{N / SR:.1f} s, rms lead {lead.std():.3f} back {back.std():.3f} floor {floor.std():.3f}")


if __name__ == "__main__":
    main(sys.argv[1])
