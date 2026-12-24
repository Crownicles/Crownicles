"""The traveller's bag: every sound of the app is something an adventurer has in hand.

Two rules hold it together. Whatever has a pitch is a D, an E or an A: the only notes which all the musics of the app share, so that
nothing is ever out of tune wherever it is heard. And they are the first three notes of its theme: a small success tells two of them,
a great one all three, and only a victory, heard after the music has stopped, is given the F sharp which ends the tune.
"""
import numpy as np

from matter import (DICE, RATE, air, bandpass, bar, bubble, clock, coin, curve, fade_out, frequency, glass, grains, highpass, iron, leather, lowpass, mix,
                    parchment, room, skin, string, strike, thunderous, tine, unit, wood)


def about(value, spread=.06):
    """A hand never does the same thing twice."""
    return value * DICE.uniform(1 - spread, 1 + spread)


def pluck(name, softness=.55):
    """The voice of the good news: a string, and the traveller's thumb piano an octave above."""
    note = string(name, softness)
    octave = f"{name[:-1]}{int(name[-1]) + 1}"
    blade = tine(octave)
    return unit(note + np.pad(.16 * blade, (0, max(len(note) - len(blade), 0)))[:len(note)])


# ---------------------------------------------------------------- the hand on the page

def tab():
    return room(mix(.09, (0, 1, wood(about(880, .03), .5, .07, .15))), .1)


def press():
    """The lid of the bag."""
    return room(mix(.16, (0, 1, wood(about(294, .025), .65, .14, .7)), (.004, .16, leather(curve(.05, (0, 0), (.01, 1), (.05, 0)), .1))), .12)


def notch():
    """A wooden peg which moves by one hole."""
    return room(mix(.1, (0, .45, wood(about(1175, .02), .2, .05, .1)), (.026, 1, wood(about(740, .02), .35, .07, .25))), .08)


def unfold():
    """A sheet of parchment comes up."""
    length = about(.27)
    return room(parchment(curve(length, (0, 0), (.035, .55), (.09, .3), (.16, 1), (length, 0)), .75), .1)


def locked():
    """A latch, tried twice, which does not give."""
    second = about(.092, .1)
    rattle = [(moment, gain, .5 * iron(about(690, .03), .05, .0012) + .5 * np.pad(iron(about(1130, .03), .035, .001), (0, 5000))[:len(iron(700, .05))])
              for moment, gain in ((0, .8), (second, 1))]
    return room(mix(.3, *rattle, (.003, .7, wood(147, .8, .2, .9)), (second + .003, .9, wood(139, .8, .2, .9))), .12)


# ---------------------------------------------------------------- the road

# The traveller of the app comes down on the road every 220 ms: `DEPARTURE_MOTION` and `TRAVEL_DASH`, twice their stride.
STRIDE = .22


def step(heel):
    """A foot is laid, it does not knock: the heel sinks in the earth, and the ground only answers once the sole rolls over it."""
    length = .23
    time = clock(length)
    sinking = np.clip(time / .03, 0, 1) ** 1.5 * np.exp(-np.maximum(time - .03, 0) / .04)
    earth = bandpass(DICE.normal(0, 1, len(time)), heel * .6, heel * 1.7) * sinking
    rolling = curve(length, (0, 0), (.03, .4), (.064, .16), (.107, 1), (.171, .45), (length, 0))
    uneven = (1 + .5 * lowpass(DICE.normal(0, 1, len(time)), 50, 2) / .03).clip(.2, 2)
    ground = unit(grains(rolling, 15000, (800, 2100), (.0011, 1.2))) + 2.5 * unit(bandpass(DICE.normal(0, 1, len(time)), 800, 1700) * rolling ** 1.5 * uneven)
    return unit(earth) + .45 * unit(ground)


def steps(count, pace, far):
    """Left, right, never quite the same, the first one stride away; at the last one, `far` is what remains of the first."""
    return [(STRIDE - .02 + pace * k + DICE.uniform(-.006, .006), far ** (k / (count - 1)) * DICE.uniform(.86, 1), step(about(132 if k % 2 else 114))) for k in range(count)]


