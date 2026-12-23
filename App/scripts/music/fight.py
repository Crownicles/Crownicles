"""Croisons le fer: the theme with its sleeves rolled up. D minor, four fast beats; a fight lasts about two minutes, so twice this."""

CHARGE = [
    "'D4:3 'E4:1 'F4:4", "'E4:3 'D4:1 'Bb3:4", "'A3:3 'D4:1 'F4:4", "'E4:5 r:1 'A3:2",
    "'D4:3 'E4:1 'F4:4", "'G4:3 'F4:1 'E4:4", "'F4:2 'E4:2 'D4:2 'C#4:2", "'D4:6 'A3:2",
]
CHARGE_CHORDS = ["Dm", "Bb", "Dm", "A", "Dm", "C", "Bb A", "Dm"]

# Feints: the flute darts, the clarinet parries in the holes.
FEINT = [
    "'A5:2 'F5:1 G5:1 'A5:2 'D5:2", "'Bb5:2 A5:1 G5:1 'F5:3 r:1", "'G5:2 'E5:1 F5:1 'G5:2 'C5:2", "'A5:2 G5:1 F5:1 'E5:3 r:1",
    "'A5:2 'F5:1 G5:1 'A5:2 'D6:2", "'C6:2 Bb5:1 A5:1 'G5:3 r:1", "'Bb5:2 'A5:2 'G5:2 'E5:2", "'F5:1 E5:1 D5:1 E5:1 'C#5:3 r:1",
]
FEINT_CHORDS = ["Dm", "Bb", "C", "F A", "Dm", "Gm", "Gm A7", "A"]
PARRY = [
    "r:4 'F4:1 E4:1 'D4:2", "r:4 'D4:1 F4:1 'Bb4:2", "r:4 'E4:1 D4:1 'C4:2", "'C4:2 r:2 'C#4:1 E4:1 'A4:2",
    "r:4 'F4:1 E4:1 'D4:2", "r:4 'Bb4:1 A4:1 'G4:2", "'D4:2 'D4:2 'E4:2 'C#4:2", "'A4:2 'E4:2 'A4:3 r:1",
]

CLASH = ["'A4:8", "'Bb4:4 'D5:4", "'A4:4 'D5:4", "'C#5:8", "'A4:4 'D5:4", "'C5:4 'E5:4", "'D5:4 'E5:4", "'F5:6 r:2"]
LOW = ["'D3:3 'D3:1 'D3:4", "'Bb2:3 'Bb2:1 'Bb2:4", "'D3:3 'D3:1 'D3:4", "'A2:3 'A2:1 'A2:4",
       "'D3:3 'D3:1 'D3:4", "'C3:3 'C3:1 'C3:4", "'Bb2:4 'A2:4", "'D3:6 r:2"]

# They circle each other: nobody plays the tune, and the last bar throws everyone back in.
CIRCLING_CHORDS = ["Dm", "Dm", "Bb", "A"]
STABS = ["'D3:2 r:6", "r:6 'F3:2", "'Bb2:2 r:6", "'A2:2 r:2 'A2:1 r:1 'A2:2"]

PADS = {"Dm": ("D3", "A3", "D4"), "Bb": ("Bb2", "F3", "D4"), "A": ("A2", "E3", "C#4"), "A7": ("A2", "G3", "C#4"), "C": ("C3", "G3", "E4"),
        "F": ("F2", "C3", "A3"), "Gm": ("G2", "D3", "Bb3")}
BASS = {"Dm": ((0, "D2", 2), (3, "D2", 1), (6, "A1", 2)), "Bb": ((0, "Bb1", 2), (3, "Bb1", 1), (6, "F1", 2)), "A": ((0, "A1", 2), (3, "A1", 1), (6, "E1", 2)),
        "A7": ((0, "A1", 2), (3, "A1", 1)), "C": ((0, "C2", 2), (3, "C2", 1), (6, "G1", 2)), "F": ((0, "F1", 2), (3, "F1", 1)),
        "Gm": ((0, "G1", 2), (3, "G1", 1), (6, "D2", 2))}

# Three, three, two: the step of someone who will not stay in front of the blade.
STEP = [((0, "low", 1), (3, "mid", .7), (6, "low", .75)), ((0, "low", .95), (3, "mid", .65), (6, "low", .7), (7, "mid", .5))]
LIGHT = [((0, "low", .8), (2, "shake", .7), (3, "stick", .6), (6, "stick", .7)), ((0, "low", .75), (3, "stick", .6), (4, "shake", .6), (6, "mid", .5))]
ROLL = [((0, "low", 1),), ((3, "mid", .5), (6, "low", .8)), ((0, "low", .9), (6, "mid", .6)),
        ((0, "low", .9), (4, "mid", .6), (5, "mid", .7), (6, "low", .85), (7, "low", 1))]

PIECE = {
    "bar": 8, "loudness": -16.5, "sway": 0, "hall": 1.5, "pads": PADS, "bass": BASS,
    "stage": {"guitar": (-.4, .12), "horns": (-.1, .32), "trombones": (.35, .3), "violins": (.25, .32), "strings": (0, .3), "flute": (.3, .28),
              "clarinet": (-.25, .25), "bass": (-.05, .08), "drums": (.08, .25)},
    "levels": {"guitar": -19.5, "horns": -20, "trombones": -25, "violins": -23, "strings": -29, "flute": -20.5, "clarinet": -22.5, "bass": -20.5, "drums": -20.5},
    "sections": [
        {"entry": True, "horns": CHARGE, "chords": CHARGE_CHORDS, "pickings": "gallop", "bass": True, "drums": STEP, "loudness": .85, "pulse": 146},
        {"entry": True, "flute": FEINT, "clarinet": PARRY, "behind": (), "chords": FEINT_CHORDS, "pickings": "gallop", "bass": True, "drums": LIGHT,
         "loudness": .82, "pulse": 146},
        {"horns": CHARGE, "violins": CLASH, "trombones": LOW, "behind": ("violins",), "chords": CHARGE_CHORDS, "pickings": "gallop", "bass": True, "pads": .8,
         "drums": STEP, "loudness": 1, "pulse": 146},
        {"chords": CIRCLING_CHORDS, "trombones": STABS, "pickings": "gallop", "bass": True, "drums": ROLL, "loudness": .75, "pulse": 146},
        {"flute": FEINT, "violins": FEINT, "clarinet": PARRY, "behind": ("violins",), "chords": FEINT_CHORDS, "pickings": "gallop", "bass": True, "pads": .7,
         "drums": STEP, "loudness": .95, "pulse": 146},
    ],
}
