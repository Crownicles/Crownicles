"""Writes the music of the app, "La route du roi": `python3 scripts/compose-music.py` (numpy, scipy and ffmpeg needed).

It is a score for guitar, clarinet, flute and double bass, played with the instruments recorded for GarageBand:
a Mac with GarageBand is needed. Its licence lets anyone publish their own music made with them, never the recordings
themselves, so only the finished piece is kept in the repository.
"""
import struct
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100
OUTPUT = Path(__file__).resolve().parent.parent / "assets" / "audio" / "music.m4a"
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
                self.zones.append({"root": body[1], "keys": (body[6], body[7]), "loudest": body[10], "first": first, "last": last,
                                   "gain": 10 ** (struct.unpack("b", body[4:5])[0] / 20), "group": group, "file": file})
            elif kind == 2:
                self.groups.append(title.strip())
            elif kind == 3:
                folder = body[80:336].split(b"\0")[0].decode()
                self.files.append(f"{folder}/{body[336:592].split(bytes(1))[0].decode() or title}")
            position += 84 + size

    @lru_cache(maxsize=None)
    def tone(self, key, group):
        zones = [zone for zone in self.zones if self.groups[zone["group"]] == group]
        zone = min(zones, key=lambda zone: (abs(zone["root"] - key), not zone["keys"][0] <= key <= zone["keys"][1], zone["loudest"]))
        sound = recording(self.files[zone["file"]])[zone["first"]:zone["last"]] * zone["gain"]
        ratio = 2 ** ((key - zone["root"] - detuning(sound, zone["root"])) / 12)
        return np.interp(np.arange(0, len(sound) - 1, ratio), np.arange(len(sound)), sound)


# ---------------------------------------------------------------- the score

# Three in a bar, six quavers: "note:quavers", "r" is a rest, "'" a note tongued rather than slurred to the one before.
# The theme sets off on a fourth, walks down to rest, and only finds its way home through the flat seventh (the chord of C).
PICKUP = ["r:4 A4:2"]
THEME = [
    "D5:3 E5:1 F#5:2", "E5:2 D5:1 B4:3", "A4:3 B4:1 D5:2", "E5:4 'A4:2",
    "D5:3 E5:1 F#5:2", "G5:2 F#5:1 E5:3", "F#5:2 E5:1 D5:1 B4:2", "A4:4 'A4:2",
    "'B4:3 C5:1 D5:2", "E5:2 D5:1 C5:3", "'B4:2 D5:2 G5:2", "F#5:4 E5:1 D5:1",
    "'E5:3 F#5:1 D5:2", "C#5:2 B4:1 A4:3", "D5:5 r:1",
]
THEME_CHORDS = ["D", "Em7", "D/F#", "A", "D", "Em7", "Bm", "Asus", "G", "C", "G/B", "D/A", "Em7", "A7", "D"]

# What the clarinet answers under the flute, moving when she holds and holding when she moves.
UNDER_THEME = [
    "F#4:6", "G4:4 F#4:1 E4:1", "F#4:6", "E4:2 C#4:2 E4:2",
    "F#4:4 A4:2", "B4:3 G4:3", "F#4:4 D4:2", "E4:2 D4:2 C#4:2",
    "D4:6", "G4:3 E4:3", "D4:2 G4:2 B4:2", "A4:4 F#4:2",
    "G4:6", "E4:2 D4:1 C#4:3", "D4:2 F#4:2 A4:2",
]

