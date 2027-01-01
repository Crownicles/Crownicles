"""La salle du trône: long, short-short, long, as anything that wants to be taken seriously. D major, four measured beats, eight quavers; the tuba is asleep."""

# The B flat is the old king passing by.
ENTRANCE = [
    "'A3:2 'D4:4 'D4:1 'E4:1", "'F#4:5 'E4:1 'D4:1 'F#4:1", "'A4:4 'G4:1 F#4:1 'E4:2", "'F#4:3 E4:1 'D4:3 r:1", "'D4:2 'G4:4 'G4:1 'A4:1",
    "'Bb4:5 'A4:1 'G4:2", "'A4:4 'F#4:2 'D4:2", "'E4:3 F#4:1 'E4:2 'C#4:2", "'D4:6 r:2",
]
ENTRANCE_CHORDS = ["D", "Bm", "A7", "D/F#", "G", "Gm/Bb", "D/A", "A7", "D"]
CARPET = ["'D3:8", "'B2:8", "'A2:4 'C#3:4", "'F#2:7 r:1", "'G2:8", "'Bb2:7 r:1", "'A2:8", "'A2:4 'C#3:4", "'D3:5 r:3"]

# The dance: one bows, one turns, nobody touches.
PAVANE = [
    "'F#5:3 E5:1 D5:2 'B4:2", "'C#5:2 D5:1 E5:1 C#5:4", "'D5:3 C#5:1 B4:2 'G4:2", "'A4:6 r:2",
    "'B4:2 D5:2 'G5:3 F#5:1", "'E5:2 D5:1 C#5:1 'D5:2 'F#5:2", "'G5:2 F#5:1 E5:1 'D5:2 'C#5:2", "'D5:6 r:2", "r:8", "r:8",
]
PAVANE_CHORDS = ["Bm", "A", "G", "D/F#", "G", "Bm", "Em7 A7", "D", "G", "D"]
PARTNER = [
    "'D4:4 F#4:4", "'E4:4 A4:4", "'B3:4 D4:4", "'D4:2 'F#4:2 'D4:2 r:2",
    "'G4:4 B4:4", "'F#4:4 B4:4", "'G4:4 'G4:2 E4:2", "'F#4:6 r:2", "'B3:4 D4:4", "~:5 r:3",
]
SNORE = ["r:8"] * 9 + ["r:4 'D3:2 r:2"]

PROCESSION = [
    "'A3:2 'D4:4 'D4:1 'E4:1", "'F#4:3 G4:1 'A4:4", "'B4:4 'A4:1 G4:1 'F#4:2", "'E4:5 r:1 'C#4:1 'E4:1", "'D4:2 'G4:4 'G4:1 'A4:1", "'Bb4:5 'A4:1 'G4:2",
    "'A4:4 'D4:3 r:1", "'C5:4 'G4:2 'A4:2", "'B4:3 A4:1 'G4:2 'E4:2", "'F#4:2 'E4:2 'D4:2 'C#4:2", "'D4:6 r:2",
]
PROCESSION_CHORDS = ["D", "D/F#", "G", "A", "G", "Gm/Bb", "D/A", "C", "Em7", "D/A A7", "D"]
GARLAND = [
    "r:8", "r:4 'A5:1 G5:1 F#5:1 E5:1", "'D5:4 'B5:4", "'A5:1 G5:1 F#5:1 E5:1 'C#5:3 r:1", "'D5:4 'B5:4", "'Bb5:1 A5:1 G5:1 F5:1 'D5:4",
    "'F#5:6 r:2", "'G5:1 F#5:1 E5:1 D5:1 'C5:4", "'E5:4 'G5:4", "'A5:4 'G5:4", "'F#5:6 r:2",
]
TRUMPETS = ["r:8"] * 4 + ["'D5:2 r:2 'D5:1 'D5:1 'D5:2", "'D5:5 r:3", "'A4:2 r:2 'A4:1 'A4:1 'A4:2", "'C5:5 r:3", "r:8", "'D5:4 'E5:4", "'D5:4 r:4"]
STAIRS = [
    "'D3:4 F#3:4", "'A3:7 r:1", "'G3:4 D3:4", "'C#3:6 r:2", "'B2:4 D3:4", "'D3:7 r:1", "'D3:7 r:1", "'E3:4 G3:4", "'E3:4 'G2:4", "'A2:4 'C#3:4", "'D3:5 r:3",
]

