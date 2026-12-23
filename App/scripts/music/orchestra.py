"""The players: each reads the recordings of one instrument of GarageBand and knows how that instrument is held."""
import struct
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100
LIBRARY = Path("/Library/Application Support/Logic/Sampler Instruments")
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
RANDOM = np.random.default_rng(1768)


def midi(name):
    """D4, F#5, Bb2..."""
    return 12 * (int(name[-1]) + 1) + STEPS[name[0]] + name.count("#") - name.count("b")


def filtered(signal, cutoff, kind="low", order=1):
    return sosfilt(butter(order, cutoff, kind, fs=RATE, output="sos"), signal, axis=0)


# ---------------------------------------------------------------- the recordings

@lru_cache(maxsize=None)
def recording(path):
    """Any of the formats GarageBand uses, as mono floats."""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def detuning(sound, key):
    """How far the player was from the note, in semitones: together, instruments forgive less than alone."""
    held = sound[9000:9000 + RATE]
    expected = 440 * 2 ** ((key - 69) / 12)
    spectrum = np.abs(np.fft.rfft(held * np.hanning(len(held)), 1 << 19))
    pitches = np.fft.rfftfreq(1 << 19, 1 / RATE)
    near = (pitches > expected * .965) & (pitches < expected * 1.035)
    return 12 * np.log2(pitches[near][spectrum[near].argmax()] / expected)


class Instrument:
    """The zones of an EXS file: which part of which recording answers a key."""

    def __init__(self, name):
        data = (LIBRARY / name).read_bytes()
        self.zones, self.groups, self.files = [], [], []
        position = 0
        while position + 84 <= len(data):
            size = struct.unpack("<I", data[position + 4:position + 8])[0] & 0x7FFF
            kind = data[position + 3] & 0x0F
            title = data[position + 20:position + 84].split(b"\0")[0].decode("latin1")
            body = data[position + 84:position + 84 + size]
            if kind == 1:
                first, last = struct.unpack("<2i", body[12:20])
                group, file = struct.unpack("<2i", body[88:96])
                self.zones.append({"root": body[1], "keys": (body[6], body[7]), "softest": body[9], "loudest": body[10], "first": first, "last": last,
                                   "gain": 10 ** (struct.unpack("b", body[4:5])[0] / 20), "group": group, "file": file})
            elif kind == 2:
                self.groups.append(title.strip())
            elif kind == 3:
                folder = body[80:336].split(b"\0")[0].decode()
                self.files.append(f"{folder}/{body[336:592].split(bytes(1))[0].decode() or title}")
            position += 84 + size

    def cut(self, zone):
        return recording(self.files[zone["file"]])[zone["first"]:zone["last"]] * zone["gain"]

    def strokes(self, group, root=None):
        """Every recording of the same blow, for a drum that never sounds twice the same."""
        zones = [zone for zone in self.zones if self.groups[zone["group"]] == group and root in (None, zone["root"])]
        full = [zone for zone in zones if zone["softest"] <= 96 <= zone["loudest"]]
        return [self.cut(zone) for zone in full or zones]

    @lru_cache(maxsize=None)
    def tone(self, key, group):
        zones = [zone for zone in self.zones if self.groups[zone["group"]] == group]
        zone = min(zones, key=lambda zone: (abs(zone["root"] - key), not zone["keys"][0] <= key <= zone["keys"][1], zone["loudest"]))
        sound = self.cut(zone)
        ratio = 2 ** ((key - zone["root"] - detuning(sound, zone["root"])) / 12)
        return np.interp(np.arange(0, len(sound) - 1, ratio), np.arange(len(sound)), sound)


# ---------------------------------------------------------------- the players

class Drift:
    """A hand is never late at random: it wanders around the pulse and comes back to it."""

    def __init__(self, spread):
        self.spread, self.offset = spread, 0

    def next(self):
        self.offset = .72 * self.offset + RANDOM.normal(0, self.spread)
        return self.offset


class Track:
    def __init__(self, seconds):
        self.audio = np.zeros(int(seconds * RATE))

    def lay(self, tone, moment):
        start = max(int(moment * RATE), 0)
        tone = tone[:len(self.audio) - start]
        self.audio[start:start + len(tone)] += tone


