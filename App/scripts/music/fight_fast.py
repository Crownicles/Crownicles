"""Croisons le fer, on trial: the same duel, told by a village brass band which has drunk. D minor, eight very fast quavers."""

import re


def below(tune):
    """The same an octave down."""
    return [re.sub(r"(\d):", lambda octave: f"{int(octave[1]) - 1}:", bar) for bar in tune]


# The fourth again, but nobody waits for it to land.
TUNE = [
    "'A4:1 'D5:2 'D5:1 'E5:1 'F5:1 'E5:1 'D5:1", "'C#5:1 'E5:2 'C#5:1 'A4:2 r:2", "'A4:1 'D5:2 'D5:1 'E5:1 'F5:1 'G5:1 'F5:1", "'A5:3 'G5:1 'F5:2 'E5:2",
    "'Bb5:1 'A5:1 'G5:1 'Bb5:2 'A5:1 'G5:2", "'A5:1 'G5:1 'F5:1 'A5:2 'G5:1 'F5:2", "'G5:1 'F5:1 'E5:1 'F5:1 'G5:1 'F5:1 'E5:1 'C#5:1", "'D5:2 r:1 'A4:1 'D5:2 r:2",
]
TUNE_CHORDS = ["Dm", "A7", "Dm", "Dm A7", "Gm", "Dm", "A7", "Dm"]
RUN = [
    "'D5:1 C#5:1 'D5:1 E5:1 'F5:1 E5:1 'D5:1 A4:1", "'A4:1 C#5:1 'E5:1 G5:1 'F5:1 E5:1 'C#5:1 r:1", "'D5:1 E5:1 'F5:1 G5:1 'A5:1 G5:1 'F5:1 D5:1", "'A5:2 'G#5:1 A5:1 'F5:2 'E5:1 r:1",
    "'G5:1 F#5:1 'G5:1 A5:1 'Bb5:1 A5:1 'G5:1 D5:1", "'F5:1 E5:1 'F5:1 G5:1 'A5:1 F5:1 'D5:1 r:1", "'E5:1 F5:1 'E5:1 D5:1 'C#5:1 Bb4:1 'A4:1 C#5:1", "'D5:2 r:1 'A4:1 'D5:2 r:2",
]
# In the holes of the clarinet, the trumpets cannot keep quiet.
HECKLE = [
    "r:3 'D5:1 r:2 'F5:1 r:1", "r:3 'C#5:1 r:2 'E5:1 r:1", "r:3 'D5:1 r:2 'A5:1 r:1", "r:8", "r:3 'G5:1 r:2 'Bb5:1 r:1", "r:3 'F5:1 r:2 'A5:1 r:1", "r:3 'E5:1 r:4", "'D5:1 r:2 'A4:1 'D5:1 r:3",
]
PUNCHES = [
    "'D3:1 r:2 'D3:1 r:2 'A2:1 r:1", "'A2:1 r:2 'A2:1 r:2 'E3:1 r:1", "'D3:1 r:2 'D3:1 r:2 'F3:1 r:1", "'D3:1 r:2 'D3:1 'A2:1 r:1 'A2:1 r:1",
    "'G2:1 r:2 'G2:1 r:2 'D3:1 r:1", "'D3:1 r:2 'D3:1 r:2 'A2:1 r:1", "'A2:1 r:2 'A2:1 r:2 'C#3:1 r:1", "'D3:1 r:2 'A2:1 'D3:1 r:3",
]
TUBA = [
    "'D2:1 r:1 'A2:1 r:1 'D2:1 r:1 'A2:1 r:1", "'A2:1 r:1 'E2:1 r:1 'A2:1 r:1 'C#3:1 r:1", "'D2:1 r:1 'A2:1 r:1 'D3:1 r:1 'A2:1 r:1", "'D2:1 r:1 'A2:1 r:1 'A2:1 r:1 'E2:1 r:1",
    "'G2:1 r:1 'D2:1 r:1 'G2:1 r:1 'Bb2:1 r:1", "'D2:1 r:1 'A2:1 r:1 'D2:1 r:1 'F2:1 r:1", "'A2:1 r:1 'E2:1 r:1 'A2:1 'B2:1 'C#3:1 r:1", "'D2:1 r:2 'A2:1 'D2:1 r:3",
]

