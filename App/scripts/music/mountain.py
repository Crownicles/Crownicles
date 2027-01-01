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

# No court up here: one horn, wide steps, and what the other side of the valley makes of them.
SUMMIT = [
    "'C4:1 'E4:1 'G4:6", "~:2 'C5:1 'G4:1 'E4:4", "r:2 'C4:1 'F4:1 'A4:4", "~:2 'G4:1 'D4:1 'G4:4", "'C4:1 'E4:1 'G4:3 'C5:3", "~:2 'A4:1 'F#4:1 'D4:4",
    "r:2 'E4:1 'G4:1 'A4:4", "~:4 'F4:2 'C4:2", "'D4:2 'G4:6", "~:6 r:2", "'C4:6 r:2",
]
VALLEY = [
    "r:5 'C5:1 'E5:1 'G5:1", "~:3 r:5", "r:8", "r:4 'G5:1 'D5:1 'G5:2", "~:2 r:6", "r:5 'A5:1 'F#5:1 'D5:1",
    "r:8", "r:5 'A5:1 'F5:1 'C5:1", "~:4 r:4", "r:3 'D5:1 'G5:4", "'G5:6 r:2",
]
SUMMIT_CHORDS = ["C", "Am7", "F", "G", "C", "D/F#", "Am7", "F", "Gsus", "G", "C"]

# Up there, not much is left to say. Seven bars.
THIN_AIR = ["r:2 'G4:2 C5:3 D5:1", "E5:5 r:3", "r:3 'D5:1 C5:1 A4:3", "~:1 B4:5 r:2", "r:2 'G4:2 B4:2 E4:2", "A4:4 G4:1 F4:1 E4:2", "'C4:6 r:2"]
THIN_AIR_CHORDS = ["C", "Fmaj7", "D/F#", "G", "Em7", "Fmaj7", "C"]

BASS = {"C": ((0, "C2", 7),), "F": ((0, "F1", 7),), "G": ((0, "G1", 7),), "D/F#": ((0, "F#1", 7),), "Am7": ((0, "A1", 7),), "Gsus": ((0, "G1", 7),)}
PADS = {"C": ("C3", "G3", "E4"), "F": ("C3", "A3", "C4"), "G": ("G2", "D3", "B3"), "D/F#": ("F#2", "D3", "A3"), "Am7": ("A2", "E3", "C4"), "Gsus": ("G2", "D3", "C4")}

PIECE = {
    "bar": 8, "loudness": -18, "sway": 1.3, "hall": 3.4, "bass": BASS, "pads": PADS, "scale": "C D E F G A B",
    "stage": {"guitar": (-.4, .28), "horn": (-.1, .6), "strings": (0, .45), "flute": (.45, .8),
              "clarinet": (.05, .4), "bass": (-.05, .15), "weather": (0, .3)},
    "levels": {"guitar": -22, "horn": -20, "strings": -30, "flute": -21.5, "clarinet": -22, "bass": -24, "weather": -33},
    "blocks": [
        {"opening": True, "sections": [
            {"horn": CALL, "flute": ECHO, "behind": ("flute",), "chords": CALL_CHORDS, "pickings": "drop wave drop wave2 wave drop wave2 drop wave drop", "weather": "wind", "loudness": .82, "pulse": 90},
        ]},
        {"opening": True, "sections": [
            {"flute": EAGLE, "clarinet": SMALL, "chords": EAGLE_CHORDS, "pickings": "wave wave2 wave wave", "pads": .7, "bass": True, "loudness": .85, "pulse": 98},
        ]},
        {"sections": [
            {"horn": SUMMIT, "flute": VALLEY, "behind": ("flute",), "chords": SUMMIT_CHORDS, "pickings": "wave2 wave wave", "bass": True,
             "weather": "wind", "loudness": (.8, .95), "pulse": 90},
        ]},
        {"sections": [
            {"clarinet": THIN_AIR, "chords": THIN_AIR_CHORDS, "pickings": "wave drop wave2 drop", "weather": "wind", "loudness": .74, "pulse": 86},
        ]},
    ],
}
