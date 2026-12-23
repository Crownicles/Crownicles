"""Writes the sounds and the music of the app: `python3 scripts/compose-audio.py` (numpy, scipy and ffmpeg needed).

Everything comes from one plucked nylon string, a wooden flute and a little wood, in D. The music is a
written score: every melody note and chord below was chosen, only the hand of the player is simulated.
"""
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

RATE = 44100
OUTPUT = Path(__file__).resolve().parent.parent / "assets" / "audio"
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
RANDOM = np.random.default_rng(1768)


def midi(name):
    """D4, F#5, Bb2..."""
    shift = name.count("#") - name.count("b")
    return 12 * (int(name[-1]) + 1) + STEPS[name[0]] + shift


def frequency(name):
    return 440 * 2 ** ((midi(name) - 69) / 12)


def lowpass(signal, cutoff, order=1):
    return sosfilt(butter(order, cutoff, fs=RATE, output="sos"), signal)


def highpass(signal, cutoff, order=1):
    return sosfilt(butter(order, cutoff, "high", fs=RATE, output="sos"), signal)


def fade_out(signal, seconds):
    count = min(int(seconds * RATE), len(signal))
    signal[-count:] *= np.cos(np.linspace(0, np.pi / 2, count)) ** 2
    return signal


# ---------------------------------------------------------------- instruments

def wooden_body(signal):
    """The box of a guitar: a few broad resonances under the string."""
    body = np.zeros_like(signal)
    for centre, width, gain in ((104, 26, .55), (205, 40, .45), (390, 90, .22), (560, 130, .12)):
        band = butter(1, (centre - width / 2, centre + width / 2), "band", fs=RATE, output="sos")
        body += gain * sosfilt(band, signal)
    return signal + body


@lru_cache(maxsize=None)
def pluck(name, softness, seconds=4.5, muted=False):
    """A nylon string (Karplus-Strong), plucked by the flesh of the finger: the softer, the rounder."""
    pitch = frequency(name)
    period = RATE / pitch
    count = int(seconds * RATE)
    burst = np.zeros(count)
    width = int(period)
    noise = RANDOM.uniform(-1, 1, width)
    triangle = np.interp(np.arange(width), [0, width * .22, width], [0, 1, 0]) - .5
    burst[:width] = triangle * 1.1 + noise * .28
    burst = lowpass(burst, 1100 + 2600 * (1 - softness), 2)
    pick = int(period * .22)
    burst[pick:] -= .55 * burst[:-pick]

    damping = .28 if not muted else .5
    loop = np.array([1 - damping, damping])
    delay = period - damping
    whole = int(delay) - 1
    part = delay - whole
    taps = [np.prod([(part - m) / (k - m) for m in range(4) if m != k]) for k in range(4)]
    ring = (2.9 if not muted else .16) * (147 / pitch) ** .45
    feedback = 10 ** (-3 / (ring * 1.6 * pitch)) * np.convolve(taps, loop)
    denominator = np.zeros(whole + len(feedback))
    denominator[0] = 1
    denominator[whole:] -= feedback
    tone = lfilter([1], denominator, burst)
    tone = highpass(wooden_body(tone), 65)
    tone /= np.max(np.abs(tone))
    return fade_out(tone, .25)


def flute(name, seconds, strength, grace=None):
    """A wooden flute: breath first, then the note, whose vibrato only comes once it is held."""
    count = int((seconds + .16) * RATE)
    time = np.arange(count) / RATE
    vibrato = np.clip((time - .38) / .5, 0, 1) * np.sin(2 * np.pi * np.cumsum(4.7 + .35 * np.sin(1.3 * time)) / RATE)
    drift = lowpass(RANDOM.normal(0, 1, count), 3, 1) * 45
    cents = 9 * vibrato + np.clip(drift, -5, 5) - 32 * np.exp(-time / .028)
    pitch = frequency(name) * 2 ** (cents / 1200)
    if grace:
        pitch = np.where(time < .075, pitch * frequency(grace) / frequency(name), pitch)
        pitch = lowpass(pitch - frequency(name), 60) + frequency(name)
    phase = 2 * np.pi * np.cumsum(pitch) / RATE
    swell = .82 + .18 * np.sin(np.pi * np.clip(time / max(seconds, .1), 0, 1))
    envelope = np.clip(time / .065, 0, 1) ** 1.4 * swell * (1 + .07 * vibrato)
    envelope *= np.clip((seconds + .14 - time) / .14, 0, 1) ** 1.5
    tone = np.sin(phase) + .23 * strength * np.sin(2 * phase + .4) + .11 * strength * np.sin(3 * phase) + .03 * np.sin(4 * phase)
    band = butter(1, (frequency(name) * .8, min(frequency(name) * 3.2, 9000)), "band", fs=RATE, output="sos")
    breath = sosfilt(band, RANDOM.normal(0, 1, count)) * (.05 + .16 * np.exp(-time / .05))
    return envelope * (tone + breath) * strength


