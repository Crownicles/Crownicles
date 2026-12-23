"""Plays a score. A bar is a list of "note:quavers"; "r" is a rest, "'" a note tongued rather than slurred to the one before."""
import numpy as np

from orchestra import RATE, Bassist, Drift, Drums, Guitarist, Strings, Winds, midi, mix

# The left hand, string by string from the lowest (tuned down to D) to the highest; None is a string left alone.
SHAPES = {
    "D": ("D2", "A2", "D3", "A3", "D4", "F#4"), "D/F#": ("F#2", None, "D3", "A3", "D4", "F#4"), "D/A": (None, "A2", "D3", "A3", "D4", "F#4"),
    "D7": ("D2", "A2", "D3", "A3", "C4", "F#4"), "Em7": ("E2", "B2", "E3", "G3", "D4", "E4"), "Em": ("E2", "B2", "E3", "G3", "B3", "E4"),
    "Bm": (None, "B2", "F#3", "B3", "D4", "F#4"), "Bm/A": (None, "A2", "F#3", "B3", "D4", "F#4"), "G": ("G2", None, "D3", "G3", "B3", "G4"),
    "Gmaj7": ("G2", None, "D3", "G3", "B3", "F#4"), "G/B": (None, "B2", "D3", "G3", "D4", "G4"), "Gm/Bb": (None, "Bb2", "D3", "G3", "D4", "G4"),
    "Gm": ("G2", "D3", "G3", "Bb3", "D4", "G4"), "C": (None, "C3", "E3", "G3", "C4", "E4"), "A": (None, "A2", "E3", "A3", "C#4", "E4"),
    "Asus": (None, "A2", "E3", "G3", "D4", "E4"), "A7": (None, "A2", "E3", "G3", "C#4", "E4"), "A/C#": (None, "C#3", "E3", "A3", "C#4", "E4"),
    "Am": (None, "A2", "E3", "A3", "C4", "E4"), "Am7": (None, "A2", "E3", "G3", "C4", "E4"), "F#7": ("F#2", None, "E3", "A#3", "C#4", "F#4"),
    "B7": (None, "B2", "D#3", "A3", "B3", "F#4"), "B": (None, "B2", "F#3", "B3", "D#4", "F#4"), "F": ("F2", "C3", "F3", "A3", "C4", "F4"),
    "Dm": ("D2", "A2", "D3", "A3", "D4", "F4"), "Dm/A": (None, "A2", "D3", "A3", "D4", "F4"), "Dm/C": (None, "C3", "D3", "A3", "D4", "F4"),
    "Bb": (None, "Bb2", "F3", "Bb3", "D4", "F4"), "Bdim": (None, "B2", "F3", "A3", "D4", "F4"),
    "A7hold": (None, "A2", "E3", "G3", "C#4", "E4"), "Dend": ("D2", "A2", "D3", "A3", "D4", "F#4"),
}

# The right hand: (quaver, strings, weight). "b" is the bass of the chord, "f" its next string, 5 the highest; "x" lifts every finger.
PICKINGS = {
    "road": ((0, "b", 1), (1, "3", .5), (2, "4", .62), (3, "2", .5), (4, "5", .66), (5, "4", .46)),
    "walk": ((0, "b", 1), (2, "34", .6), (3, "2", .5), (4, "45", .62)),
    "bare": ((0, "b", .95), (2, "3", .55), (4, "4", .58)),
    "turn": ((0, "b", 1), (1, "2", .5), (2, "3", .55), (3, "4", .62), (4, "5", .68), (5, "3", .45)),
    "roll": ((0, "b", .9), (.1, "2", .6), (.2, "3", .6), (.3, "4", .65), (.42, "5", .72)),
    "sigh": ((0, "b", .95), (.09, "3", .55), (.18, "4", .6), (3, "2", .42), (4, "3", .5)),
    # Half a bar of four beats: a bass, then the chord let go at once.
    "polka": ((0, "b", .95), (2, "345", .62), (2.7, "x", 0)),
    "polka2": ((0, "b", .95), (2, "345", .6), (2.5, "x", 0), (3, "45", .42), (3.5, "x", 0)),
    "wave": ((0, "b", .9), (1, "2", .5), (2, "3", .55), (3, "4", .6)),
    "drop": ((0, "b", .85), (2, "4", .45)),
    "gallop": ((0, "b", 1), (.8, "x", 0), (1, "f", .5), (1.8, "x", 0), (2, "b", .75), (2.8, "x", 0), (3, "f", .6), (3.8, "x", 0)),
}


def notes_of(bar):
    position = 0
    for token in bar.split():
        name, length = token.split(":")
        if name != "r":
            yield position, name.lstrip("'"), int(length), name.startswith("'")
        position += int(length)


def phrase(index, count, sway):
    """How long a bar lasts against the pulse: every four bars lean forward, then let go where one breathes."""
    last = index == count - 1
    return 1 + sway * ((.02, -.01, -.015, .035)[index % 4] + (.06 if last else 0))


def arch(index, count):
    """Four-bar breaths inside the long line of the section."""
    return .9 + .1 * np.sin(np.pi * (index % 4 + .5) / 4) + .08 * np.sin(np.pi * (index + .5) / count)


