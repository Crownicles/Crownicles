"""Les cimes: a horn calls, and what comes back is not quite what it said. C major with one F sharp for the altitude; four slow beats, eight quavers."""

CALL = [
    "'G3:1 C4:1 G4:6", "~:2 'E4:2 D4:1 C4:3", "r:2 'A3:1 C4:1 F4:4", "~:3 E4:1 D4:4", "'G3:1 C4:1 G4:4 A4:2",
    "~:2 F#4:2 D4:4", "r:2 'E4:2 G4:3 E4:1", "'D4:2 C4:2 A3:4", "'C4:4 D4:4", "~:5 r:3",
]
ECHO = [
    "r:8", "r:4 'G4:1 C5:1 G5:2", "~:2 r:6", "r:8", "r:8", "r:5 'A5:1 F#5:1 D5:1", "~:1 r:7", "r:4 'C5:1 F5:1 A5:2", "~:3 r:5", "r:8",
]
CALL_CHORDS = ["C", "Am7", "F", "G", "C", "D/F#", "Am7", "F", "Gsus", "G"]

# An eagle, which does not need to hurry, and somebody small who looks up.
EAGLE = [
    "'G5:5 E5:1 C5:1 E5:1", "'B5:3 A5:1 E5:4", "r:1 'F5:1 A5:1 C6:3 A5:2", "'G5:6 r:2", "r:1 'G5:1 C6:1 E6:3 D6:2",
    "~:2 A5:2 F#5:4", "'G5:3 F5:1 E5:2 C5:2", "'A5:4 G5:2 F5:2", "'D5:6 r:2", "'E5:6 r:2",
]
SMALL = [
    "'E4:8", "'E4:4 C4:4", "'A4:6 r:2", "'G4:4 'A4:1 B4:1 D5:2", "'C5:4 G4:4", "'A4:4 D4:4", "'C4:4 E4:3 r:1", "'F4:4 A4:4", "'B4:5 r:3", "'C5:6 r:2",
]
EAGLE_CHORDS = ["C", "Am7", "F", "G", "C", "D/F#", "Am7", "F", "G", "C"]

SUMMIT = [
    "'C4:3 E4:1 G4:4", "'A4:4 G4:2 E4:2", "r:2 'F4:2 A4:2 C5:2", "B4:5 r:1 'G4:2", "'C5:3 B4:1 G4:4", "'A4:4 F#4:4",
    "'G4:3 F4:1 E4:2 C4:2", "'F4:2 E4:1 D4:1 A3:3 r:1", "'C4:4 D4:4", "~:6 r:2", "'C4:6 r:2",
]
LIGHT = [
    "r:8", "r:4 'C5:4", "'A5:8", "'G5:4 D5:4", "'E5:4 G5:4", "'F#5:4 'A5:4", "'E5:4 C5:4", "'A4:4 C5:4", "'G5:8", "'B5:4 'D5:4", "'E5:6 r:2",
]
ROCK = ["'C3:8", "'A2:7 r:1", "'F2:4 'C3:4", "'G2:7 r:1", "'C3:8", "'F#2:7 r:1", "'A2:8", "'F2:7 r:1", "'G2:8", "'G2:7 r:1", "'C3:6 r:2"]
SUMMIT_CHORDS = ["C", "Am7", "F", "G", "C", "D/F#", "Am7", "F", "Gsus", "G", "C"]

# Up there, not much is left to say. Seven bars.
THIN_AIR = ["r:2 'G4:2 C5:3 D5:1", "E5:5 r:3", "r:3 'D5:1 C5:1 A4:3", "~:1 B4:5 r:2", "r:2 'G4:2 B4:2 E4:2", "A4:4 G4:1 F4:1 E4:2", "'C4:6 r:2"]
THIN_AIR_CHORDS = ["C", "Fmaj7", "D/F#", "G", "Em7", "Fmaj7", "C"]

BASS = {"C": ((0, "C2", 7),), "F": ((0, "F1", 7),), "G": ((0, "G1", 7),), "D/F#": ((0, "F#1", 7),), "Am7": ((0, "A1", 7),), "Gsus": ((0, "G1", 7),)}
PADS = {"C": ("C3", "G3", "E4"), "F": ("C3", "A3", "C4"), "G": ("G2", "D3", "B3"), "D/F#": ("F#2", "D3", "A3"), "Am7": ("A2", "E3", "C4"), "Gsus": ("G2", "D3", "C4")}
STEPS = [((0, "low", .5),), (), ((0, "low", .55), (4, "low", .35)), (), ((0, "low", .6),), ((0, "low", .5), (6, "low", .3)), (), ((0, "low", .55),), ((0, "low", .6), (4, "low", .5)),
         ((0, "low", .6), (4, "low", .5), (6, "low", .45), (7, "low", .5)), ((0, "low", .8),)]

PIECE = {
    "bar": 8, "loudness": -18, "sway": 1.3, "hall": 3.4, "bass": BASS, "pads": PADS, "scale": "C D E F G A B",
    "stage": {"guitar": (-.4, .28), "horn": (-.1, .6), "horns": (-.2, .5), "trombones": (.35, .5), "violins": (.25, .5), "strings": (0, .45), "flute": (.45, .8),
              "clarinet": (.05, .4), "bass": (-.05, .15), "drums": (.1, .5)},
    "levels": {"guitar": -22, "horn": -20, "horns": -20.5, "trombones": -27, "violins": -24, "strings": -30, "flute": -21.5, "clarinet": -22, "bass": -24, "drums": -27},
    "blocks": [
        {"opening": True, "sections": [
            {"horn": CALL, "flute": ECHO, "behind": ("flute",), "chords": CALL_CHORDS, "pickings": "drop wave drop wave2 wave drop wave2 drop wave drop", "loudness": .82, "pulse": 92},
        ]},
        {"opening": True, "sections": [
            {"flute": EAGLE, "clarinet": SMALL, "chords": EAGLE_CHORDS, "pickings": "wave wave2 wave wave", "pads": .7, "bass": True, "loudness": .85, "pulse": 98},
        ]},
        {"sections": [
            {"horns": SUMMIT, "violins": LIGHT, "trombones": ROCK, "behind": ("violins",), "chords": SUMMIT_CHORDS, "pickings": "wave2 wave wave", "pads": .8, "bass": True,
             "drums": STEPS, "loudness": (.76, 1), "pulse": 98},
        ]},
        {"sections": [
            {"clarinet": THIN_AIR, "chords": THIN_AIR_CHORDS, "pickings": "wave drop wave2 drop", "loudness": .74, "pulse": 86},
        ]},
    ],
}