def wood(pitch, seconds, brightness):
    """A knuckle on a table."""
    time = np.arange(int(seconds * RATE)) / RATE
    tone = sum(gain * np.sin(2 * np.pi * pitch * ratio * time) * np.exp(-time / (seconds * decay))
               for ratio, gain, decay in ((1, 1, .16), (2.42, .4, .08), (4.1, .16, .05)))
    tick = lowpass(RANDOM.normal(0, 1, len(time)), brightness) * np.exp(-time / .004)
    return fade_out((tone + .5 * tick) * np.clip(time / .0012, 0, 1), seconds * .3)


def thud(pitch, seconds, noise):
    """A blow, felt more than heard: a skin whose pitch falls."""
    time = np.arange(int(seconds * RATE)) / RATE
    phase = 2 * np.pi * np.cumsum(pitch * (1 + 1.3 * np.exp(-time / .022))) / RATE
    slap = lowpass(RANDOM.normal(0, 1, len(time)), 900, 2) * np.exp(-time / .018)
    return fade_out((np.sin(phase) * np.exp(-time / (seconds * .22)) + noise * slap) * np.clip(time / .002, 0, 1), seconds * .3)


def room(signal, seconds, wet):
    """A small room with wooden walls, the two ears hearing it differently."""
    count = int(seconds * RATE)
    time = np.arange(count) / RATE
    ears = []
    for ear in range(2):
        tail = RANDOM.normal(0, 1, count) * np.exp(-6.9 * time / seconds) * np.clip(time / .02, 0, 1)
        tail = highpass(lowpass(tail, 2600), 180)
        for moment in (.011, .019, .027, .038):
            tail[int((moment + .0015 * ear * RANDOM.random()) * RATE)] += 3 * np.exp(-moment * 30)
        tail /= np.sqrt(np.sum(tail ** 2))
        source = signal[:, ear]
        ears.append(np.pad(source, (0, count - 1)) + wet * fftconvolve(source, tail))
    return np.stack(ears, axis=1)


# ---------------------------------------------------------------- the piece

# "La route du roi", three in a bar. A bar is six quavers; each token is note:quavers, "r" is a rest, ">" a grace note before it.
# The theme climbs a fourth like someone setting off, and always comes home by the flat seventh (C), never by a plain cadence.
THEME = [
    "A4:2 D5:3 E5:1", "F#5:4 E5:2", "D5:3 B4:1 A4:2", "A4:5 r:1",
    "A4:2 D5:3 E5:1", "F#5:2 G5:2 A5:2", "E5:5 D5:1", "C5:3 B4:1 G4:2", "A4:6", "r:6",
]
THEME_CHORDS = ["D", "D/F#", "G", "D", "Bm", "G", "Em", "C", "D", "Dwalk"]

ANSWER = [
    "A4:2 D5:3 E5:1", "F#5:3 E5:1 F#5:2", "G5:2 F#5:2 D5:2", "B4:4 A4:2",
    "B4:2 D5:3 E5:1", "F#5:4 D5:2", "E5:3 D5:1 C5:2", "B4:3 C5:1 B4:2", "E5>D5:6", "r:6",
]
ANSWER_CHORDS = ["D", "D/F#", "G", "D", "Em", "Bm", "C", "G/B", "D", "Dend"]

# The forest: lower, sparer, it stops on a question.
FOREST = [
    "D5:3 C#5:1 B4:2", "F#4:6", "G4:2 B4:2 D5:2", "C#5:4 A4:2",
    "D5:3 C#5:1 B4:2", "E5:4 D5:2", "G5:3 F#5:1 E5:2", "E5:5 r:1", "r:6",
]
FOREST_CHORDS = ["Bm", "Bm/A", "G", "A", "Bm", "E/G#", "G", "Asus", "Ahold"]

# The way back: the theme is handed from one player to the other, then runs out of breath before its end.
RETURN_FLUTE = [
    "r:6", "r:6", "r:4 A4:1 B4:1", "D5:4 F#5:2",
    "r:6", "r:4 B4:2", "G5:2 F#5:2 E5:2", "E5:3 D5:1 C5:2", "D5:6", "r:6",
]
RETURN_GUITAR = [
    "A3:2 D4:3 E4:1", "F#4:4 E4:2", "D4:3 B3:1 A3:2", "A3:6",
    "A3:2 D4:3 E4:1", "F#4:2 G4:2 A4:2", "r:6", "r:6", "r:6", "r:6",
]
RETURN_CHORDS = ["D", "D/F#", "G", "D", "Bm", "G", "Em", "C", "D", "Dend"]

