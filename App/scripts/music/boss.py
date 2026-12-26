"""Le gardien: what looked at you on the island has stood up. E minor and its cold F, the same rising fifth; four beats, eight quavers."""
from bowing import saw

CELLOS = {"Em": ("E3", "G3", "B3", "E4"), "F": ("F3", "A3", "C4", "F4"), "C": ("C3", "E3", "G3", "C4"), "D": ("D3", "F#3", "A3", "D4"), "B": ("B2", "D#3", "F#3", "B3"),
          "Am": ("A2", "C3", "E3", "A3"), "G": ("G2", "B2", "D3", "G3")}
VIOLINS = {"Em": ("E4", "G4", "B4", "E5"), "F": ("F4", "A4", "C5", "F5"), "C": ("E4", "G4", "C5", "E5"), "D": ("D4", "F#4", "A4", "D5"), "B": ("D#4", "F#4", "B4", "D#5"),
           "Am": ("E4", "A4", "C5", "E5"), "G": ("D4", "G4", "B4", "D5")}
# Three, three, two: something heavy which limps, and runs all the same.
LIMP = ("0 0 2 0 0 2 0 1", "0 0 2 0 0 3 2 1", "0 0 2 0 0 2 3 2", "0 0 3 0 0 2 1 2")
STORM = ("0 1 2 3 2 1 0 2", "3 2 1 2 3 2 1 0", "0 2 3 2 0 2 3 2", "3 2 3 1 2 1 0 2")

# The blow on which a block may stop dead.
LAST = "'E4:2 r:6"

WAKING_CHORDS = ["Em", "Em", "F", "Em"]
WAKING = ["r:8", "r:4 'E3:1 'E3:1 'G3:2", "r:8", "r:2 'B2:2 'E3:1 'E3:1 'B2:2"]

# The fifth again, but it does not ask any more.
THEME = [
    "'E4:3 'B4:5", "~:2 'A4:1 'G4:1 'E4:4", "'F#4:3 'A4:3 'D5:2", "'B4:6 r:2",
    "'E4:3 'B4:3 'E5:2", "'C5:3 'B4:1 'A4:4", "'A4:3 'C5:3 'A4:2", "'B4:4 'F#4:3 r:1",
]
THEME_CHORDS = ["Em", "C", "D", "B", "Em", "Am", "F", "B"]
OVER_THEME = [
    "r:8", "r:4 'C5:2 'E5:2", "'D5:6 'F#5:2", "'D#5:1 'F#5:1 'B5:1 'F#5:1 'D#5:1 'F#5:1 'A5:1 'B5:1",
    "'G5:6 'E5:2", "'E5:6 'C5:2", "'F5:4 'A5:4", "'F#5:4 'D#5:3 r:1",
]
TREAD = [
    "'E3:3 'E3:3 'B2:2", "'C3:3 'C3:3 'G2:2", "'D3:3 'D3:3 'A2:2", "'B2:3 'B2:3 'F#3:2", "'E3:3 'E3:3 'G3:2", "'A2:3 'A2:3 'E3:2", "'F3:3 'F3:3 'C3:2", "'B2:4 'D#3:3 r:1",
]
GROUND = ["'E2:7 r:1", "'C3:7 r:1", "'D3:7 r:1", "'B2:7 r:1", "'E2:7 r:1", "'A2:7 r:1", "'F2:7 r:1", "'B2:7 r:1"]

# One runs, it follows.
RUN = [
    "'E5:1 'F#5:1 'G5:1 'F#5:1 'E5:1 'B4:1 'E5:1 'G5:1", "'F#5:1 'G5:1 'A5:1 'G5:1 'F#5:1 'D5:1 'F#5:1 'A5:1", "'G5:1 'A5:1 'G5:1 'E5:1 'C5:1 'E5:1 'G5:1 'C6:1", "'B5:2 'A5:1 'F#5:1 'D#5:2 'B4:2",
    "'E5:1 'F#5:1 'G5:1 'B5:1 'E6:1 'D6:1 'B5:1 'G5:1", "'A5:1 'B5:1 'C6:1 'B5:1 'A5:1 'E5:1 'C5:1 'E5:1", "'A5:1 'C6:1 'F5:1 'A5:1 'C5:1 'F5:1 'A5:1 'C6:1", "'B5:3 'A5:1 'F#5:2 'D#5:2",
]
RUN_CHORDS = ["Em", "D", "C", "B", "Em", "Am", "F", "B"]
FOLLOWING = [
    "'E4:3 'G4:3 'E4:2", "'F#4:3 'A4:3 'F#4:2", "'G4:3 'E4:3 'C4:2", "'F#4:4 r:4", "'G4:3 'B4:3 'G4:2", "'A4:3 'E4:3 'C4:2", "'A4:3 'F4:3 'C4:2", "'B3:2 'D#4:2 'F#4:2 'A4:2",
]
RUN_TREAD = ["'E3:3 'E3:3 'B2:2", "'D3:3 'D3:3 'A2:2", "'C3:3 'C3:3 'G2:2", "'B2:4 r:4", "'E3:3 'E3:3 'B2:2", "'A2:3 'A2:3 'E3:2", "'F3:3 'F3:3 'C3:2", "'B2:2 'D#3:2 'F#3:2 'B2:2"]

