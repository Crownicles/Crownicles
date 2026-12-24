"""What the sounds are made of: wood, metal, string, skin, parchment, leather, gravel, water, air. All of it is computed; only the feet, in `ground.py`, and the guitar, in `guitar.py`, are recorded."""
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

RATE = 44100

# Shared by all, and thrown anew from the name of the sound before each take: the same bag always gives the same files.
DICE = np.random.default_rng()
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def frequency(name):
    """D4, F#5, Bb2..."""
    shift = name.count("#") - name.count("b")
    return 440 * 2 ** ((12 * (int(name[-1]) + 1) + STEPS[name[0]] + shift - 69) / 12)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def lowpass(signal, cutoff, order=1):
    return sosfilt(butter(order, cutoff, fs=RATE, output="sos"), signal)


def highpass(signal, cutoff, order=1):
    return sosfilt(butter(order, cutoff, "high", fs=RATE, output="sos"), signal)


def bandpass(signal, low, high, order=1):
    return sosfilt(butter(order, (low, high), "band", fs=RATE, output="sos"), signal)


def unit(signal):
    return signal / (np.max(np.abs(signal)) + 1e-12)


def fade_out(signal, seconds):
    signal = signal.copy()
    count = min(int(seconds * RATE), len(signal))
    signal[-count:] *= np.cos(np.linspace(0, np.pi / 2, count)) ** 2
    return signal


def curve(seconds, *points):
    """A hand gesture: (moment, strength) joined smoothly."""
    moments, strengths = zip(*points)
    raw = np.interp(clock(seconds), moments, strengths)
    width = int(.004 * RATE)
    return np.convolve(np.pad(raw, width, mode="edge"), np.hanning(2 * width + 1) / width, "same")[width:-width]


def mix(seconds, *layers):
    """(moment, gain, signal) laid on the same tape."""
    tape = np.zeros(int(seconds * RATE))
    for moment, gain, signal in layers:
        start = int(moment * RATE)
        part = signal[:len(tape) - start]
        tape[start:start + len(part)] += gain * part
    return tape


def room(signal, wet, seconds=.32):
    """The same small wooden room for everything: it is what makes them one family."""
    time = clock(seconds)
    tail = DICE.normal(0, 1, len(time)) * np.exp(-6.9 * time / seconds) * np.clip(time / .012, 0, 1)
    tail = highpass(lowpass(tail, 2800), 220)
    for moment, strength in ((.0071, 2.6), (.0113, 2.1), (.0187, 1.5), (.0271, 1)):
        tail[int(moment * RATE)] += strength
    tail /= np.sqrt(np.sum(tail ** 2))
    return np.pad(signal, (0, len(tail) - 1)) + wet * fftconvolve(signal, tail)


# ---------------------------------------------------------------- what is struck

def strike(modes, contact, seconds):
    """Something hit once. `modes` are (frequency, gain, seconds to die); the longer the contact, the softer the hand."""
    time = clock(seconds)
    ringing = sum(gain * np.sin(2 * np.pi * pitch * time) * np.exp(-6.9 * time / dying) for pitch, gain, dying in modes if pitch < 17000)
    pulse = np.hanning(max(int(contact * RATE), 3))
    return fade_out(fftconvolve(ringing, pulse / np.sum(pulse))[:len(time)], seconds * .25)


def wood(pitch, softness, seconds=.16, hollow=.5):
    """A small plank over a box. A plank is never quite the same under the finger, hence the DICE."""
    plank = [(pitch * ratio * DICE.uniform(.985, 1.015), gain * DICE.uniform(.75, 1.25), .115 * (400 / pitch) ** .4 / ratio ** .75)
             for ratio, gain in ((1, 1), (2.71, .55), (5.15, .3), (8.4, .16), (11.9, .08))]
    box = [(centre * DICE.uniform(.97, 1.03), hollow * gain, dying) for centre, gain, dying in ((203, .5, .06), (318, .55, .055), (487, .5, .045), (742, .35, .035))]
    return unit(strike(plank + box, .0004 + .0013 * softness, seconds))


def coin(pitch, ring=.1):
    """A small disc, thin and hard: each mode is double, for no coin is perfectly round, and the two beat against each other."""
    modes = []
    for ratio, gain in ((1, 1), (1.73, .7), (2.33, .8), (3.01, .4), (3.9, .3)):
        spread = DICE.uniform(.002, .008)
        dying = ring * DICE.uniform(.6, 1.3) / ratio ** .5
        modes += [(pitch * ratio * (1 - spread), gain * .6, dying), (pitch * ratio * (1 + spread), gain * .4, dying)]
    return unit(strike(modes, .0001, ring * 1.3))