# The riff: everything low, together, with holes to put one's foot in.
RIFF = [
    "'D4:1 'D4:1 r:1 'F4:1 r:1 'D4:1 'G4:1 'F4:1", "'D4:1 'D4:1 r:1 'C4:1 r:1 'A3:1 'C4:1 'D4:1", "'Bb3:1 'Bb3:1 r:1 'D4:1 r:1 'F4:1 'G4:1 'F4:1", "'E4:3 'C#4:1 'A3:2 r:2",
    "'D4:1 'D4:1 r:1 'F4:1 r:1 'D4:1 'G4:1 'F4:1", "'D4:1 'D4:1 r:1 'A4:1 r:1 'F4:1 'D4:1 'C4:1", "'G4:1 'G4:1 r:1 'Bb4:1 r:1 'G4:1 'F4:1 'D4:1", "'E4:1 'E4:1 r:1 'G4:1 'E4:2 'C#4:1 r:1",
]
RIFF_CHORDS = ["Dm", "Dm", "Bb", "A7", "Dm", "Dm", "Gm", "A7"]
RIFF_LOW = below(RIFF)
CALLS = ["r:8"] * 4 + ["r:4 'A5:2 'F5:2", "'A5:1 'G5:1 'F5:2 r:4", "r:4 'Bb5:2 'G5:2", "'A5:3 r:5"]

# Only hands, drums and strings; then a trumpet runs back in.
HANDS_CHORDS = ["Dm", "Dm", "Bb", "A7", "Dm"]
RUN_IN = ["r:8", "r:8", "r:8", "r:4 'A4:1 'B4:1 'C#5:1 'E5:1", "'D5:1 r:7"]
RUN_IN_LOW = ["r:8", "r:6 'F3:1 'D3:1", "'Bb2:1 r:7", "'A2:1 r:3 'A2:1 'B2:1 'C#3:1 'E3:1", "'D3:1 r:7"]

# F major, at a gallop: they think it is won.
BRAVADO = [
    "'C5:1 'F5:2 'G5:1 'A5:2 'F5:2", "'G5:3 'E5:1 'C5:2 r:2", "'D5:1 'F5:2 'G5:1 'A5:2 'F5:2", "'Bb5:3 'A5:1 'F5:2 r:2",
    "'C5:1 'F5:2 'A5:1 'C6:3 r:1", "'Bb5:1 'A5:1 'G5:2 'E5:2 'C5:2", "'Bb5:2 'A5:1 'G5:1 'F5:1 'D5:1 'G5:2", "'A5:2 'G5:1 'F5:1 'E5:1 'C#5:1 'A4:1 r:1",
]
BRAVADO_CHORDS = ["F", "C", "Dm", "Bb", "F", "C", "Gm", "A7"]
SHOULDERS = [
    "'A4:4 'C5:2 'A4:2", "'E4:4 'G4:2 r:2", "'F4:4 'A4:2 'F4:2", "'D4:4 'Bb4:2 r:2", "'A4:4 'C5:3 r:1", "'G4:4 'E4:2 'G4:2", "'D4:4 'Bb4:2 'D4:2", "'C#4:4 'E4:2 'G4:1 r:1",
]
BRAVADO_TUBA = [
    "'F2:1 r:1 'C3:1 r:1 'F2:1 r:1 'A2:1 r:1", "'C3:1 r:1 'G2:1 r:1 'C3:1 r:1 'G2:1 r:1", "'D2:1 r:1 'A2:1 r:1 'D3:1 r:1 'A2:1 r:1", "'Bb2:1 r:1 'F2:1 r:1 'Bb2:1 r:1 'D3:1 r:1",
    "'F2:1 r:1 'C3:1 r:1 'F2:1 r:1 'A2:1 r:1", "'C3:1 r:1 'G2:1 r:1 'E2:1 r:1 'C3:1 r:1", "'G2:1 r:1 'D2:1 r:1 'Bb2:1 r:1 'G2:1 r:1", "'A2:1 r:1 'E2:1 r:1 'A2:1 'B2:1 'C#3:1 r:1",
]

