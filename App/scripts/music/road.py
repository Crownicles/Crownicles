"""La route du roi: the theme of the game, told on the way. Three in a bar, six quavers."""

# The theme sets off on a fourth, walks down to rest, and only finds its way home through the flat seventh (the chord of C).
PICKUP = ["r:4 A4:2"]
THEME = [
    "D5:3 E5:1 F#5:2", "E5:2 D5:1 B4:3", "A4:3 B4:1 D5:2", "E5:4 'A4:2",
    "D5:3 E5:1 F#5:2", "G5:2 F#5:1 E5:3", "F#5:2 E5:1 D5:1 B4:2", "A4:4 'A4:2",
    "'B4:3 C5:1 D5:2", "E5:2 D5:1 C5:3", "'B4:2 D5:2 G5:2", "F#5:4 E5:1 D5:1",
    "'E5:3 F#5:1 D5:2", "C#5:2 B4:1 A4:3", "D5:5 r:1",
]
THEME_CHORDS = ["D", "Em7", "D/F#", "A", "D", "Em7", "Bm", "Asus", "G", "C", "G/B", "D/A", "Em7", "A7", "D"]

# What the clarinet answers under the flute, moving when she holds and holding when she moves.
UNDER_THEME = [
    "F#4:6", "G4:4 F#4:1 E4:1", "F#4:6", "E4:2 C#4:2 E4:2",
    "F#4:4 A4:2", "B4:3 G4:3", "F#4:4 D4:2", "E4:2 D4:2 C#4:2",
    "D4:6", "G4:3 E4:3", "D4:2 G4:2 B4:2", "A4:4 F#4:2",
    "G4:6", "E4:2 D4:1 C#4:3", "D4:2 F#4:2 A4:2",
]

# The middle: B minor, longer steps. The light goes down once, on the G minor, before the way out.
MIDDLE = [
    "'F#5:4 E5:2", "D5:2 C#5:1 B4:3", "'G4:2 B4:2 D5:2", "C#5:5 r:1",
    "'D5:4 C#5:2", "B4:2 A4:1 G4:3", "'A4:2 C5:2 E5:2", "D5:4 F#5:2",
    "'G5:3 F#5:1 E5:2", "D5:2 Bb4:4", "'A4:4 D5:2", "E5:5 r:1", "r:4 'A4:2",
]
MIDDLE_CHORDS = ["Bm", "Bm/A", "Gmaj7", "F#7", "Bm", "Em7", "Am7", "D7", "G", "Gm/Bb", "D/A", "Asus", "A7hold"]
# Who sings the middle: the clarinet asks, the flute answers, and they leave it together.
MIDDLE_FLUTE = ["r:6"] * 4 + MIDDLE[4:9] + ["D5:2 Bb4:4", "'A4:4 D5:2", "E5:5 r:1", "r:4 'A4:2"]
MIDDLE_CLARINET = [bar.replace("5:", "4:").replace("G4:2 B4:2", "G3:2 B3:2").replace("B4:3", "B3:3") for bar in MIDDLE[:4]] \
    + ["r:6", "r:4 'B3:2", "C4:4 A3:2", "F#4:4 D4:2", "'B3:3 D4:3", "G4:2 D4:4", "'F#4:4 A4:2", "G4:3 E4:2 r:1", "r:6"]

# The return. The road is known by now: the second half is told in fewer words, and avoids its end once.
RETURN = THEME[:8] + ["'B4:3 C5:1 D5:2", "E5:2 D5:1 C5:3", "'B4:2 D5:2 G5:2", "F#5:3 E5:1 D5:2", "'E5:3 F#5:1 D5:2", "C#5:2 B4:1 A4:3",
                      "B4:5 r:1", "'G4:2 B4:2 D5:2", "C#5:3 B4:1 A4:2", "D5:6", "D5:4 r:2"]
UNDER_RETURN = UNDER_THEME[:14] + ["D4:2 C#4:2 B3:2", "B3:4 G4:2", "E4:3 D4:1 C#4:2", "D4:3 E4:1 F#4:2", "F#4:4 r:2"]
RETURN_CHORDS = THEME_CHORDS[:14] + ["Bm", "Em7", "A7", "D", "Dend"]

