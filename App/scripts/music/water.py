"""Au fil de l'eau: nothing falls on the beat, everything is carried over it. A major, six quavers in a bar, two waves in each."""

# The fourth is there, but it floats: it comes late, and is still held when the next wave arrives. Thirteen bars, for one of them went elsewhere.
AFLOAT = [
    "r:1 'E4:1 A4:4", "~:2 B4:1 C#5:1 E5:2", "~:4 D5:1 C#5:1", "B4:5 r:1",
    "r:1 'E4:1 A4:4", "~:1 B4:1 C#5:1 E5:1 F#5:1 A5:1", "G#5:3 E5:3", "'F#5:2 E5:1 C#5:1 A4:2",
    "~:1 'B4:1 C#5:1 D5:3", "~:2 C#5:1 B4:1 G#4:2", "A4:5 r:1", "r:2 'B4:2 G#4:2", "A4:5 r:1",
]
AFLOAT_UNDER = ["r:6"] * 4 + ["'C#4:5 r:1", "'A3:3 C#4:3", "'E4:5 r:1", "'D4:4 F#4:2", "'F#4:5 r:1", "'E4:4 D4:2", "'C4:5 r:1", "'B3:3 D4:3", "'C#4:5 r:1"]
AFLOAT_CHORDS = ["A", "Dmaj7", "Bm", "E", "A", "F#m", "C#m", "D", "Bm", "E", "Fmaj7", "E", "A"]

# The deep: the clarinet looks down, the flute only touches the surface.
DEEP = [
    "'F#4:3 G#4:1 A4:2", "G#4:2 F#4:1 E4:3", "'D4:3 E4:1 F#4:2", "E4:5 r:1",
    "'A4:2 C#5:3 B4:1", "~:4 G#4:2", "'A4:3 F#4:1 D4:2", "'E4:2 G#4:2 B4:2", "r:1 'E4:1 A4:4", "~:5 r:1",
]
DEEP_CHORDS = ["F#m", "C#m", "D", "A", "F#m", "E/G#", "Bm", "E", "A", "A"]
RIPPLES = ["r:6", "r:3 'C#6:1 B5:1 G#5:1", "r:6", "r:2 'A5:2 E5:2", "r:6", "r:3 'E6:1 B5:1 G#5:1", "r:6", "r:3 'B5:1 G#5:1 E5:1", "r:6", "r:3 'E5:1 C#5:1 A4:1"]

# Two boats, one a bar behind the other. The D minor is a cloud.
AHEAD = [
    "'C#5:2 E5:1 A5:3", "~:3 F#5:3", "'C#5:3 D5:1 E5:2", "'D5:3 B4:2 r:1", "'C#5:2 F#5:1 A5:3", "~:3 F#5:1 D5:2",
    "'E5:1 D5:1 C#5:1 B4:3", "C#5:5 r:1", "'D5:2 F#5:1 A5:3", "~:2 'F5:4", "E5:4 C#5:2", "A4:5 r:1",
]
BEHIND = [
    "r:6", "'D4:2 F#4:1 A4:3", "~:3 E4:3", "'E4:2 B3:1 G#3:3", "A3:5 r:1", "'B3:2 D4:1 F#4:3",
    "'E4:3 G#3:3", "'A3:2 C#4:1 E4:3", "'F#4:4 D4:2", "'D4:4 A3:2", "'C#4:4 E4:2", "'C#4:5 r:1",
]
BOATS_CHORDS = ["A", "D", "A", "E", "F#m", "Bm", "E", "A", "D", "Dm", "A", "A"]

# The beach: only the waves, and a gull twice.
WATER_CHORDS = ["A", "F#m", "D", "E", "C#m", "D", "Bm", "E", "E"]
GULL = ["r:6", "r:6", "r:3 'E5:1 A5:2", "~:2 B5:1 G#5:1 E5:1 r:1", "r:6", "r:6", "r:4 'F#5:1 A5:1", "G#5:4 r:2", "r:6"]

# The lake, in the evening, when nothing moves on it any more: the clarinet floats too, a fifth lower, and the flute only comes back to say good night.
EVENING = [
    "r:1 'A3:1 D4:4", "~:2 E4:1 F#4:1 A4:2", "~:4 G#4:1 F#4:1", "E4:5 r:1", "r:1 'A3:1 D4:4", "~:1 E4:1 G#4:1 B4:3",
    "'C#5:2 B4:1 G#4:3", "A4:5 r:1", "'F#4:3 D4:1 B3:2", "'C#4:2 E4:4", "'A3:5 r:1",
]
GOOD_NIGHT = [
    "r:6", "r:6", "r:6", "r:3 'C#5:1 E5:1 A5:1", "F#5:5 r:1", "r:6", "r:6", "r:2 'C#5:2 F#5:2", "~:2 E5:1 D5:3", "C#5:5 r:1", "r:6",
]
EVENING_CHORDS = ["D", "A", "Bm", "F#m", "D", "E", "C#m", "F#m", "Bm", "A", "A"]

BASS = {"A": ((0, "A1", 5),), "Dmaj7": ((0, "D2", 5),), "E": ((0, "E2", 5),), "F#m": ((0, "F#1", 5),), "Bm": ((0, "B1", 5),), "Fmaj7": ((0, "F1", 5),),
        "D": ((0, "D2", 5),), "C#m": ((0, "C#2", 5),), "E/G#": ((0, "G#1", 5),), "Dm": ((0, "D2", 5),)}

PIECE = {
    "bar": 6, "loudness": -18, "sway": 1.3, "hall": 2.4, "bass": BASS, "scale": "A B C# D E F# G#",
    "stage": {"guitar": (-.3, .3), "flute": (.35, .45), "clarinet": (.05, .38), "bass": (-.05, .15), "weather": (.1, .1)},
    "levels": {"guitar": -20, "flute": -20.5, "clarinet": -21, "bass": -24.5, "weather": -27},
    "blocks": [
        {"opening": True, "sections": [
            {"flute": AFLOAT, "clarinet": AFLOAT_UNDER, "chords": AFLOAT_CHORDS, "bass": True, "loudness": (.8, .9), "pulse": 116,
             "pickings": "tide swell tide ebb tide swell tide foam swell tide foam ebb foam"},
        ]},
        {"sections": [
            {"clarinet": DEEP, "flute": RIPPLES, "behind": ("flute",), "chords": DEEP_CHORDS, "pickings": "swell tide ebb foam swell tide swell ebb tide foam",
             "bass": True, "loudness": .8, "pulse": 100},
        ]},
        {"opening": True, "sections": [
            {"flute": AHEAD, "clarinet": BEHIND, "behind": (), "chords": BOATS_CHORDS, "bass": True, "loudness": (.84, .94), "pulse": 118,
             "pickings": "tide swell tide ebb swell tide swell tide foam swell tide foam"},
        ]},
        {"sections": [
            {"flute": GULL, "chords": WATER_CHORDS, "weather": "waves", "loudness": .76, "pulse": 88, "pickings": "foam ebb foam drop3 foam ebb foam ebb drop3"},
        ]},
        {"opening": True, "sections": [
            {"clarinet": EVENING, "flute": GOOD_NIGHT, "behind": ("flute",), "chords": EVENING_CHORDS, "bass": True, "loudness": .78, "pulse": 88,
             "pickings": "roll drop3 ebb roll drop3 ebb roll drop3 ebb drop3 roll"},
        ]},
    ],
}
