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

# Nobody won: the two of them look at each other, and the last chord asks a question.
DRAW = [
    (0, 2, "D3", .6), (0, 5, "A4", .75), (.2, 3, "A3", .4), (.4, 5, "G4", .65), (.6, 4, "D4", .4), (.8, 1, "B2", .5), (.8, 5, "F#4", .65),
    *roll(1.25, ((1, "A2"), (2, "E3"), (3, "A3"), (4, "D4"), (5, "E4")), .7, .04),
]

# These three are heard over the music: only the notes it always shares, so that they belong to it.
SUCCESSES = (
    [(0, 2, "D3", .4), (0, 4, "D4", .6), (.1, 5, "A4", .7), (.21, 5, "D5", .9)],
    [(0, 1, "A2", .4), (0, 3, "A3", .6), (.1, 4, "E4", .7), (.21, 5, "A4", .9)],
    [(0, 2, "D3", .4), (0, 4, "A4", .6), (.1, 5, "D5", .75), (.21, 5, "E5", .85)],
)
SEALED = [(0, 2, "D3", .5), (0, 3, "A3", .4), (.12, 4, "A4", .7), (.24, 5, "D5", .8), (.38, 5, "E5", .9)]
FOUND = [(0, 2, "D3", .5), (.075, 3, "A3", .5), (.15, 4, "D4", .55), (.225, 4, "A4", .65), (.31, 5, "D5", .75), (.42, 5, "E5", .85), (.58, 5, "A5", .6)]


# One step of the thumb under a tremolo, in seconds.
BEAT = .3


def arpeggio(moment, quaver, chord, loudness):
    """The fingers go up the strings of a chord, one after the other: thumb, index, middle."""
    return [(moment + k * quaver, *string, loudness * (1 if k == 0 else .68)) for k, string in enumerate(chord)]


def there_and_back(chord):
    return (*chord, *chord[-2:0:-1])


def tremolo(moment, chord, notes, loudness):
    """The great secret of the classical guitar: the thumb walks on the chord while three fingers never leave the high string alone."""
    tune = []
    for k, note in enumerate(notes):
        start, strength = moment + k * BEAT, loudness * (.8 + .2 * k / len(notes))
        tune.append((start, *chord[k % len(chord)], .8 * strength))
        tune += [(start + finger * BEAT / 4, 5, note, strength * (.62 + .06 * finger)) for finger in (1, 2, 3)]
    return tune


# What is rare is told by a tune of its own, a thing or a beast alike, and the rarer, the further it goes from home before it comes back.
# Three chords climbed two steps at a time, and a star at the top.
EPIC = [
    *arpeggio(0, .13, ((2, "D3"), (3, "A3"), (4, "D4"), (5, "A4")), .7), *arpeggio(.52, .13, ((0, "G2"), (3, "B3"), (4, "D4"), (5, "B4")), .75),
    *arpeggio(1.04, .13, ((1, "A2"), (3, "A3"), (4, "E4"), (5, "C#5")), .85), *roll(1.58, D_MAJOR, .95), (2, 5, "F#5", .8), (2.22, 5, "A5", .7),
]

# It begins as an old story, in B minor, remembers the theme on the way, and ends in full sun.
LEGENDARY = [
    *arpeggio(0, .14, there_and_back(((1, "B2"), (2, "F#3"), (3, "B3"), (4, "D4"))), .6), (0, 5, "F#5", .7), (.56, 5, "E5", .5),
    *arpeggio(.84, .14, there_and_back(((0, "G2"), (2, "D3"), (3, "G3"), (4, "B3"))), .65), (.84, 5, "D5", .75), (1.4, 5, "E5", .55),
    *arpeggio(1.68, .14, there_and_back(((1, "A2"), (2, "E3"), (3, "A3"), (4, "C#4"))), .7), (1.68, 5, "E5", .75), (2.1, 5, "F#5", .65), (2.31, 5, "G5", .75),
    *roll(2.6, ((1, "A2"), (2, "D3"), (3, "A3"), (4, "D4"), (5, "F#5")), 1, .02),
    (3.02, 4, "A4", .7), (3.14, 5, "D5", .8), (3.26, 5, "E5", .8), (3.38, 5, "F#5", .9), *roll(3.62, ((1, "A2"), (2, "D3"), (3, "A3"), (4, "F#4"), (5, "A5")), .95, .035),
]

# Nobody knows where it comes from: a bare fifth, then two chords which do not belong here, each a step nearer, and D as if for the first time.
MYTHICAL = [
    (0, 2, "D3", .5), (.18, 3, "A3", .45), (.36, 4, "D4", .45), (.54, 5, "A4", .5),
    *tremolo(.95, ((1, "Bb2"), (3, "Bb3"), (4, "D4")), ("D5", "D5", "F5"), .6), *tremolo(1.85, ((1, "C3"), (3, "G3"), (4, "E4")), ("E5", "E5", "G5"), .72),
    *tremolo(2.75, ((2, "D3"), (3, "A3"), (4, "F#4")), ("F#5", "F#5", "A5", "A5"), .88),
    *roll(3.98, ((1, "A2"), (2, "D3"), (3, "A3"), (4, "D4"), (5, "F#5")), 1, .018), (4.5, 5, "A5", .8), (4.72, 4, "F#4", .5), (4.94, 5, "D5", .7),
    *roll(5.3, ((1, "A2"), (2, "D3"), (3, "A3"), (4, "F#4"), (5, "D5")), .6, .07),
]


