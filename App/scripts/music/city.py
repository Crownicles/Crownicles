"""Jour de marché: the theme as a polka in G. Four beats in a bar, eight quavers; one is rarely in town for more than a minute."""

TUNE = [
    "'G4:2 'G4:1 A4:1 'B4:2 'D5:2", "A4:1 B4:1 A4:1 G4:1 'E4:2 'G4:2", "'D4:2 E4:1 G4:1 'A4:2 'B4:2", "A4:4 r:2 'D4:1 F#4:1",
    "'G4:2 'G4:1 A4:1 'B4:2 'D5:2", "'E5:2 D5:1 C5:1 'B4:2 'A4:2", "'B4:1 C5:1 B4:1 A4:1 'G4:2 'F#4:2", "'G4:2 'D4:2 'G4:2 r:2",
]
TUNE_CHORDS = ["G", "C", "G", "D7", "G", "C Am", "G D7", "G"]

# The second time it is told by someone who talks more, and who cannot find the end of it.
TUNE_AGAIN = [
    "'G5:1 F#5:1 'G5:1 A5:1 'B5:2 'D6:2", "'C6:1 B5:1 A5:1 G5:1 'E5:3 r:1", "'D5:2 E5:1 G5:1 'B5:3 r:1", "'A5:3 B5:1 'A5:1 r:1 'D5:1 F#5:1",
    "'D6:3 B5:1 'G5:2 'B5:2", "'C6:1 B5:1 C6:1 D6:1 'E6:2 'A5:2", "'B5:1 C6:1 B5:1 G5:1 'A5:2 'F#5:2", "'G5:2 'B5:2 'D6:3 r:1", "'C6:2 'B5:1 A5:1 'G5:2 'E5:2", "'F#5:1 A5:1 'F#5:1 D5:1 'G5:3 r:1",
]
TUNE_AGAIN_CHORDS = TUNE_CHORDS[:7] + ["Em", "C", "D7 G"]
RUNNING = [
    "r:2 'D4:1 G4:1 'B4:2 'G4:2", "'E4:2 'G4:2 'C5:2 'G4:2", "'B3:2 'D4:2 'F#4:2 'G4:2", "'F#4:1 G4:1 A4:1 F#4:1 'D4:2 r:2",
    "r:2 'D4:1 G4:1 'B4:2 'G4:2", "'G4:2 'E4:2 'E4:2 'C4:2", "'G4:2 'D4:2 'F#4:2 'D4:2", "'G4:2 'E4:2 'B3:3 r:1", "'E4:2 'G4:2 'C4:2 'G4:2", "'C4:2 'A3:2 'B3:3 r:1",
]

# The gossip: E minor, all elbows, and one F that does not belong there.
GOSSIP = [
    "'E5:2 'B4:2 'E5:1 F#5:1 'G5:2", "'F#5:2 E5:1 D#5:1 'F#5:2 'B4:2", "'C5:1 D5:1 'E5:2 'D5:1 C5:1 'B4:2", "'A4:2 C5:1 B4:1 'A4:2 r:2",
    "'F5:2 E5:1 D5:1 'C5:2 'A4:2", "'G4:1 A4:1 B4:1 D5:1 'G5:3 r:1", "'E5:1 D5:1 C5:1 B4:1 'C5:2 'A4:2", "'F#5:2 'A5:2 'C6:1 B5:1 A5:1 F#5:1", "'A5:3 r:5",
]
GOSSIP_CHORDS = ["Em", "B7", "C G", "Am", "F", "G", "Am", "D7", "D7"]
UNDER_GOSSIP = [
    "r:2 'G4:2 r:2 'B4:2", "r:2 'A4:2 r:2 'F#4:2", "'G4:3 r:1 'G4:3 r:1", "'E4:2 'E4:2 'C4:2 r:2",
    "r:2 'A4:2 r:2 'F4:2", "'D4:4 'B4:3 r:1", "'C4:2 'E4:2 'E4:2 'C4:2", "'D4:2 'F#4:2 'F#4:2 'D4:2", "'F#4:3 r:5",
]

