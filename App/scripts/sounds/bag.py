"""The traveller's bag: every sound of the app is something an adventurer has in hand.

Two rules hold it together. Whatever has a pitch is a D, an E or an A: the only notes which all the musics of the app share, so that
nothing is ever out of tune wherever it is heard. And they are the first three notes of its theme: a small success tells two of them,
a great one all three, and only a victory, heard after the music has stopped, is given the F sharp which ends the tune.
"""
import numpy as np

from matter import (air, bandpass, bar, bubble, clock, coin, curve, frequency, glass, grains, highpass, iron, leather, lowpass, mix, parchment, room, skin,
                    string, strike, thunderous, tine, unit, wood)


def about(dice, value, spread=.06):
    """A hand never does the same thing twice."""
    return value * dice.uniform(1 - spread, 1 + spread)


def pluck(name, dice, softness=.55):
    """The voice of the good news: a string, and the traveller's thumb piano an octave above."""
    note = string(name, softness, dice)
    octave = f"{name[:-1]}{int(name[-1]) + 1}"
    blade = tine(octave, dice)
    return unit(note + np.pad(.16 * blade, (0, max(len(note) - len(blade), 0)))[:len(note)])


# ---------------------------------------------------------------- the hand on the page

def tab(dice):
    return room(mix(.09, (0, 1, wood(about(dice, 880, .03), .5, dice, .07, .15))), .1, dice)


def press(dice):
    """The lid of the bag."""
    return room(mix(.16, (0, 1, wood(about(dice, 294, .025), .65, dice, .14, .7)), (.004, .16, leather(.05, curve(.05, (0, 0), (.01, 1), (.05, 0)), dice, .1))), .12, dice)


def notch(dice):
    """A wooden peg which moves by one hole."""
    return room(mix(.1, (0, .45, wood(about(dice, 1175, .02), .2, dice, .05, .1)), (.026, 1, wood(about(dice, 740, .02), .35, dice, .07, .25))), .08, dice)


def unfold(dice):
    """A sheet of parchment comes up."""
    length = about(dice, .27)
    return room(parchment(length, curve(length, (0, 0), (.035, .55), (.09, .3), (.16, 1), (length, 0)), dice, .75), .1, dice)


def locked(dice):
    """A latch, tried twice, which does not give."""
    second = about(dice, .092, .1)
    rattle = [(moment, gain, .5 * iron(about(dice, 690, .03), dice, .05, .0012) + .5 * np.pad(iron(about(dice, 1130, .03), dice, .035, .001), (0, 5000))[:len(iron(700, dice, .05))])
              for moment, gain in ((0, .8), (second, 1))]
    return room(mix(.3, *rattle, (.003, .7, wood(147, .8, dice, .2, .9)), (second + .003, .9, wood(139, .8, dice, .2, .9))), .12, dice)


# ---------------------------------------------------------------- the road

# The traveller of the app comes down on the road every 220 ms: `DEPARTURE_MOTION` and `TRAVEL_DASH`, twice their stride.
STRIDE = .22


def step(dice, heavy):
    """Heel, then sole, on a gravel path."""
    length = .17
    gravel = grains(length, curve(length, (0, 0), (.012, 1), (.04, .25), (.075, .7), (length, 0)), 4200, 420, 4600, dice, .0009)
    return unit(gravel) + .28 * skin(about(dice, heavy), length, dice, .9, .3)


def steps(dice, count, pace):
    taken = [(k * pace * dice.uniform(.97, 1.03) + .005, (1 if k % 2 else .82) * (1 - .45 * k / count), step(dice, 104 if k % 2 else 92)) for k in range(count)]
    return room(mix(count * pace + .15, *taken), .08, dice)


def depart(dice):
    return steps(dice, 6, STRIDE)


def dash(dice):
    """The same, for someone who has paid not to be late."""
    return room(mix(1.25, (0, .8, steps(dice, 10, STRIDE / 2)), (.02, .22, air(1, curve(1, (0, 0), (.35, 1), (.8, .35), (1, 0)), 420, 900, dice))), .05, dice)


# ---------------------------------------------------------------- the story

