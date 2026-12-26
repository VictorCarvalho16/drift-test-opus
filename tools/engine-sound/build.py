"""Monta o som do jogo a partir de gravações reais: motor em rotação constante e batidas. Ver README.md.

Uso: python -I build.py <pasta com os originais> <pasta do projeto>
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 44100
LOOP_SECONDS = 1.5
LOW_SECONDS = 2.6  # em giro baixo cabem poucos ciclos por segundo: trecho maior para não soar repetido
MARGIN = 0.08  # sobra em volta de cada trecho, para o corte tolerar o atraso do decodificador
rng = np.random.default_rng(6)


def load(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def track(x, t0, t1, f0, slope=900.0, guide=None):
    """Segue a 3ª ordem (uma vez por explosão) a partir de f0 e devolve a fase em cada amostra."""
    n, hop = 4096, 256
    centers = np.arange(int(t0 * SR), int(t1 * SR), hop)
    win = np.hanning(n)
    pad = 4
    freqs = np.fft.rfftfreq(n * pad, 1 / SR)
    f, out = f0, []
    for c in centers:
        seg = np.zeros(n)
        a, b = max(0, c - n // 2), min(len(x), c + n // 2)
        seg[a - (c - n // 2):b - (c - n // 2)] = x[a:b]
        mag = np.abs(np.fft.rfft(seg * win, n * pad))
        reach = max(5.0, slope * hop / SR)
        cand = np.arange(f - reach, f + reach, 0.5)
        # soma das explosões e seus múltiplos: mais firme que um pico só
        score = sum(w * np.log(np.interp(cand * k, freqs, mag) + 1e-3) for k, w in ((1, 1.0), (2, 0.7), (3, 0.5)))
        if guide:
            # a queda de giro é rápida e fraca: procura só perto da curva lida no espectrograma
            g = np.interp(c / SR, *guide)
            cand = np.arange(g * 0.94, g * 1.06, 0.5)
            score = sum(w * np.log(np.interp(cand * k, freqs, mag) + 1e-3) for k, w in ((1, 1.0), (2, 0.7)))
            f = cand[np.argmax(score - 0.004 * np.abs(cand - g) ** 2)]
        else:
            f = cand[np.argmax(score - 0.002 * np.abs(cand - f) ** 2)]
        out.append(f)
    ridge = np.convolve(np.pad(out, 4, mode="edge"), np.ones(9) / 9, "valid")
    idx = np.arange(centers[0], centers[-1])
    phase = np.cumsum(np.interp(idx, centers, ridge)) / SR
    # correção fina: mede a fase que sobrou na própria 3ª ordem
    base = x[idx] * np.exp(-2j * np.pi * phase)
    k = np.hanning(int(0.05 * SR))
    fine = np.unwrap(np.angle(np.convolve(base, k / k.sum(), "same"))) / (2 * np.pi)
    phase = phase + np.convolve(np.pad(fine, 400, mode="edge"), np.ones(801) / 801, "valid")
    return idx, np.maximum.accumulate(phase)


def cycles(x, idx, phase, lo, hi, size):
    """Trecho entre dois tempos (amostras), reamostrado para `size` amostras por ciclo de 6 explosões."""
    sel = (idx >= lo) & (idx < hi)
    p, i = phase[sel] / 6, idx[sel]
    first, last = int(np.ceil(p[0])), int(np.floor(p[-1]))
    want = first + np.arange((last - first) * size) / size
    at = np.interp(want, p, i.astype(float))
    return np.interp(at, np.arange(len(x)), x).reshape(-1, size)


def clean(c, noise):
    """Separa o que se repete a cada ciclo (motor) do resto (ventilador e chiado), que fica mais baixo."""
    span = min(9, len(c))
    pad = np.pad(c, ((span // 2, span - 1 - span // 2), (0, 0)), mode="reflect" if len(c) > span else "edge")
    motor = np.stack([pad[i:i + span].mean(0) for i in range(len(c))])
    return motor + noise * (c - motor)


def loop(c, count, grain):
    """Emenda ciclos sorteados, em fase, até `count` ciclos. O fim emenda no começo."""
    size = c.shape[1]
    flat = c.reshape(-1)
    grain = max(2, min(grain, len(c) - 1))
    out = np.zeros(count * size)
    at, last = 0, -9
    starts = np.arange(0, len(c) - grain)
    joins = []
    while at < count:
        step = min(grain, count - at)
        options = starts[np.abs(starts - last) > 1] if len(starts) > 3 else starts
        s = int(rng.choice(options)) if len(options) else 0
        joins.append((at, s, step))
        last, at = s, at + step
    for at, s, step in joins:
        take = flat[s * size:(s + step + 1) * size]
        w = np.ones(len(take))
        ramp = 0.5 - 0.5 * np.cos(np.pi * np.arange(size) / size)
        w[:size] = ramp
        w[-size:] = ramp[::-1]
        np.add.at(out, (at * size + np.arange(len(take))) % len(out), take * w)
    return out


def shape(x, rpm, on):
    """Devolve o peso que o microfone perdeu e tira o chiado. Filtro sem atraso, no domínio da frequência."""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    db = np.zeros_like(f)
    db += 7 / (1 + (f / 190) ** 2)
    db += 3.5 * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / 420) / 0.7) ** 2)
    # sem acelerador sobra mais ventilador do que motor nos agudos
    db -= 5 / (1 + (2300 / np.maximum(f, 1)) ** 2) if on else 14 / (1 + (1000 / np.maximum(f, 1)) ** 2)
    gain = 10 ** (db / 20)
    gain /= np.sqrt(1 + (f / (7500 if on else 2600)) ** 6)
    gain *= f**2 / (f**2 + 32**2)
    return np.fft.irfft(np.fft.rfft(x) * gain, n)


def make(name, x, tr, rpm, half, on, noise, grain, span=None):
    idx, phase = tr
    speed = np.gradient(phase) * SR * 20  # rpm = explosões/s * 60 / 3
    speed = np.convolve(np.pad(speed, 1000, mode="edge"), np.ones(2001) / 2001, "valid")
    mid = idx[np.argmin(np.abs(speed - rpm))]
    count = round((LOW_SECONDS if rpm < 2000 else LOOP_SECONDS) * rpm / 120)
    size = round(SR * 120 / rpm)
    if span:  # trecho de rotação quase fixa: aproveita todos os ciclos dele
        c = cycles(x, idx, phase, span[0] * SR, span[1] * SR, size)
    else:
        c = cycles(x, idx, phase, mid - half * SR, mid + half * SR, size)
    c = c / np.sqrt((c**2).mean(1, keepdims=True))
    y = shape(loop(clean(c, noise), count, grain), rpm, on)
    y /= np.sqrt((y**2).mean())
    # saturação de escape alto: devolve os múltiplos das explosões, que dão corpo em alto-falante pequeno
    drive, bias = (1.5, 0.45) if on else (0.9, 0.3)
    y = np.tanh(drive * y + bias)
    y -= y.mean()
    y /= np.sqrt((y**2).mean())
    return {"name": name, "on": on, "rpm": 120 * SR / size, "size": size, "x": y, "cycles": len(c)}


GRID = 2 ** np.arange(np.log2(40), np.log2(9000), 1 / 12)


def tone(x):
    """Timbre em dB: energia por oitava, alisada para não depender de onde caem as notas do motor."""
    p = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    keep = (f > 25) & (f < 14000)
    p, o = p[keep] / p[keep].sum(), np.log2(f[keep])
    return np.array([10 * np.log10((p * np.exp(-0.5 * ((o - np.log2(g)) / 0.4) ** 2)).sum() + 1e-9) for g in GRID])


def match(low, model, dull):
    """Dá aos trechos de giro baixo o timbre dos de giro médio, para a troca de gravação não ser ouvida.

    Abaixo da nota mais grave dos modelos não há o que copiar: ali o timbre fica plano e cai no subgrave.
    """
    goal = np.mean([tone(l["x"]) for l in model], axis=0)
    floor = min(l["rpm"] for l in model) / 20
    flat = goal[np.argmin(np.abs(GRID - floor * 1.2))]
    goal = np.where(GRID < floor * 1.2, flat - 12 * np.maximum(0, np.log2(85 / GRID)), goal)
    for l in low:
        # Quanto mais devagar, mais abafado: o motor real também clareia ao subir de giro
        want = goal - dull * np.log2(model[0]["rpm"] / l["rpm"]) * np.maximum(0, np.log2(GRID / 300))
        for _ in range(8):
            gap = want - tone(l["x"])
            gap = np.clip(gap - np.average(gap, weights=10 ** (want / 10)), -24, 24)
            f = np.fft.rfftfreq(len(l["x"]), 1 / SR)
            db = np.interp(np.log2(np.maximum(f, 1)), np.log2(GRID), gap)
            l["x"] = np.fft.irfft(np.fft.rfft(l["x"]) * 10 ** (db / 20), len(l["x"]))
            l["x"] /= np.sqrt((l["x"] ** 2).mean())
            # Marcha lenta tem picos altos: sem contê-los, o volume do motor inteiro teria de baixar
            l["x"] = np.tanh(l["x"] / 2) * 2
            l["x"] -= l["x"].mean()
            l["x"] /= np.sqrt((l["x"] ** 2).mean())


def align(loops):
    """Gira cada trecho por explosões inteiras até o ciclo bater com o vizinho de rotação maior."""
    mean = lambda l: l["x"].reshape(-1, l["size"]).mean(0)
    grid = np.arange(720) / 720
    prof = lambda l: np.interp(grid, np.arange(l["size"]) / l["size"], mean(l))
    ref = prof(loops[-1])
    for l in loops[-2::-1]:
        best = max(range(720), key=lambda s: float(np.dot(np.roll(prof(l), s), ref)))
        l["x"] = np.roll(l["x"], round(best / 720 * l["size"]))
        ref = prof(l)


def cut(x, t0, t1, fade=0.12):
    y = x[int(t0 * SR):int(t1 * SR)].copy()
    y -= y.mean()
    r, k = int(0.002 * SR), int(fade * SR)
    y[:r] *= np.linspace(0, 1, r)
    y[-k:] *= np.linspace(1, 0, k) ** 2
    return y


def low_cut(y, hz, top=9000):
    f = np.fft.rfftfreq(len(y), 1 / SR)
    return np.fft.irfft(np.fft.rfft(y) * f**2 / (f**2 + hz**2) / np.sqrt(1 + (f / top) ** 4), len(y))


def knock(seconds, f0, f1, decay):
    """Pancada surda: o peso da carroceria, que as gravações não têm."""
    t = np.arange(int(seconds * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.03)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay)
    return np.tanh(2.2 * y) * np.minimum(1, t / 0.0015) * np.minimum(1, (seconds - t) / 0.02)


def hits(src):
    crash, metal, scrap = (load(src / n) for n in ("237375_1502374.mp3", "620077_11069322.mp3", "587443_5487341.mp3"))
    tap = rng.standard_normal(int(0.12 * SR)) * np.exp(-np.arange(int(0.12 * SR)) / (0.012 * SR))
    cone = 0.7 * low_cut(tap, 180, 1100)
    cone[:int(0.12 * SR)] += 0.5 * knock(0.12, 330, 210, 0.03)
    out = {
        "thump": knock(0.45, 190, 62, 0.13),
        "metalA": low_cut(cut(metal, 0.655, 1.2), 90),
        "metalB": low_cut(cut(metal, 0.045, 0.4), 90),
        "crash": low_cut(cut(crash, 0.37, 1.6, 0.5), 60),
        "debris": low_cut(cut(scrap, 2.52, 3.55, 0.5), 200, 6000),
        "cone": cone,
    }
    return {k: v / np.abs(v).max() * 0.92 for k, v in out.items()}


def texture(x, t0, t1, seconds, low, top, join=0.35):
    """Ruído contínuo (pneu, água) com volume igualado. O fim se funde ao começo, sem emenda."""
    y = low_cut(x[int((t0 - 0.3) * SR):int((t1 + 0.3) * SR)], low, top)
    k = np.hanning(int(0.25 * SR))
    y = y / np.sqrt(np.convolve(y**2, k / k.sum(), "same") + 1e-9)
    y = y[int(0.3 * SR):][:int((seconds + join) * SR)]
    n, j = int(seconds * SR), int(join * SR)
    ramp = np.linspace(0, np.pi / 2, j)
    out = y[:n].copy()
    out[:j] = out[:j] * np.sin(ramp) + y[n:n + j] * np.cos(ramp)
    return np.tanh(out / 3.2) / np.tanh(1.25) * 0.9


def main():
    src, root = Path(sys.argv[1]), Path(sys.argv[2])
    supra, is200 = load(src / "496171_1784475.mp3"), load(src / "768641_3957509.mp3")
    pull = track(supra, 11.6, 25.45, 160)
    lift = track(supra, 25.7, 28.95, 418, guide=(
        [25.74, 26.1, 26.57, 27.28, 27.99, 28.46, 29.1], [418, 368, 320, 253, 187, 147, 107]))
    blip = track(supra, 2.15, 4.1, 107)
    idle = track(is200, 4.2, 8.0, 63, 60)
    for n, t in (("pull", pull), ("lift", lift), ("blip", blip), ("idle", idle)):
        r = np.gradient(t[1]) * SR * 20
        print(f"{n}: {np.median(r[:3000]):.0f} -> {np.median(r[-3000:]):.0f} rpm")
    # O carro com turbo não foi gravado abaixo de 2.200 rpm: dali para baixo, a marcha lenta do outro 6 em linha
    steady = (2.2, 3.35)
    low_on = [make("idle", is200, idle, r, 0, True, 0.6, 7, (4.3, 7.9)) for r in (900, 1300)]
    low_on += [make("blip", supra, blip, r, 0, True, 0.5, 7, steady) for r in (1800, 2300)]
    low_on += [make("blip", supra, blip, 2800, 0.3, True, 0.5, 6)]
    on = [make("pull", supra, pull, r, 0.7, True, 0.7, 12) for r in range(3300, 8301, 500)]
    match(low_on, on[:4], 1.5)
    on = low_on + on
    low_off = [make("idle", is200, idle, r, 0, False, 0.6, 7, (4.3, 7.9)) for r in (900, 1300)]
    low_off += [make("blip", supra, blip, 1900, 0, False, 0.3, 7, steady)]
    off = [make("lift", supra, lift, r, 0.22, False, 0.25, 7) for r in range(2700, 8301, 700)]
    match(low_off + off[:1], off[1:5], 0.5)
    off = low_off + off
    align(on)
    align(off + [on[-1]])
    clip = np.zeros(int(0.2 * SR))
    clip[0] = 0.9  # marca de sincronismo
    parts, table, at = [clip], [], len(clip)
    m = int(MARGIN * SR)
    peak = max(np.abs(l["x"]).max() for l in on + off)
    for l in on + off:
        y = l["x"] / peak * 0.92
        parts.append(np.concatenate([y[-m:], y, y[:m]]))
        table.append({"on": l["on"], "rpm": round(l["rpm"], 3), "start": at + m, "length": len(y)})
        at += len(y) + 2 * m
        print(l["name"], "on " if l["on"] else "off", round(l["rpm"]), "ciclos usados", l["cycles"])
    one_shots = {}
    for name, y in hits(src).items():
        parts += [y, np.zeros(m)]
        one_shots[name] = {"start": at, "length": len(y)}
        at += len(y) + m
    surfaces = {}
    for name, y in (
        ("squeal", texture(load(src / "71739_995351.mp3"), 4.4, 10.9, 6.0, 700, 7000)),
        ("water", texture(load(src / "174820_2994289.mp3"), 35.9, 38.2, 1.9, 260, 9000)),
    ):
        parts += [y[-m:], y, y[:m]]
        surfaces[name] = {"start": at + m, "length": len(y)}
        at += len(y) + 2 * m
        print(name, round(len(y) / SR, 2), "s, pico", round(np.abs(y).max(), 2))
    pcm = np.concatenate(parts).astype(np.float32)
    mp3 = root / "public/assets/sound.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-c:a", "libmp3lame", "-b:a", "112k", "-map_metadata", "-1", str(mp3)],
                   input=pcm.tobytes(), check=True)
    (root / "src/audio/bank.json").write_text(json.dumps({"rate": SR, "loops": table, "hits": one_shots, "surfaces": surfaces}, indent=2) + "\n")
    if len(sys.argv) > 3:
        pcm.tofile(sys.argv[3])  # sem compressão, para medir
    print("total", round(at / SR, 1), "s", mp3.stat().st_size, "bytes")


main()