def iron(pitch, ring, contact=.0006):
    """A flat piece of iron, long and thin: a blade, a latch, the boss of a shield."""
    modes = [(pitch * ratio * DICE.uniform(.985, 1.015), gain * DICE.uniform(.7, 1.2), ring / ratio ** .6)
             for ratio, gain in ((1, .5), (1.87, .3), (2.76, 1), (3.93, .5), (5.4, .8), (7.4, .4), (8.93, .5), (13.3, .25))]
    return unit(strike(modes, contact, ring * 1.1))


def glass(pitch, ring=.25):
    modes = [(pitch * ratio * DICE.uniform(.99, 1.01), gain, ring / ratio) for ratio, gain in ((1, 1), (2.32, .5), (4.25, .3), (6.63, .15))]
    return unit(strike(modes, .0004, ring * 1.3))


def skin(pitch, seconds, slap=.4, drop=.9):
    """A drum, or a body: a tone which falls, and the slap on top, without which a phone would let nothing be heard."""
    time = clock(seconds)
    phase = 2 * np.pi * np.cumsum(pitch * (1 + drop * np.exp(-time / .02))) / RATE
    tone = np.sin(phase) * np.exp(-time / (seconds * .2)) + .7 * np.sin(phase * 1.59 + .4) * np.exp(-time / (seconds * .11)) + .6 * np.sin(phase * 2.3) * np.exp(-time / (seconds * .07))
    hand = bandpass(DICE.normal(0, 1, len(time)), 300, 2200) * np.exp(-time / .014)
    return fade_out(unit((tone + slap * 3 * hand) * np.clip(time / .0015, 0, 1)), seconds * .3)


# ---------------------------------------------------------------- what is plucked

def guitar_body():
    """What a guitar answers when it is tapped: two deep breaths of air, then a crowd of small resonances nobody could name."""
    time = clock(.22)
    named = [(103, .5, .16), (207, .8, .11), (283, .5, .08), (396, .55, .07), (548, .45, .055)]
    crowd = [(pitch, DICE.uniform(.5, 1.2) * (700 / pitch) ** .9, .05 * (600 / pitch) ** .4) for pitch in np.geomspace(620, 6200, 46) * DICE.uniform(.96, 1.04, 46)]
    answer = sum(gain * np.sin(2 * np.pi * pitch * time + DICE.uniform(0, 2 * np.pi)) * np.exp(-6.9 * time / dying) for pitch, gain, dying in named + crowd)
    answer[0] += 3
    return answer / np.sqrt(np.sum(answer ** 2))


def vibrating(burst, pitch, ring, damping):
    """The burst goes round the string, a little duller at each turn (Karplus-Strong)."""
    delay = RATE / pitch - damping
    whole = int(delay) - 1
    part = delay - whole
    taps = [np.prod([(part - m) / (k - m) for m in range(4) if m != k]) for k in range(4)]
    feedback = 10 ** (-3 / (ring * pitch)) * np.convolve(taps, (1 - damping, damping))
    denominator = np.zeros(whole + len(feedback))
    denominator[0] = 1
    denominator[whole:] -= feedback
    return lfilter([1], denominator, burst)


def string(name, softness, seconds=2.6, muted=False):
    """A nylon string on a guitar: it swings both ways, along the table and across it, and the two do not die together."""
    pitch = frequency(name)
    period = RATE / pitch
    count = int(seconds * RATE)
    width = int(period)
    pulled = np.zeros(count)
    pulled[:width] = (np.interp(np.arange(width), [0, width * .2, width], [0, 1, 0]) - .5) + DICE.uniform(-1, 1, width) * .5
    pulled = lowpass(pulled, 2600 + 5200 * (1 - softness), 1)
    pick = int(period * DICE.uniform(.13, .22))
    pulled[pick:] -= .8 * pulled[:-pick]
    ring = (.24 if muted else 6.5) * (147 / pitch) ** .4
    damping = .5 if muted else .2
    across = vibrating(pulled, pitch * 1.0004, ring * .4, damping)
    along = vibrating(pulled, pitch * DICE.uniform(.9988, .9994), ring, damping)
    nail = bandpass(DICE.normal(0, 1, int(.012 * RATE)), 1500, 5500) * np.hanning(int(.012 * RATE))
    played = .7 * across + .45 * along
    played = played / np.max(np.abs(played))
    played[:len(nail)] += .1 * nail
    return fade_out(unit(highpass(fftconvolve(played, guitar_body())[:count], 75)), .2)