# The forest: B minor, longer steps. The light goes down once, on the G minor, before the way out.
FOREST = [
    "'F#5:4 E5:2", "D5:2 C#5:1 B4:3", "'G4:2 B4:2 D5:2", "C#5:5 r:1",
    "'D5:4 C#5:2", "B4:2 A4:1 G4:3", "'A4:2 C5:2 E5:2", "D5:4 F#5:2",
    "'G5:3 F#5:1 E5:2", "D5:2 Bb4:4", "'A4:4 D5:2", "E5:5 r:1", "r:4 'A4:2",
]
FOREST_CHORDS = ["Bm", "Bm/A", "Gmaj7", "F#7", "Bm", "Em7", "Am7", "D7", "G", "Gm/Bb", "D/A", "Asus", "A7hold"]
# Who sings the forest: the clarinet asks, the flute answers, and they leave it together.
FOREST_FLUTE = ["r:6"] * 4 + FOREST[4:9] + ["D5:2 Bb4:4", "'A4:4 D5:2", "E5:5 r:1", "r:4 'A4:2"]
FOREST_CLARINET = [bar.replace("5:", "4:").replace("G4:2 B4:2", "G3:2 B3:2").replace("B4:3", "B3:3") for bar in FOREST[:4]] \
    + ["r:6", "r:4 'B3:2", "C4:4 A3:2", "F#4:4 D4:2", "'B3:3 D4:3", "G4:2 D4:4", "'F#4:4 A4:2", "G4:3 E4:2 r:1", "r:6"]

# The return. The road is known by now: the second half is told in fewer words, and avoids its end once.
RETURN = THEME[:8] + ["'B4:3 C5:1 D5:2", "E5:2 D5:1 C5:3", "'B4:2 D5:2 G5:2", "F#5:3 E5:1 D5:2", "'E5:3 F#5:1 D5:2", "C#5:2 B4:1 A4:3",
                      "B4:5 r:1", "'G4:2 B4:2 D5:2", "C#5:3 B4:1 A4:2", "D5:6", "D5:4 r:2"]
UNDER_RETURN = UNDER_THEME[:14] + ["D4:2 C#4:2 B3:2", "B3:4 G4:2", "E4:3 D4:1 C#4:2", "D4:3 E4:1 F#4:2", "F#4:4 r:2"]
RETURN_CHORDS = THEME_CHORDS[:14] + ["Bm", "Em7", "A7", "D", "Dend"]

# The left hand, string by string from the lowest (tuned down to D) to the highest; None is a string left alone.
SHAPES = {
    "D": ("D2", "A2", "D3", "A3", "D4", "F#4"), "D/F#": ("F#2", None, "D3", "A3", "D4", "F#4"), "D/A": (None, "A2", "D3", "A3", "D4", "F#4"),
    "D7": ("D2", "A2", "D3", "A3", "C4", "F#4"), "Em7": ("E2", "B2", "E3", "G3", "D4", "E4"), "Bm": (None, "B2", "F#3", "B3", "D4", "F#4"),
    "Bm/A": (None, "A2", "F#3", "B3", "D4", "F#4"), "G": ("G2", None, "D3", "G3", "B3", "G4"), "Gmaj7": ("G2", None, "D3", "G3", "B3", "F#4"),
    "G/B": (None, "B2", "D3", "G3", "D4", "G4"), "Gm/Bb": (None, "Bb2", "D3", "G3", "D4", "G4"), "C": (None, "C3", "E3", "G3", "C4", "E4"),
    "A": (None, "A2", "E3", "A3", "C#4", "E4"), "Asus": (None, "A2", "E3", "G3", "D4", "E4"), "A7": (None, "A2", "E3", "G3", "C#4", "E4"),
    "F#7": ("F#2", None, "E3", "A#3", "C#4", "F#4"), "Am7": (None, "A2", "E3", "G3", "C4", "E4"),
    "A7hold": (None, "A2", "E3", "G3", "C#4", "E4"), "Dend": ("D2", "A2", "D3", "A3", "D4", "F#4"),
}

