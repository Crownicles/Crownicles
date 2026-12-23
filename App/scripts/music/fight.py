"""Croisons le fer: two people who dare each other, and stop dead to see what the other one does. D minor, four fast beats, eight quavers."""

# The fourth is thrown across the beat, then held: that is where the other one could strike. Eleven bars, two of them nearly empty.
DARE = [
    "'A3:2 'D4:3 E4:1 'F4:2", "~:2 r:2 'D4:1 'D4:1 'A3:2", "'C4:2 'F4:3 G4:1 'A4:2", "~:4 r:4",
    "'Bb4:3 'A4:1 'G4:2 'D4:2", "'E4:3 'F4:1 'G4:2 'E4:2", "'F4:2 'E4:1 'D4:1 'C#4:4", "r:4 'A3:2 'C#4:2",
    "'D4:2 'A4:3 G4:1 'F4:2", "'E4:3 'C4:1 'E4:4", "'D4:5 r:3",
]
DARE_CHORDS = ["Dm", "Dm", "F", "F", "Gm", "C", "Dm A", "A", "Dm", "Am", "Dm"]

# Feints: the flute darts, the clarinet parries in the holes.
FEINT = [
    "'A5:2 'F5:1 G5:1 'A5:2 'D5:2", "r:2 'Bb5:1 A5:1 'G5:2 'D5:2", "'G5:2 'E5:1 F5:1 'G5:2 'C5:2", "'A5:4 r:4",
    "'D6:2 'C6:1 Bb5:1 'A5:2 'F5:2", "'G5:1 F5:1 E5:1 F5:1 'G5:2 'C#5:2", "'D5:5 r:3",
]
PARRY = [
    "r:4 'F4:1 E4:1 'D4:2", "'Bb4:2 r:2 'Bb4:1 A4:1 'G4:2", "r:4 'E4:1 D4:1 'C4:2", "r:2 'C4:1 F4:1 'A4:2 'C5:2",
    "'Bb4:4 'D4:2 'F4:2", "'E4:4 'E4:2 'G4:2", "'F4:5 r:3",
]
FEINT_CHORDS = ["Dm", "Gm", "C", "F", "Bb", "A7", "Dm"]

# Three, three, two, all together; and twice, nothing.
BLOWS = [
    "'D4:3 'E4:3 'F4:2", "'G4:3 'F4:3 'D4:2", "'A3:3 'D4:3 'F4:2", "'E4:3 r:5",
    "'F4:3 'G4:3 'A4:2", "'Bb4:3 'A4:3 'F4:2", "'G4:3 'F4:1 'E4:2 'C#4:2", "'D4:4 r:4",
]
BLOWS_CHORDS = ["Dm", "Gm", "Dm", "A", "F", "Bb", "A7", "Dm"]
UNDER_BLOWS = [
    "'D3:2 r:1 'D3:2 r:1 'A2:2", "'G2:2 r:1 'G2:2 r:1 'Bb2:2", "'D3:2 r:1 'D3:2 r:1 'D3:2", "'A2:2 r:1 'A2:1 r:4",
    "'F2:2 r:1 'F2:2 r:1 'C3:2", "'Bb2:2 r:1 'Bb2:2 r:1 'F3:2", "'A2:2 r:2 'A2:2 'E3:2", "'D3:2 r:6",
]
JEER = ["r:8", "r:8", "r:8", "r:4 'A4:1 'A4:1 'C#5:2", "r:8", "r:8", "r:8", "r:4 'A4:1 'D5:1 'F5:2"]

# They circle each other: nobody plays the tune.
CIRCLING_CHORDS = ["Dm", "Bb", "Gm", "A5"]
STABS = ["'D3:2 r:6", "r:6 'F3:2", "'G2:2 r:6", "'A2:2 r:2 'A2:1 r:1 'A2:2"]
WATCHING = ["r:3 'D4:1 'A3:2 r:2", "r:3 'D4:1 'F4:2 r:2", "r:3 'D4:1 'G4:2 r:2", "r:3 'E4:1 'A3:2 r:2"]

# Steel on steel, in three: whoever still counts in four loses. The clarinet does not.
IN_THREE = [
    "'D4:2 'A3:1 'D4:1 'F4:2", "'E4:2 'D4:1 'C#4:1 'D4:2", "'G4:2 'D4:1 'G4:1 'Bb4:2", "'A4:5 r:1", "r:2 'A4:1 'G4:1 'F4:2", "'F4:2 'D4:1 'F4:1 'Bb4:2",
    "'A4:2 'G4:1 'F4:1 'G4:2", "'E4:5 r:1", "r:6", "r:4 'C5:2", "'A4:2 'G4:1 'F4:1 'E4:2", "'E4:2 r:4",
]
IN_THREE_FLUTE = ["r:6"] * 3 + ["r:2 'E5:1 'C#5:1 'A4:2"] + ["r:6"] * 3 + ["r:2 'A5:1 'G5:1 'E5:2"] + ["'D5:2 'Bb4:1 'D5:1 'F5:2", "'E5:2 'C5:1 'E5:1 'G5:2", "'A5:2 'G5:1 'F5:1 'E5:2", "'E5:2 r:4"]
LAST_WORD = ["r:6"] * 8 + ["'D4:3 'F4:3", "'E4:3 'G4:3", "'C#4:3 'E4:3", "'A4:2 r:4"]
IN_THREE_CHORDS = ["Dm", "Dm", "Gm", "A", "Dm", "Bb", "Gm", "A", "Bb", "C", "A", "A5"]