def tine(name, ring=1.1):
    """A blade of metal on a wooden box, plucked by the thumb: the traveller's own little instrument."""
    pitch = frequency(name)
    dying = ring * (440 / pitch) ** .5
    modes = [(pitch, 1, dying), (pitch * 1.0022, .45, dying * .6), (pitch * 2.76, .16, dying * .22), (pitch * 5.4, .3, dying * .13), (pitch * 8.9, .14, dying * .07)]
    box = [(233, .3, .07), (361, .35, .06), (612, .3, .045), (905, .2, .03)]
    return unit(strike(modes + box, .0007, dying * 1.2) + .3 * np.pad(wood(pitch * .5, .5), (0, max(int(dying * 1.2 * RATE) - int(.16 * RATE), 0)))[:int(dying * 1.2 * RATE)])


def bar(name, ring=.38):
    """A tuned bar of rosewood, struck with something round."""
    pitch = frequency(name)
    dying = ring * (660 / pitch) ** .6
    modes = [(pitch, 1, dying), (pitch * 3.93, .3, dying * .3), (pitch * 9.6, .1, dying * .12)]
    felt = bandpass(DICE.normal(0, 1, int(.02 * RATE)), 400, 2600) * np.exp(-clock(.02) / .004)
    tone = strike(modes + [(212, .25, .07), (421, .2, .05)], .0011, dying * 1.3)
    tone[:len(felt)] += .22 * unit(felt)
    return unit(tone)


# ---------------------------------------------------------------- what is rubbed, poured, blown

def grains(strength, density, band, crack=(.0009, 6)):
    """Countless tiny breaks, as many and as strong as the hand is quick: parchment, gravel, embers, frost."""
    count = len(strength)
    crisp, wildest = crack
    breaks = np.where(DICE.random(count) < density * strength / RATE, DICE.normal(0, 1, count) * DICE.pareto(2.6, count).clip(0, wildest), 0) * strength ** .5
    tick = np.exp(-clock(crisp * 8) / crisp)
    return bandpass(fftconvolve(breaks, tick)[:count], *band)


def parchment(strength, thickness=.5):
    """A sheet which bends: mostly the breath of its surface, and its fibres which crack along the way."""
    count = len(strength)
    top = 7200 - 2600 * thickness
    fibres = grains(strength, 6000, (700, top), (.0004, 2))
    flutter = (1 + .6 * lowpass(DICE.normal(0, 1, count), 30, 2) / .02).clip(.15, 2.4)
    surface = bandpass(DICE.normal(0, 1, count), 900, top * .8) * strength ** 1.3 * flutter
    return unit(unit(fibres) + 2.5 * unit(surface))


def leather(strength, creak=.5):
    """A strap being pulled: a dull rubbing, and the skin which sticks then slips."""
    rub = bandpass(DICE.normal(0, 1, len(strength)), 260, 2200) * strength
    slips = np.where(DICE.random(len(strength)) < 75 * strength / RATE, DICE.uniform(.2, 1, len(strength)), 0) * strength
    voice = sum(gain * bandpass(slips, centre * .7, centre * 1.35) for centre, gain in ((520, 1), (980, .9), (1900, .6)))
    return unit(unit(rub) + creak * unit(voice))


def air(strength, start, end, width=.5):
    """What moves fast enough to be heard: the note of the wind slides with it."""
    noise = DICE.normal(0, 1, len(strength))
    steps = 14
    bands = np.geomspace(start, end, steps)
    where = np.linspace(0, steps - 1, len(noise))
    swept = sum(bandpass(noise, pitch * (1 - width / 2), pitch * (1 + width / 2)) * np.clip(1 - np.abs(where - k), 0, 1) for k, pitch in enumerate(bands))
    return unit(swept * strength)


def bubble(pitch, seconds=.07, rise=.6):
    """Air leaving water: its note climbs as it nears the surface."""
    time = clock(seconds)
    phase = 2 * np.pi * np.cumsum(pitch * (1 + rise * time / seconds)) / RATE
    return fade_out(np.sin(phase + DICE.uniform(0, 1)) * np.exp(-time / (seconds * .28)) * np.clip(time / .002, 0, 1), seconds * .3)


def thunderous(seconds):
    """Noise which rolls: slow, uneven, dark."""
    count = int(seconds * RATE)
    roll = lowpass(DICE.normal(0, 1, count), 9, 2)
    return unit(bandpass(DICE.normal(0, 1, count), 90, 700) * (np.abs(roll) / np.max(np.abs(roll))) ** .8)