class Guitarist:
    """Six strings, each of which only holds one note: a new one silences the last, as does a finger leaving."""

    STRINGS = ("6 E_Main", "5 A_Main", "4 D_Main", "3 G_Main", "2 B_Main", "1 E_Main")

    def __init__(self, seconds):
        self.guitar = Instrument("08 Guitars/Acoustic Guitar.exs")
        self.track = Track(seconds)
        self.plucks = [[] for _ in self.STRINGS]
        self.drift = Drift(.004)

    def pluck(self, string, note, moment, loudness):
        self.plucks[string].append((moment + self.drift.next(), note, loudness * RANDOM.uniform(.92, 1.06)))

    def damp(self, string, moment):
        self.plucks[string].append((moment, None, 0))

    def play(self):
        for name, plucks in zip(self.STRINGS, self.plucks):
            plucks.sort(key=lambda pluck: pluck[0])
            for index, (moment, note, loudness) in enumerate(plucks):
                if note is None:
                    continue
                tone = self.guitar.tone(midi(note), name).copy()
                # The softer the finger, the rounder the sound.
                tone = filtered(tone, 1500 + 5200 * min(loudness, 1) ** 1.5) * loudness
                if index + 1 < len(plucks):
                    end = int((plucks[index + 1][0] - moment) * RATE)
                    if end < len(tone):
                        release = min(int(.045 * RATE), end)
                        tone = tone[:end]
                        tone[end - release:] *= np.linspace(1, 0, release) ** 1.5
                tone[-2000:] *= np.linspace(1, 0, len(tone[-2000:]))
                self.track.lay(tone, moment)
        return self.track.audio


