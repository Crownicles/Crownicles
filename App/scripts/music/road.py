"""La route du roi: the theme of the game, told on the way. Three in a bar, six quavers."""

# The theme sets off on a fourth, walks down to rest, and only finds its way home through the flat seventh (the chord of C).
PICKUP = ["r:4 A4:2"]
THEME = [
    "'D5:3 E5:1 F#5:2", "E5:2 D5:1 B4:3", "A4:3 B4:1 D5:2", "E5:3 r:1 'A4:2",
    "'D5:3 E5:1 F#5:2", "G5:2 F#5:1 E5:3", "F#5:2 E5:1 D5:1 B4:2", "A4:3 r:1 'A4:2",
    "'B4:3 C5:1 D5:2", "E5:2 D5:1 C5:3", "'B4:2 D5:2 G5:2", "F#5:3 r:1 'E5:1 D5:1",
    "'E5:3 F#5:1 D5:2", "C#5:2 B4:1 A4:3", "D5:5 r:1",
]
THEME_CHORDS = ["D", "Em7", "D/F#", "A", "D", "Em7", "Bm", "Asus", "G", "C", "G", "D/A", "Em7", "A7", "D"]

# The second time they share it: the clarinet moves when the flute holds, takes the tune for four bars, and gives it back.
SHARED_FLUTE = THEME[:4] + ["'A5:3 F#5:1 D5:2", "r:1 'B5:1 A5:1 G5:3"] + THEME[6:8] + ["'D5:4 G5:2", "'G5:3 E5:3", "'D5:4 B4:2", "'A4:3 'D5:3"] + THEME[12:]
SHARED_CLARINET = [
    "'F#4:6", "G4:4 F#4:1 E4:1", "F#4:5 r:1", "'E4:2 C#4:2 E4:2",
    "'F#4:4 A4:2", "B4:3 G4:3", "'F#4:4 D4:2", "'E4:3 D4:2 r:1",
    "'B3:3 C4:1 D4:2", "E4:2 D4:1 C4:3", "'B3:2 D4:2 G4:2", "F#4:4 E4:1 D4:1",
    "'G4:5 r:1", "'E4:2 D4:1 C#4:3", "'D4:2 F#4:2 A4:2",
]

# The middle: B minor, longer steps. The light goes down once, on the G minor, before the way out.
MIDDLE_FLUTE = ["r:6"] * 4 + [
    "'D5:4 C#5:2", "B4:2 A4:1 G4:3", "'A4:2 C5:2 E5:2", "D5:3 r:1 'F#5:2",
    "'G5:3 F#5:1 E5:2", "D5:2 Bb4:4", "'A4:4 D5:2", "E5:5 r:1", "r:4 'A4:2",
]
MIDDLE_CLARINET = [
    "'F#4:4 E4:2", "D4:2 C#4:1 B3:3", "'G3:2 B3:2 D4:2", "C#4:5 r:1",
    "r:6", "r:4 'B3:2", "C4:4 A3:2", "F#4:4 D4:2", "'B3:3 D4:3", "G4:2 D4:4", "'F#4:4 A4:2", "G4:3 E4:2 r:1", "r:6",
]
MIDDLE_CHORDS = ["Bm", "Bm/A", "Gmaj7", "F#7", "Bm", "Em7", "Am7", "D7", "G", "Gm/Bb", "D/A", "Asus", "A7hold"]

