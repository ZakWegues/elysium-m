"""Os sons do treino (22/12), sintetizados aqui: python scripts/gerar-sons.py

Saem em modules/notificacoes/android/src/main/res/raw (OGG). Precisa de numpy e do ffmpeg.
"""
import subprocess
import wave
from pathlib import Path

import numpy as np

TAXA = 44100
SAIDA = Path(__file__).resolve().parent.parent / "modules/notificacoes/android/src/main/res/raw"
rng = np.random.default_rng(7)


def t(s):
    return np.arange(int(TAXA * s)) / TAXA


def sino(f, dur, parciais, queda):
    x = t(dur)
    s = sum(a * np.sin(2 * np.pi * f * r * x + i) * np.exp(-x * queda * (0.6 + 0.4 * r)) for i, (r, a) in enumerate(parciais))
    return s * np.minimum(1, x / 0.002)


def soma(dur, *partes):
    s = np.zeros(int(TAXA * dur))
    for em, p in partes:
        i = int(em * TAXA)
        n = min(len(p), len(s) - i)
        s[i:i + n] += p[:n]
    return s


def envelope(x, ataque, solta):
    fim = x[-1]
    return np.minimum(1, x / ataque) * np.clip((fim - x) / solta, 0, 1)


def ringue():
    toque = sino(640, 1.5, [(1, 1), (2.01, .7), (2.44, .55), (3.02, .4), (4.17, .35), (5.43, .25), (6.79, .15)], 2.6)
    estalo = rng.normal(0, 1, len(t(.012))) * np.linspace(1, 0, len(t(.012)))
    golpe = soma(1.5, (0, toque), (0, estalo * .8))
    return soma(2.1, (0, golpe), (.26, golpe), (.52, golpe))


def gongo():
    x = t(2.6)
    s = sum(a * np.sin(2 * np.pi * 118 * r * x * (1 - .004 * np.exp(-x * 3)) + r) * np.exp(-x * q) for r, a, q in
            [(1, 1, 1.1), (1.48, .8, 1.3), (2.09, .75, 1.5), (2.56, .6, 1.8), (3.39, .5, 2.2), (4.08, .4, 2.6), (5.2, .3, 3.2), (6.6, .2, 4)])
    return s * np.minimum(1, x / .02) * np.clip((2.6 - x) / .4, 0, 1)


def apito():
    def sopro(d):
        x = t(d)
        f = 2850 + 90 * np.sin(2 * np.pi * 34 * x)
        s = np.sin(2 * np.pi * np.cumsum(f) / TAXA) * (.7 + .3 * np.sin(2 * np.pi * 34 * x)) + rng.normal(0, .06, len(x))
        return s * envelope(x, .012, .04)
    return soma(1.0, (0, sopro(.22)), (.34, sopro(.6)))


def bipe(f, d):
    x = t(d)
    return (np.sin(2 * np.pi * f * x) + .25 * np.sin(6 * np.pi * f * x)) * envelope(x, .004, .02)


def tecla(f, d=.7):
    return sino(f, d, [(1, 1), (3.93, .28), (9.2, .08)], 6)


def buzina():
    x = t(.75)
    s = sum(np.sign(np.sin(2 * np.pi * f * x)) * .3 + np.sin(2 * np.pi * f * x) for f in (392, 494, 587))
    s = np.convolve(s, np.ones(9) / 9, "same")
    return s * envelope(x, .02, .09)


SONS = {
    "ringue": ringue(),
    "gongo": gongo(),
    "apito": apito(),
    "bipe": soma(.95, (0, bipe(1320, .16)), (.26, bipe(1320, .16)), (.52, bipe(1760, .36))),
    "marimba": soma(1.5, (0, tecla(523)), (.16, tecla(659)), (.32, tecla(784)), (.48, tecla(1047, .95))),
    "buzina": buzina(),
    "contagem": bipe(880, .11),
    "serie": soma(.42, (0, tecla(784, .2) * .8), (.08, tecla(1175, .32))),
    "recorde": soma(1.7, (0, tecla(659)), (.12, tecla(784)), (.24, tecla(1047)), (.42, tecla(1319, 1.2)), (.42, tecla(1568, 1.2) * .7), (.42, tecla(1047, 1.2) * .6)),
}

SAIDA.mkdir(parents=True, exist_ok=True)
for nome, s in SONS.items():
    # Compressão leve: mais alto sem estourar (é para ouvir por cima da música).
    s = np.tanh(1.6 * s / np.abs(s).max())
    pcm = (s / np.abs(s).max() * .93 * 32767).astype("<i2")
    fio = SAIDA / f"{nome}.wav"
    with wave.open(str(fio), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(TAXA); w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(fio), "-c:a", "libvorbis", "-q:a", "4", "-map_metadata", "-1", str(SAIDA / f"elysium_{nome}.ogg")], check=True)
    fio.unlink()
    print(nome, f"{len(s) / TAXA:.2f}s", (SAIDA / f"elysium_{nome}.ogg").stat().st_size, f"rms {np.sqrt((s ** 2).mean()):.2f}")