# For a moment one of them believes it is won: F major, chin up, while the trombones think of something else.
PROUD = [
    "'C4:2 'F4:3 G4:1 'A4:2", "~:2 'G4:1 F4:1 'G4:4", "'D4:2 'F4:3 G4:1 'A4:2", "'Bb4:3 A4:1 'F4:4", "'C4:2 'F4:3 A4:1 'C5:2",
    "~:4 Bb4:2 'G4:2", "'A4:3 G4:1 'F4:4", "'G4:2 'F4:1 D4:1 'Bb3:4", "'A3:4 r:4",
]
PROUD_CHORDS = ["F", "C", "Dm", "Bb", "F", "C", "F", "Gm", "A5"]
SCHEMING = [
    "'F3:4 'C3:4", "'E3:4 'C3:3 r:1", "'D3:4 'A2:4", "'D3:4 'Bb2:3 r:1", "'F3:4 'A3:4", "'G3:4 'E3:3 r:1", "'C3:4 'F3:4", "'D3:4 'G2:4", "'A2:2 r:6",
]
FEINT_AGAIN = [
    "'A5:1 G5:1 F5:1 G5:1 'A5:2 'D6:2", "r:2 'D6:1 C6:1 'Bb5:2 'G5:2", "'C6:2 'G5:1 A5:1 G5:1 F5:1 'E5:2", "'F5:1 A5:1 G5:1 A5:1 'C6:3 r:1",
    "'D6:2 'Bb5:1 C6:1 Bb5:1 A5:1 'F5:2", "'G5:1 A5:1 'Bb5:2 'A5:2 'C#5:2", "'D5:5 r:3",
]
PARRY_AGAIN = [
    "r:4 'F4:1 E4:1 'D4:2", "'G4:4 'G4:1 A4:1 'Bb4:2", "'E4:2 r:2 'C4:2 'G4:2", "'A4:4 r:2 'F4:1 A4:1",
    "'Bb4:3 r:1 'D4:2 'F4:2", "'E4:4 'G4:2 'E4:2", "'F4:5 r:3",
]
BITES = ["'D3:2 r:1 'D3:1 r:4", "'G2:2 r:6", "'C3:2 r:1 'C3:1 r:4", "'F2:2 r:6", "'Bb2:2 r:1 'Bb2:1 r:4", "'A2:2 r:2 'A2:2 'C#3:2", "'D3:4 r:4"]

BASS = {"Dm": ((0, "D2", 2), (3, "D2", 1), (6, "A1", 2)), "Bb": ((0, "Bb1", 2), (3, "Bb1", 1), (6, "F2", 2)), "A": ((0, "A1", 2), (3, "A1", 1), (6, "E2", 2)),
        "A7": ((0, "A1", 2), (3, "A1", 1), (6, "E2", 2)), "C": ((0, "C2", 2), (3, "C2", 1), (6, "G1", 2)), "F": ((0, "F1", 2), (3, "F1", 1), (6, "C2", 2)),
        "Gm": ((0, "G1", 2), (3, "G1", 1), (6, "D2", 2)), "Am": ((0, "A1", 2), (3, "A1", 1), (6, "E2", 2)), "A5": ((0, "A1", 2),)}

DARE_DRUMS = [((0, "low", 1), (3, "mid", .7), (6, "low", .75)), ((0, "low", .9), (4, "mid", .5), (5, "mid", .6)), ((0, "low", 1), (3, "mid", .7), (5, "mid", .4), (6, "low", .75)),
              ((4, "low", .7), (5, "mid", .6), (6, "low", .8), (7, "mid", .7)), ((0, "low", 1), (3, "mid", .7), (6, "low", .75)), ((0, "low", .95), (3, "mid", .65), (6, "low", .7), (7, "mid", .5)),
              ((0, "low", .9), (4, "mid", .8)), ((0, "low", .8), (6, "low", .6), (7, "low", .7)), ((0, "low", 1), (3, "mid", .7), (6, "low", .75)),
              ((0, "low", .95), (3, "mid", .7), (4, "mid", .5), (6, "low", .8)), ((0, "low", 1),)]