def depart():
    """The bag goes up on the shoulder, and off one goes, walking: one foot down for two strides of the screen."""
    bag = leather(curve(.2, (0, 0), (.06, 1), (.11, .3), (.15, .7), (.2, 0)), .5)
    return room(mix(1.5, (0, .22, bag), (.13, .1, iron(1480, .06)), *steps(3, 2 * STRIDE, .6)), .1)


def spun(note, seconds):
    """A token sent up by the thumb: it turns faster than one can see, and shows its face, then its edge."""
    time = clock(seconds)
    ringing = coin(frequency(note), 1.1)[:len(time)]
    turning = 1 - .55 * np.sin(np.pi * np.cumsum(30 - 8 * time / seconds) / RATE) ** 2
    return ringing * turning[:len(ringing)]


def tossed():
    """The thumb, the token in the air, and the hand which closes on it."""
    caught = about(.3, .04)
    hand = mix(.12, (0, 1, skin(210, .1, .8, .3)), (.004, .4, leather(curve(.07, (0, 0), (.01, 1), (.07, 0)), .2)))
    return [(0, .3, wood(980, .15, .05, .1)), (.004, .42, fade_out(spun("A6", caught), .012)), (.03, .22, fade_out(spun("E7", caught - .03), .012)), (caught, .42, hand)]


def token():
    return room(mix(.5, *tossed()), .14)


def dash():
    """The token is paid, and one runs: five strides, lighter and lighter."""
    return room(mix(1.45, *tossed(), *steps(5, STRIDE, .45), (.2, .12, air(curve(1, (0, 0), (.4, 1), (1, 0)), 380, 800))), .1)


# ---------------------------------------------------------------- the story

def page():
    """The page of the journal is turned, and laid flat."""
    turned = about(.36)
    sheet = parchment(curve(turned, (0, 0), (.05, .4), (.12, .22), (.22, 1), (.3, .5), (turned, 0)), .6)
    return room(mix(.5, (0, 1, sheet), (0, .28, air(curve(turned, (0, 0), (.2, 1), (turned, 0)), 500, 1500)), (turned - .05, .12, wood(196, 1, .12, .8))), .12)


COINS = (("D8", "A7", "E8"), ("A7", "E8", "D8"), ("E8", "D8", "A7"))


def purse(take):
    """Coins fall in a leather purse: they touch each other, and the leather holds them back."""
    falls, moment = [], 0
    for index, note in enumerate(COINS[take]):
        falls += [(moment, (.7, 1, .6)[index], coin(frequency(note), .13)), (moment + about(.031, .2), .3, coin(frequency(note), .06)), (moment, .3, wood(300, .5, .08, .6))]
        moment += about((.082, .064, 0)[index], .12)
    bag = leather(curve(.24, (0, 0), (.05, .7), (.14, .5), (.24, 0)), .15)
    return room(lowpass(mix(.42, *falls, (.03, .32, bag)), 9500), .1)


def counter():
    """One coin put down on a counter, and pushed."""
    put = [(0, .55, coin(frequency("A7"), .09)), (0, 1, wood(330, .4, .12, .6)), (.052, .3, coin(frequency("A7"), .05)), (.052, .4, wood(350, .5, .09, .5))]
    slide = bandpass(DICE.normal(0, 1, int(.11 * 44100)), 1400, 3600) * curve(.11, (0, 0), (.04, 1), (.11, 0))
    return room(lowpass(mix(.3, *put, (.1, .12, unit(slide))), 9000), .1)


def wound():
    """What it costs: a blow in the coat, and a low string which stops short."""
    return room(mix(.5, (0, 1, skin(118, .26, .35, .5)), (.012, .55, string("D3", .8, .4, True)), (.02, .3, leather(curve(.16, (0, 0), (.03, 1), (.16, 0)), .5))), .14)


def unlocked():
    """The latch again, which gives this time: a chest, its hinge, and what shines inside."""
    latch = [(0, .4, iron(740, .06, .001)), (.07, .6, iron(990, .08, .0008)), (.075, .8, wood(165, .7, .2, 1))]
    hinge = leather(curve(.3, (0, 0), (.05, .6), (.22, 1), (.3, 0)), 1)
    glint = [(.36, .5, tine("A5")), (.45, .6, tine("D6")), (.56, .75, tine("E6")), (.36, .4, string("D4", .7, 1.2))]
    return room(mix(1.7, *latch, (.13, .2, hinge), *glint), .16)