# A pet lets itself be stroked four times, and sulks at the fifth (`PET_PATIENCE`): each stroke is told one step higher, on the notes every music shares.
LADDER = (("A3", 3), ("D4", 4), ("E4", 4), ("A4", 5), ("D5", 5), ("E5", 5), ("A5", 5))
STROKES = 4


def rung(step, above=0):
    note, string = LADDER[min(step + above, len(LADDER) - 1)]
    return string, note


# The six manners of `PetDance`: a species always answers a stroke with the same one, in the time its emblem moves.
CARESSES = {
    "nuzzle": lambda k: [(0, *rung(k), .7), (.13, *rung(k, 1), .5), (.26, *rung(k), .55)],
    "purr": lambda k: [(.075 * n, *rung(k), .34 + .06 * (3 - abs(n - 3))) for n in range(7)],
    "wag": lambda k: [(.11 * n, *rung(k, n % 2), .65 - .07 * n) for n in range(5)],
    "stretch": lambda k: [(0, 2, "D3", .4), (.1, *rung(k), .5), (.28, *rung(k, 1), .6), (.5, *rung(k, 2), .7)],
    "melt": lambda k: [(0, *rung(k, 2), .6), (.17, *rung(k, 1), .5), (.38, *rung(k), .6), (.38, 2, "D3", .3)],
    "lean": lambda k: [(0, *rung(k), .7), (.02, 2, "A2" if k % 2 else "D3", .35), (.24, *rung(k, 2), .45)],
}

# One stroke too many: it looks away.
SULK = [(0, 1, "A2", .8), (.02, 2, "D3", .4), (.2, 1, "E3", .45), (.36, 1, "D3", .75)]


# Home again: it bounds twice, and each note is a paw touching the ground (`TRIUMPH_FRAMES`, 760 ms a hop).
HOP = .76
TRIUMPHS = (
    [(0, 3, "A3", .5), (.3, 4, "D4", .7), (.61, 4, "E4", .6), (HOP, 3, "A3", .5), (HOP + .3, 5, "A4", .8), (HOP + .61, 5, "D5", .9), (HOP + .61, 2, "D3", .45)],
    [(0, 2, "D3", .5), (.3, 4, "E4", .7), (.61, 5, "A4", .6), (HOP, 2, "D3", .5), (HOP + .3, 5, "D5", .8), (HOP + .61, 5, "E5", .85), (HOP + .61, 3, "A3", .45)],
    [(0, 3, "A3", .5), (.3, 5, "A4", .7), (.61, 4, "D4", .55), (HOP, 3, "A3", .5), (HOP + .3, 5, "E5", .8), (HOP + .61, 5, "D5", .9), (HOP + .61, 2, "D3", .45)],
)

# Neither good nor bad: it tilts its head, and so does the last note.
PUZZLED = ([(0, 4, "D4", .6), (.2, 4, "E4", .55), (.62, 5, "A4", .5)], [(0, 3, "A3", .6), (.2, 4, "D4", .55), (.62, 4, "E4", .5)])

# Let down: the head goes lower and lower, for as long as the heart breaks over it.
LET_DOWN = ([(0, 5, "A4", .6), (.28, 4, "E4", .55), (.62, 4, "D4", .5), (1.05, 3, "A3", .55)], [(0, 4, "E4", .6), (.28, 4, "D4", .55), (.62, 3, "A3", .5), (1.05, 2, "D3", .55)])

# Off it trots, two notes by two, higher and fainter until it is out of hearing.
LEAVING = tuple([(k * .27 + (k % 2) * -.16, string, note, .6 * .8 ** k) for k, (string, note) in enumerate(road)] for road in (
    ((4, "D4"), (4, "E4"), (5, "A4"), (4, "E4"), (5, "A4"), (5, "D5")),
    ((3, "A3"), (4, "E4"), (4, "D4"), (5, "A4"), (5, "D5"), (5, "E5")),
    ((4, "E4"), (5, "A4"), (4, "D4"), (5, "A4"), (5, "E5"), (5, "D5")),
))


def feast(encores):
    """Each turn of the dance is told again one step higher: the better the meal, the longer it goes."""
    return [(turn * HOP + moment, *rung(turn, above), loudness * (1 + .08 * turn)) for turn in range(encores) for moment, above, loudness in ((0, 0, .5), (.3, 1, .6), (.42, 2, .5), (.61, 3, .7))]


def play(tune, seconds, distance=.16):
    """The same dice as the other sounds: the same bag always gives the same files."""
    orchestra.RANDOM.bit_generator.state = np.random.default_rng(int(DICE.integers(1 << 32))).bit_generator.state
    player = orchestra.Guitarist(seconds)
    for moment, string, note, loudness in tune:
        player.pluck(string, note, moment + .01, loudness)
    sound = orchestra.mix({"guitar": player.play()}, {"guitar": (0, distance)}, {"guitar": -20}, 1.3).mean(axis=1)
    return fade_out(sound / np.max(np.abs(sound)), .9)
