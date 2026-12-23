"""Jour de marché: the theme as a polka in G. Four beats in a bar, eight quavers; one is rarely in town for more than a minute."""

TUNE = [
    "'G4:2 G4:1 A4:1 'B4:2 'D5:2", "A4:1 B4:1 A4:1 G4:1 'E4:2 'G4:2", "'D4:2 E4:1 G4:1 'A4:2 'B4:2", "A4:4 r:2 'D4:1 F#4:1",
    "'G4:2 G4:1 A4:1 'B4:2 'D5:2", "'E5:2 D5:1 C5:1 'B4:2 'A4:2", "'B4:1 C5:1 B4:1 A4:1 'G4:2 'F#4:2", "'G4:2 'D4:2 'G4:2 r:2",
]
TUNE_CHORDS = ["G", "C", "G", "D7", "G", "C Am", "G D7", "G"]

# The gossip: E minor, all elbows, and one F that does not belong there.
GOSSIP = [
    "'E5:2 'B4:2 'E5:1 F#5:1 'G5:2", "'F#5:2 E5:1 D#5:1 'F#5:2 'B4:2", "'C5:1 D5:1 'E5:2 'D5:1 C5:1 'B4:2", "'A4:2 C5:1 B4:1 'A4:2 r:2",
    "'F5:2 E5:1 D5:1 'C5:2 'A4:2", "'G4:1 A4:1 B4:1 D5:1 'G5:3 r:1", "'E5:1 D5:1 C5:1 B4:1 'A4:2 'C5:2", "'B4:2 'A4:3 r:1 'D5:1 F#5:1",
]
GOSSIP_CHORDS = ["Em", "B7", "C G", "Am", "F", "G", "Am", "G D7"]
UNDER_GOSSIP = [
    "r:2 'G4:2 r:2 'B4:2", "r:2 'A4:2 r:2 'F#4:2", "'G4:4 'G4:4", "'E4:2 'E4:2 'C4:2 r:2",
    "r:2 'A4:2 r:2 'F4:2", "'D4:4 'B4:3 r:1", "'C4:2 'E4:2 'E4:2 'A4:2", "'G4:2 'F#4:3 r:3",
]

# The clarinet runs under the tune when the flute takes it up.
RUNNING = [
    "r:2 'D4:1 G4:1 'B4:2 'G4:2", "'E4:2 'G4:2 'C5:2 'G4:2", "'B3:2 'D4:2 'F#4:2 'G4:2", "'F#4:1 G4:1 A4:1 F#4:1 'D4:2 r:2",
    "r:2 'D4:1 G4:1 'B4:2 'G4:2", "'G4:2 'E4:2 'E4:2 'C4:2", "'D4:2 'G4:2 'E4:2 'D4:2", "'B3:2 'D4:2 'B3:2 r:2",
]


def higher(tune):
    return [bar.replace("5:", "6:").replace("4:", "5:") for bar in tune]


OOMPAH = {
    "G": ((0, "G1", 2), (4, "D2", 2)), "C": ((0, "C2", 2), (4, "G1", 2)), "D7": ((0, "D2", 2), (4, "A1", 2)), "Am": ((0, "A1", 2), (4, "E2", 2)),
    "Em": ((0, "E2", 2), (4, "B1", 2)), "B7": ((0, "B1", 2), (4, "F#2", 2)), "F": ((0, "F2", 2), (4, "C2", 2)),
}
TUBA = ["'G1:2 r:2 'D2:2 r:2", "'C2:2 r:2 'G1:2 r:2", "'G1:2 r:2 'D2:2 r:2", "'D2:2 r:2 'A1:2 r:2",
        "'G1:2 r:2 'D2:2 r:2", "'C2:2 r:2 'A1:2 r:2", "'D2:2 r:2 'D2:2 r:2", "'G1:2 r:2 'G1:2 r:2"]

JINGLE = [((2, "tambourine", .7), (6, "tambourine", .8), (7, "shake", .6))]
CROWD = [((0, "low", .35), (2, "clap", .55), (2, "tambourine", .7), (4, "low", .3), (6, "clap", .6), (6, "tambourine", .8), (7, "shake", .6))]

PIECE = {
    "bar": 8, "loudness": -17, "swing": .16, "sway": .35, "hall": 1.1,
    "stage": {"guitar": (-.35, .14), "flute": (.3, .22), "clarinet": (.05, .2), "bass": (-.05, .08), "tuba": (.4, .2), "drums": (.2, .16)},
    "levels": {"guitar": -18.5, "flute": -21.5, "clarinet": -20.5, "bass": -20.5, "tuba": -21, "drums": -20},
    "bass": OOMPAH,
    "sections": [
        {"entry": True, "clarinet": TUNE, "chords": TUNE_CHORDS, "pickings": "polka polka2", "bass": True, "loudness": .85, "pulse": 132},
        {"entry": True, "flute": higher(TUNE), "clarinet": RUNNING, "chords": TUNE_CHORDS, "pickings": "polka2 polka", "bass": True, "drums": JINGLE,
         "loudness": .92, "pulse": 134},
        {"entry": True, "flute": GOSSIP, "clarinet": UNDER_GOSSIP, "chords": GOSSIP_CHORDS, "pickings": "polka polka polka2", "bass": True, "drums": JINGLE,
         "loudness": .84, "pulse": 132},
        {"flute": higher(TUNE), "clarinet": TUNE, "tuba": TUBA, "chords": TUNE_CHORDS, "pickings": "polka2", "bass": True, "drums": CROWD,
         "loudness": 1, "pulse": 137},
    ],
}