# The tuba has a word to say, in C, and the clarinet laughs in the holes.
SPEECH = [
    "'G2:1 r:1 'C3:2 'D3:1 r:1 'E3:2", "'D3:2 'C3:2 'A2:2 r:2", "'G2:2 'A2:2 'C3:2 'E3:2", "'D3:4 r:4",
    "'G2:1 r:1 'C3:2 'D3:1 r:1 'E3:2", "'F3:2 'E3:2 'D3:2 'C3:2", "'B2:2 'D3:2 'G2:2 'B2:2", "'C3:2 'G2:2 'D2:2 r:2",
]
# A phone cannot play a tuba: a trombone says the same thing an octave above.
SPEECH_ABOVE = [bar.replace("3:", "4:").replace("2:", "3:") for bar in SPEECH]
SPEECH_CHORDS = ["C", "F", "C", "G7", "C", "F", "G7", "C D7"]
LAUGHTER = [
    "r:6 'E5:1 C5:1", "r:6 'C5:1 A4:1", "'G4:2 r:6", "r:2 'F5:1 E5:1 'D5:1 B4:1 'G4:2",
    "r:6 'G4:1 C5:1", "r:4 'A4:1 C5:1 'F5:2", "'F5:1 E5:1 'D5:1 C5:1 'B4:2 'G4:2", "'E5:2 r:2 'D5:1 C5:1 'A4:1 F#4:1",
]

# Only the tambourine is left, nobody sings; then a flute remembers how it started.
TAPPING_CHORDS = ["Em", "C", "Am", "D7"]
REMEMBER = ["r:8", "r:8", "r:4 'E5:2 'C5:2", "'D5:2 r:2 'D5:1 E5:1 F#5:1 A5:1"]

LAST = [
    "'G4:2 'G4:1 A4:1 'B4:1 C5:1 'D5:2", "'E5:1 D5:1 'C5:1 A4:1 'G4:2 'E4:2", "'D4:1 E4:1 G4:1 A4:1 'B4:2 'G4:2", "'A4:2 'F#4:2 'D4:1 r:1 'D4:1 F#4:1",
    "'G4:2 'G4:1 A4:1 'B4:2 'D5:2", "'E5:2 D5:1 C5:1 'C5:2 'A4:2", "'B4:2 'D5:1 B4:1 'A4:2 'F#4:2", "'G4:2 'B4:2 'G4:2 r:2",
]
# The flute only answers at first, then cannot help it and joins in.
ABOVE = [
    "r:8", "r:4 'E5:2 'G5:2", "'G5:4 r:4", "r:2 'A5:1 B5:1 'A5:2 r:2",
    "'G5:2 'G5:1 A5:1 'B5:2 'D6:2", "'E6:2 D6:1 C6:1 'C6:2 'A5:2", "'B5:2 'D6:1 B5:1 'A5:2 'F#5:2", "'G5:2 'B5:2 'G5:2 r:2",
]
TUBA = ["'G2:1 r:3 'D3:1 r:3", "'C3:1 r:3 'G2:1 r:3", "'G2:1 r:3 'B2:1 r:3", "'D3:1 r:3 'A2:1 r:1 'D2:1 r:1",
        "'G2:1 r:3 'D3:1 r:3", "'C3:1 r:3 'A2:1 r:3", "'G2:1 r:3 'D3:1 r:1 'D2:1 r:1", "'G2:1 r:1 'D2:1 r:1 'G2:2 r:2"]

# Someone at the back asks for a waltz. Nobody comes in on the beat.
WALTZ = [
    "r:2 'B4:2 'D5:2", "'G5:3 F#5:1 'E5:2", "r:2 'C5:2 'E5:2", "'A5:3 G5:1 'F#5:2", "r:1 'D5:1 'G5:4", "'B5:4 G5:2",
    "'E5:2 D5:1 C5:1 'A4:2", "'D5:5 r:1", "r:2 'E5:2 'G5:2", "~:2 F#5:1 E5:1 'D5:2", "'C5:2 B4:1 A4:1 'F#4:2", "'G4:5 r:1",
]
WALTZ_UNDER = [
    "'D4:4 r:2", "'B4:4 'G4:2", "'G4:4 r:2", "'C5:4 'A4:2", "'D4:4 r:2", "'G4:4 'E4:2",
    "'C4:4 'E4:2", "'F#4:2 'A4:2 'F#4:1 r:1", "'G4:4 r:2", "'B4:4 'G4:2", "'F#4:4 'D4:2", "'B3:5 r:1",
]
WALTZ_CHORDS = ["G", "Em", "C", "D7", "G/B", "Em", "Am", "D7", "C", "G/B", "D7", "G"]

BASS = {
    "G": ((0, "G1", 2), (4, "D2", 2)), "C": ((0, "C2", 2), (4, "G1", 2)), "D7": ((0, "D2", 2), (4, "A1", 2)), "Am": ((0, "A1", 2), (4, "E2", 2)),
    "Em": ((0, "E2", 2), (4, "B1", 2)), "B7": ((0, "B1", 2), (4, "F#2", 2)), "F": ((0, "F1", 2), (4, "C2", 2)), "G7": ((0, "G1", 2), (4, "D2", 2)), "G/B": ((0, "B1", 2), (4, "D2", 2)),
}
JINGLE = [((2, "tambourine", .7), (6, "tambourine", .8)), ((2, "tambourine", .7), (6, "tambourine", .75), (7, "shake", .6)),
          ((2, "tambourine", .75), (5, "shake", .5), (6, "tambourine", .8)), ((2, "tambourine", .7), (4, "shake", .5), (5, "shake", .6)),
          ((2, "tambourine", .7), (6, "tambourine", .8)), ((2, "tambourine", .7), (3, "shake", .5), (6, "tambourine", .75)),
          ((2, "tambourine", .75), (6, "tambourine", .8), (7, "shake", .5)), (), ((2, "tambourine", .6),), ((2, "tambourine", .7), (4, "tambourine", .8))]
