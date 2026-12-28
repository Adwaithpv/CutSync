"""Plays the recorded instruments of a SoundFont (.sf2 or .sf3)."""
import io
import struct

import numpy as np
import soundfile
from scipy.signal import butter, sosfilt

SR = 44100
RANGES = (43, 44)
SIGNED = lambda v: v - 65536 if v > 32767 else v  # noqa: E731


def seconds(v, default):
    return default if v is None else 2 ** (SIGNED(v) / 1200)


class Font:
    def __init__(self, path):
        with open(path, "rb") as f:
            self.raw = f.read()
        self.chunks = {}
        at = 12
        while at < len(self.raw):
            size = struct.unpack_from("<I", self.raw, at + 4)[0]
            inner, end = at + 12, at + 8 + size
            while inner < end:
                name = self.raw[inner : inner + 4].decode("latin1")
                part = struct.unpack_from("<I", self.raw, inner + 4)[0]
                self.chunks[name] = (inner + 8, part)
                inner += 8 + part + part % 2
            at = end + size % 2
        self.kept = {}
        self.presets = {}
        heads = self.rows("phdr", "<20sHHHIII")
        for i, head in enumerate(heads[:-1]):
            self.presets[(head[2], head[1])] = (self.text(head[0]), head[3], heads[i + 1][3])
        self.bags = {k: self.rows(k, "<HH") for k in ("pbag", "ibag")}
        self.gens = {k: self.rows(k, "<HH") for k in ("pgen", "igen")}
        self.inst = self.rows("inst", "<20sH")
        self.heads = self.rows("shdr", "<20sIIIIIBbHH")

    @staticmethod
    def text(b):
        return b.split(b"\0")[0].decode("latin1")

    def rows(self, name, shape):
        start, size = self.chunks[name]
        return list(struct.iter_unpack(shape, self.raw[start : start + size]))

    def zones(self, kind, first, last, final):
        """The settings of each zone, with those shared by all filled in."""
        shared = {}
        for bag in range(first, last):
            a, b = self.bags[kind + "bag"][bag][0], self.bags[kind + "bag"][bag + 1][0]
            zone = dict(shared)
            zone.update(self.gens[kind + "gen"][a:b])
            if final in dict(self.gens[kind + "gen"][a:b]):
                yield zone
            elif bag == first:
                shared = zone

    def layers(self, bank, program, key, velocity):
        _, first, last = self.presets[(bank, program)]
        hit = lambda z: all(  # noqa: E731
            (z.get(r, 0x7F00) & 255) <= v <= (z.get(r, 0x7F00) >> 8) for r, v in zip(RANGES, (key, velocity))
        )
        for outer in self.zones("p", first, last, 41):
            if not hit(outer):
                continue
            which = outer[41]
            for zone in self.zones("i", self.inst[which][1], self.inst[which + 1][1], 53):
                if hit(zone):
                    yield outer, zone

    def sample(self, number):
        if number not in self.kept:
            name, start, end, loop, tail, rate, root, cents, _, kind = self.heads[number]
            base = self.chunks["smpl"][0]
            if kind & 0x10:
                x, _ = soundfile.read(io.BytesIO(self.raw[base + start : base + end]), dtype="float32")
            else:
                x = np.frombuffer(self.raw[base + start * 2 : base + end * 2], "<i2") / 32768
                loop, tail = loop - start, tail - start
            self.kept[number] = (np.append(x, [0, 0, 0]), loop, tail, rate, root, cents)
        return self.kept[number]

    def play(self, program, midi, length, velocity=90, bank=0, release=None, attack=None):
        """One note. `midi` is a key, or its pitch at every moment."""
        curve = np.atleast_1d(np.asarray(midi, float))
        key = int(round(float(np.median(curve))))
        out = None
        for outer, zone in self.layers(bank, program, key, velocity):
            x, loop, tail, rate, root, cents = self.sample(zone[53])
            both = lambda g: SIGNED(zone.get(g, 0)) + SIGNED(outer.get(g, 0))  # noqa: E731
            fade = release if release is not None else min(seconds(zone.get(38), 0.05), 1.5)
            n = int((length + fade) * SR)
            root = zone.get(58, root) if zone.get(58, 65535) < 128 else root
            tune = both(51) + (both(52) + cents) / 100
            pitch = curve if len(curve) == 1 else np.interp(np.arange(n), np.arange(len(curve)), curve)
            pitch = (pitch - root) * zone.get(56, 100) / 100 + tune
            place = np.cumsum(np.broadcast_to(rate / SR * 2 ** (pitch / 12), n)) - rate / SR
            loops = zone.get(54, 0) & 1 and tail > loop + 8
            loop += SIGNED(zone.get(2, 0))
            tail += SIGNED(zone.get(3, 0))
            if loops:
                place = np.where(place < tail, place, loop + (place - loop) % (tail - loop))
            else:
                place = np.minimum(place, len(x) - 3)
            i = place.astype(int)
            part = place - i
            sound = x[i] * (1 - part) + x[i + 1] * part
            cutoff = 8.176 * 2 ** ((zone.get(8, 13500) + SIGNED(outer.get(8, 0))) / 1200)
            if cutoff < 15000:
                sound = sosfilt(butter(1, cutoff, fs=SR, output="sos"), sound)
            t = np.arange(n) / SR
            rise = attack if attack is not None else seconds(zone.get(34), 0.001)
            hold, decay = seconds(zone.get(35), 0.001), seconds(zone.get(36), 0.001)
            floor = min(zone.get(37, 0) / 10, 100)
            env = np.clip(t / max(rise, 0.001), 0, 1)
            env *= 10 ** (-np.minimum(np.clip(t - rise - hold, 0, None) / max(decay, 0.001) * 100, floor) / 20)
            env *= np.where(t < length, 1, np.exp(-(t - length) / max(fade / 5, 0.004)))
            env[-200:] *= np.linspace(1, 0, 200)
            quiet = 0.4 * both(48) / 10
            sound = sound * env * 10 ** (-quiet / 20)
            out = sound if out is None else _sum(out, sound)
        return np.zeros(1) if out is None else out


def _sum(a, b):
    if len(a) < len(b):
        a, b = b, a
    a = a.copy()
    a[: len(b)] += b
    return a
