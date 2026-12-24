"""L'île: a horn alone in front of something much too big. E minor, where the second step gives way (F); four beats, eight quavers."""

CALL = [
    "r:2 'B3:2 E4:4", "~:3 F4:1 E4:4", "r:2 'E4:1 F4:1 A4:4", "~:2 G4:1 F4:1 E4:4", "r:2 'B3:2 E4:2 G4:2",
    "B4:5 A4:1 G4:2", "'F#4:4 D#4:3 r:1", "'E4:2 A3:2 C4:4", "'B3:6 r:2",
]
CALL_CHORDS = ["Em", "Em", "F", "Em", "C", "G", "B", "Am7", "Em"]

# The horizon: strings, high, over the same cold F.
HORIZON = [
    "'B4:4 D5:4", "'A4:4 F#4:2 A4:2", "'C5:4 A4:4", "'B4:7 r:1",
    "'E5:1 F#5:1 G5:4 E5:2", "'F#5:5 E5:1 D5:2", "'D#5:3 E5:1 F#5:2 A5:2", "'G5:7 r:1",
]
HORIZON_CHORDS = ["G", "D/F#", "F", "Em", "C", "D", "B", "Em"]
HORNS_UNDER = ["'G3:4 B3:4", "'A3:7 r:1", "'F3:4 A3:4", "'G3:7 r:1", "'G3:4 C4:4", "'A3:7 r:1", "'B3:4 D#4:4", "'E4:5 r:3"]
# What is left: a flute, cold.
ALONE = ["r:2 'B4:2 E5:3 F#5:1", "G5:6 r:2", "'F#5:2 E5:2 C5:4", "'B4:7 r:1"]
ALONE_CHORDS = ["Em", "C", "Am7", "Em Bm"]

# It has seen you.
FACING = [
    "'E4:2 'B4:6", "~:2 A4:1 G4:1 F4:4", "'E4:3 F4:1 G4:2 A4:2", "B4:6 r:2", "'G4:4 C5:2 B4:2", "'A4:3 G4:1 F#4:4",
    "'G4:2 E4:2 B3:4", "'C4:3 E4:1 A4:2 C5:2", "'B4:4 'D#4:4", "'E4:6 r:2",
]
FACING_CHORDS = ["Em", "F", "Am7", "B", "C", "D", "Em", "Am7", "B", "Em"]
ABOVE = ["r:8", "r:4 'C5:4", "'C5:4 'A5:4", "'F#5:4 D#5:3 r:1", "'E5:4 G5:4", "'F#5:4 'A5:4", "'B5:6 G5:2", "'E5:4 'G5:4", "'F#5:4 'A5:4", "'G5:6 r:2"]
WEIGHT = ["'E3:8", "'F3:7 r:1", "'A2:4 'C3:4", "'B2:7 r:1", "'C3:8", "'D3:8", "'E3:7 r:1", "'A2:8", "'B2:8", "'E3:6 r:2"]

# Under the island: a step up, a step down, and something that answers too high.
BELOW = ["'B3:4 'E4:4", "'F4:5 r:1 'E4:2", "'E4:4 G4:4", "'F4:4 C4:3 r:1", "'G4:4 'E4:4", "'F#4:7 r:1", "'E4:4 C4:4", "'B3:6 r:2", "r:8"]
BELOW_CHORDS = ["Em", "F", "Em", "F", "C", "B", "Am7", "B", "Em"]
FLOOR = ["'E3:8", "'F3:7 r:1", "'E3:8", "'F3:7 r:1", "'C3:8", "'B2:7 r:1", "'A2:8", "'B2:7 r:1", "'E3:6 r:2"]
TOO_HIGH = ["r:8", "r:3 'C6:1 A5:1 F5:1 r:2", "r:8", "r:3 'A5:1 C6:3 r:1", "r:8", "r:2 'B5:1 A5:1 F#5:3 r:1", "r:8", "r:4 'D#5:4", "'E5:3 r:5"]

