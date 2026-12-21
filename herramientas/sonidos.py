import math, struct, wave, sys, os, random
SR = 22050
def env(t, a=0.005, d=1.2):
    return min(1.0, t / a) * math.exp(-t / d)
def campana(f, dur, vol=0.5, d=0.9):
    n = int(SR * dur); out = []
    for i in range(n):
        t = i / SR
        s = (math.sin(2*math.pi*f*t) + 0.5*math.sin(2*math.pi*2.01*f*t) + 0.25*math.sin(2*math.pi*3.02*f*t)) / 1.75
        out.append(vol * env(t, 0.004, d) * s)
    return out
def tic(f, vol=0.55):
    return campana(f, 0.25, vol, 0.06)
def mezclar(base, sonido, desde):
    i0 = int(desde * SR)
    if len(base) < i0 + len(sonido): base.extend([0.0] * (i0 + len(sonido) - len(base)))
    for i, v in enumerate(sonido): base[i0 + i] += v
def fanfarria():
    b = []
    C5, E5, G5, C6, E6, G6 = 523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0
    # arpegio que sube y un acorde final brillante, con campanitas al azar
    notas = [(0.0, C5), (0.15, E5), (0.30, G5), (0.45, C6), (0.75, G5), (0.9, C6), (1.05, E6), (1.2, G6)]
    for t, f in notas: mezclar(b, campana(f, 1.6, 0.32, 0.7), t)
    for f in (C5, E5, G5, C6): mezclar(b, campana(f, 4.5, 0.22, 1.8), 1.6)
    random.seed(7)
    escala = [C6, 1174.7, E6, 1396.9, G6, 1760.0, 2093.0]
    t = 2.2
    while t < 9.5:
        mezclar(b, campana(random.choice(escala), 1.2, 0.12 * max(0.2, 1 - (t - 2.2) / 8), 0.5), t)
        t += random.uniform(0.12, 0.35)
    for f in (C5, G5, C6, E6): mezclar(b, campana(f, 3.0, 0.2, 1.2), 9.0)
    return b
def cuenta():
    b = []
    for k in range(10):   # 10 segundos de tic, el último más agudo
        mezclar(b, tic(880 if k < 9 else 1320), k)
    mezclar(b, fanfarria(), 10.0)
    return b
def guardar(muestras, ruta):
    pico = max(1e-9, max(abs(x) for x in muestras))
    k = 0.89 / pico
    fade = int(0.4 * SR)
    for i in range(fade): muestras[-1 - i] *= i / fade
    with wave.open(ruta, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x * k)) * 32767)) for x in muestras))
d = sys.argv[1]
guardar(cuenta(), os.path.join(d, 'cuenta.wav'))
guardar(fanfarria(), os.path.join(d, 'fanfarria.wav'))
