"""L'île: the theme as a call, by a horn alone in front of something much too big. E minor, four beats, eight quavers."""

CALL = [
    "'E4:3 F#4:1 G4:4", "'F#4:2 E4:2 C4:4", "'B3:3 C4:1 E4:4", "F#4:5 r:1 'B3:2",
    "'E4:3 F#4:1 G4:4", "'A4:3 G4:1 F#4:4", "'G4:3 F#4:1 E4:4", "B3:6 r:2",
]
CALL_CHORDS = ["Em", "C", "Em", "B", "Em", "D", "Am7", "B"]

# The horizon: strings, high, with the F natural that makes the ground cold.
HORIZON = [
    "'B4:4 D5:4", "'A4:6 F#4:2", "'C5:4 A4:4", "'B4:7 r:1",
    "'E5:4 G5:4", "'F#5:5 E5:1 D5:2", "'D#5:4 F#5:4", "'G5:7 r:1",
]
HORIZON_CHORDS = ["G", "D/F#", "F", "Em", "C", "D", "B", "Em"]
HORNS_UNDER = ["'G3:4 'B3:4", "'A3:8", "'F3:4 'A3:4", "'G3:7 r:1", "'G3:4 'C4:4", "'A3:8", "'B3:4 'D#4:4", "'E4:4 r:2 'B3:2"]

# The call again, held up by everyone, over a line that comes down from the sky.
DESCENT = ["'B5:8", "'E5:8", "'E5:4 G5:4", "'D#5:8", "'G5:8", "'F#5:8", "'E5:4 C5:4", "'D#5:4 F#5:4"]
WEIGHT = ["'E3:8", "'C3:8", "'B2:8", "'B2:8", "'E3:8", "'D3:8", "'A2:8", "'B2:6 r:2"]

# What is left: a flute, cold.
ALONE = ["r:2 'B4:2 E5:3 F#5:1", "G5:6 r:2", "'F#5:2 E5:2 C5:4", "'B4:7 r:1"]
ALONE_CHORDS = ["Em", "C", "Am7", "Em"]

PADS = {
    "Em": ("E2", "B2", "G3"), "C": ("C3", "G3", "E4"), "B": ("B2", "F#3", "D#4"), "D": ("D3", "A3", "F#4"), "Am7": ("A2", "G3", "C4"),
    "G": ("G2", "D3", "B3"), "D/F#": ("F#2", "D3", "A3"), "F": ("F2", "C3", "A3"),
}
HEART = [((0, "low", .8), (1, "low", .4)), ((0, "low", .7),)]
MARCH = [((0, "low", 1), (3, "low", .5), (4, "mid", .6)), ((0, "low", .9), (4, "mid", .55), (6, "low", .45), (7, "low", .55))]
BASS = {"Em": ((0, "E1", 7),), "C": ((0, "C2", 7),), "B": ((0, "B1", 7),), "D": ((0, "D2", 7),), "Am7": ((0, "A1", 7),), "G": ((0, "G1", 7),),
        "D/F#": ((0, "F#1", 7),), "F": ((0, "F1", 7),)}

PIECE = {
    "bar": 8, "loudness": -17.5, "sway": 1, "hall": 3.2, "pads": PADS, "bass": BASS,
    "stage": {"guitar": (-.45, .3), "horn": (-.1, .55), "horns": (-.2, .55), "trombones": (.35, .5), "violins": (.25, .5), "strings": (0, .45),
              "flute": (.3, .7), "bass": (-.05, .15), "drums": (.1, .5)},
    "levels": {"guitar": -24, "horn": -20, "horns": -20.5, "trombones": -26, "violins": -23, "strings": -26.5, "flute": -23, "bass": -23, "drums": -23},
    "sections": [
        {"entry": True, "horn": CALL, "chords": CALL_CHORDS, "pads": .75, "drums": HEART, "loudness": .8, "pulse": 80},
        {"entry": True, "violins": HORIZON, "horn": HORNS_UNDER, "behind": ("horn",), "chords": HORIZON_CHORDS, "pickings": "wave", "pads": .9, "bass": True,
         "loudness": .85, "pulse": 84},
        {"entry": True, "horns": CALL, "violins": DESCENT, "trombones": WEIGHT, "behind": ("violins",), "chords": CALL_CHORDS, "pickings": "wave", "pads": 1,
         "bass": True, "drums": MARCH, "loudness": 1, "pulse": 84},
        {"flute": ALONE, "chords": ALONE_CHORDS, "pickings": "drop", "pads": .7, "drums": HEART, "loudness": .68, "pulse": 76},
    ],
}
