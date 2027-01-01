"""Writes the sounds of the app: `python3 scripts/sounds [name...]` (numpy, scipy, ffmpeg and the instruments of GarageBand needed).

Each file holds several takes of the same gesture, one after the other; `takes.json` tells where each one starts and ends, in seconds.
"""
import inspect
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, resample_poly

from bag import BAG
from matter import DICE, RATE, fade_out, highpass

OUTPUT = Path(__file__).resolve().parents[2] / "assets" / "audio"
SILENCE = .25

# Nothing is heard above 16 kHz in these sounds: written so, the files are a quarter lighter.
WRITTEN_RATE = 32000
INAUDIBLE = 10 ** (-52 / 20)
CEILING = .9


def as_heard(signal):
    """The K weighting of loudness meters (ITU-R BS.1770, 44.1 kHz): the ear, not the wave."""
    shelf = lfilter((1.5308412300498355, -2.6509799951536985, 1.1690790799210682), (1, -1.6636551132560204, .7125954280732254), signal)
    return lfilter((1, -2, 1), (1, -1.9891696736297957, .9891990357870394), shelf)


def loudness(signal, window=.125):
    count = int(window * RATE)
    power = np.convolve(np.pad(as_heard(signal), (0, count)) ** 2, np.ones(count) / count, "valid")
    return -.691 + 10 * np.log10(np.max(power) + 1e-15)


def trimmed(signal):
    """Nothing before the sound, or it would be late; nothing after what can still be heard."""
    level = np.abs(signal) / np.max(np.abs(signal))
    heard = np.flatnonzero(level > INAUDIBLE)
    start = max(np.flatnonzero(level > .004)[0] - 8, 0)
    return fade_out(signal[start:min(heard[-1] + int(.03 * RATE), len(signal))], .03)


def throw(name, take):
    DICE.bit_generator.state = np.random.default_rng([*name.encode(), take]).bit_generator.state


def record(name):
    make, count, level = BAG[name]
    takes = []
    for index in range(count):
        throw(name, index)
        raw = make(index) if any(given.default is given.empty for given in inspect.signature(make).parameters.values()) else make()
        take = trimmed(highpass(raw, 70, 2))
        take *= 10 ** ((level - loudness(take)) / 20)
        peak = np.max(np.abs(take))
        if peak > CEILING:
            print(f"{name}: take {index} needs {20 * np.log10(peak / CEILING):.1f} dB less")
            take *= CEILING / peak
        takes.append(take)
    return takes


def write(name, takes):
    tape, marks, moment = [], [], 0
    for take in takes:
        marks.append({"start": round(moment / RATE, 4), "end": round((moment + len(take)) / RATE, 4)})
        tape += [take, np.zeros(int(SILENCE * RATE))]
        moment += len(take) + int(SILENCE * RATE)
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "takes.wav"
        wavfile.write(source, WRITTEN_RATE, (resample_poly(np.concatenate(tape), WRITTEN_RATE // 100, RATE // 100) * 32767).round().clip(-32768, 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", source, "-map_metadata", "-1", "-fflags", "+bitexact", OUTPUT / f"{name}.wav"], check=True)
    return marks


if __name__ == "__main__":
    asked = sys.argv[1:] or list(BAG)
    ledger = OUTPUT / "takes.json"
    known = json.loads(ledger.read_text()) if ledger.exists() else {}
    known.update({name: write(name, record(name)) for name in asked})
    ledger.write_text(json.dumps({name: known[name] for name in BAG if name in known}, indent="\t") + "\n")
