"""Sous les arbres: the theme in D minor, slowly, by a clarinet that is not sure of the way. Three in a bar, six quavers."""

LOST = [
    "'D4:3 E4:1 F4:2", "E4:2 D4:1 Bb3:3", "A3:5 r:1", "r:4 'A3:2",
    "D4:3 E4:1 F4:2", "'G4:2 F4:1 E4:3", "C#4:3 D4:1 E4:2", "D4:5 r:1",
]
LOST_CHORDS = ["Dm", "Bb", "Dm/F", "A", "Dm", "C", "A7", "Dm"]

# Something answers from far away, and the ground gives way one step at a time under it.
FAR = [
    "'A5:4 F5:2", "E5:4 C#5:2", "'D5:3 E5:1 F5:2", "'F5:2 E5:1 D5:2 r:1",
    "'D5:4 Bb4:2", "'A4:3 C5:1 D5:2", "E5:5 r:1", "r:6", "r:6",
]
FAR_CHORDS = ["Dm", "A/C#", "Dm/C", "Bdim", "Gm", "Dm/A", "Asus", "A7", "Dm"]
NEAR = ["r:6", "r:4 'E4:2", "F4:5 r:1", "r:6", "'G3:2 Bb3:2 D4:2", "F4:4 D4:2", "'D4:4 r:2", "'C#4:4 A3:2", "'D4:5 r:1"]

# The same words again, with an echo a bar behind; the last chord is major, for as long as a ray of sun.
ECHO = ["r:6", "r:4 'F5:2", "'F5:3 E5:1 D5:2", "'C#5:4 r:2", "r:6", "'C5:4 E5:2", "'G5:3 F5:1 E5:2", "'F#5:5 r:1", "r:6", "r:3 'D5:1 F5:1 A5:1"]
FOUND = [
    "D4:2 E4:1 D4:1 F4:2", "E4:2 D4:1 C4:1 Bb3:2", "A3:3 G3:1 A3:2", "r:4 'A3:2",
    "D4:1 F4:1 A4:4", "~:1 G4:1 E4:1 C4:3", "C#4:2 E4:1 D4:1 C#4:2", "D4:5 r:1", "'D4:3 C4:1 Bb3:2", "A3:5 r:1",
]
ECHO_CHORDS = ["Dm", "Bb", "Dm/F", "A", "Dm", "C", "A7", "D", "Gm/Bb", "Dm"]

# A clearing, in F: the only place where they walk side by side.
CLEARING = [
    "'C5:3 D5:1 F5:2", "E5:4 C5:2", "'D5:3 E5:1 F5:2", "D5:5 r:1",
    "'C5:2 F5:2 A5:2", "G5:3 E5:1 C5:2", "'Bb4:3 D5:1 G5:2", "E5:4 C#5:2", "D5:5 r:1",
]
BESIDE = ["'A4:6", "G4:4 E4:2", "'F4:4 A4:1 r:1", "'Bb4:3 A4:1 F4:2", "'A4:5 r:1", "'E4:3 G4:3", "'D4:4 Bb4:2", "'G4:3 E4:3", "'F4:5 r:1"]
CLEARING_CHORDS = ["F", "C", "Dm", "Bb", "F", "C", "Gm", "A7", "Dm"]

# A bird that is not from here. It has a tune, and falls a semitone short of it once.
BIRD = [
    "r:3 'A4:1 D5:1 F5:1", "E5:4 D5:2", "'D5:3 C5:1 B4:2", "Bb4:5 r:1", "'D5:3 E5:1 F5:1 A5:1", "~:2 G5:3 D5:1", "'E5:2 F5:1 E5:1 C#5:2", "r:2 'G5:2 E5:2", "'D5:5 r:1",
]
BIRD_CHORDS = ["Dm", "Dm/C", "Bdim", "Bb", "Dm/F", "Gm", "A", "A7", "Dm"]

QUIET = [
    ((0, 0, "D2", .8), (2, 3, "A3", .5), (4, 4, "E4", .5)), ((0, 1, "Bb2", .7), (2, 3, "A3", .45), (4, 4, "D4", .5)),
    ((0, 0, "D2", .8), (2, 3, "A3", .45), (3, 4, "D4", .45), (5, 5, "F4", .4)), ((0, 1, "A2", .7), (3, 4, "E4", .45)),
]
ANSWER = ["r:6", "r:4 'D4:2", "F4:3 E4:1 D4:2", "E4:5 r:1"]
PADS = {
    "Dm": ("D3", "A3", "F4"), "Bb": ("D3", "Bb3", "F4"), "Dm/A": ("A2", "D3", "F4"), "A": ("A2", "E3", "C#4"), "C": ("C3", "G3", "E4"),
    "A7": ("A2", "G3", "C#4"), "Dm/F": ("F2", "D3", "A3"), "Gm/Bb": ("Bb2", "G3", "D4"), "A/C#": ("C#3", "A3", "E4"), "Dm/C": ("C3", "A3", "F4"), "Bdim": ("B2", "A3", "D4"), "Gm": ("G2", "Bb3", "D4"),
    "Asus": ("A2", "E3", "D4"), "D": ("D3", "A3", "F#4"), "F": ("C3", "A3", "F4"),
}

PIECE = {
    "bar": 6, "loudness": -18.5, "sway": 1.4, "hall": 2.8,
    "stage": {"guitar": (-.3, .3), "flute": (.55, .8), "clarinet": (-.02, .4), "strings": (.1, .45), "bass": (-.05, .2)},
    "levels": {"guitar": -22, "flute": -24.5, "clarinet": -20, "strings": -29.5, "bass": -29},
    "pads": PADS,
    "bass": {"Dm": ((0, "D2", 5),), "Bb": ((0, "Bb1", 5),), "Dm/A": ((0, "A1", 5),), "A": ((0, "A1", 5),), "C": ((0, "C2", 5),), "A7": ((0, "A1", 5),),
             "D": ((0, "D2", 5),), "F": ((0, "F1", 5),), "Gm": ((0, "G1", 5),), "Dm/F": ((0, "F1", 5),), "Gm/Bb": ((0, "Bb1", 5),)},
    "blocks": [
        {"opening": True, "sections": [
            {"clarinet": LOST, "chords": LOST_CHORDS, "pickings": "bare bare roll bare sigh bare bare roll", "pads": .7, "loudness": .8, "pulse": 74},
            {"flute": FAR, "clarinet": NEAR, "behind": (), "chords": FAR_CHORDS, "pickings": "sigh bare sigh bare road bare sigh bare roll", "pads": .9, "loudness": .82, "pulse": 76},
        ]},
        {"opening": True, "sections": [
            {"flute": BIRD, "chords": BIRD_CHORDS, "pickings": "drop3 bare drop3 sigh drop3 bare drop3 sigh roll", "loudness": .76, "pulse": 70},
        ]},
        {"sections": [
            {"flute": CLEARING, "clarinet": BESIDE, "chords": CLEARING_CHORDS, "pickings": "road turn walk road turn road walk sigh roll", "bass": True, "pads": .7,
             "loudness": (.8, .9), "pulse": 80},
            {"tabs": QUIET, "clarinet": ANSWER, "loudness": .75, "pulse": 70},
        ]},
        {"sections": [
            {"clarinet": FOUND, "flute": ECHO, "behind": ("flute",), "chords": ECHO_CHORDS, "pickings": "road bare sigh bare road turn bare roll sigh roll", "bass": True, "pads": .8,
             "loudness": (.82, .92), "pulse": 74},
        ]},
    ],
}
