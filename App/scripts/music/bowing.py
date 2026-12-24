"""What a section of strings saws under the others: the figures are written once, the chords change under them."""


def beaten(tune):
    """A tune told in repeated strokes, one on each quaver, instead of held notes."""
    bars, last = [], None
    for bar in tune:
        strokes = []
        for token in bar.split():
            name, length = token.split(":")
            last = last if name == "~" else name.lstrip("'")
            strokes += ["r:1" if last == "r" else f"'{last}:1"] * int(length)
        bars.append(" ".join(strokes))
    return bars


def saw(chords, figures, strings):
    """`strings` gives the notes a chord is sawn on, from the lowest; a figure says which of them comes on each quaver, "." for none."""
    bars = []
    for index, chord in enumerate(chords):
        figure = figures[index % len(figures)].split()
        halves = chord.split()
        bars.append(" ".join("r:1" if degree == "." else f"'{strings[halves[quaver * len(halves) // len(figure)]][int(degree)]}:1"
                             for quaver, degree in enumerate(figure)))
    return bars