CODA = ["A4:2 D5:3 E5:1", "F#5:6", "r:2 G4:2 B4:2", "A4:6", "r:6"]
CODA_CHORDS = ["C", "G/B", "C", "Dlast", "rest"]

# What the left hand holds, bass first: shapes a guitar tuned in D can play, each leading to the next by the shortest way.
SHAPES = {
    "D": ("D2", "A2", "F#3", "A3", "D4"), "D/F#": ("F#2", "D3", "A3", "D4"), "G": ("G2", "D3", "G3", "B3"),
    "Bm": ("B2", "F#3", "B3", "D4"), "Bm/A": ("A2", "F#3", "B3", "D4"), "Em": ("E2", "B2", "G3", "B3", "D4"),
    "C": ("C3", "G3", "C4", "E4"), "G/B": ("B2", "G3", "B3", "D4"), "A": ("A2", "E3", "A3", "C#4"),
    "Asus": ("A2", "E3", "A3", "D4"), "E/G#": ("G#2", "E3", "B3", "D4"),
}

# Pickings as (quaver, string of the shape); -1 is the highest. The hand changes its habit with the phrase, not at random.
PICKINGS = {
    "walk": ((0, 0), (2, -2), (4, -1), (5, -2)),
    "roll": ((0, 0), (1, 1), (2, -2), (3, -1), (4, -2)),
    "bare": ((0, 0), (2, -2), (4, -1)),
    "still": ((0, 0), (0.08, 1), (0.16, -2), (0.24, -1)),
    "lean": ((0, 0), (1, -2), (3, 1), (4, -1)),
}

# Bars that belong to nobody else: the guitar speaks while the flute breathes.
FILLS = {
    "Dwalk": ((0, "D2"), (0, "F#3"), (2, "A2"), (3, "B2"), (4, "C3"), (5, "C#3")),
    "Dend": ((0, "D2"), (1, "A3"), (2, "D4"), (3, "E4"), (4, "C4"), (5, "A3")),
    "Dlast": ((0, "D2"), (0.1, "A2"), (0.2, "F#3"), (0.3, "A3"), (0.42, "D4")),
    "rest": ((1, "D5"),),
    "Ahold": ((0, "A2"), (0.1, "E3"), (0.2, "A3"), (0.3, "C#4"), (4, "C#4"), (5, "B3")),
}

OPENING = [
    ((0, "D2"), (2, "A3"), (4, "D4"), (5, "E4")),
    ((0, "C3"), (2, "G3"), (4, "E4"), (5, "D4")),
    ((0, "B2"), (2, "G3"), (4, "D4"), (5, "B3")),
    ((0, "D2"), (2, "A3"), (3, "D4")),
]

# (flute or None, second guitar or None, chords, picking of each bar, loudness, quavers a minute)
SECTIONS = [
    (THEME, None, THEME_CHORDS, "bare walk walk bare walk walk lean bare still -".split(), .74, 176),
    (ANSWER, None, ANSWER_CHORDS, "walk roll roll walk lean roll walk bare still -".split(), .86, 182),
    (FOREST, None, FOREST_CHORDS, "still still bare lean still bare roll still -".split(), .66, 164),
    (RETURN_FLUTE, RETURN_GUITAR, RETURN_CHORDS, "bare bare bare bare bare bare roll walk still -".split(), .84, 180),
    (CODA, None, CODA_CHORDS, "bare still bare - -".split(), .6, 160),
]

# How long each bar lasts against the pulse: phrases lean forward, then settle; the last bars let go.
PHRASING = {10: (1.03, 1, .98, 1.03, .99, .97, .98, 1.02, 1.07, 1.05), 9: (1.04, 1.02, .98, 1.02, 1, .99, 1, 1.09, 1.22),
            5: (1.04, 1.1, 1.13, 1.3, 1.5), 4: (1.08, 1.02, 1, 1.09)}


class Tape:
    def __init__(self, seconds):
        self.audio = np.zeros((int(seconds * RATE), 2))

    def lay(self, tone, moment, gain, pan):
        start = max(int(moment * RATE), 0)
        tone = tone[:len(self.audio) - start]
        angle = (pan + 1) * np.pi / 4
        self.audio[start:start + len(tone), 0] += tone * gain * np.cos(angle)
        self.audio[start:start + len(tone), 1] += tone * gain * np.sin(angle)


class Hand:
    """Never late at random: a hand drifts around the pulse and comes back to it."""

    def __init__(self, spread):
        self.spread = spread
        self.offset = 0

    def next(self):
        self.offset = .7 * self.offset + RANDOM.normal(0, self.spread)
        return self.offset


