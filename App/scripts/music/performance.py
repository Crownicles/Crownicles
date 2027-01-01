"""Plays a score. A bar is a list of "note:quavers"; "r" is a rest, "~" the last note held on, "'" a note tongued rather than
slurred to the one before.

A piece is made of blocks: a block is told from its first bar to its last chord, then the app draws another one."""
import numpy as np

from orchestra import RANDOM, RATE, Bassist, Bows, Drums, Guitarist, Strings, Weather, Winds, midi, mix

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
    "G7": ("G2", None, "D3", "G3", "B3", "F4"), "Fmaj7": ("F2", "C3", "F3", "A3", "C4", "E4"), "E": ("E2", "B2", "E3", "G#3", "B3", "E4"),
    "F#m": ("F#2", None, "F#3", "A3", "C#4", "F#4"), "C#m": (None, "C#3", "E3", "G#3", "C#4", "E4"), "E/G#": ("G#2", None, "E3", "G#3", "B3", "E4"),
    "Dmaj7": ("D2", "A2", "D3", "A3", "C#4", "F#4"),
    "Dm/F": ("F2", None, "D3", "A3", "D4", "F4"), "Gsus": ("G2", None, "D3", "G3", "C4", "G4"),
    "A5": (None, "A2", "E3", "A3", None, "E4"),
    "A7hold": (None, "A2", "E3", "G3", "C#4", "E4"), "Dend": ("D2", "A2", "D3", "A3", "D4", "F#4"),
}

# The right hand: (quaver, strings, weight). "b" is the bass of the chord, "f" its next string, 5 the highest; "x" lifts every finger.
PICKINGS = {
    "road": ((0, "b", 1), (1, "3", .5), (2, "4", .62), (3, "2", .5), (4, "5", .66), (5, "4", .46)),
    "drop3": ((0, "b", .85), (.12, "3", .42)),
    "walk": ((0, "b", 1), (2, "34", .6), (3, "2", .5), (4, "45", .62)),
    "bare": ((0, "b", .95), (2, "3", .55), (4, "4", .58)),
    "turn": ((0, "b", 1), (1, "2", .5), (2, "3", .55), (3, "4", .62), (4, "5", .68), (5, "3", .45)),
    "roll": ((0, "b", .9), (.1, "2", .6), (.2, "3", .6), (.3, "4", .65), (.42, "5", .72)),
    "sigh": ((0, "b", .95), (.09, "3", .55), (.18, "4", .6), (3, "2", .42), (4, "3", .5)),
    "tide": ((0, "b", .95), (1, "3", .5), (2, "4", .56), (3, "5", .66), (4, "4", .5), (5, "3", .44)),
    "swell": ((0, "b", .9), (1, "2", .46), (2, "4", .58), (3, "5", .68), (4, "3", .46), (5, "4", .5)),
    "ebb": ((0, "b", .85), (2, "3", .5), (3, "4", .56), (5, "3", .4)),
    "foam": ((0, "b", .95), (.09, "3", .5), (.2, "5", .6), (3, "4", .5), (4, "5", .56), (5, "4", .42)),
    # Half a bar of four beats: a bass, then the chord let go at once.
    "polka": ((0, "b", .95), (2, "345", .62), (2.7, "x", 0)),
    "polka2": ((0, "b", .95), (2, "345", .6), (2.5, "x", 0), (3, "45", .42), (3.5, "x", 0)),
    "polka3": ((0, "b", .95), (1, "3", .4), (2, "45", .6), (2.7, "x", 0)),
    "polka4": ((0, "b", .9), (1.5, "x", 0), (2, "345", .66), (2.4, "x", 0), (3, "f", .5)),
    "wave": ((0, "b", .9), (1, "2", .5), (2, "3", .55), (3, "4", .6)),
    "wave2": ((0, "b", .85), (1, "3", .5), (2, "5", .62), (3, "4", .48)),
    "lute": ((0, "b", .9), (.07, "4", .5), (2, "3", .5), (3, "4", .44)),
    "lute2": ((0, "b", .85), (1, "3", .44), (2, "45", .54), (3, "3", .4)),
    "canter": ((0, "b", 1), (.8, "x", 0), (2, "34", .6), (2.7, "x", 0), (3, "b", .8), (3.8, "x", 0), (5, "23", .52), (5.7, "x", 0)),
    "drop": ((0, "b", .85), (2, "4", .45)),
    # The whole hand across the strings under the palm ("m"), off the beat, or thrown on it and left to ring.
    "slash": ((0, "mb", .9), (1, "m2345", .85), (2, "mb", .8), (3, "m2345", .92)),
    "slash2": ((0, "b2345", .8), (1.7, "x", 0), (2, "m345", .7), (3, "m2345", .95)),
    # Everyone stops at once.
    "stop": ((0, "b", 1), (0.02, "f", .6), (1.7, "x", 0)),
    "gallop": ((0, "b", 1), (.8, "x", 0), (1, "f", .5), (1.8, "x", 0), (2, "b", .75), (2.8, "x", 0), (3, "f", .6), (3.8, "x", 0)),
    "gallop2": ((0, "b", 1), (.7, "x", 0), (1, "2", .5), (1.7, "x", 0), (2, "34", .62), (2.6, "x", 0), (3, "b", .7), (3.7, "x", 0)),
    "gallop3": ((0, "b", 1), (1.4, "x", 0), (2, "b", .7), (2.5, "f", .5), (3, "23", .62), (3.6, "x", 0)),
}