# The right hand: (quaver, strings, weight). "b" is the bass of the chord, 2 its D string, 5 the highest.
PICKINGS = {
    "road": ((0, "b", 1), (1, "3", .5), (2, "4", .62), (3, "2", .5), (4, "5", .66), (5, "4", .46)),
    "walk": ((0, "b", 1), (2, "34", .6), (3, "2", .5), (4, "45", .62)),
    "bare": ((0, "b", .95), (2, "3", .55), (4, "4", .58)),
    "turn": ((0, "b", 1), (1, "2", .5), (2, "3", .55), (3, "4", .62), (4, "5", .68), (5, "3", .45)),
    "roll": ((0, "b", .9), (.1, "2", .6), (.2, "3", .6), (.3, "4", .65), (.42, "5", .72)),
    "sigh": ((0, "b", .95), (.09, "3", .55), (.18, "4", .6), (3, "2", .42), (4, "3", .5)),
}

# Bars where nobody sings are the guitar's own: (quaver, string, note, weight).
OPENING = [
    ((0, 0, "D2", 1), (1, 2, "D3", .5), (2, 3, "A3", .7), (3, 4, "D4", .9), (4, 4, "E4", .6), (5, 5, "F#4", .9)),
    ((0, 0, "E2", .9), (1, 2, "E3", .5), (2, 5, "E4", .8), (3, 4, "D4", .7), (4, 3, "B3", .75), (5, 2, "E3", .4)),
    ((0, 1, "C3", 1), (1, 2, "E3", .5), (2, 3, "G3", .6), (3, 4, "C4", .7), (4, 5, "E4", .8), (5, 4, "D4", .55)),
    ((0, 1, "A2", .9), (.12, 2, "E3", .55), (.24, 3, "G3", .6), (.38, 4, "D4", .7), (3, 4, "C#4", .7)),
]
LINK = [((0, 0, "D2", .9), (1, 3, "A3", .55), (2, 4, "D4", .7), (3, 4, "E4", .6), (4, 5, "F#4", .8), (5, 5, "G4", .5)),
        ((0, 1, "C3", .9), (1, 3, "G3", .5), (2, 5, "E4", .8), (3, 4, "D4", .6), (4, 1, "A2", .7), (5, 3, "G3", .45))]
CODA = [((0, 1, "C3", .8), (1, 3, "G3", .5), (2, 4, "D4", .65), (3, 5, "E4", .75), (5, 4, "D4", .45)),
        ((0, 1, "B2", .8), (2, 3, "G3", .5), (3, 4, "D4", .6), (4, 5, "G4", .65)),
        ((0, 1, "Bb2", .75), (2, 3, "G3", .5), (3, 4, "D4", .55), (5, 5, "E4", .4)),
        ((0, 0, "D2", .85), (.14, 1, "A2", .5), (.28, 2, "D3", .5), (.42, 3, "A3", .55), (.58, 4, "D4", .6), (.78, 5, "F#4", .7))]

# The double bass only marks the way: (quaver, note, quavers) for each chord, or silence.
BASS = {
    "D": ((0, "D2", 5),), "Em7": ((0, "E2", 5),), "D/F#": ((0, "F#2", 5),), "A": ((0, "A1", 4), (4, "C#2", 2)), "Bm": ((0, "B1", 5),),
    "Asus": ((0, "A1", 5),), "G": ((0, "G1", 5),), "C": ((0, "C2", 5),), "G/B": ((0, "B1", 5),), "D/A": ((0, "A1", 5),),
    "A7": ((0, "A1", 3), (4, "C#2", 2)), "Bm/A": ((0, "A1", 5),), "Gmaj7": ((0, "G1", 5),), "F#7": ((0, "F#1", 5),), "Am7": ((0, "A1", 5),),
    "D7": ((0, "D2", 5),), "Gm/Bb": ((0, "Bb1", 5),), "Dend": ((0, "D2", 6),), "A7hold": (),
}


def lower(tune):
    """The clarinet tells the theme first, an octave down, in its dark register."""
    return [" ".join(token if token.startswith("r") else token.replace("5:", "x:").replace("4:", "3:").replace("x:", "4:")
                     for token in bar.split()) for bar in tune]