def parse(bar):
    position = 0
    for token in bar.split():
        name, length = token.split(":")
        grace, _, note = name.rpartition(">")
        if note != "r":
            yield position, note, int(length), grace or None
        position += int(length)


def play_guitar(tape, note, moment, loudness, pan=-.22):
    softness = float(np.clip(round(1.05 - loudness, 1), 0, 1))
    tape.lay(pluck(note, softness), moment, .30 * loudness * RANDOM.uniform(.93, 1.07), pan)


def bar_plucks(chord, picking):
    if chord in FILLS:
        return FILLS[chord]
    shape = SHAPES[chord]
    return [(quaver, shape[string]) for quaver, string in PICKINGS[picking]]


def compose():
    tape = Tape(200)
    guitarist, flautist = Hand(.0045), Hand(.007)
    clock = .35

    def accompany(plucks, start, quaver, loudness):
        for position, note in plucks:
            weight = 1 if position == 0 else .66 if position in (2, 4) else .54
            play_guitar(tape, note, start + position * quaver + guitarist.next(), loudness * weight)

    for index, plucks in enumerate(OPENING):
        quaver = 60 / 168 * PHRASING[4][index]
        accompany(plucks, clock, quaver, .8)
        clock += 6 * quaver

    for tune, second, chords, pickings, loudness, pulse in SECTIONS:
        for index, chord in enumerate(chords):
            quaver = 60 / pulse * PHRASING[len(chords)][index]
            arch = loudness * (.9 + .16 * np.sin(np.pi * (index + .5) / len(chords)))
            accompany(bar_plucks(chord, pickings[index]), clock, quaver, arch * (.72 if second and index < 6 else .92))
            for position, note, length, grace in parse(tune[index]):
                height = .9 + .012 * (midi(note) - 69)
                strength = arch * height * (1.04 if position == 0 else .97)
                held = length * quaver * (.97 if length < 5 else .9)
                tape.lay(flute(note, held, strength, grace), clock + position * quaver + .012 + flautist.next(), .115, .2)
            if second:
                for position, note, _, _ in parse(second[index]):
                    play_guitar(tape, note, clock + position * quaver + .014 + guitarist.next(), arch * 1.12, -.08)
            clock += 6 * quaver
    end = int((clock + 1.5) * RATE)
    mixed = room(tape.audio[:end], 1.7, .30)[:end]
    return fade_out(mixed.T[0], 2.5), fade_out(mixed.T[1], 2.5)


# ---------------------------------------------------------------- the sounds

def arpeggio(notes, seconds):
    """(moment, note, loudness) on the string of the music, with a breath of the same room."""
    tape = Tape(seconds)
    for moment, note, loudness in notes:
        tape.lay(pluck(note, .5), moment, loudness, 0)
    count = len(tape.audio)
    return fade_out(room(tape.audio, .7, .18)[:count].mean(axis=1), seconds * .5)


def muted(notes, seconds):
    tape = Tape(seconds)
    for moment, note in notes:
        tape.lay(pluck(note, .8, .4, True), moment, 1, 0)
    return fade_out(tape.audio.mean(axis=1), .08)


# Each peak is chosen against the others: what is heard a hundred times a day is the quietest.
SOUNDS = {
    "tab": lambda: (wood(587.33, .09, 2400), .12),
    "press": lambda: (wood(293.66, .12, 1500), .20),
    "refusal": lambda: (muted(((0, "D3"), (.11, "C#3")), .42), .30),
    "success": lambda: (arpeggio(((0, "A4", .8), (.10, "D5", 1)), 1.1), .30),
    "celebration": lambda: (arpeggio(((0, "D3", .7), (.015, "A4", .7), (.17, "D5", .8), (.41, "E5", .7), (.53, "F#5", 1), (.54, "A3", .5)), 2.4), .42),
    "defeat": lambda: (arpeggio(((0, "D4", .9), (.24, "C4", .8), (.52, "A3", .8), (.53, "D3", .7)), 2.2), .36),
    "blow": lambda: (thud(92, .22, .5), .34),
    "heavyBlow": lambda: (thud(62, .42, .8), .62),
}


def encode(name, channels, extension, options):
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "take.wav"
        wavfile.write(source, RATE, (np.clip(channels, -1, 1) * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", source, "-map_metadata", "-1", "-fflags", "+bitexact", *options, OUTPUT / f"{name}.{extension}"], check=True)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for sound, make in SOUNDS.items():
        take, peak = make()
        encode(sound, take / np.max(np.abs(take)) * peak, "wav", [])
    music = np.stack(compose(), axis=1)
    encode("music", music / np.max(np.abs(music)) * .7, "m4a", ["-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart"])
