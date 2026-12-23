"""Sous les arbres: the theme in D minor, slowly, by a clarinet that is not sure of the way. Three in a bar, six quavers."""

LOST = [
    "D4:3 E4:1 F4:2", "E4:2 D4:1 Bb3:3", "A3:5 r:1", "r:4 'A3:2",
    "D4:3 E4:1 F4:2", "'G4:2 F4:1 E4:3", "C#4:3 D4:1 E4:2", "D4:5 r:1",
]
LOST_CHORDS = ["Dm", "Bb", "Dm/A", "A", "Dm", "C", "A7", "Dm"]

# Something answers from far away, and the ground gives way one step at a time under it.
FAR = [
    "'A5:4 F5:2", "E5:4 C#5:2", "'D5:3 E5:1 F5:2", "F5:2 E5:1 D5:3",
    "'D5:4 Bb4:2", "'A4:3 G4:1 F4:2", "E4:5 r:1", "r:6",
]
FAR_CHORDS = ["Dm", "A/C#", "Dm/C", "Bdim", "Gm", "Dm/A", "Asus", "A7"]
NEAR = ["r:6", "r:4 'E4:2", "F4:6", "r:6", "'G3:2 Bb3:2 D4:2", "F4:4 D4:2", "'D4:4 r:2", "'C#4:4 'A3:2"]

# The same words again, with an echo a bar behind; the last chord is major, for as long as a ray of sun.
ECHO = ["r:6", "'D5:3 E5:1 F5:2", "E5:2 D5:1 'A4:3", "'C#5:4 r:2", "r:6", "'C5:4 E5:2", "'G5:3 F5:1 E5:2", "'F#5:5 r:1"]
ECHO_CHORDS = ["Dm", "Bb", "Dm/A", "A", "Dm", "C", "A7", "D"]

QUIET = [
    ((0, 0, "D2", .8), (2, 3, "A3", .5), (4, 4, "E4", .5)), ((0, 1, "Bb2", .7), (2, 3, "A3", .45), (4, 4, "D4", .5)),
    ((0, 0, "D2", .8), (2, 3, "A3", .45), (3, 4, "D4", .45), (5, 5, "F4", .4)), ((0, 1, "A2", .7), (3, 4, "C#4", .45)),
]
PADS = {
    "Dm": ("D3", "A3", "F4"), "Bb": ("D3", "Bb3", "F4"), "Dm/A": ("A2", "D3", "F4"), "A": ("A2", "E3", "C#4"), "C": ("C3", "G3", "E4"),
    "A7": ("A2", "G3", "C#4"), "A/C#": ("C#3", "A3", "E4"), "Dm/C": ("C3", "A3", "F4"), "Bdim": ("B2", "A3", "D4"), "Gm": ("G2", "Bb3", "D4"),
    "Asus": ("A2", "E3", "D4"), "D": ("D3", "A3", "F#4"),
}

PIECE = {
    "bar": 6, "loudness": -18.5, "sway": 1.4, "hall": 2.8,
    "stage": {"guitar": (-.3, .3), "flute": (.55, .8), "clarinet": (-.02, .4), "strings": (.1, .45), "bass": (-.05, .2), "drums": (.6, .8)},
    "levels": {"guitar": -22, "flute": -24.5, "clarinet": -20, "strings": -27.5, "bass": -29, "drums": -27},
    "pads": PADS,
    "bass": {"Dm": ((0, "D2", 5),), "Bb": ((0, "Bb1", 5),), "Dm/A": ((0, "A1", 5),), "A": ((0, "A1", 5),), "C": ((0, "C2", 5),), "A7": ((0, "A1", 5),),
             "D": ((0, "D2", 5),)},
    "sections": [
        {"entry": True, "clarinet": LOST, "chords": LOST_CHORDS, "pickings": "bare bare roll bare sigh bare bare roll", "pads": .7, "loudness": .8, "pulse": 74},
        {"entry": True, "flute": FAR, "clarinet": NEAR, "behind": (), "chords": FAR_CHORDS, "pickings": "sigh bare sigh bare road bare sigh roll", "pads": 1,
         "loudness": .82, "pulse": 76},
        {"entry": True, "clarinet": LOST, "flute": ECHO, "behind": ("flute",), "chords": ECHO_CHORDS, "pickings": "road bare sigh bare road turn bare roll",
         "bass": True, "pads": .9, "drums": [(), ((3, "stick", .5),), (), ((1, "stick", .4), (2, "stick", .3))], "loudness": .88, "pulse": 74},
        {"tabs": QUIET, "loudness": .75, "pulse": 70},
    ],
}