# Bars where nobody sings are the guitar's own: (quaver, string, note, weight).
OPENING = [
    ((0, 0, "D2", 1), (1, 2, "D3", .5), (2, 3, "A3", .7), (3, 4, "D4", .9), (4, 4, "E4", .6), (5, 5, "F#4", .9)),
    ((0, 0, "E2", .9), (1, 2, "E3", .5), (2, 5, "E4", .8), (3, 4, "D4", .7), (4, 3, "B3", .75), (5, 2, "E3", .4)),
    ((0, 1, "C3", 1), (1, 2, "E3", .5), (2, 3, "G3", .6), (3, 4, "C4", .7), (4, 5, "E4", .8), (5, 4, "D4", .55)),
    ((0, 1, "A2", .9), (.12, 2, "E3", .55), (.24, 3, "G3", .6), (.38, 4, "D4", .7), (3, 4, "C#4", .7)),
]
LINK = [((0, 0, "D2", .9), (1, 3, "A3", .55), (2, 4, "D4", .7), (3, 4, "E4", .6), (4, 5, "F#4", .8), (5, 5, "G4", .5)),
        ((0, 1, "C3", .9), (1, 3, "G3", .5), (2, 5, "E4", .8), (3, 4, "D4", .6), (4, 1, "A2", .7), (5, 3, "G3", .45))]
CODA = [((0, 1, "C3", .8), (1, 3, "G3", .5), (2, 4, "D4", .65), (3, 5, "E4", .75), (5, 4, "D4", .45)),
        ((0, 1, "B2", .8), (2, 3, "G3", .5), (3, 4, "D4", .6), (4, 5, "G4", .65)),
        ((0, 1, "Bb2", .75), (2, 3, "G3", .5), (3, 4, "D4", .55), (5, 5, "E4", .4)),
        ((0, 0, "D2", .85), (.14, 1, "A2", .5), (.28, 2, "D3", .5), (.42, 3, "A3", .55), (.58, 4, "D4", .6), (.78, 5, "F#4", .7))]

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


PIECE = {
    "bar": 6, "loudness": -17,
    "stage": {"guitar": (-.25, .20), "flute": (.28, .34), "clarinet": (.05, .32), "bass": (-.05, .12)},
    "levels": {"guitar": -21.5, "flute": -20.5, "clarinet": -20.5, "bass": -26},
    "bass": BASS,
    "sections": [
        {"entry": True, "tabs": OPENING[:3], "loudness": .82, "pulse": 98},
        {"clarinet": lower(PICKUP), "tabs": [OPENING[3]], "loudness": .8, "pulse": 96},
        {"clarinet": lower(THEME), "chords": THEME_CHORDS, "loudness": .8, "pulse": 104,
         "pickings": "bare road bare walk road bare road sigh road road turn walk road bare road"},
        {"entry": True, "flute": ["r:6", "r:4 'A4:2"], "tabs": LINK, "loudness": .85, "pulse": 104},
        {"flute": THEME, "clarinet": UNDER_THEME, "chords": THEME_CHORDS, "bass": True, "loudness": .95, "pulse": 108,
         "pickings": "road road turn walk road turn road walk road road turn road road walk road"},
        {"entry": True, "flute": MIDDLE_FLUTE, "clarinet": MIDDLE_CLARINET, "chords": MIDDLE_CHORDS, "bass": True, "loudness": .78, "pulse": 94,
         "pickings": "roll bare roll sigh bare road road turn road sigh bare sigh roll"},
        {"flute": RETURN, "clarinet": UNDER_RETURN, "chords": RETURN_CHORDS, "bass": True, "loudness": 1, "pulse": 107,
         "pickings": "road turn road walk road turn road walk turn road turn road road walk sigh bare sigh bare roll"},
        {"tabs": CODA, "loudness": .7, "pulse": 92},
    ],
}