# (flute, clarinet, chords, pickings, bass, loudness, crotchets a minute)
SECTIONS = [
    {"clarinet": lower(PICKUP), "guitar": [OPENING[3]], "loudness": .8, "pulse": 96},
    {"clarinet": lower(THEME), "chords": THEME_CHORDS, "loudness": .8, "pulse": 104,
     "pickings": "bare road bare walk road bare road sigh road road turn walk road bare road".split()},
    {"flute": ["r:6", "r:4 'A4:2"], "guitar": LINK, "loudness": .85, "pulse": 104},
    {"flute": THEME, "clarinet": UNDER_THEME, "chords": THEME_CHORDS, "bass": True, "loudness": .95, "pulse": 108,
     "pickings": "road road turn walk road turn road walk road road turn road road walk road".split()},
    {"flute": FOREST_FLUTE, "clarinet": FOREST_CLARINET, "chords": FOREST_CHORDS, "bass": True, "loudness": .78, "pulse": 94,
     "pickings": "roll bare roll sigh bare road road turn road sigh bare sigh roll".split()},
    {"flute": RETURN, "clarinet": UNDER_RETURN, "chords": RETURN_CHORDS, "bass": True, "loudness": 1, "pulse": 107,
     "pickings": "road turn road walk road turn road walk turn road turn road road walk sigh bare sigh bare roll".split()},
    {"guitar": CODA, "loudness": .7, "pulse": 92},
]