# The court leaves. The tuba wakes up, finds nobody, tries the wrong note, and goes back to sleep.
LEAVING = ["'F#4:3 E4:1 D4:4", "'B3:4 D4:4", "'G4:3 F#4:1 E4:4", "'C#4:5 r:3", "r:2 'D4:2 F4:4", "'E4:6 r:2"]
AWAKE = ["r:8", "r:8", "r:8", "r:4 'A3:2 'G3:2", "'F3:1 r:1 'F3:1 r:1 'D3:3 r:1", "r:4 'A2:2 r:2"]
LEAVING_CHORDS = ["Bm", "G", "Em7", "A7", "Bb", "A7"]

BASS = {"D": ((0, "D2", 4), (4, "A1", 3)), "G": ((0, "G1", 4), (4, "D2", 3)), "D/F#": ((0, "F#1", 7),), "A": ((0, "A1", 4), (4, "E2", 3)), "D/A": ((0, "A1", 4),),
        "A7": ((0, "A1", 4), (4, "E2", 3)), "Bm": ((0, "B1", 4), (4, "F#2", 3)), "Em7": ((0, "E2", 4), (4, "B1", 3)), "Gm/Bb": ((0, "Bb1", 7),), "C": ((0, "C2", 4), (4, "G1", 3))}
GUARDS = [((0, "low", .7),), ((0, "low", .55), (6, "low", .3), (7, "low", .35)), ((0, "low", .65), (4, "low", .4)), ((0, "low", .6),)]

PIECE = {
    "bar": 8, "loudness": -17.5, "sway": .9, "hall": 3, "bass": BASS, "scale": "D E F# G A B C#",
    "stage": {"guitar": (-.35, .25), "horns": (-.2, .45), "trombones": (.35, .45), "trumpets": (.15, .55), "flute": (.3, .4),
              "clarinet": (-.05, .35), "tuba": (.4, .4), "bass": (-.05, .12), "drums": (.05, .45)},
    "levels": {"guitar": -20.5, "horns": -20.5, "trombones": -26.5, "trumpets": -27, "flute": -20.5, "clarinet": -22.5, "tuba": -21,
               "bass": -24, "drums": -27},
    "blocks": [
        {"opening": True, "sections": [
            {"horns": ENTRANCE, "trombones": CARPET, "behind": ("trombones",), "chords": ENTRANCE_CHORDS, "pickings": "lute lute2 lute", "drums": GUARDS, "loudness": .84, "pulse": 94},
        ]},
        {"opening": True, "sections": [
            {"flute": PAVANE, "clarinet": PARTNER, "tuba": SNORE, "chords": PAVANE_CHORDS, "pickings": "lute lute2 lute2 lute", "bass": True, "loudness": .82, "pulse": 98},
        ]},
        {"sections": [
            {"horns": PROCESSION, "flute": GARLAND, "trombones": STAIRS, "trumpets": TRUMPETS, "behind": ("trombones", "flute", "trumpets"), "chords": PROCESSION_CHORDS,
             "pickings": "lute2 lute lute2", "bass": True, "drums": GUARDS, "loudness": (.78, .96), "pulse": 96},
        ]},
        {"sections": [
            {"clarinet": LEAVING, "tuba": AWAKE, "behind": (), "chords": LEAVING_CHORDS, "pickings": "lute lute2 lute lute drop", "loudness": .74, "pulse": 88},
        ]},
    ],
}