def page(dice):
    """The page of the journal is turned, and laid flat."""
    turned = about(dice, .36)
    sheet = parchment(turned, curve(turned, (0, 0), (.05, .4), (.12, .22), (.22, 1), (.3, .5), (turned, 0)), dice, .6)
    return room(mix(.5, (0, 1, sheet), (0, .28, air(turned, curve(turned, (0, 0), (.2, 1), (turned, 0)), 500, 1500, dice)), (turned - .05, .12, wood(196, 1, dice, .12, .8))), .12, dice)


COINS = (("D8", "A7", "E8"), ("A7", "E8", "D8"), ("E8", "D8", "A7"))


def purse(dice, take):
    """Coins fall in a leather purse: they touch each other, and the leather holds them back."""
    falls, moment = [], 0
    for index, note in enumerate(COINS[take]):
        falls += [(moment, (.7, 1, .6)[index], coin(frequency(note), dice, .13)), (moment + about(dice, .031, .2), .3, coin(frequency(note), dice, .06)), (moment, .3, wood(300, .5, dice, .08, .6))]
        moment += about(dice, (.082, .064, 0)[index], .12)
    bag = leather(.24, curve(.24, (0, 0), (.05, .7), (.14, .5), (.24, 0)), dice, .15)
    return room(lowpass(mix(.42, *falls, (.03, .32, bag)), 9500), .1, dice)


def counter(dice):
    """One coin put down on a counter, and pushed."""
    put = [(0, .55, coin(frequency("A7"), dice, .09)), (0, 1, wood(330, .4, dice, .12, .6)), (.052, .3, coin(frequency("A7"), dice, .05)), (.052, .4, wood(350, .5, dice, .09, .5))]
    slide = bandpass(dice.normal(0, 1, int(.11 * 44100)), 1400, 3600) * curve(.11, (0, 0), (.04, 1), (.11, 0))
    return room(lowpass(mix(.3, *put, (.1, .12, unit(slide))), 9000), .1, dice)


def wound(dice):
    """What it costs: a blow in the coat, and a low string which stops short."""
    return room(mix(.5, (0, 1, skin(118, .26, dice, .35, .5)), (.012, .55, string("D3", .8, dice, .4, True)), (.02, .3, leather(.16, curve(.16, (0, 0), (.03, 1), (.16, 0)), dice, .5))), .14, dice)


def unlocked(dice):
    """The latch again, which gives this time: a chest, its hinge, and what shines inside."""
    latch = [(0, .4, iron(740, dice, .06, .001)), (.07, .6, iron(990, dice, .08, .0008)), (.075, .8, wood(165, .7, dice, .2, 1))]
    hinge = leather(.3, curve(.3, (0, 0), (.05, .6), (.22, 1), (.3, 0)), dice, 1)
    glint = [(.36, .5, tine("A5", dice)), (.45, .6, tine("D6", dice)), (.56, .75, tine("E6", dice)), (.36, .4, string("D4", .7, dice, 1.2))]
    return room(mix(1.7, *latch, (.13, .2, hinge), *glint), .16, dice)


def buckle(dice):
    """A strap is pulled, the tongue falls in its hole."""
    pulled = about(dice, .19)
    strap = leather(pulled, curve(pulled, (0, 0), (.05, .7), (pulled - .03, 1), (pulled, 0)), dice, .6)
    return room(mix(.42, (0, .28, strap), (pulled, .5, iron(1480, dice, .09, .0006)), (pulled + .004, .9, wood(262, .6, dice, .13, .6)), (pulled + .045, .2, iron(1320, dice, .05))), .12, dice)


def flask(dice):
    """A cork, then two mouthfuls."""
    cork = strike([(about(dice, 520), 1, .045), (1080, .35, .03), (1690, .15, .02)], .0016, .09)
    gulps = []
    for moment in (.2, .37):
        for k in range(4):
            gulps.append((moment + k * .021, (.6, 1, .8, .45)[k], bubble(about(dice, 270 + 75 * k, .1), dice, .075, .75)))
    return room(mix(.6, (0, 1, unit(cork)), (.002, .2, wood(420, .5, dice, .06, .2)), *gulps), .12, dice)