# How long the bars of a section last against the pulse: a phrase leans forward, then lets go where one breathes.
PHRASES = {
    1: (1.12,), 2: (1, 1.06), 4: (1.02, 1.05, 1.14, 1.3), 13: (1.03, 1, 1, 1.09, .99, .98, .97, 1.02, 1, 1.12, 1.03, 1.08, 1.3),
    15: (1.03, 1, 1, 1.05, .98, .98, .99, 1.06, .98, .98, .97, 1, 1.01, 1.06, 1.03),
    19: (1.02, 1, .99, 1.04, .98, .97, .99, 1.05, .98, .97, .97, 1, 1.01, 1.06, 1.08, 1.03, 1.12, 1.05, 1.18),
}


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

    ATTACK, SLUR, RELEASE = .02, .055, .13

    def __init__(self, instrument, group, seconds, lateness):
        self.instrument, self.group, self.lateness = Instrument(instrument), group, lateness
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
            tail = int((self.SLUR if leads else self.RELEASE) * RATE)
            tone = self.instrument.tone(midi(note), self.group)[skipped:skipped + length + tail].copy()
            level = np.sqrt(np.mean(tone[len(tone) // 4:len(tone) // 2 + 1] ** 2)) + 1e-4
            tone *= .1 / level
            rise = int((self.SLUR if slurred else self.ATTACK) * RATE)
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


def notes_of(bar):
    position = 0
    for token in bar.split():
        name, length = token.split(":")
        if name != "r":
            yield position, name.lstrip("'"), int(length), name.startswith("'")
        position += int(length)


def arch(index, count):
    """Four-bar breaths inside the long line of the section."""
    return .9 + .1 * np.sin(np.pi * (index % 4 + .5) / 4) + .08 * np.sin(np.pi * (index + .5) / count)


def sing(player, bar, start, quaver, loudness):
    for position, note, length, tongued in notes_of(bar):
        weight = 1.05 if position == 0 else .96 if length > 1 else .88
        rise = 1 + .008 * (midi(note) - 69)
        player.sing(note, start + position * quaver, length * quaver * .97, loudness * weight * rise, tongued)


def accompany(guitarist, chord, picking, start, quaver, loudness):
    shape = SHAPES[chord]
    bass = next(string for string, note in enumerate(shape) if note)
    for string, note in enumerate(shape):
        if note is None or string < 2:
            guitarist.damp(string, start - .01)
    for position, strings, weight in PICKINGS[picking]:
        for order, name in enumerate(strings):
            string = bass if name == "b" else int(name)
            guitarist.pluck(string, shape[string], start + position * quaver + order * .009, loudness * weight)


def perform():
    seconds = 200
    guitarist, bassist = Guitarist(seconds), Bassist(seconds)
    flute = Winds("09 Orchestral/01 Woodwinds/Flute Solo+.exs", "Legato", seconds, .004)
    clarinet = Winds("09 Orchestral/01 Woodwinds/Clarinet Solo Legato.exs", "KLB-L_pA_sus_mf", seconds, .008)
    clock, marks = .3, []

    def tab(bar, start, quaver, loudness):
        for position, string, note, weight in bar:
            guitarist.pluck(string, note, start + position * quaver, loudness * weight)

    for index, bar in enumerate(OPENING[:3]):
        quaver = 30 / 98 * (1.05, 1, 1.04)[index]
        tab(bar, clock, quaver, .82)
        clock += 6 * quaver

    for section in SECTIONS:
        bars = section.get("chords") or section["guitar"]
        marks.append(round(clock, 2))
        for index, bar in enumerate(bars):
            quaver = 30 / section["pulse"] * PHRASES[len(bars)][index]
            loudness = section["loudness"] * arch(index, len(bars))
            if "guitar" in section:
                tab(bar, clock, quaver, loudness)
            else:
                accompany(guitarist, bar, section["pickings"][index], clock, quaver, loudness * .8)
            if section.get("bass"):
                for position, note, length in BASS[bar]:
                    bassist.pluck(note, clock + position * quaver, length * quaver, loudness * (1 if position == 0 else .7))
            for player, name in ((flute, "flute"), (clarinet, "clarinet")):
                if name in section:
                    # The clarinet steps back when the flute has the tune.
                    share = .72 if name == "clarinet" and "flute" in section and not section["flute"][index].startswith("r:6") else 1
                    sing(player, section[name][index], clock, quaver, loudness * share)
            clock += 6 * quaver
    end = int((clock + 2.5) * RATE)
    stems = {"guitar": guitarist.play(), "flute": flute.play(), "clarinet": clarinet.play(), "bass": bassist.track.audio}
    return {name: stem[:end] for name, stem in stems.items()}, marks


# ---------------------------------------------------------------- the room

# (gain, place from left to right, distance: how much of the room is heard)
STAGE = {"guitar": (1, -.25, .20), "flute": (1, .28, .34), "clarinet": (1, .05, .32), "bass": (1, -.05, .12)}
LEVELS = {"guitar": -21.5, "flute": -20.5, "clarinet": -20.5, "bass": -26}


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


def mix(stems):
    hall = reverberation()
    count = len(next(iter(stems.values())))
    output = np.zeros((count, 2))
    for name, stem in stems.items():
        gain, place, distance = STAGE[name]
        sounding = stem[np.abs(stem) > 1e-3]
        stem = filtered(stem, 38 if name == "bass" else 85, "high") * gain * 10 ** (LEVELS[name] / 20) / np.sqrt(np.mean(sounding ** 2))
        angle = (place + 1) * np.pi / 4
        for ear, share in enumerate((np.cos(angle), np.sin(angle))):
            output[:, ear] += stem * share + distance * fftconvolve(stem, hall[ear])[:count]
    fade = int(2 * RATE)
    output[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
    peak = np.max(np.abs(output))
    # Only the very loudest plucks are rounded, and room is left above: nothing here should sound pushed.
    return np.tanh(output / peak * .8) / np.tanh(.8) * .62


if __name__ == "__main__":
    if not LIBRARY.exists():
        sys.exit("The instruments of GarageBand are not installed on this machine.")
    music, sections = perform()
    print("sections start at", sections)
    with tempfile.TemporaryDirectory() as folder:
        take = Path(folder) / "take.wav"
        wavfile.write(take, RATE, (mix(music) * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", take, "-map_metadata", "-1", "-fflags", "+bitexact",
                        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", OUTPUT], check=True)