# Behind a rock. It is looking for you.
HIDING_CHORDS = ["Em", "Em", "F", "F", "Am", "D"]
HIDING = ["'B3:2 'E4:6", "~:4 'G4:2 'E4:2", "'F4:6 'A4:2", "'C5:4 'A4:4", "'C5:4 'E5:4", "'D5:4 'A4:2 'F#4:2"]
SHIVER = ["r:8", "r:8"] + [" ".join(f"'{note}:1" for note in notes.split()) for notes in (
    "A4 A4 A4 A4 A4 A4 A4 A4", "C5 C5 C5 C5 C5 C5 C5 C5", "E5 E5 E5 E5 E5 E5 E5 E5", "F#5 F#5 F#5 F#5 A5 A5 A5 A5")]

# G major: the sun comes out, one stands up, and for eight bars one is as tall as it is.
STANDING = [
    "'D4:2 'G4:4 'A4:2", "'A4:3 'B4:1 'A4:2 'F#4:2", "'G4:2 'B4:4 'D5:2", "'E5:4 'C5:3 r:1", "'D5:3 'B4:3 'G4:2", "'A4:4 'D5:4", "'C5:3 'B4:1 'A4:2 'E4:2", "'D#4:4 'F#4:3 r:1",
]
STANDING_CHORDS = ["G", "D", "Em", "C", "G", "D", "Am", "B"]
STANDING_TREAD = ["'G2:4 'D3:4", "'D3:4 'A2:4", "'E3:4 'B2:4", "'C3:7 r:1", "'G2:4 'B2:4", "'D3:4 'F#3:4", "'A2:4 'C3:4", "'B2:4 'D#3:3 r:1"]
STANDING_GROUND = ["'G2:7 r:1", "'D2:7 r:1", "'E2:7 r:1", "'C3:7 r:1", "'G2:7 r:1", "'D2:7 r:1", "'A2:7 r:1", "'B2:7 r:1"]

# It breathes. Every breath is a wall.
BREATH = ["r:4 'B4:4", "~:2 'D5:2 'B4:4", "'A4:4 'C5:4", "'B4:6 r:2", "'G4:4 'E4:4", "'F#4:4 'A4:4", "'C5:4 'A4:4", "'B4:7 r:1"]
BREATH_CHORDS = ["Em", "Em", "F", "B", "C", "D", "Am", "B"]
WALLS = ["'E3:3 r:5", "r:4 'E3:1 'E3:1 'G3:2", "'F3:3 r:5", "'B2:3 r:1 'D#3:2 'B2:2", "'C3:3 r:5", "'D3:3 r:1 'D3:2 'A2:2", "'A2:3 r:5", "'B2:2 'B2:2 'D#3:2 'F#3:2"]
BLOWS = ["'E4:3 'G4:3 'B4:2", "'C5:3 'G4:3 'E4:2", "'A4:3 'C5:3 'E5:2", "'D#5:3 'B4:3 'F#4:2", LAST]
BLOWS_CHORDS = ["Em", "C", "Am", "B", "Em"]
BLOWS_LOW = ["'E3:3 'E3:3 'E3:2", "'C3:3 'C3:3 'C3:2", "'A2:3 'A2:3 'A2:2", "'B2:3 'B2:3 'B2:2", "'E3:2 r:6"]

BASS = {"Em": ((0, "E1", 3), (3, "E1", 3), (6, "B1", 2)), "F": ((0, "F1", 3), (3, "F1", 3), (6, "C2", 2)), "C": ((0, "C2", 3), (3, "C2", 3), (6, "G1", 2)), "D": ((0, "D2", 3), (3, "D2", 3), (6, "A1", 2)),
        "B": ((0, "B1", 3), (3, "B1", 3), (6, "F#1", 2)), "Am": ((0, "A1", 3), (3, "A1", 3), (6, "E1", 2)), "G": ((0, "G1", 3), (3, "G1", 3), (6, "D2", 2))}


def pound(*lows, mids=(), crash=False):
    """Skins, no kit: the biggest one falls with the feet."""
    return tuple((quaver, "low", 1 if quaver == 0 else .85) for quaver in lows) + tuple((quaver, "kick", .8) for quaver in lows if quaver in (0, 3)) \
        + tuple((quaver, "mid", .65) for quaver in mids) + (((0, "crash", .6),) if crash else ())


STEPS = [pound(0), pound(0, 6), pound(0, 3, 6), pound(0, 3, 6, mids=(4, 5, 7))]
WAR = [pound(0, 3, 6, mids=(2, 5), crash=True), pound(0, 3, 6, mids=(1, 4, 7)), pound(0, 3, 6, mids=(2, 5)), pound(0, 3, 4, 6, mids=(5, 7)),
       pound(0, 3, 6, mids=(2, 5), crash=True), pound(0, 3, 6, mids=(1, 4, 7)), pound(0, 3, 6, mids=(2, 4, 5)), pound(0, 2, 4, 6, mids=(5, 7))]