def seal(dice):
    """A mission is over: two strokes of the quill, and the seal comes down as its emblem lands."""
    strokes = [(moment, gain, unit(bandpass(dice.normal(0, 1, int(length * 44100)), 2300, 5200) * curve(length, (0, 0), (.015, 1), (length * .6, .5), (length, 0))))
               for moment, gain, length in ((0, .1, .075), (.1, .13, .09))]
    stamp = [(.24, 1, wood(175, .85, dice, .2, 1)), (.24, .5, skin(98, .2, dice, .2, .3)), (.262, .16, parchment(.09, curve(.09, (0, 0), (.01, 1), (.09, 0)), dice, .9))]
    return room(mix(1.7, *strokes, *stamp, (.36, .42, pluck("A4", dice)), (.47, .55, pluck("D5", dice))), .15, dice)


# ---------------------------------------------------------------- the good news, and the bad

def success(dice):
    second = about(dice, .105, .08)
    return room(mix(1.2, (0, .75, pluck("A4", dice)), (second, 1, pluck("D5", dice))), .18, dice)


def notice(dice):
    """Somebody has something to say: two knocks, polite ones."""
    return room(mix(.7, (0, .75, bar("A4", dice)), (about(dice, .115), 1, bar("E5", dice))), .16, dice)


def strum(names, moment, dice, gain, lag=.021):
    return [(moment + k * lag * dice.uniform(.85, 1.15), gain * dice.uniform(.85, 1), string(name, .5, dice)) for k, name in enumerate(names)]


def celebration(dice):
    """The three notes of the theme, over an open chord."""
    tune = [(0, .7, pluck("A4", dice)), (.16, .8, pluck("D5", dice)), (.32, .85, pluck("E5", dice)), (.56, 1, pluck("A5", dice, .4))]
    shine = [(.56 + .07 * k, .16 * (1 - .15 * k), tine(name, dice)) for k, name in enumerate(("D6", "E6", "A6"))]
    return room(mix(3, (0, .5, string("D3", .6, dice)), *tune, *strum(("D3", "A3", "D4", "E4", "A4"), .54, dice, .42), *shine), .2, dice)


def victory(dice):
    """The whole tune at last, for the music is silent."""
    drum = [(0, .4, skin(110, .3, dice, .3)), (.5, .6, skin(98, .4, dice, .3))]
    tune = [(0, .7, pluck("A4", dice)), (.17, .8, pluck("D5", dice)), (.34, .8, pluck("E5", dice)), (.5, 1, pluck("F#5", dice, .4)), (.92, .55, pluck("A5", dice))]
    return room(mix(3.1, *drum, *tune, *strum(("D3", "A3", "D4", "F#4", "A4"), .49, dice, .45), (1.02, .16, tine("D6", dice)), (1.12, .13, tine("A6", dice))), .2, dice)


def defeat(dice):
    """The same notes on the way down, slower each time."""
    fall = [(0, .8, string("E4", .7, dice)), (.27, .8, string("D4", .7, dice)), (.6, .85, string("A3", .75, dice)), (1.02, .8, string("D3", .8, dice)), (1.03, .4, string("A2", .85, dice))]
    return room(mix(3, *fall, (1.01, .35, skin(82, .45, dice, .15))), .22, dice)


# ---------------------------------------------------------------- the fight

def blade(dice):
    """The air, the edge, the coat."""
    swing = air(.1, curve(.1, (0, 0), (.055, 1), (.1, 0)), 900, 2600, dice)
    return room(mix(.42, (0, .5, swing), (.05, .22, iron(about(dice, 1240), dice, .13, .0004)), (.052, 1, skin(about(dice, 165), .16, dice, .75, .6))), .1, dice)


def flurry(dice):
    """Three small ones for the price of one."""
    cuts = []
    for k, moment in enumerate((0, about(dice, .075), about(dice, .15))):
        cuts += [(moment, .35, air(.06, curve(.06, (0, 0), (.03, 1), (.06, 0)), 1300 + 250 * k, 3000, dice)), (moment + .028, .16, iron(1500 + 160 * k, dice, .07, .0004)), (moment + .03, (.6, .7, 1)[k], skin(about(dice, 185), .11, dice, .8, .5))]
    return room(mix(.42, *cuts), .1, dice)