LIGHT = [((0, "low", .8), (2, "shake", .7), (3, "stick", .6), (6, "stick", .7)), ((0, "low", .75), (3, "stick", .6), (4, "shake", .6), (6, "mid", .5)),
         ((0, "low", .8), (3, "stick", .6), (6, "stick", .7)), ((0, "low", .7), (2, "stick", .5), (4, "mid", .6), (6, "mid", .5)),
         ((0, "low", .85), (2, "shake", .7), (3, "stick", .6), (6, "stick", .7)), ((0, "low", .8), (4, "mid", .6), (6, "low", .7), (7, "low", .6)), ((0, "low", .95),),
         ((0, "low", .8), (3, "stick", .6), (6, "mid", .6)), ((0, "low", .8),)]
TOGETHER = [((0, "low", 1), (3, "mid", .85), (6, "low", .8)), ((0, "low", 1), (3, "mid", .8), (6, "low", .8), (7, "mid", .5)), ((0, "low", 1), (3, "mid", .85), (6, "low", .8)),
            ((0, "low", 1), (3, "mid", .8)), ((0, "low", 1), (3, "mid", .85), (6, "low", .85)), ((0, "low", 1), (3, "mid", .85), (5, "mid", .5), (6, "low", .85)),
            ((0, "low", .95), (4, "mid", .7), (6, "low", .8), (7, "low", .7)), ((0, "low", 1),)]
CANTER = [((0, "low", .9), (3, "mid", .55), (5, "low", .5)), ((0, "low", .85), (2, "stick", .5), (3, "mid", .5)), ((0, "low", .9), (3, "mid", .55), (4, "stick", .5), (5, "low", .5)),
          ((0, "low", .85), (3, "low", .6), (4, "mid", .5), (5, "mid", .6))]
ROLL = [((0, "low", 1),), ((3, "mid", .5), (6, "low", .8)), ((0, "low", .9), (6, "mid", .6)),
        ((0, "low", .9), (4, "mid", .6), (5, "mid", .7), (6, "low", .85), (7, "low", 1))]

PIECE = {
    "bar": 8, "loudness": -16.5, "sway": .25, "hall": 1.5, "bass": BASS, "scale": "D E F G A Bb C",
    "stage": {"guitar": (-.4, .12), "horns": (-.1, .32), "trombones": (.35, .3), "trumpets": (.25, .36), "flute": (.3, .28), "clarinet": (-.25, .25), "bass": (-.05, .08), "drums": (.08, .25)},
    "levels": {"guitar": -20, "horns": -20, "trombones": -24, "trumpets": -24.5, "flute": -20.5, "clarinet": -22, "bass": -21, "drums": -20.5},
    "blocks": [
        {"opening": True, "sections": [
            {"horns": DARE, "chords": DARE_CHORDS, "pickings": "gallop stop gallop2 stop gallop gallop3 gallop2 stop gallop gallop3 stop", "bass": True, "drums": DARE_DRUMS, "loudness": .92, "pulse": 146},
            {"flute": FEINT, "clarinet": PARRY, "behind": (), "chords": FEINT_CHORDS, "pickings": "gallop2 gallop gallop3 gallop gallop2 gallop stop", "bass": True, "drums": LIGHT,
             "loudness": .84, "pulse": 146},
        ]},
        {"sections": [
            {"horns": BLOWS, "trombones": UNDER_BLOWS, "trumpets": JEER, "behind": (), "chords": BLOWS_CHORDS, "pickings": "gallop3 gallop3 gallop3 stop gallop3 gallop3 gallop stop",
             "bass": True, "drums": TOGETHER, "loudness": (.88, 1), "pulse": 148},
            {"chords": CIRCLING_CHORDS, "trombones": STABS, "horns": WATCHING, "behind": ("horns",), "pickings": "gallop stop gallop3 stop", "bass": True, "drums": ROLL,
             "loudness": (.72, .92), "pulse": 146},
        ]},
        {"sections": [
            {"horns": PROUD, "trombones": SCHEMING, "behind": ("trombones",), "chords": PROUD_CHORDS, "pickings": "gallop2 gallop gallop2 gallop3 gallop gallop2 gallop gallop3 stop", "bass": True,
             "drums": LIGHT, "loudness": .92, "pulse": 147},
            {"flute": FEINT_AGAIN, "clarinet": PARRY_AGAIN, "trombones": BITES, "behind": ("trombones",), "chords": FEINT_CHORDS, "pickings": "gallop gallop2 gallop3 gallop gallop2 gallop stop",
             "bass": True, "drums": TOGETHER[4:6] + LIGHT[2:4] + TOGETHER[4:5] + TOGETHER[6:], "loudness": (.88, 1), "pulse": 148},
        ]},
        {"sections": [
            {"bar": 6, "clarinet": IN_THREE, "flute": IN_THREE_FLUTE, "horns": LAST_WORD, "behind": (), "chords": IN_THREE_CHORDS, "pickings": "canter", "bass": True, "drums": CANTER, "loudness": (.8, .95), "pulse": 148},
        ]},
    ],
}