# Something moves in the rocks: two notes too close to each other, very low, and never when one looks.
CREEPING = ["r:8", "r:5 'E3:1 'F3:1 'E3:1", "r:8", "r:3 'E3:1 'F3:1 'E3:1 r:2", "r:8", "r:8", "r:4 'B2:1 'C3:1 'B2:1 'B2:1", "r:8", "'E3:1 r:1 'E3:1 'F3:1 'E3:1 r:3"]
CLOSER = ["'E3:1 r:2 'E3:1 'F3:1 'E3:1 r:2", "r:8", "r:5 'A2:1 'B2:1 'C3:1", "'B2:1 'B2:1 r:1 'B2:1 r:4"]
STALKING = [f"'{note}:1 '{note}:1 r:1 '{note}:1 '{note}:1 r:1 '{note}:1 r:1" for note in ("E3", "F3", "E3", "F3", "C3", "B2", "A2", "B2")] + ["'E3:1 'E3:1 r:6"]

PADS = {
    "Em": ("E2", "B2", "G3"), "C": ("C3", "G3", "E4"), "B": ("B2", "F#3", "D#4"), "D": ("D3", "A3", "F#4"), "Am7": ("A2", "G3", "C4"),
    "G": ("G2", "D3", "B3"), "D/F#": ("F#2", "D3", "A3"), "F": ("F2", "C3", "A3"), "Bm": ("B2", "F#3", "D4"),
}
HEART = [((0, "low", .8), (1, "low", .4)), (), ((0, "low", .7),), ((0, "low", .7), (6, "low", .35), (7, "low", .45))]
FAINT = [((0, "low", .6), (1, "low", .3)), (), (), ()]
MARCH = [((0, "low", 1), (3, "low", .5), (4, "mid", .6)), ((0, "low", .9), (4, "mid", .55), (6, "low", .45), (7, "low", .55)), ((0, "low", 1), (3, "mid", .5), (4, "low", .6)),
         ((0, "low", .9), (4, "low", .6), (5, "mid", .4), (6, "mid", .5), (7, "low", .6))]
BASS = {"Em": ((0, "E1", 7),), "C": ((0, "C2", 7),), "B": ((0, "B1", 7),), "D": ((0, "D2", 7),), "Am7": ((0, "A1", 7),), "G": ((0, "G1", 7),),
        "D/F#": ((0, "F#1", 7),), "F": ((0, "F1", 7),)}

PIECE = {
    "bar": 8, "loudness": -17.5, "sway": 1, "hall": 3.2, "pads": PADS, "bass": BASS, "scale": "E F# G A B C D",
    "stage": {"guitar": (-.45, .3), "horn": (-.1, .55), "horns": (-.2, .55), "trombones": (.35, .5), "violins": (.25, .5), "cellos": (.15, .3), "strings": (0, .45),
              "flute": (.3, .7), "bass": (-.05, .15), "drums": (.1, .5)},
    "levels": {"guitar": -24, "horn": -20, "horns": -20.5, "trombones": -26, "violins": -23, "cellos": -19, "strings": -29.5, "flute": -23, "bass": -23, "drums": -20},
    "blocks": [
        {"opening": True, "sections": [
            {"horn": CALL, "cellos": CREEPING, "chords": CALL_CHORDS, "pads": .75, "drums": HEART, "loudness": .8, "pulse": 84},
        ]},
        {"opening": True, "sections": [
            {"violins": HORIZON, "horn": HORNS_UNDER, "behind": ("horn",), "chords": HORIZON_CHORDS, "pickings": "wave wave2 wave", "pads": .6, "bass": True, "loudness": .85, "pulse": 88},
            {"flute": ALONE, "cellos": CLOSER, "drums": FAINT, "chords": ALONE_CHORDS, "pickings": "drop", "pads": .7, "loudness": .7, "pulse": 80},
        ]},
        {"sections": [
            {"horns": FACING, "violins": ABOVE, "trombones": WEIGHT, "behind": ("violins",), "chords": FACING_CHORDS, "pickings": "wave2 wave wave", "pads": .7, "bass": True,
             "drums": MARCH, "loudness": (.82, 1), "pulse": 90},
        ]},
        {"sections": [
            {"horn": BELOW, "cellos": STALKING, "trombones": FLOOR, "flute": TOO_HIGH, "behind": ("flute", "trombones"), "chords": BELOW_CHORDS, "pickings": "drop", "pads": .5, "bass": True, "drums": HEART,
             "loudness": .74, "pulse": 84},
        ]},
    ],
}