def blow(dice):
    return room(mix(.36, (0, 1, skin(about(dice, 128), .27, dice, .5, .9)), (.001, .45, wood(210, .7, dice, .14, 1)), (.01, .2, leather(.1, curve(.1, (0, 1), (.1, 0)), dice, .2))), .1, dice)


def heavy_blow(dice):
    """The one the phone shakes for: the ground answers."""
    debris = grains(.42, curve(.42, (0, 0), (.03, 1), (.12, .4), (.42, 0)), 900, 400, 2600, dice, .002)
    return room(mix(.85, (0, 1, skin(84, .55, dice, .5, 1.5)), (.002, .6, skin(140, .3, dice, .5, .8)), (.001, .45, wood(150, .6, dice, .24, 1)), (.03, .22, unit(debris)), (.05, .2, thunderous(.6, dice) * np.exp(-clock(.6) / .2))), .16, dice)


def jaws(dice):
    """Teeth meet, something gives."""
    crunch = grains(.12, curve(.12, (0, 0), (.02, 1), (.12, 0)), 1500, 600, 3200, dice, .0016)
    return room(mix(.32, (0, .7, wood(620, .15, dice, .09, .3)), (.012, .8, wood(505, .2, dice, .1, .3)), (.02, .45, unit(crunch)), (.014, .7, skin(150, .15, dice, .3, .4))), .1, dice)


def shot(dice):
    """A thump, a flight, a thud."""
    return room(mix(.5, (0, .9, skin(135, .16, dice, .9, 1.6)), (.02, .3, air(.16, curve(.16, (0, 0), (.03, 1), (.16, 0)), 1900, 600, dice)), (.13, 1, skin(105, .24, dice, .5, .7)), (.14, .2, unit(grains(.2, curve(.2, (0, 1), (.2, 0)), 700, 500, 2800, dice, .002)))), .14, dice)


def flame(dice):
    """A cloth catching fire: a breath, and embers."""
    breath = air(.6, curve(.6, (0, 0), (.09, 1), (.2, .55), (.6, 0)) * (1 + .35 * unit(lowpass(dice.normal(0, 1, int(.6 * 44100)), 22, 2))), 420, 950, dice, .9)
    return room(mix(.8, (0, 1, breath), (.05, .5, unit(grains(.6, curve(.6, (0, 0), (.1, 1), (.6, .05)), 900, 900, 9000, dice, .0003, 8))), (.02, .45, skin(95, .3, dice, .1, .4))), .1, dice)


def frost(dice):
    """Ice takes: it creaks, then small needles."""
    needles = [(.02 + .3 * dice.random() ** 1.6, dice.uniform(.15, .5), glass(dice.choice((2349, 2637, 3520)) * dice.choice((1, 1, 1.5)), dice, dice.uniform(.08, .2))) for _ in range(9)]
    creak = grains(.2, curve(.2, (0, 0), (.02, 1), (.2, 0)), 1200, 1200, 6000, dice, .0007)
    return room(lowpass(mix(.62, (0, .6, unit(creak)), (0, .45, wood(700, .1, dice, .07, .1)), *needles), 8500), .16, dice)


def lightning(dice):
    """The tear first, the sky after."""
    tear = grains(.13, curve(.13, (0, 1), (.02, .5), (.05, 1), (.13, 0)), 5200, 700, 7000, dice, .0004)
    return room(mix(.95, (0, 1, unit(tear)), (.012, .7, skin(120, .3, dice, .7, 1.2)), (.06, .55, thunderous(.85, dice) * np.exp(-clock(.85) / .26))), .16, dice)


def wave(dice):
    """Water thrown, and what falls back from it."""
    drops = [(.06 + .5 * dice.random() ** 1.5, dice.uniform(.05, .3), bubble(dice.uniform(700, 3200), dice, dice.uniform(.008, .022), .4)) for _ in range(70)]
    wash = bandpass(dice.normal(0, 1, int(.6 * 44100)), 450, 5200) * curve(.6, (0, 0), (.05, 1), (.14, .45), (.3, .3), (.6, 0))
    return room(mix(.75, (0, 1, unit(wash)), (.03, .5, skin(110, .22, dice, .25, .4)), *drops), .14, dice)