SWELL = [pound(0), pound(6), pound(0, 6), pound(0, 3, 6), pound(0, 3, 6, mids=(4, 5, 7)), pound(0, 2, 4, 5, 6, 7, mids=(1, 3))]
WALL = [pound(0, crash=True), pound(4, 5, 6), pound(0), pound(0, 4, 6), pound(0, crash=True), pound(0, 4, 6), pound(0, mids=(5, 6, 7)), pound(0, 2, 4, 6, mids=(5, 7))]
# The others stop dead on it, the skins and the cellos never do.
END = [pound(0, 3, 6, mids=(4, 5, 7), crash=True)]

PIECE = {
    "bar": 8, "loudness": -16, "sway": .3, "hall": 2.2, "bass": BASS,
    "stage": {"cellos": (.3, .2), "violins": (-.35, .28), "horns": (-.15, .38), "trombones": (.35, .35), "trumpets": (.15, .42), "tuba": (.4, .3), "bass": (-.05, .1), "drums": (.03, .38)},
    "levels": {"cellos": -18.5, "violins": -20.5, "horns": -19.5, "trombones": -23, "trumpets": -24, "tuba": -24, "bass": -23, "drums": -16},
    "blocks": [
        {"opening": True, "sections": [
            {"cellos": saw(WAKING_CHORDS, LIMP, CELLOS), "trombones": WAKING, "accents": (0, 3, 6), "chords": WAKING_CHORDS, "bass": True, "drums": STEPS, "loudness": (.75, .92), "pulse": 150},
            {"horns": THEME + [LAST], "violins": OVER_THEME + ["'E5:2 r:6"], "cellos": saw(THEME_CHORDS + ["Em"], LIMP, CELLOS), "trombones": TREAD + ["'E3:2 r:6"], "tuba": GROUND + ["'E2:2 r:6"], "behind": ("violins",), "accents": (0, 3, 6),
             "chords": THEME_CHORDS + ["Em"], "bass": True, "drums": WAR + END, "loudness": (.92, 1), "pulse": 152},
        ]},
        {"sections": [
            {"violins": RUN, "horns": FOLLOWING, "cellos": saw(RUN_CHORDS, LIMP, CELLOS), "trombones": RUN_TREAD, "behind": ("horns", "trombones"), "accents": (0, 3, 6),
             "chords": RUN_CHORDS, "bass": True, "drums": WAR, "loudness": (.9, 1), "pulse": 158},
            {"horns": HIDING, "violins": SHIVER, "cellos": saw(HIDING_CHORDS, ("0 . . 0 . . 0 .", "0 . 0 0 . 0 0 1", "0 0 2 0 0 2 0 1"), CELLOS), "behind": ("violins",), "accents": (0, 3, 6),
             "chords": HIDING_CHORDS, "bass": True, "drums": SWELL, "loudness": (.68, 1.02), "pulse": 154},
        ]},
        {"sections": [
            {"horns": STANDING, "trumpets": ["r:8"] * 4 + STANDING[4:], "violins": saw(STANDING_CHORDS, STORM, VIOLINS), "cellos": saw(STANDING_CHORDS, ("0 2 3 2 0 2 3 2", "0 2 3 0 2 3 2 1"), CELLOS),
             "trombones": STANDING_TREAD, "tuba": STANDING_GROUND, "behind": ("violins", "trombones"), "accents": (0, 4), "chords": STANDING_CHORDS, "bass": True, "drums": WAR,
             "loudness": (.88, 1), "pulse": 150},
            {"horns": THEME + [LAST], "trumpets": THEME + [LAST], "violins": saw(THEME_CHORDS, STORM, VIOLINS) + ["'E5:2 r:6"], "cellos": saw(THEME_CHORDS + ["Em"], LIMP, CELLOS),
             "trombones": TREAD + ["'E3:2 r:6"], "tuba": GROUND + ["'E2:2 r:6"], "behind": ("violins",), "accents": (0, 3, 6), "chords": THEME_CHORDS + ["Em"], "bass": True,
             "drums": WAR + END, "loudness": (.98, 1.06), "pulse": 156},
        ]},
        {"sections": [
            {"horns": BREATH, "trombones": WALLS, "tuba": WALLS, "cellos": saw(BREATH_CHORDS, ("0 . 0 0 . 0 0 .", "0 . 0 0 0 . 0 1"), CELLOS), "accents": (0, 3, 6), "chords": BREATH_CHORDS, "bass": True,
             "drums": WALL, "loudness": (.8, .96), "pulse": 140},
            {"horns": BLOWS, "trumpets": BLOWS, "violins": saw(BLOWS_CHORDS[:-1], STORM, VIOLINS) + ["'E5:2 r:6"], "cellos": saw(BLOWS_CHORDS, LIMP, CELLOS), "trombones": BLOWS_LOW,
             "tuba": BLOWS_LOW, "behind": ("violins",), "accents": (0, 3, 6), "chords": BLOWS_CHORDS, "bass": True, "drums": WAR[:4] + END, "loudness": 1.04, "pulse": 154},
        ]},
    ],
}