def buckle():
    """A strap is pulled, the tongue falls in its hole."""
    pulled = about(.19)
    strap = leather(curve(pulled, (0, 0), (.05, .7), (pulled - .03, 1), (pulled, 0)), .6)
    return room(mix(.42, (0, .28, strap), (pulled, .5, iron(1480, .09, .0006)), (pulled + .004, .9, wood(262, .6, .13, .6)), (pulled + .045, .2, iron(1320, .05))), .12)


def flask():
    """A cork, then two mouthfuls."""
    cork = strike([(about(520), 1, .045), (1080, .35, .03), (1690, .15, .02)], .0016, .09)
    gulps = []
    for moment in (.2, .37):
        for k in range(4):
            gulps.append((moment + k * .021, (.6, 1, .8, .45)[k], bubble(about(270 + 75 * k, .1), .075, .75)))
    return room(mix(.6, (0, 1, unit(cork)), (.002, .2, wood(420, .5, .06, .2)), *gulps), .12)


def seal():
    """A mission is over: two strokes of the quill, and the seal comes down as its emblem lands."""
    strokes = [(moment, gain, unit(bandpass(DICE.normal(0, 1, int(length * 44100)), 2300, 5200) * curve(length, (0, 0), (.015, 1), (length * .6, .5), (length, 0))))
               for moment, gain, length in ((0, .1, .075), (.1, .13, .09))]
    stamp = [(.24, 1, wood(175, .85, .2, 1)), (.24, .5, skin(98, .2, .2, .3)), (.262, .16, parchment(curve(.09, (0, 0), (.01, 1), (.09, 0)), .9))]
    return room(mix(1.7, *strokes, *stamp, (.36, .42, pluck("A4")), (.47, .55, pluck("D5"))), .15)


# ---------------------------------------------------------------- the good news, and the bad

def success():
    second = about(.105, .08)
    return room(mix(1.2, (0, .75, pluck("A4")), (second, 1, pluck("D5"))), .18)


def notice():
    """Somebody has something to say: two knocks, polite ones."""
    return room(mix(.7, (0, .75, bar("A4")), (about(.115), 1, bar("E5"))), .16)


def strum(names, moment, gain, lag=.021):
    return [(moment + k * lag * DICE.uniform(.85, 1.15), gain * DICE.uniform(.85, 1), string(name, .5)) for k, name in enumerate(names)]


def celebration():
    """The three notes of the theme, over an open chord."""
    tune = [(0, .7, pluck("A4")), (.16, .8, pluck("D5")), (.32, .85, pluck("E5")), (.56, 1, pluck("A5", .4))]
    shine = [(.56 + .07 * k, .16 * (1 - .15 * k), tine(name)) for k, name in enumerate(("D6", "E6", "A6"))]
    return room(mix(3, (0, .5, string("D3", .6)), *tune, *strum(("D3", "A3", "D4", "E4", "A4"), .54, .42), *shine), .2)


def victory():
    """The whole tune at last, for the music is silent."""
    drum = [(0, .4, skin(110, .3, .3)), (.5, .6, skin(98, .4, .3))]
    tune = [(0, .7, pluck("A4")), (.17, .8, pluck("D5")), (.34, .8, pluck("E5")), (.5, 1, pluck("F#5", .4)), (.92, .55, pluck("A5"))]
    return room(mix(3.1, *drum, *tune, *strum(("D3", "A3", "D4", "F#4", "A4"), .49, .45), (1.02, .16, tine("D6")), (1.12, .13, tine("A6"))), .2)


def defeat():
    """The same notes on the way down, slower each time."""
    fall = [(0, .8, string("E4", .7)), (.27, .8, string("D4", .7)), (.6, .85, string("A3", .75)), (1.02, .8, string("D3", .8)), (1.03, .4, string("A2", .85))]
    return room(mix(3, *fall, (1.01, .35, skin(82, .45, .15))), .22)


# ---------------------------------------------------------------- the fight

def blade():
    """The air, the edge, the coat."""
    swing = air(curve(.1, (0, 0), (.055, 1), (.1, 0)), 900, 2600)
    return room(mix(.42, (0, .5, swing), (.05, .22, iron(about(1240), .13, .0004)), (.052, 1, skin(about(165), .16, .75, .6))), .1)