WHISPER = [((2, "shake", .6), (6, "shake", .6)), ((2, "shake", .6), (5, "shake", .5), (6, "shake", .6)), ((2, "shake", .6),), ()]
TAPPING = [((0, "low", .4), (2, "tambourine", .6), (6, "tambourine", .65)), ((2, "tambourine", .6), (5, "shake", .5), (6, "tambourine", .7)),
           ((0, "low", .4), (2, "tambourine", .6), (6, "tambourine", .7), (7, "shake", .6)), ((2, "tambourine", .65), (4, "shake", .6), (5, "shake", .65), (6, "tambourine", .8))]
CROWD = [((0, "low", .4), (2, "tambourine", .65), (4, "low", .35), (6, "tambourine", .8), (7, "shake", .6)),
         ((0, "low", .4), (2, "tambourine", .6), (4, "low", .35), (5, "shake", .5), (6, "tambourine", .7)),
         ((0, "low", .4), (2, "tambourine", .7), (3, "shake", .5), (4, "low", .35), (6, "tambourine", .75)),
         ((0, "low", .4), (2, "tambourine", .6), (4, "mid", .35), (5, "mid", .4), (6, "tambourine", .8)),
         ((0, "low", .45), (2, "tambourine", .75), (4, "low", .35), (6, "tambourine", .7), (7, "shake", .6)),
         ((0, "low", .4), (2, "tambourine", .65), (4, "low", .35), (6, "tambourine", .8)),
         ((0, "low", .4), (2, "tambourine", .7), (4, "mid", .4), (6, "tambourine", .8)), ((0, "low", .45), (2, "tambourine", .65), (4, "tambourine", .8))]

PIECE = {
    "bar": 8, "loudness": -17, "swing": .16, "sway": .5, "hall": 1.1, "scale": "G A B C D E F#", "bass": BASS,
    "stage": {"guitar": (-.35, .14), "flute": (.3, .22), "clarinet": (.05, .2), "bass": (-.05, .08), "tuba": (.4, .2), "trombones": (.45, .25), "drums": (.2, .16)},
    "levels": {"guitar": -21, "flute": -21.5, "clarinet": -20.5, "bass": -21.5, "tuba": -20.5, "trombones": -23.5, "drums": -22},
    "blocks": [
        {"opening": True, "sections": [
            {"clarinet": TUNE, "chords": TUNE_CHORDS, "pickings": "polka polka2 polka polka3 polka", "bass": True, "loudness": .85, "pulse": 130},
            {"flute": TUNE_AGAIN, "clarinet": RUNNING, "chords": TUNE_AGAIN_CHORDS, "pickings": "polka2 polka polka4 polka", "bass": True, "drums": JINGLE,
             "loudness": (.86, .96), "pulse": 133},
        ]},
        {"sections": [
            {"flute": GOSSIP, "clarinet": UNDER_GOSSIP, "chords": GOSSIP_CHORDS, "pickings": "polka3 polka polka2", "bass": True, "drums": WHISPER, "loudness": .82, "pulse": 131},
        ]},
        {"sections": [
            {"tuba": SPEECH, "trombones": SPEECH_ABOVE, "clarinet": LAUGHTER, "behind": (), "chords": SPEECH_CHORDS, "pickings": "polka polka4 polka", "loudness": .85, "pulse": 124},
            {"flute": REMEMBER, "chords": TAPPING_CHORDS, "pickings": "polka3 polka2 polka4", "bass": True, "drums": TAPPING, "loudness": (.74, .86), "pulse": 130},
            {"clarinet": LAST, "flute": ABOVE, "behind": (), "tuba": TUBA, "chords": TUNE_CHORDS, "pickings": "polka2 polka polka4", "bass": True, "drums": CROWD,
             "loudness": (.88, 1), "pulse": 135},
        ]},
        {"opening": True, "sections": [
            {"bar": 6, "flute": WALTZ, "clarinet": WALTZ_UNDER, "chords": WALTZ_CHORDS, "pickings": "walk walk turn walk road", "bass": True, "loudness": .78, "pulse": 142},
        ]},
    ],
}