# The return. The road is known by now: the clarinet has the tune while the flute looks around, then it is told with more words, then with fewer, and avoids its end once.
RETURN = [
    "'F#5:3 G5:1 A5:2", "'G5:2 F#5:1 E5:3", "D5:2 E5:1 F#5:1 A5:2", "E5:3 r:1 'E5:1 A4:1",
    "'D5:2 A5:1 G5:1 F#5:2", "G5:2 B5:1 A5:1 G5:2", "F#5:3 E5:1 D5:1 B4:1", "'A4:2 D5:2 E5:1 r:1",
    "'B4:3 C5:1 D5:2", "E5:2 D5:1 C5:2 r:1", "'B4:2 D5:2 G5:2", "F#5:3 E5:1 D5:2", "'G5:2 E5:1 B4:3", "'C#5:1 E5:1 G5:3 A5:1",
    "F#5:5 r:1", "'G4:2 B4:2 D5:2", "C#5:3 B4:1 A4:2", "D5:6", "~:4 r:2",
]
UNDER_RETURN = [
    "'D4:3 E4:1 F#4:2", "E4:2 D4:1 B3:3", "A3:3 B3:1 D4:2", "'C#4:2 E4:2 C#4:2", "'F#4:3 G4:1 A4:2", "'B4:2 G4:1 F#4:1 E4:2", "'D4:3 F#4:3", "'E4:2 'G4:4",
    "'D4:5 r:1", "'G4:3 E4:3", "'D4:2 G4:2 B4:2", "A4:4 F#4:2", "'G4:5 r:1", "'E4:2 D4:1 C#4:3",
    "'D4:2 C#4:2 B3:2", "B3:4 G4:2", "'E4:3 D4:1 C#4:2", "'D4:3 E4:1 F#4:2", "~:4 r:2",
]
RETURN_CHORDS = ["D", "Em7", "D/F#", "A", "D", "Em7", "Gmaj7", "Asus", "G", "C", "G", "D/A", "Em7", "A7", "Bm", "Em7", "A7", "D", "Dend"]

# A halt by the roadside: the clarinet talks to itself, always a little after the beat. Three bars, three bars, five.
HALT = [
    "r:2 'B3:2 D4:2", "~:2 C4:1 B3:1 A3:2", "G3:5 r:1", "r:2 'C4:2 E4:2", "~:3 D4:1 B3:2", "C4:5 r:1",
    "r:1 'A3:1 C4:1 D4:1 F#4:2", "~:4 E4:2", "'E4:2 D4:1 C4:3", "'A3:2 B3:1 A3:3", "'D4:5 r:1",
]
HALT_CHORDS = ["G", "D/F#", "Em7", "C", "G/B", "Am7", "D7", "Bm", "C", "D/F#", "Dend"]

# Bars where nobody sings are the guitar's own: (quaver, string, note, weight).
OPENING = [
    ((0, 0, "D2", 1), (1, 2, "D3", .5), (2, 3, "A3", .7), (3, 4, "D4", .9), (4, 4, "E4", .6), (5, 5, "F#4", .9)),
    ((0, 0, "E2", .9), (1, 2, "E3", .5), (2, 5, "E4", .8), (3, 4, "D4", .7), (4, 3, "B3", .75), (5, 2, "E3", .4)),
    ((0, 1, "C3", 1), (1, 2, "E3", .5), (2, 3, "G3", .6), (3, 4, "C4", .7), (4, 5, "E4", .8), (5, 4, "D4", .55)),
    ((0, 1, "A2", .9), (.12, 2, "E3", .55), (.24, 3, "G3", .6), (.38, 4, "D4", .7), (3, 4, "C#4", .7)),
]
GOODBYE = [((0, 1, "Bb2", .75), (2, 3, "G3", .5), (3, 4, "D4", .55), (5, 5, "E4", .4)),
           ((0, 0, "D2", .85), (.14, 1, "A2", .5), (.28, 2, "D3", .5), (.42, 3, "A3", .55), (.58, 4, "D4", .6), (.78, 5, "F#4", .7))]
LINK = [((0, 0, "D2", .9), (1, 3, "A3", .55), (2, 4, "D4", .7), (3, 4, "E4", .6), (4, 5, "F#4", .8), (5, 5, "G4", .5)),
        ((0, 1, "C3", .9), (1, 3, "G3", .5), (2, 5, "E4", .8), (3, 4, "D4", .6), (4, 1, "A2", .7), (5, 3, "G3", .45))]

