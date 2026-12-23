"""Writes the sounds of the app: `python3 scripts/compose-sounds.py` (numpy, scipy and ffmpeg needed).

Everything comes from one plucked nylon string and a little wood, in D like the music, so that they never clash.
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


class Tape:
    def __init__(self, seconds):
        self.audio = np.zeros((int(seconds * RATE), 2))

    def lay(self, tone, moment, gain, pan):
        start = max(int(moment * RATE), 0)
        tone = tone[:len(self.audio) - start]
        angle = (pan + 1) * np.pi / 4
        self.audio[start:start + len(tone), 0] += tone * gain * np.cos(angle)
        self.audio[start:start + len(tone), 1] += tone * gain * np.sin(angle)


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


def encode(name, channels):
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "take.wav"
        wavfile.write(source, RATE, (np.clip(channels, -1, 1) * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", source, "-map_metadata", "-1", "-fflags", "+bitexact", OUTPUT / f"{name}.wav"], check=True)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for sound, make in SOUNDS.items():
        take, peak = make()
        encode(sound, take / np.max(np.abs(take)) * peak)
