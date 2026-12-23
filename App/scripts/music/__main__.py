"""Writes the music of the app: `python3 scripts/music [piece...]` (numpy, scipy and ffmpeg needed).

Each piece is a score, played with the instruments recorded for GarageBand: a Mac with GarageBand is needed. Its licence
lets anyone publish their own music made with them, never the recordings themselves, so only the finished pieces are kept
in the repository. They all start from the same gesture, a rising fourth, and each goes its own way from there.

A piece is written as blocks, each with its own ending, which `src/audio/PieceLoop.ts` draws like cards: `blocks.json` says
where they are in the file. Any block may follow any other, so the end of one must not clash with the start of the others.
"""
import json
import subprocess
import sys
import tempfile
from importlib import import_module
from pathlib import Path

import numpy as np
from scipy.io import wavfile

from orchestra import LIBRARY, RATE
from performance import record

OUTPUT = Path(__file__).resolve().parents[2] / "assets" / "audio" / "music"
BLOCKS = OUTPUT / "blocks.json"
PIECES = ("road", "city", "forest", "water", "mountain", "castle", "island", "fight")

# Heard in the player of the Tools repository only, until one of them replaces the piece of the app.
TRIALS = ("fight_fast",)
CEILING = .84


def loudness(take):
    """In LUFS, as the ear hears it: a piece must not seem louder than another."""
    report = subprocess.run(["ffmpeg", "-hide_banner", "-i", take, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    return float(report.rsplit("I:", 1)[1].split("LUFS")[0])


def publish(name):
    piece = import_module(name).PIECE
    audio, blocks = record(piece)
    with tempfile.TemporaryDirectory() as folder:
        take = Path(folder) / "take.wav"
        wavfile.write(take, RATE, (audio / np.max(np.abs(audio))).astype(np.float32))
        audio *= 10 ** ((piece["loudness"] - loudness(take)) / 20) / np.max(np.abs(audio))
        # Only what stands above the ceiling is rounded.
        above = np.abs(audio) > CEILING * .6
        audio[above] = np.sign(audio[above]) * CEILING * (.6 + .4 * np.tanh((np.abs(audio[above]) / CEILING - .6) / .4))
        wavfile.write(take, RATE, (audio * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", take, "-map_metadata", "-1", "-fflags", "+bitexact",
                        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", OUTPUT / f"{name}.m4a"], check=True)
    print(f"{name}: {len(audio) / RATE:.0f} s, rounded {100 * np.mean(above):.2f} %, blocks of {[round(block['end'] - block['start']) for block in blocks]} s")
    return blocks


if __name__ == "__main__":
    if not LIBRARY.exists():
        sys.exit("The instruments of GarageBand are not installed on this machine.")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    known = json.loads(BLOCKS.read_text()) if BLOCKS.exists() else {}
    known |= {piece: publish(piece) for piece in sys.argv[1:] or PIECES + TRIALS}
    BLOCKS.write_text(json.dumps({piece: known[piece] for piece in PIECES + TRIALS if piece in known}, indent="\t") + "\n")