class Winds:
    """One breath per phrase: the first note is tongued, the next ones are slurred out of the one before."""

    SLUR = .055

    def __init__(self, instrument, group, seconds, lateness, attack=.02, release=.13):
        self.instrument, self.group, self.lateness = Instrument(instrument), group, lateness
        self.attack, self.release = attack, release
        self.track, self.notes, self.drift = Track(seconds), [], Drift(.006)

    def sing(self, note, moment, seconds, loudness, tongued):
        self.notes.append([note, moment + self.lateness + self.drift.next(), seconds, loudness, tongued])

    def play(self):
        for index, (note, moment, seconds, loudness, tongued) in enumerate(self.notes):
            before = self.notes[index - 1] if index else None
            after = self.notes[index + 1] if index + 1 < len(self.notes) else None
            slurred = before is not None and not tongued and moment - (before[1] + before[2]) < .08
            leads = after is not None and not after[4] and after[1] - (moment + seconds) < .08
            # A slurred note comes in already sounding: its attack is skipped.
            skipped = int((.17 if slurred else .012) * RATE)
            length = int((after[1] - moment if leads else seconds) * RATE)
            tail = int((self.SLUR if leads else self.release) * RATE)
            tone = self.instrument.tone(midi(note), self.group)[skipped:skipped + length + tail].copy()
            tone *= .1 / (np.sqrt(np.mean(tone[len(tone) // 4:len(tone) // 2 + 1] ** 2)) + 1e-4)
            rise = int((self.SLUR if slurred else self.attack) * RATE)
            tone[:rise] *= np.sin(np.linspace(0, np.pi / 2, rise))
            tail = min(tail, len(tone))
            tone[len(tone) - tail:] *= np.cos(np.linspace(0, np.pi / 2, tail))
            time = np.linspace(0, 1, len(tone))
            # A held note grows then yields; a short one only passes.
            tone *= loudness * (1 + (.22 if seconds > .8 else .06) * (np.sin(np.pi * time ** .8) - .5))
            self.track.lay(filtered(tone, 2200 + 5200 * min(loudness, 1.1)), moment)
        return self.track.audio


class Bassist:
    def __init__(self, seconds):
        self.bass, self.track, self.drift = Instrument("02 Bass/01 Acoustic Bass/Upright Jazz Bass.exs"), Track(seconds), Drift(.005)

    def pluck(self, note, moment, seconds, loudness):
        tone = self.bass.tone(midi(note), self.group(midi(note)))[:int((seconds + .12) * RATE)].copy()
        tone *= .5 / (np.max(np.abs(tone)) + 1e-4)
        release = min(int(.16 * RATE), len(tone))
        tone[len(tone) - release:] *= np.linspace(1, 0, release) ** 1.5
        self.track.lay(filtered(tone, 1400) * loudness, moment + self.drift.next())

    def group(self, key):
        """The sustained notes, not the slides nor the noises of the strings."""
        zones = [zone for zone in self.bass.zones if zone["last"] - zone["first"] > RATE]
        return self.bass.groups[min(zones, key=lambda zone: abs(zone["root"] - key))["group"]]

class Strings:
    """A section that holds a chord: every voice enters under the one it replaces."""

    def __init__(self, seconds, swell=.45):
        self.section, self.track, self.swell = Instrument("09 Orchestral/09 Strings/String Ensemble.exs"), Track(seconds), swell

    def hold(self, notes, moment, seconds, loudness):
        for note in notes:
            tone = self.section.tone(midi(note), "STRINGS SUS mf")[:int((seconds + self.swell) * RATE)].copy()
            tone *= .1 / (np.sqrt(np.mean(tone[len(tone) // 4:] ** 2)) + 1e-4)
            edge = min(int(self.swell * RATE), len(tone) // 2)
            tone[:edge] *= np.sin(np.linspace(0, np.pi / 2, edge)) ** 2
            tone[-edge:] *= np.cos(np.linspace(0, np.pi / 2, edge)) ** 2
            self.track.lay(filtered(tone, 2600) * loudness, moment + RANDOM.uniform(0, .02))


class Drums:
    KIT = "03 Drums & Percussion/04 Drum Kit Designer/"
    BLOWS = {
        "low": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:TomLo:all:Pr", 43, 1.0),
        "mid": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:TomMidHi:all:Pr", 47, .8),
        "stick": (KIT + "Drum Kit Designer Sticks/AP v1 Sticks.exs", "Sticks:Sticks:all", None, .3),
        "tambourine": (KIT + "Drum Kit Designer Tambourine/AP v1 Tambourine.exs", "Tambourine:Tambourine:hitLeft tempo100:", None, .32),
        "shake": (KIT + "Drum Kit Designer Tambourine/AP v1 Tambourine.exs", "Tambourine:Tambourine:left tempo100:", None, .14),
        "clap": (KIT + "Drum Kit Designer Claps/AP v1 Claps.exs", "Handclaps:Handclaps:sloppy:", None, .3),
    }

    def __init__(self, seconds):
        self.track, self.drift = Track(seconds), Drift(.004)
        self.turns = {}

    @staticmethod
    @lru_cache(maxsize=None)
    def recordings(name):
        file, group, root, _ = Drums.BLOWS[name]
        return Instrument(file).strokes(group, root)

    def strike(self, name, moment, loudness):
        takes = self.recordings(name)
        turn = self.turns[name] = self.turns.get(name, -1) + 1
        tone = takes[turn % len(takes)]
        tone = tone / (np.max(np.abs(tone)) + 1e-4) * self.BLOWS[name][3] * RANDOM.uniform(.88, 1.05)
        self.track.lay(filtered(tone, 1500 + 6000 * loudness) * loudness, moment + self.drift.next())


# ---------------------------------------------------------------- the room

def reverberation(seconds=1.9):
    """A stone hall: a few early echoes, then a tail whose high notes die first."""
    count = int(seconds * RATE)
    time = np.arange(count) / RATE
    ears = []
    for _ in range(2):
        tail = np.zeros(count)
        for low, high, decay in ((160, 500, 1), (500, 1600, .85), (1600, 4500, .5)):
            band = sosfilt(butter(2, (low, high), "band", fs=RATE, output="sos"), RANDOM.normal(0, 1, count))
            tail += band * np.exp(-6.9 * time / (seconds * decay))
        tail *= np.clip((time - .016) / .03, 0, 1)
        for moment in (.013, .021, .031, .043):
            tail[int(moment * RANDOM.uniform(.93, 1.07) * RATE)] += 2.5 * np.exp(-moment * 25)
        ears.append(tail / np.sqrt(np.sum(tail ** 2)))
    return ears


def mix(stems, stage, levels, hall_seconds=1.9):
    """`stage` gives each player a place from left to right and a distance: how much of the room is heard."""
    hall = reverberation(hall_seconds)
    count = len(next(iter(stems.values())))
    output = np.zeros((count, 2))
    for name, stem in stems.items():
        place, distance = stage[name]
        sounding = stem[np.abs(stem) > 1e-3]
        stem = filtered(stem, 38 if name == "bass" else 85, "high") * 10 ** (levels[name] / 20) / np.sqrt(np.mean(sounding ** 2))
        angle = (place + 1) * np.pi / 4
        for ear, share in enumerate((np.cos(angle), np.sin(angle))):
            output[:, ear] += stem * share + distance * fftconvolve(stem, hall[ear])[:count]
    return output
