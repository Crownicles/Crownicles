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


def pitch_of(slice_, key, reach=100):
    """In cents around the key. All the overtones vote: the bottom of a low brass note is too weak to be trusted alone."""
    size = 1 << 17
    spectrum = np.abs(np.fft.rfft(slice_ * np.hanning(len(slice_)), size))
    cents = np.arange(-reach, reach + 1)
    expected = 440 * 2 ** ((key - 69) / 12) * 2 ** (cents / 1200) * size / RATE
    votes = np.zeros(len(cents))
    for overtone in range(1, 9):
        heard = np.interp(expected * overtone, np.arange(len(spectrum)), spectrum)
        votes += heard / (heard.max() + 1e-9) * min(1, 4 * heard.max() / spectrum.max())
    return cents[votes.argmax()]


def pitches(sound, key):
    """How far the player was from the note, early in it and further on: a light note is over long before a second."""
    slices = [sound[start:start + 9000] for start in (2500, 9000, 18000)]
    return [pitch_of(part, key) for part in slices if len(part) == 9000] or [0]


def detuning(sound, key):
    """In semitones: together, instruments forgive less than alone."""
    return float(np.median(pitches(sound, key))) / 100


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
    def takes(self, key, groups, reach=2):
        """The recordings a note can be played from, the closest first: a neighbour moved by a tone is another take of it."""
        zones = [zone for zone in self.zones if self.groups[zone["group"]] in groups]
        zones.sort(key=lambda zone: (abs(zone["root"] - key), not zone["keys"][0] <= key <= zone["keys"][1], groups.index(self.groups[zone["group"]]), zone["loudest"]))
        kept, heard = [], set()
        for zone in zones:
            place = (zone["file"], zone["first"])
            if place not in heard and (not kept or abs(zone["root"] - key) <= max(reach, abs(kept[0]["root"] - key))):
                heard.add(place)
                kept.append(zone)
        return kept[:4]

    @lru_cache(maxsize=None)
    def tone(self, key, groups, take=0):
        takes = self.takes(key, groups)
        zone = takes[take % len(takes)]
        sound = self.cut(zone)
        ratio = 2 ** ((key - zone["root"] - detuning(sound, zone["root"])) / 12)
        return np.interp(np.arange(0, len(sound) - 1, ratio), np.arange(len(sound)), sound)


