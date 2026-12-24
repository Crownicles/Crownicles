"""The small tunes of the great moments, played on the guitar of the music, in its stone hall.

Each line is (moment, string from the lowest, note, loudness). A string holds one note at a time: the next one silences it.
"""
import sys
from pathlib import Path

import numpy as np

from matter import DICE, fade_out

sys.path.append(str(Path(__file__).resolve().parents[1] / "music"))
import orchestra  # noqa: E402


def roll(moment, notes, loudness, lag=.022):
    """The thumb goes through a chord, from the lowest string to the highest."""
    return [(moment + k * lag, string, note, loudness * (.82 + .18 * k / len(notes))) for k, (string, note) in enumerate(notes)]


D_MAJOR = ((2, "D3"), (3, "A3"), (4, "F#4"), (5, "D5"))

# The theme sets off as on the road, and comes home at once.
CELEBRATION = [
    (0, 4, "A4", .6), (.16, 2, "D3", .6), (.16, 5, "D5", .85), (.31, 3, "A3", .4), (.46, 4, "F#4", .4), (.61, 5, "E5", .75),
    (.76, 1, "A2", .5), (.76, 5, "F#5", .95), (.91, 3, "A3", .4), (1.06, 5, "E5", .7), *roll(1.25, D_MAJOR, .85), (1.7, 5, "A5", .4),
]

# Two steps, a leap, and the crowd stands up: G, A, then D and the first notes of the theme sung over it.
VICTORY = [
    *roll(0, ((0, "G2"), (1, "B2"), (2, "D3"), (3, "G3"), (4, "D4"), (5, "G4")), .7, .012), *roll(.28, ((2, "D3"), (3, "G3"), (4, "D4"), (5, "G4")), .55, .01),
    *roll(.42, ((1, "A2"), (2, "E3"), (3, "A3"), (4, "C#4"), (5, "A4")), .85, .012), *roll(.84, ((1, "A2"), (2, "D3"), (3, "A3"), (4, "D4"), (5, "F#4")), .95, .014),
    (1.12, 5, "A4", .7), (1.28, 5, "D5", .85), (1.44, 5, "E5", .8), (1.6, 2, "D3", .6), (1.6, 5, "F#5", 1), (1.76, 3, "A3", .4), (1.92, 5, "E5", .7), *roll(2.12, D_MAJOR, .9, .03),
]

# D minor, one step lower each time, and the last one hesitates.
DEFEAT = [
    (0, 2, "D3", .5), (0, 5, "A4", .7), (.15, 3, "A3", .35), (.32, 5, "G4", .6), (.64, 1, "Bb2", .5), (.64, 5, "F4", .65), (.8, 2, "D3", .3),
    (1, 1, "A2", .5), (1, 5, "E4", .6), (1.18, 3, "C#4", .35), *roll(1.5, ((1, "A2"), (2, "D3"), (3, "A3"), (4, "D4"), (5, "F4")), .55, .055),
]

# These three are heard over the music: only the notes it always shares, so that they belong to it.
SUCCESSES = (
    [(0, 2, "D3", .4), (0, 4, "D4", .6), (.1, 5, "A4", .7), (.21, 5, "D5", .9)],
    [(0, 1, "A2", .4), (0, 3, "A3", .6), (.1, 4, "E4", .7), (.21, 5, "A4", .9)],
    [(0, 2, "D3", .4), (0, 4, "A4", .6), (.1, 5, "D5", .75), (.21, 5, "E5", .85)],
)
SEALED = [(0, 2, "D3", .5), (0, 3, "A3", .4), (.12, 4, "A4", .7), (.24, 5, "D5", .8), (.38, 5, "E5", .9)]
FOUND = [(0, 2, "D3", .5), (.075, 3, "A3", .5), (.15, 4, "D4", .55), (.225, 4, "A4", .65), (.31, 5, "D5", .75), (.42, 5, "E5", .85), (.58, 5, "A5", .6)]


def play(tune, seconds, distance=.16):
    """The same dice as the other sounds: the same bag always gives the same files."""
    orchestra.RANDOM.bit_generator.state = np.random.default_rng(int(DICE.integers(1 << 32))).bit_generator.state
    player = orchestra.Guitarist(seconds)
    for moment, string, note, loudness in tune:
        player.pluck(string, note, moment + .01, loudness)
    sound = orchestra.mix({"guitar": player.play()}, {"guitar": (0, distance)}, {"guitar": -20}, 1.3).mean(axis=1)
    return fade_out(sound / np.max(np.abs(sound)), .9)