# The double bass only marks the way: (quaver, note, quavers) for each chord, or silence.
BASS = {
    "D": ((0, "D2", 5),), "Em7": ((0, "E2", 5),), "D/F#": ((0, "F#2", 5),), "A": ((0, "A1", 4), (4, "C#2", 2)), "Bm": ((0, "B1", 5),),
    "Asus": ((0, "A1", 5),), "G": ((0, "G1", 5),), "C": ((0, "C2", 5),), "G/B": ((0, "B1", 5),), "D/A": ((0, "A1", 5),),
    "A7": ((0, "A1", 3), (4, "C#2", 2)), "Bm/A": ((0, "A1", 5),), "Gmaj7": ((0, "G1", 5),), "F#7": ((0, "F#1", 5),), "Am7": ((0, "A1", 5),),
    "D7": ((0, "D2", 5),), "Gm/Bb": ((0, "Bb1", 5),), "Dend": ((0, "D2", 6),), "A7hold": (),
}


def lower(tune):
    """The clarinet tells the theme first, an octave down, in its dark register."""
    return [" ".join(token if token.startswith("r") else token.replace("5:", "x:").replace("4:", "3:").replace("x:", "4:")
                     for token in bar.split()) for bar in tune]


FEET = [((0, "low", .3), (2, "shake", .5), (4, "shake", .42)), ((2, "shake", .5), (4, "shake", .4)), ((0, "low", .26), (2, "shake", .48), (4, "shake", .4), (5, "shake", .3)), ((2, "shake", .45),)]

PIECE = {
    "bar": 6, "loudness": -17,
    "stage": {"guitar": (-.25, .20), "flute": (.28, .34), "clarinet": (.05, .32), "bass": (-.05, .12), "drums": (.2, .25)},
    "levels": {"guitar": -22, "flute": -20.5, "clarinet": -20.5, "bass": -25, "drums": -34},
    "bass": BASS,
    "blocks": [
        {"opening": True, "sections": [
            {"tabs": OPENING[:3], "loudness": .82, "pulse": 98},
            {"clarinet": ["r:4 'A3:2"], "tabs": [OPENING[3]], "loudness": .8, "pulse": 98},
            {"clarinet": lower(THEME), "chords": THEME_CHORDS, "loudness": .8, "pulse": 104,
             "pickings": "bare road bare walk road bare road sigh road road turn walk road bare road"},
            {"tabs": GOODBYE, "loudness": .72, "pulse": 94},
        ]},
        {"opening": True, "sections": [
            {"flute": ["r:6", "r:4 'A4:2"], "tabs": LINK, "loudness": .85, "pulse": 104},
            {"flute": SHARED_FLUTE, "clarinet": SHARED_CLARINET, "behind": (), "chords": THEME_CHORDS, "bass": True, "drums": FEET, "loudness": (.82, .96), "pulse": 108,
             "pickings": "road road turn walk road turn road walk road road turn road road walk roll"},
        ]},
        {"sections": [
            {"flute": MIDDLE_FLUTE, "clarinet": MIDDLE_CLARINET, "behind": (), "chords": MIDDLE_CHORDS, "bass": True, "loudness": .78, "pulse": 94,
             "pickings": "roll bare roll sigh bare road road turn road sigh bare sigh roll"},
            {"flute": RETURN, "clarinet": UNDER_RETURN, "behind": (), "chords": RETURN_CHORDS, "bass": True, "drums": FEET, "loudness": (.84, 1), "pulse": 107,
             "pickings": "road turn road walk road turn road walk turn road turn road road walk sigh bare sigh bare roll"},
        ]},
        {"sections": [
            {"clarinet": HALT, "chords": HALT_CHORDS, "loudness": .74, "pulse": 92, "pickings": "sigh bare roll sigh bare roll bare sigh bare sigh roll"},
        ]},
    ],
}