class Performance:
    def __init__(self, piece):
        self.piece = piece
        seconds = 240
        woodwinds, brass = "09 Orchestral/01 Woodwinds/", "09 Orchestral/02 Brass/"
        self.singers = {
            "flute": Winds(woodwinds + "Flute Solo+.exs", "Legato", seconds, .004),
            "clarinet": Winds(woodwinds + "Clarinet Solo Legato.exs", "KLB-L_pA_sus_mf", seconds, .008),
            "horn": Winds(brass + "French Horn Solo+.exs", "Legato:Mezzo Forte", seconds, -.01, .035, .2),
            "horns": Winds(brass + "French Horns+.exs", "Legato:Forte", seconds, -.01, .03, .18),
            "trombones": Winds(brass + "Trombones+.exs", "Legato:Mezzo Forte", seconds, -.01, .03, .2),
            "tuba": Winds(brass + "Tuba Solo+.exs", "Staccato:Mezzo Forte", seconds, -.01, .01, .1),
            "violins": Winds("09 Orchestral/09 Strings/String Ensemble.exs", "STRINGS SUS f", seconds, -.02, .06, .22),
        }
        self.guitarist, self.bassist = Guitarist(seconds), Bassist(seconds)
        self.strings, self.drums, self.drift = Strings(seconds), Drums(seconds), Drift(.003)

    def swung(self, position):
        """Off the beat, a dance waits a little."""
        return position + (self.piece.get("swing", 0) if position % 2 == 1 else 0)

    def sing(self, player, bar, start, quaver, loudness):
        for position, note, length, tongued in notes_of(bar):
            weight = 1.05 if position == 0 else .96 if length > 1 else .88
            begin, end = self.swung(position), self.swung(position + length)
            short = .8 if tongued and self.piece.get("swing") and length < 3 else .97
            player.sing(note, start + begin * quaver, (end - begin) * quaver * short, loudness * weight * (1 + .008 * (midi(note) - 69)), tongued)

    def accompany(self, chord, picking, start, quaver, loudness):
        shape = SHAPES[chord]
        held = [string for string, note in enumerate(shape) if note]
        named = {"b": held[0], "f": held[1]}
        for string, note in enumerate(shape):
            if note is None or string < 2:
                self.guitarist.damp(string, start - .01)
        for position, strings, weight in PICKINGS[picking]:
            moment = start + self.swung(position) * quaver
            if strings == "x":
                for string in range(6):
                    self.guitarist.damp(string, moment)
                continue
            for order, name in enumerate(strings):
                string = named.get(name) if name in named else int(name)
                self.guitarist.pluck(string, shape[string], moment + order * .009, loudness * weight)

    def play_bar(self, section, index, clock, quaver, loudness):
        """`chords` may share a bar: "G D7" gives them half of it each."""
        for position, string, note, weight in section["tabs"][index] if "tabs" in section else ():
            self.guitarist.pluck(string, note, clock + position * quaver, loudness * weight)
        chords = section["chords"][index].split() if "chords" in section else []
        pickings = section["pickings"].split() if "pickings" in section else []
        share = self.piece["bar"] / max(len(chords), 1)
        for order, chord in enumerate(chords):
            start = clock + order * share * quaver
            # A picking lasts half a bar when the bar has four beats: it is then played twice under a chord that stays.
            half = self.piece["bar"] / 2 if self.piece["bar"] == 8 else self.piece["bar"]
            for repeat in range(int(share // half)) if pickings else ():
                self.accompany(chord, pickings[index % len(pickings)], start + repeat * half * quaver, quaver, loudness * .8)
            if section.get("bass"):
                for position, note, length in self.piece["bass"][chord]:
                    if position < share:
                        self.bassist.pluck(note, start + position * quaver, min(length, share) * quaver, loudness * (1 if position == 0 else .75))
            if section.get("pads"):
                self.strings.hold(self.piece["pads"][chord], start - .12, share * quaver + .1, loudness * section["pads"])
        if "drums" in section:
            for position, name, weight in section["drums"][index % len(section["drums"])]:
                self.drums.strike(name, clock + self.swung(position) * quaver, loudness * weight)
        for name, player in self.singers.items():
            if name in section:
                behind = name in section.get("behind", ("clarinet",) if "flute" in section and not section["flute"][index].startswith("r:6") else ())
                self.sing(player, section[name][index], clock, quaver, loudness * (.72 if behind else 1))

    def play(self):
        """The players' recordings, the length of the loop, and where one may come in."""
        lead, clock, entries = .3, .3, []
        for section in self.piece["sections"]:
            count = max(len(part) for part in section.values() if isinstance(part, list))
            if section.get("entry"):
                entries.append(round(clock - lead, 2))
            for index in range(count):
                quaver = 30 / section["pulse"] * phrase(index, count, self.piece.get("sway", 1))
                self.play_bar(section, index, clock, quaver, section["loudness"] * arch(index, count))
                clock += self.piece["bar"] * quaver
        stems = {name: player.play() for name, player in self.singers.items() if player.notes}
        stems |= {"guitar": self.guitarist.play(), "bass": self.bassist.track.audio, "strings": self.strings.track.audio, "drums": self.drums.track.audio}
        return {name: stem for name, stem in stems.items() if np.any(stem)}, lead, clock - lead, entries


def record(piece):
    """The piece as it loops: what still rings after its last bar is laid under its first."""
    stems, lead, length, entries = Performance(piece).play()
    audio = mix(stems, piece["stage"], piece["levels"], piece.get("hall", 1.9))
    # Notes may be a hair early on the first beat: the loop is cut just before them.
    first, count = int((lead - .06) * RATE), int(length * RATE)
    loop = audio[first:first + count].copy()
    ringing = audio[first + count:first + 2 * count]
    loop[:len(ringing)] += ringing
    return loop, entries