# How long the last chord of a block is left to ring after its bar, and the silence kept before the next one, in seconds.
TAIL, GAP = 3.5, 1.5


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


def level(loudness, index, count):
    """A section keeps its loudness, or goes from one to another: nobody comes in like a light being switched on."""
    if not isinstance(loudness, tuple):
        return loudness
    first, last = loudness
    return first + (last - first) * min(index / max(count - 1, 1) * 1.3, 1)


def arch(index, count):
    """Four-bar breaths inside the long line of the section."""
    return .9 + .1 * np.sin(np.pi * (index % 4 + .5) / 4) + .08 * np.sin(np.pi * (index + .5) / count)


class Performance:
    def __init__(self, piece):
        self.piece = piece
        seconds = 300
        woodwinds, brass = "09 Orchestral/01 Woodwinds/", "09 Orchestral/02 Brass/"
        self.singers = {
            "flute": Winds(woodwinds + "Flute Solo+.exs", "Legato", seconds, .004, short="Staccato:Mezzo Piano", breathes=True),
            "clarinet": Winds(woodwinds + "Clarinet Solo+.exs", "Legato", seconds, .008, short="Staccato:Mezzo Piano", breathes=True),
            "horn": Winds(brass + "French Horn Solo+.exs", "Legato:Mezzo Forte", seconds, -.03, .035, .2, "Staccato:Mezzo Forte"),
            "horns": Winds(brass + "French Horns+.exs", "Legato:Forte", seconds, -.03, .03, .18, "Staccato:Forte"),
            "trombones": Winds(brass + "Trombones+.exs", "Legato:Mezzo Forte", seconds, -.03, .03, .2, "Staccato:Mezzo Forte"),
            "trumpets": Winds(brass + "Trumpets+.exs", "Legato:Mezzo Forte", seconds, -.03, .03, .18, "Staccato:Mezzo Forte"),
            "tuba": Winds(brass + "Tuba Solo+.exs", "Legato:Mezzo Forte", seconds, -.03, .025, .12, "Staccato:Mezzo Forte"),
            "violins": Bows(seconds),
            "cellos": Bows(seconds),
        }
        self.guitarist, self.bassist = Guitarist(seconds), Bassist(seconds)
        self.strings, self.drums, self.weather = Strings(seconds), Drums(seconds), Weather(seconds)

    def swung(self, position):
        """Off the beat, a dance waits a little."""
        swing = self.piece.get("swing", 0)
        return position + (swing * RANDOM.uniform(.8, 1.2) if swing and position % 2 == 1 else 0)

    def sing(self, player, bar, start, quaver, loudness, accents):
        for position, note, length, tongued in notes_of(bar):
            begin, end = self.swung(position), self.swung(position + length)
            if note == "~":
                last = player.notes[-1]
                last[2] = start + end * quaver - last[1]
                continue
            weight = 1.05 if position in accents else .96 if length > 1 else .88 if accents == (0,) else .74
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
            muted = strings.startswith("m")
            for order, name in enumerate(strings.lstrip("m")):
                string = named.get(name) if name in named else int(name)
                self.guitarist.pluck(string, shape[string], moment + order * .009, loudness * weight, muted)

    def walk(self, chord, following, start, share, quaver, loudness, alone):
        """The bass of the chord, then a step towards the next one when it moves."""
        written = self.piece["bass"][chord]
        target = midi(self.piece["bass"][following][0][1]) if self.piece["bass"].get(following) else None
        root = midi(written[0][1]) if written else None
        step = None
        if self.piece.get("scale") and target is not None and root is not None and target != root and alone:
            degrees = {midi(note + "1") % 12 for note in self.piece["scale"].split()}
            step = next((target + shift for shift in ((-1, -2, 1, 2) if root < target else (1, 2, -1, -2)) if (target + shift) % 12 in degrees and target + shift >= 28), None)
        for position, note, length in written:
            if position < share and not (step is not None and position >= share - 2):
                cut = min(length, share - position) if step is None else min(length, share - 1 - position)
                self.bassist.pluck(note, start + position * quaver, cut * quaver, loudness * (1 if position == 0 else .75))
        if step is not None:
            name = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")[step % 12]
            self.bassist.pluck(f"{name}{step // 12 - 1}", start + self.swung(share - 1) * quaver, quaver, loudness * .7)

    def play_bar(self, section, index, clock, quaver, loudness):
        """`chords` may share a bar: "G D7" gives them half of it each."""
        for position, string, note, weight in section["tabs"][index] if "tabs" in section else ():
            self.guitarist.pluck(string, note, clock + position * quaver, loudness * weight)
        chords = section["chords"][index].split() if "chords" in section else []
        pickings = section["pickings"].split() if "pickings" in section else []
        bar = section.get("bar", self.piece["bar"])
        share = bar / max(len(chords), 1)
        for order, chord in enumerate(chords):
            start = clock + order * share * quaver
            # A picking lasts half a bar when the bar has four beats: it is then played twice under a chord that stays.
            half = 4 if bar == 8 else bar
            for repeat in range(int(share // half)) if pickings else ():
                # Two halves of a bar are not twins either: the second one takes the next picking.
                self.accompany(chord, pickings[(index + repeat) % len(pickings)], start + repeat * half * quaver, quaver, loudness * (.8 - .06 * repeat))
            if section.get("bass"):
                following = (chords[order + 1:] or section["chords"][(index + 1) % len(section["chords"])].split())[0]
                self.walk(chord, following, start, share, quaver, loudness, share == bar)
            if section.get("pads"):
                self.strings.hold(self.piece["pads"][chord], start - .12, share * quaver + .1, loudness * section["pads"])
        if "drums" in section:
            for position, name, weight in section["drums"][index % len(section["drums"])]:
                self.drums.strike(name, clock + self.swung(position) * quaver, loudness * weight)
        for name, player in self.singers.items():
            if name in section:
                behind = name in section.get("behind", ("clarinet",) if "flute" in section and not section["flute"][index].startswith("r:6") else ())
                self.sing(player, section[name][index], clock, quaver, loudness * (.72 if behind else 1), section.get("accents", (0,)))

    def play_section(self, section, clock):
        count = max(len(part) for name, part in section.items() if isinstance(part, list) and name != "drums")
        began = clock
        for index in range(count):
            quaver = 30 / section["pulse"] * phrase(index, count, self.piece.get("sway", 1))
            self.play_bar(section, index, clock, quaver, level(section["loudness"], index, count) * arch(index, count))
            clock += section.get("bar", self.piece["bar"]) * quaver
        if "weather" in section:
            # It goes on under the last chord, and is gone when the silence between two blocks comes.
            {"wind": self.weather.blow, "waves": self.weather.break_waves}[section["weather"]](began, clock - began + 1.2)
        return clock

    def play(self):
        """The players' recordings, and where each block starts and ends."""
        clock, blocks = .3, []
        for block in self.piece["blocks"]:
            start = clock
            for section in block["sections"]:
                clock = self.play_section(section, clock)
            blocks.append({"start": start, "end": clock, "opening": block.get("opening", False)})
            for string in range(6):
                self.guitarist.damp(string, clock + TAIL)
            clock += TAIL + GAP
        stems = {name: player.play() for name, player in self.singers.items() if player.notes}
        stems |= {"guitar": self.guitarist.play(), "bass": self.bassist.track.audio, "strings": self.strings.track.audio, "drums": self.drums.track.audio, "weather": self.weather.track.audio}
        return {name: stem for name, stem in stems.items() if np.any(stem)}, blocks


def record(piece):
    """The blocks one after the other, each with what rings after it, and the moments where they start and end."""
    stems, blocks = Performance(piece).play()
    audio = mix(stems, piece["stage"], piece["levels"], piece.get("hall", 1.9))
    # Notes may be a hair early on the first beat: a block is entered just before them.
    early, fade = .06, int(TAIL / 2 * RATE)
    for block in blocks:
        silent = int((block["end"] + TAIL) * RATE)
        audio[silent - fade:silent] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
        audio[silent:silent + int((GAP - 2 * early) * RATE)] = 0
    first = int((blocks[0]["start"] - early) * RATE)
    take = audio[first:int((blocks[-1]["end"] + TAIL) * RATE)]
    origin = blocks[0]["start"]
    return take, [{"start": round(block["start"] - origin, 3), "end": round(block["end"] - origin, 3), "opening": block["opening"]} for block in blocks]