def flurry():
    """Three small ones for the price of one."""
    cuts = []
    for k, moment in enumerate((0, about(.075), about(.15))):
        cuts += [(moment, .35, air(curve(.06, (0, 0), (.03, 1), (.06, 0)), 1300 + 250 * k, 3000)), (moment + .028, .16, iron(1500 + 160 * k, .07, .0004)), (moment + .03, (.6, .7, 1)[k], skin(about(185), .11, .8, .5))]
    return room(mix(.42, *cuts), .1)


def blow():
    return room(mix(.36, (0, 1, skin(about(128), .27, .5, .9)), (.001, .45, wood(210, .7, .14, 1)), (.01, .2, leather(curve(.1, (0, 1), (.1, 0)), .2))), .1)


def heavy_blow():
    """The one the phone shakes for: the ground answers."""
    debris = grains(curve(.42, (0, 0), (.03, 1), (.12, .4), (.42, 0)), 900, (400, 2600), (.002, 6))
    return room(mix(.85, (0, 1, skin(84, .55, .5, 1.5)), (.002, .6, skin(140, .3, .5, .8)), (.001, .45, wood(150, .6, .24, 1)), (.03, .22, unit(debris)), (.05, .2, thunderous(.6) * np.exp(-clock(.6) / .2))), .16)


def jaws():
    """Teeth meet, something gives."""
    crunch = grains(curve(.12, (0, 0), (.02, 1), (.12, 0)), 1500, (600, 3200), (.0016, 6))
    return room(mix(.32, (0, .7, wood(620, .15, .09, .3)), (.012, .8, wood(505, .2, .1, .3)), (.02, .45, unit(crunch)), (.014, .7, skin(150, .15, .3, .4))), .1)


def shot():
    """A thump, a flight, a thud."""
    return room(mix(.5, (0, .9, skin(135, .16, .9, 1.6)), (.02, .3, air(curve(.16, (0, 0), (.03, 1), (.16, 0)), 1900, 600)), (.13, 1, skin(105, .24, .5, .7)), (.14, .2, unit(grains(curve(.2, (0, 1), (.2, 0)), 700, (500, 2800), (.002, 6))))), .14)


def flame():
    """A cloth catching fire: a breath, and embers."""
    breath = air(curve(.6, (0, 0), (.09, 1), (.2, .55), (.6, 0)) * (1 + .35 * unit(lowpass(DICE.normal(0, 1, int(.6 * 44100)), 22, 2))), 420, 950, .9)
    return room(mix(.8, (0, 1, breath), (.05, .5, unit(grains(curve(.6, (0, 0), (.1, 1), (.6, .05)), 900, (900, 9000), (.0003, 8)))), (.02, .45, skin(95, .3, .1, .4))), .1)


def frost():
    """Ice takes: it creaks, then small needles."""
    needles = [(.02 + .3 * DICE.random() ** 1.6, DICE.uniform(.15, .5), glass(DICE.choice((2349, 2637, 3520)) * DICE.choice((1, 1, 1.5)), DICE.uniform(.08, .2))) for _ in range(9)]
    creak = grains(curve(.2, (0, 0), (.02, 1), (.2, 0)), 1200, (1200, 6000), (.0007, 6))
    return room(lowpass(mix(.62, (0, .6, unit(creak)), (0, .45, wood(700, .1, .07, .1)), *needles), 8500), .16)


def lightning():
    """The tear first, the sky after."""
    tear = grains(curve(.13, (0, 1), (.02, .5), (.05, 1), (.13, 0)), 5200, (700, 7000), (.0004, 6))
    return room(mix(.95, (0, 1, unit(tear)), (.012, .7, skin(120, .3, .7, 1.2)), (.06, .55, thunderous(.85) * np.exp(-clock(.85) / .26))), .16)


def wave():
    """Water thrown, and what falls back from it."""
    drops = [(.06 + .5 * DICE.random() ** 1.5, DICE.uniform(.05, .3), bubble(DICE.uniform(700, 3200), DICE.uniform(.008, .022), .4)) for _ in range(70)]
    wash = bandpass(DICE.normal(0, 1, int(.6 * 44100)), 450, 5200) * curve(.6, (0, 0), (.05, 1), (.14, .45), (.3, .3), (.6, 0))
    return room(mix(.75, (0, 1, unit(wash)), (.03, .5, skin(110, .22, .25, .4)), *drops), .14)