class Turns:
    """Nobody plays a note twice the same way: each one goes through its takes in turn, never the last one again."""

    def __init__(self):
        self.last = {}

    def next(self, note, count):
        choices = [take for take in range(count) if take != self.last.get(note)] or [0]
        # The closest recording is the truest: the others are there for the change.
        weights = np.array([1 / (1 + .6 * take) for take in choices])
        self.last[note] = int(RANDOM.choice(choices, p=weights / weights.sum()))
        return self.last[note]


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
        self.drift, self.turns = Drift(.005), Turns()

    def pluck(self, string, note, moment, loudness, muted=False):
        self.plucks[string].append((moment + self.drift.next(), note, loudness * RANDOM.uniform(.92, 1.06), muted))

    def damp(self, string, moment):
        self.plucks[string].append((moment, None, 0, False))

    def stroke(self, string, key, loudness, muted):
        # The palm laid on the bridge is a recording of its own: a ringing note cut short sounds like a harpsichord.
        groups = (string.replace("Main", "Mute"), "Mute_GB") if muted else (string, "GB_Main")
        takes = self.guitar.takes(key, groups)
        tone = self.guitar.tone(key, groups, self.turns.next((string, key, muted), len(takes)))
        reference = self.guitar.tone(key, groups, 0)
        level = np.sqrt(np.mean(reference[:RATE // 2] ** 2) / (np.mean(tone[:RATE // 2] ** 2) + 1e-9))
        # The finger never falls on the same spot: nearer the bridge the sound is thinner, nearer the hole it is round.
        spot = int(RANDOM.uniform(.12, .3) * RATE / (440 * 2 ** ((key - 69) / 12)))
        plucked = tone * level
        plucked[spot:] = plucked[spot:] - RANDOM.uniform(.05, .3) * (tone * level)[:-spot]
        # The softer the finger, the rounder the sound.
        return filtered(plucked, (1500 + 5200 * min(loudness, 1) ** 1.5) * RANDOM.uniform(.85, 1.2)) * loudness

    def play(self):
        for name, plucks in zip(self.STRINGS, self.plucks):
            plucks.sort(key=lambda pluck: pluck[0])
            for index, (moment, note, loudness, muted) in enumerate(plucks):
                if note is None:
                    continue
                tone = self.stroke(name, midi(note), loudness, muted)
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
    bowed = False

    def __init__(self, instrument, held, seconds, lateness, attack=.02, release=.13, short=None, breathes=False):
        """`held` and `short` name the recordings of a sustained note and of a light one."""
        self.instrument, self.held, self.short, self.lateness = Instrument(instrument), (held,), (short,) if short else None, lateness
        self.attack, self.release, self.breathes = attack, release, breathes
        self.track, self.notes, self.drift, self.turns = Track(seconds), [], Drift(.007), Turns()

    @staticmethod
    def breath(loudness):
        """The air taken before a phrase, hardly heard."""
        count = int(RANDOM.uniform(.12, .17) * RATE)
        air = sosfilt(butter(1, (900, 4200), "band", fs=RATE, output="sos"), RANDOM.normal(0, 1, count))
        return air * np.sin(np.linspace(0, np.pi, count)) ** 2 * .009 * loudness

    def sing(self, note, moment, seconds, loudness, tongued):
        self.notes.append([note, moment + self.lateness + self.drift.next(), seconds, loudness, tongued])

    def play(self):
        for index, (note, moment, seconds, loudness, tongued) in enumerate(self.notes):
            before = self.notes[index - 1] if index else None
            after = self.notes[index + 1] if index + 1 < len(self.notes) else None
            slurred = before is not None and not tongued and moment - (before[1] + before[2]) < .08
            leads = after is not None and not after[4] and after[1] - (moment + seconds) < .08
            # A slurred note comes in already sounding: its attack is skipped.
            light = self.short is not None and not slurred and not leads and seconds < .42
            if light and self.bowed:
                self.track.lay(self.stroke_of_bow(note, seconds, loudness), moment)
                continue
            groups = self.short if light else self.held
            skipped = int((RANDOM.uniform(.13, .24) if slurred else 0 if light else RANDOM.uniform(.006, .02)) * RATE)
            length = int((after[1] - moment if leads else seconds) * RATE)
            tail = int((self.SLUR if leads else self.release) * RATE)
            take = self.turns.next(note, len(self.instrument.takes(midi(note), groups)))
            tone = self.instrument.tone(midi(note), groups, take)[skipped:skipped + length + tail].copy()
            tone *= .1 / (np.sqrt(np.mean(tone[len(tone) // 4:len(tone) // 2 + 1] ** 2)) + 1e-4)
            rise = int((self.SLUR if slurred else .004 if light else self.attack) * RATE)
            tone[:rise] *= np.sin(np.linspace(0, np.pi / 2, rise))
            tail = min(tail, len(tone))
            tone[len(tone) - tail:] *= np.cos(np.linspace(0, np.pi / 2, tail))
            time = np.linspace(0, 1, len(tone))
            # A held note grows then yields; a short one only passes.
            tone *= loudness * (1 + (.34 if seconds > .8 else .06) * (np.sin(np.pi * time ** .8) - .5))
            if self.breathes and tongued and before is not None and moment - (before[1] + before[2]) > .15 and RANDOM.random() < .6:
                self.track.lay(self.breath(loudness), moment - .2)
            if midi(note) < 62:
                # A phone does not play the bottom of a low note: what tells it from the others is lifted instead.
                tone = tone + .4 * sosfilt(butter(1, (600, 1600), "band", fs=RATE, output="sos"), tone)
            self.track.lay(filtered(tone, 2200 + 5200 * min(loudness, 1.1)), moment)
        return self.track.audio


class Bows(Winds):
    """A section of strings. It was only recorded holding its notes: a short one is the start of a long one, bow bite included."""

    DESKS, LIFT = 4, .18
    bowed = True

    def __init__(self, seconds):
        held = "STRINGS SUS f"
        super().__init__("09 Orchestral/09 Strings/String Ensemble.exs", held, seconds, -.05, .06, .22, held)

    def desk(self, note, length):
        """Two players of the section, a little beside the others, with a hand that vibrates."""
        take = self.turns.next(note, len(self.instrument.takes(midi(note), self.held)))
        entry = int(RANDOM.uniform(.02, .12) * RATE)
        tone = self.instrument.tone(midi(note), self.held, take)[entry:entry + int(length * 1.05)]
        vibrato = 1 + .0025 * np.sin(2 * np.pi * (RANDOM.uniform(4.5, 6.5) * np.arange(length) / RATE + RANDOM.random()))
        tone = np.interp(np.cumsum(vibrato * 2 ** (RANDOM.normal(0, 7) / 1200)), np.arange(len(tone)), tone)
        return tone / (np.sqrt(np.mean(tone ** 2)) + 1e-4)

    def stroke_of_bow(self, note, seconds, loudness):
        length = int((min(seconds, .3) + self.LIFT) * RATE)
        time = np.arange(length) / RATE
        stroke = np.zeros(length)
        for _ in range(self.DESKS):
            late = int(RANDOM.uniform(0, .02) * RATE)
            stroke[late:] += self.desk(note, length)[:length - late] / np.sqrt(self.DESKS)
        rosin = sosfilt(butter(1, (1800, 5200), "band", fs=RATE, output="sos"), RANDOM.normal(0, 1, length)) * (np.exp(-time / .03) + .15) * .5
        shape = np.sin(np.clip(time / .02, 0, 1) * np.pi / 2) ** 2 * np.cos(np.clip((time - (length / RATE - .1)) / .1, 0, 1) * np.pi / 2)
        return filtered((stroke * .7 + rosin) * shape * .12, 6000 + 5200 * min(loudness, 1.1)) * loudness * RANDOM.uniform(.85, 1.12)


class Bassist:
    FINGERS = ("Group #3", "Group #2", "Group #4", "Group #1")

    def __init__(self, seconds):
        self.bass, self.track, self.drift = Instrument("02 Bass/01 Acoustic Bass/Upright Jazz Bass.exs"), Track(seconds), Drift(.006)
        self.turns = Turns()

    def pluck(self, note, moment, seconds, loudness):
        # As in any double bass part, the recordings are named an octave above what they sound.
        key = midi(note) + 12
        take = self.turns.next(note, len(self.bass.takes(key, self.FINGERS)))
        tone = self.bass.tone(key, self.FINGERS, take)[:int((seconds + .12) * RATE)].copy()
        tone *= .5 / (np.max(np.abs(tone)) + 1e-4)
        release = min(int(.16 * RATE), len(tone))
        tone[len(tone) - release:] *= np.linspace(1, 0, release) ** 1.5
        self.track.lay(filtered(tone, 3200) * loudness * RANDOM.uniform(.9, 1.06), moment + self.drift.next())


class Strings:
    """A section that holds a chord: every voice enters under the one it replaces."""

    def __init__(self, seconds, swell=.45):
        self.section, self.track, self.swell = Instrument("09 Orchestral/09 Strings/String Ensemble.exs"), Track(seconds), swell
        self.turns = Turns()

    def hold(self, notes, moment, seconds, loudness):
        for note in notes:
            groups = ("STRINGS SUS f",)
            take = self.turns.next(note, len(self.section.takes(midi(note), groups)))
            tone = self.section.tone(midi(note), groups, take)[:int((seconds + self.swell) * RATE)].copy()
            tone *= .1 / (np.sqrt(np.mean(tone[len(tone) // 4:] ** 2)) + 1e-4)
            edge = min(int(self.swell * RATE), len(tone) // 2)
            tone[:edge] *= np.sin(np.linspace(0, np.pi / 2, edge)) ** 2
            tone[-edge:] *= np.cos(np.linspace(0, np.pi / 2, edge)) ** 2
            # Bows lean into a chord and ease off: held flat, a section sounds like a keyboard.
            tone *= .62 + .38 * np.sin(np.pi * np.linspace(0, 1, len(tone)) ** .85) * RANDOM.uniform(.85, 1.15)
            self.track.lay(filtered(tone, 6500) * loudness, moment + RANDOM.uniform(0, .05))


class Drums:
    KIT = "03 Drums & Percussion/04 Drum Kit Designer/"
    BLOWS = {
        "low": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:TomLo:all:Pr", 43, 1.0),
        "mid": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:TomMidHi:all:Pr", 47, .8),
        "kick": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit8:Bd1:all:Pr", 36, 1.0),
        "snare": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:Sn1:all:Pr", 38, .8),
        "hat": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:HH:o1:Pr", 42, .3),
        "crash": (KIT + "Drum Kit Designer/Stereo/SoCal Kit.exs", "AnKit2:CrL:all:Pr", 49, .55),
        "stick": (KIT + "Drum Kit Designer Sticks/AP v1 Sticks.exs", "Sticks:Sticks:all", None, .3),
        "tambourine": (KIT + "Drum Kit Designer Tambourine/AP v1 Tambourine.exs", "Tambourine:Tambourine:hitLeft tempo100:", None, .32),
        "shake": (KIT + "Drum Kit Designer Tambourine/AP v1 Tambourine.exs", "Tambourine:Tambourine:left tempo100:", None, .14),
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


class Weather:
    """What is heard of a place when nobody plays: air on a ridge, or waves on the sand."""

    def __init__(self, seconds):
        self.track = Track(seconds)

    def blow(self, moment, seconds):
        """Gusts: each band of the wind rises and falls on its own."""
        count = int(seconds * RATE)
        air = np.zeros(count)
        for low, high, weight in ((180, 420, 1), (420, 900, .8), (900, 1900, .35)):
            knots = np.arange(0, seconds + 3, 1.5)
            gusts = np.interp(np.arange(count) / RATE, knots, RANDOM.uniform(.15, 1, len(knots)) ** 1.6)
            band = sosfilt(butter(2, (low, high), "band", fs=RATE, output="sos"), RANDOM.normal(0, 1, count))
            air += weight * gusts * band / np.sqrt(np.mean(band ** 2))
        self.lay(air, moment)

    def break_waves(self, moment, seconds):
        """A wave gathers, falls, and takes longer to go back than to come."""
        count = int(seconds * RATE)
        sea = np.zeros(count)
        start = -2.0
        while start < seconds:
            coming, going = RANDOM.uniform(2, 2.8), RANDOM.uniform(4, 5.5)
            time = np.arange(count) / RATE - start
            swell = np.where(time < coming, np.clip(time / coming, 0, 1) ** 2.2, np.exp(-np.maximum(time - coming, 0) / going * 3))
            noise = RANDOM.normal(0, 1, count)
            sea += swell * (filtered(noise, 700) + .5 * swell * filtered(filtered(noise, 4200), 700, "high")) * RANDOM.uniform(.7, 1)
            start += coming + going * RANDOM.uniform(.7, 1)
        self.lay(sea, moment)

    def lay(self, sound, moment):
        edge = int(1.2 * RATE)
        sound[:edge] *= np.linspace(0, 1, edge) ** 2
        sound[-edge:] *= np.linspace(1, 0, edge) ** 2
        self.track.lay(sound * .1 / np.sqrt(np.mean(sound ** 2)), moment)


# ---------------------------------------------------------------- the room

def reverberation(seconds=1.9):
    """A stone hall: a few early echoes, then a tail whose high notes die first."""
    count = int(seconds * RATE)
    time = np.arange(count) / RATE
    ears = []
    for _ in range(2):
        tail = np.zeros(count)
        for low, high, decay in ((240, 550, 1), (550, 1600, .85), (1600, 4500, .5)):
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
