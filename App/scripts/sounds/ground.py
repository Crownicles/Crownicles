"""The feet of the traveller: the only sounds which are recorded, for no computation ever walked convincingly.

They come from the Impact Sounds of Kenney (kenney.nl), in the public domain (CC0): see `recorded/License.txt`.
"""
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np

from matter import DICE, RATE, fade_out, lowpass, unit

RECORDED = Path(__file__).resolve().parent / "recorded"
TAKES = 5

# What each ground is made of, how much slower it is played, and what it leaves of the treble: sand is a heavier, duller snow.
GROUNDS = {
    "earth": ("carpet", 1, None),
    "stone": ("concrete", 1, None),
    "grass": ("grass", 1, None),
    "sand": ("snow", 1.18, 1300),
    "snow": ("snow", 1, None),
}
LONGEST = .32

# The traveller of the app comes down on the road every 220 ms: `DEPARTURE_MOTION` and `TRAVEL_DASH`, twice their stride.
STRIDE = .22


@lru_cache(maxsize=None)
def footstep(ground, take):
    """From the moment the foot lands, and as strong as the others."""
    surface, slower, dull = GROUNDS[ground]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", RECORDED / f"footstep_{surface}_{take:03}.ogg", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    sound = np.frombuffer(raw, np.float32).astype(float)
    sound = np.interp(np.arange(0, len(sound) - 1, 1 / slower), np.arange(len(sound)), sound)
    if dull:
        sound = lowpass(sound, dull, 2)
    level = np.convolve(np.abs(sound), np.ones(100) / 100, "same")
    landed = max(int(np.argmax(level > .12 * np.max(level))) - 60, 0)
    sound = fade_out(sound[landed:landed + int(LONGEST * RATE)], .06)
    return unit(sound) / np.sqrt(np.mean(sound[:int(.12 * RATE)] ** 2) / np.max(np.abs(sound)) ** 2) * .2


# A small beast weighs little: the same steps, quicker, thinner, and four of them where a man takes one.
PAW = 1.75
TROT = (0, .075, .19, .265)


def paws(ground, strides=3, pace=.36):
    """Off it trots, two by two, and is soon out of hearing."""
    trot = []
    for k in range(strides):
        for beat in TROT:
            whole = footstep(ground, int(DICE.integers(TAKES)))
            quick = np.interp(np.arange(0, len(whole) - 1, PAW * DICE.uniform(.95, 1.06)), np.arange(len(whole)), whole)
            trot.append((k * pace + beat + DICE.uniform(0, .008), .42 ** (k + beat / pace) * DICE.uniform(.8, 1), fade_out(quick, .03)))
    return trot


def feet(ground, count, pace, far):
    """Left, right, the first one stride away, never the same foot twice in a row; at the last one, `far` is what remains of the first."""
    order = DICE.permutation(TAKES)
    return [(STRIDE + pace * k + DICE.uniform(-.006, .006), far ** (k / (count - 1)) * DICE.uniform(.88, 1), footstep(ground, int(order[k % TAKES]))) for k in range(count)]