def venom(dice):
    """Something thick, which boils and hisses."""
    thick = [(.02 + .42 * k / 22 + .02 * dice.random(), dice.uniform(.4, .9), bubble(dice.uniform(260, 900), dice, dice.uniform(.018, .045), .9)) for k in range(22)]
    hiss = highpass(dice.normal(0, 1, int(.5 * 44100)), 2600, 2) * curve(.5, (0, 0), (.12, .6), (.3, 1), (.5, 0))
    return room(mix(.68, *thick, (.04, .3, unit(hiss))), .16, dice)


def curse(dice):
    """A low string whose note gives way, and a breath drawn in."""
    time = clock(.8)
    bend = 2 * np.pi * np.cumsum(frequency("D3") * (1 - .11 * (time / .8) ** 1.5)) / 44100
    voice = sum(np.sin(bend * k + .3 * k) / k ** 1.25 * np.exp(-time * (2.6 + .5 * k)) for k in range(1, 12)) * np.clip(time / .012, 0, 1)
    drawn = air(.42, curve(.42, (0, 0), (.36, 1), (.42, 0)), 500, 1200, dice, .4)
    return room(mix(1, (0, .3, drawn), (.05, 1, unit(voice)), (.3, .22, wood(150, 1, dice, .2, 1))), .3, dice)


def guard(dice):
    """An arm goes through the straps of a shield, and its iron boss takes the blow."""
    return room(mix(.6, (0, .9, wood(185, .5, dice, .2, 1)), (.002, .34, iron(about(dice, 587, .01), dice, .36, .0011)), (0, .3, leather(.12, curve(.12, (0, 0), (.02, 1), (.12, 0)), dice, .5))), .13, dice)


def boon(dice):
    """The string is only brushed, and its harmonics answer."""
    raised = [(0, .7, tine("D5", dice, .9)), (.09, .7, tine("A5", dice, .9)), (.19, .55, tine("E6", dice, .8))]
    return room(mix(1.1, (0, .16, air(.4, curve(.4, (0, 0), (.2, 1), (.4, 0)), 900, 2400, dice)), *raised, (0, .3, string("D4", .8, dice, 1))), .24, dice)


def rally(dice):
    """A drum in the distance, and others which come running."""
    beats = [(0, .8, 100), (.15, .55, 112), (.22, .55, 112), (.3, 1, 92)]
    return room(mix(.75, *((moment, gain, skin(pitch, .3, dice, .22, .5)) for moment, gain, pitch in beats), (0, .22, thunderous(.6, dice) * curve(.6, (0, .3), (.3, 1), (.6, 0)))), .28, dice)


def miss(dice):
    """Nothing but air."""
    return room(air(.24, curve(.24, (0, 0), (.1, 1), (.24, 0)), 620, 1700, dice, .6), .05, dice)


# For each sound: who makes it, how many takes, and how loud in LUFS (measured over its loudest eighth of a second).
# The music plays at about -26. What is heard a hundred times a day stays well under it, what is heard once a week may rise above.
BAG = {
    "tab": (tab, 4, -37), "press": (press, 4, -33), "notch": (notch, 4, -35), "unfold": (unfold, 4, -36), "locked": (locked, 3, -29),
    "depart": (depart, 1, -28), "dash": (dash, 2, -28),
    "page": (page, 4, -31), "purse": (purse, 3, -27), "counter": (counter, 3, -28), "wound": (wound, 3, -25),
    "unlocked": (unlocked, 2, -25), "buckle": (buckle, 3, -28), "flask": (flask, 2, -26), "seal": (seal, 2, -25),
    "success": (success, 3, -26), "notice": (notice, 2, -30), "celebration": (celebration, 2, -21), "victory": (victory, 1, -20), "defeat": (defeat, 1, -22),
    "blade": (blade, 4, -24), "flurry": (flurry, 3, -25), "blow": (blow, 4, -23), "heavyBlow": (heavy_blow, 3, -18), "jaws": (jaws, 3, -24), "shot": (shot, 3, -23),
    "flame": (flame, 2, -25), "frost": (frost, 2, -26), "lightning": (lightning, 2, -23), "wave": (wave, 2, -25), "venom": (venom, 2, -26), "curse": (curse, 2, -25),
    "guard": (guard, 3, -25), "boon": (boon, 2, -27), "rally": (rally, 2, -25), "miss": (miss, 3, -30),
}