def venom():
    """Something thick, which boils and hisses."""
    thick = [(.02 + .42 * k / 22 + .02 * DICE.random(), DICE.uniform(.4, .9), bubble(DICE.uniform(260, 900), DICE.uniform(.018, .045), .9)) for k in range(22)]
    hiss = highpass(DICE.normal(0, 1, int(.5 * 44100)), 2600, 2) * curve(.5, (0, 0), (.12, .6), (.3, 1), (.5, 0))
    return room(mix(.68, *thick, (.04, .3, unit(hiss))), .16)


def curse():
    """A low string whose note gives way, and a breath drawn in."""
    time = clock(.8)
    bend = 2 * np.pi * np.cumsum(frequency("D3") * (1 - .11 * (time / .8) ** 1.5)) / 44100
    voice = sum(np.sin(bend * k + .3 * k) / k ** 1.25 * np.exp(-time * (2.6 + .5 * k)) for k in range(1, 12)) * np.clip(time / .012, 0, 1)
    drawn = air(curve(.42, (0, 0), (.36, 1), (.42, 0)), 500, 1200, .4)
    return room(mix(1, (0, .3, drawn), (.05, 1, unit(voice)), (.3, .22, wood(150, 1, .2, 1))), .3)


def guard():
    """An arm goes through the straps of a shield, and its iron boss takes the blow."""
    return room(mix(.6, (0, .9, wood(185, .5, .2, 1)), (.002, .34, iron(about(587, .01), .36, .0011)), (0, .3, leather(curve(.12, (0, 0), (.02, 1), (.12, 0)), .5))), .13)


def boon():
    """The string is only brushed, and its harmonics answer."""
    raised = [(0, .7, tine("D5", .9)), (.09, .7, tine("A5", .9)), (.19, .55, tine("E6", .8))]
    return room(mix(1.1, (0, .16, air(curve(.4, (0, 0), (.2, 1), (.4, 0)), 900, 2400)), *raised, (0, .3, string("D4", .8, 1))), .24)


def rally():
    """A drum in the distance, and others which come running."""
    beats = [(0, .8, 100), (.15, .55, 112), (.22, .55, 112), (.3, 1, 92)]
    return room(mix(.75, *((moment, gain, skin(pitch, .3, .22, .5)) for moment, gain, pitch in beats), (0, .22, thunderous(.6) * curve(.6, (0, .3), (.3, 1), (.6, 0)))), .28)


def miss():
    """Nothing but air."""
    return room(air(curve(.24, (0, 0), (.1, 1), (.24, 0)), 620, 1700, .6), .05)


# For each sound: who makes it, how many takes, and how loud in LUFS (measured over its loudest eighth of a second).
# The music plays at about -26. What is heard a hundred times a day stays well under it, what is heard once a week may rise above.
BAG = {
    "tab": (tab, 4, -34), "press": (press, 4, -32), "notch": (notch, 4, -33), "unfold": (unfold, 4, -34), "locked": (locked, 3, -29),
    "depart": (depart, 2, -28), "dash": (dash, 3, -28), "token": (token, 3, -28),
    "page": (page, 4, -31), "purse": (purse, 3, -27), "counter": (counter, 3, -28), "wound": (wound, 3, -25),
    "unlocked": (unlocked, 2, -25), "buckle": (buckle, 3, -28), "flask": (flask, 2, -26), "seal": (seal, 2, -25),
    "success": (success, 3, -26), "notice": (notice, 2, -30), "celebration": (celebration, 2, -21), "victory": (victory, 1, -20), "defeat": (defeat, 1, -22),
    "blade": (blade, 4, -24), "flurry": (flurry, 3, -25), "blow": (blow, 4, -23), "heavyBlow": (heavy_blow, 3, -20), "jaws": (jaws, 3, -24), "shot": (shot, 3, -23),
    "flame": (flame, 2, -25), "frost": (frost, 2, -26), "lightning": (lightning, 2, -23), "wave": (wave, 2, -25), "venom": (venom, 2, -26), "curse": (curse, 2, -25),
    "guard": (guard, 3, -25), "boon": (boon, 2, -27), "rally": (rally, 2, -25), "miss": (miss, 3, -28),
}