# It starts as a joke, a bit slow, and each time round somebody pushes harder.
ROUND = ["'D4:2 'A4:2 'G4:1 F4:1 'E4:2", "'F4:1 E4:1 'D4:2 'A3:2 r:2", "'G4:2 'Bb4:2 'A4:1 G4:1 'F4:2", "'E4:2 'C#4:2 'A3:2 r:2"]
ROUND_TWO = ["'D4:1 E4:1 'A4:2 'G4:1 F4:1 'E4:2", "'F4:1 E4:1 'D4:1 C#4:1 'D4:2 'A4:2", "'Bb4:1 A4:1 'Bb4:2 'A4:1 G4:1 'F4:2", "'E4:1 F4:1 'E4:1 D4:1 'C#4:1 r:1 'A4:1 C#5:1"]
ROUND_THREE = ["'D5:2 'A5:2 'G5:1 F5:1 'E5:2", "'F5:1 E5:1 'D5:1 C#5:1 'D5:2 'A5:2", "'Bb5:1 A5:1 'Bb5:2 'A5:1 G5:1 'F5:2", "'E5:1 F5:1 'E5:1 D5:1 'C#5:1 r:1 'A4:1 C#5:1"]
ROUND_LAST = ["'D5:1 'D5:1 'A5:2 'G5:1 'F5:1 'E5:2", "'F5:1 'E5:1 'D5:1 'C#5:1 'D5:2 'A5:2", "'Bb5:1 'A5:1 'Bb5:2 'A5:1 'G5:1 'F5:2", "'E5:1 'F5:1 'E5:1 'D5:1 'C#5:1 'E5:1 'G5:1 'E5:1", "'D5:1 r:7"]
ROUND_CHORDS = ["Dm", "Dm", "Gm", "A7"]
ROUND_TUBA = [TUBA[0], TUBA[2], TUBA[4], TUBA[6]]

BASS = {"Dm": ((0, "D2", 1), (2, "A1", 1), (4, "D2", 1), (6, "A1", 1)), "A7": ((0, "A1", 1), (2, "E2", 1), (4, "A1", 1), (6, "E2", 1)), "Gm": ((0, "G1", 1), (2, "D2", 1), (4, "G1", 1), (6, "D2", 1)),
        "Bb": ((0, "Bb1", 1), (2, "F2", 1), (4, "Bb1", 1), (6, "F2", 1)), "F": ((0, "F1", 1), (2, "C2", 1), (4, "F1", 1), (6, "C2", 1)), "C": ((0, "C2", 1), (2, "G1", 1), (4, "C2", 1), (6, "G1", 1))}


def beat(kicks, snares, hats=(0, 2, 4, 6), more=()):
    return tuple((quaver, "kick", .9 if quaver == 0 else .75) for quaver in kicks) + tuple((quaver, "snare", .85 if quaver in (2, 6) else .5) for quaver in snares) \
        + tuple((quaver, "hat", .7 if quaver % 4 == 0 else .5) for quaver in hats) + tuple(more)


CRASH = ((0, "crash", .8),)
FILL = ((4, "mid", .7), (5, "mid", .75), (6, "low", .85), (7, "low", .95))
DRIVE = [beat((0, 4), (2, 6), more=CRASH), beat((0, 3, 4), (2, 6)), beat((0, 4), (2, 6)), beat((0, 3, 4), (2, 6, 7)),
         beat((0, 4), (2, 6)), beat((0, 3, 4), (2, 6)), beat((0, 4, 5), (2, 6)), beat((0, 3), (2,), (0, 2), FILL)]
# Bass drum on every beat, snare on every one between: there is nowhere faster to go.
CHASE = [beat((0, 2, 4, 6), (1, 3, 5, 7), (), CRASH), beat((0, 2, 4, 6), (1, 3, 5, 7), ()), beat((0, 2, 4, 6), (1, 3, 5, 7), ()), beat((0, 2, 4, 6), (1, 3, 5, 6, 7), ()),
         beat((0, 2, 4, 6), (1, 3, 5, 7), (), CRASH), beat((0, 2, 4, 6), (1, 3, 5, 7), ()), beat((0, 2, 4, 6), (1, 3, 5, 7), ()), beat((0, 3), (1,), (), FILL)]
STOMP = [beat((0, 1, 3), (4,), (0, 2, 4, 6), CRASH), beat((0, 1, 3), (4, 7)), beat((0, 1, 3), (4,)), beat((0,), (3, 4), (0, 2), ((6, "low", .8), (7, "low", .9)))]
CLAPS = [((0, "kick", .8), (2, "clap", .9), (3, "clap", .7), (6, "clap", .95)), ((0, "kick", .8), (2, "clap", .9), (4, "kick", .6), (6, "clap", .9), (7, "clap", .7)),
         ((0, "kick", .8), (2, "clap", .9), (3, "clap", .7), (5, "low", .6), (6, "clap", .95)), ((0, "kick", .9), (2, "snare", .6), (3, "snare", .65), (4, "snare", .7), (5, "snare", .75), (6, "snare", .85), (7, "snare", .95)),
         ((0, "kick", 1), (0, "crash", .9))]
TIPTOE = [((0, "stick", .8), (2, "stick", .6), (4, "stick", .75), (6, "stick", .6)), ((0, "stick", .8), (2, "stick", .6), (4, "stick", .75), (6, "stick", .6), (7, "stick", .5))]

PIECE = {
    "bar": 8, "loudness": -15.5, "sway": .12, "hall": .9, "bass": BASS,
    "stage": {"guitar": (-.45, .08), "horns": (-.2, .2), "trombones": (.35, .18), "trumpets": (.12, .18), "tuba": (.3, .12), "flute": (.35, .18), "clarinet": (-.15, .15), "bass": (-.05, .05), "drums": (.02, .1)},
    "levels": {"guitar": -20, "horns": -21, "trombones": -22, "trumpets": -20, "tuba": -22.5, "flute": -23, "clarinet": -20.5, "bass": -22.5, "drums": -18},
    "blocks": [
        {"opening": True, "sections": [
            {"trumpets": TUNE, "trombones": PUNCHES, "tuba": TUBA, "behind": ("trombones",), "chords": TUNE_CHORDS, "pickings": "slash", "drums": DRIVE, "loudness": .92, "pulse": 172},
            {"clarinet": RUN, "trumpets": HECKLE, "trombones": PUNCHES, "tuba": TUBA, "behind": ("trombones", "trumpets"), "chords": TUNE_CHORDS, "pickings": "slash slash2", "drums": CHASE,
             "loudness": (.88, 1), "pulse": 174},
        ]},
        {"sections": [
            {"horns": RIFF, "trombones": RIFF_LOW, "trumpets": CALLS, "behind": (), "chords": RIFF_CHORDS, "pickings": "slash2", "bass": True, "drums": STOMP, "loudness": .95, "pulse": 164},
            {"trumpets": RUN_IN, "trombones": RUN_IN_LOW, "behind": (), "chords": HANDS_CHORDS, "pickings": "slash slash slash slash stop", "drums": CLAPS, "loudness": (.8, 1), "pulse": 168},
        ]},
        {"sections": [
            {"trumpets": BRAVADO, "horns": SHOULDERS, "tuba": BRAVADO_TUBA, "behind": ("horns",), "chords": BRAVADO_CHORDS, "pickings": "slash", "drums": DRIVE, "loudness": .94, "pulse": 174},
            {"trumpets": TUNE, "clarinet": below(TUNE[:4]) + RUN[4:], "flute": ["r:8"] * 4 + RUN[4:], "trombones": PUNCHES, "tuba": TUBA, "behind": ("flute", "trombones"), "chords": TUNE_CHORDS, "pickings": "slash2 slash", "drums": CHASE,
             "loudness": (.95, 1.05), "pulse": 178},
        ]},
        {"sections": [
            {"clarinet": ROUND, "chords": ROUND_CHORDS, "pickings": "slash", "drums": TIPTOE, "loudness": .72, "pulse": 132},
            {"clarinet": ROUND_TWO, "tuba": ROUND_TUBA, "chords": ROUND_CHORDS, "pickings": "slash", "drums": CLAPS[:3], "loudness": .82, "pulse": 148},
            {"clarinet": ROUND_THREE, "flute": ROUND_THREE, "tuba": ROUND_TUBA, "behind": ("flute",), "chords": ROUND_CHORDS, "pickings": "slash slash2", "drums": DRIVE[:3] + DRIVE[7:], "loudness": .92, "pulse": 166},
            {"trumpets": ROUND_LAST, "clarinet": ROUND_THREE + ["'D5:1 r:7"], "tuba": ROUND_TUBA + ["'D2:1 r:7"], "trombones": [PUNCHES[0], PUNCHES[2], PUNCHES[4], PUNCHES[6], "'D3:1 r:7"],
             "behind": ("trombones",), "chords": ROUND_CHORDS + ["Dm"], "pickings": "slash2 slash2 slash2 slash2 stop", "drums": CHASE[:4] + CLAPS[4:], "loudness": 1.05, "pulse": 184},
        ]},
    ],
}
