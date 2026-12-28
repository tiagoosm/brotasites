"""Puts the recorded site on the notebook of cena.py, in linear light.

Run: compor.py <scene folder> <site frames> <out> [frame ...]
With frame numbers it writes <out>/NNNN.png; without them, the whole take as the video <out>.
The camera sway is not here: Remotion moves the plate and the text together.
"""
import os
os.environ["OPENCV_IO_ENABLE_OPENEXR"] = "1"
import cv2, glob, subprocess, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor

CENA, SITE, OUT = sys.argv[1:4]
LUZ = 2.0        # how much the screen lights the room
REFLEXO = 0.34
TX, TY = 4, 3
cv2.setNumThreads(1)
exr = lambda n: cv2.imread(f"{CENA}/{n}.exr", cv2.IMREAD_UNCHANGED)[..., :3].astype(np.float32)

uv = exr("uv")
H2, W2 = uv.shape[:2]
W, H = W2 // 2, H2 // 2
quarto = cv2.resize(exr("quarto"), (W, H), interpolation=cv2.INTER_CUBIC).clip(0)
luz = np.stack([cv2.resize(exr(f"luz-{k:02d}"), (W, H), interpolation=cv2.INTER_CUBIC).clip(0) for k in range(TX * TY)])
luz = luz.mean(-1).astype(np.float32)  # the light is white here; the site gives it colour
b, g, r = cv2.split(uv)
vis = (b > 0.5).astype(np.float32)
# Direct screen against mirror: in the mirror, v grows downwards in the picture.
n, lab, st, _ = cv2.connectedComponentsWithStats(vis.astype(np.uint8))
main = 1 + int(np.argmax([s[4] for s in st[1:]])) if n > 1 else 0
rows = np.where((lab == main).any(1))[0]
direto = (lab == main).astype(np.float32)
espelho = vis - direto
mx, my = r.astype(np.float32), 1 - g.astype(np.float32)
# The direct screen is a flat picture: its projection gives exact coordinates and a clean edge.
py, px = np.where(cv2.erode(direto, np.ones((9, 9))) > 0)
pick = np.random.default_rng(3).choice(len(px), 4000, replace=False)
alvo = np.stack([mx[py[pick], px[pick]], my[py[pick], px[pick]]], 1)
Hm, _ = cv2.findHomography(np.stack([px[pick], py[pick]], 1).astype(np.float64), alvo.astype(np.float64), 0)
cantos = cv2.perspectiveTransform(np.float64([[[0, 0]], [[1, 0]], [[1, 1]], [[0, 1]]]), np.linalg.inv(Hm))[:, 0]
grande = np.zeros((H2 * 4, W2 * 4), np.uint8)
cv2.fillConvexPoly(grande, np.round(cantos * 4 + 1.5).astype(np.int32), 255)
direto = cv2.resize(grande, (W2, H2), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
del grande
gyy, gxx = np.mgrid[0:H2, 0:W2].astype(np.float32)
den = Hm[2, 0] * gxx + Hm[2, 1] * gyy + Hm[2, 2]
perto_ = cv2.dilate(direto, np.ones((5, 5))) > 0
mx = np.where(perto_, (Hm[0, 0] * gxx + Hm[0, 1] * gyy + Hm[0, 2]) / den, mx).astype(np.float32)
my = np.where(perto_, (Hm[1, 0] * gxx + Hm[1, 1] * gyy + Hm[1, 2]) / den, my).astype(np.float32)
CANTOS = cantos / 2
half = lambda a: cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
A = half(direto)[..., None]
yy = np.arange(H, dtype=np.float32)[:, None, None]
ys = np.where((espelho > 0).any(1))[0]
y0, y1 = ys[0] / 2, ys[-1] / 2
queda = np.clip(1 - (yy - y0) / (y1 - y0), 0, 1) ** 0.8  # the reflection fades away from the notebook
rng = np.random.default_rng(7)
graos = [cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.7) for _ in range(8)]
xx = (np.arange(W, dtype=np.float32)[None, :, None] / W - 0.5)
vinheta = 1 - 0.35 * np.clip((xx**2 * 1.3 + (yy / H - 0.45) ** 2) * 2, 0, 1)
arq = sorted(glob.glob(f"{SITE}/*.jpg"))


def manchas(w, h, s, seed):
    q = cv2.GaussianBlur(np.random.default_rng(seed).normal(0, 1, (h, w)).astype(np.float32), (0, 0), s)
    return q / q.std()


# The glass: finger marks and dust, fixed on the screen, seen as a faint veil over the light.
vidro = np.clip(manchas(1920, 1200, 46, 1) * 0.6 + manchas(1920, 1200, 9, 2) * 0.5 - 0.2, 0, 2.5)
po = np.zeros((1200, 1920), np.float32)
for x, y, q in zip(rng.integers(0, 1920, 260), rng.integers(0, 1200, 260), rng.uniform(0.5, 1.5, 260)):
    cv2.circle(po, (int(x), int(y)), int(round(q)), float(rng.uniform(0.3, 1)), -1, cv2.LINE_AA)
gx, gy = np.meshgrid(np.linspace(0, 1, 1920, dtype=np.float32), np.linspace(0, 1, 1200, dtype=np.float32))
# Seen from the left and from above, the panel loses light towards the far corner.
painel = (1.03 - 0.17 * gx**1.6 - 0.10 * gy**2)[..., None]
cromado = [cv2.GaussianBlur(rng.normal(0, 1, (H, W, 3)).astype(np.float32), (0, 0), 2.2) * 5 for _ in range(6)]


def exposicao():
    """The phone's automatic exposure: it follows what is on the screen, late and only a little."""
    m = []
    for a in arq:
        q = cv2.imread(a, cv2.IMREAD_REDUCED_GRAYSCALE_8).astype(np.float32) / 255
        m.append(float((q**2.2).mean()))
    e = [(0.30 / max(x, 0.05)) ** 0.22 for x in m]
    out, v = {}, e[0]
    for a, x in zip(arq, e):
        v += (x - v) * (0.055 if len(arq) > 200 else 1)
        out[int(os.path.basename(a)[:4])] = v
    return out


EXPO = exposicao()


def quadro(f):
    img = cv2.imread(f"{SITE}/{f:04d}.jpg").astype(np.float32) / 255
    lin = np.where(img <= 0.04045, img / 12.92, ((img + 0.055) / 1.055) ** 2.4).astype(np.float32)
    luz_tela = float(lin.mean())
    lin = lin * painel + 0.0045  # black on a lit panel is never black
    lin = lin * (1 - 0.018 * vidro[..., None] - 0.28 * po[..., None]) + (vidro * 0.0075 + po * 0.03)[..., None] * luz_tela
    lin = lin.astype(np.float32)
    h, w = lin.shape[:2]
    s = cv2.remap(lin, mx * w - 0.5, my * h - 0.5, cv2.INTER_AREA if False else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    tela = half(s * direto[..., None])
    ref = half(s * espelho[..., None])
    a, c = cv2.GaussianBlur(ref, (0, 0), 2.6), cv2.GaussianBlur(ref, (0, 0), 8)
    ref = (a * queda + c * (1 - queda)) * queda * REFLEXO
    cor = cv2.resize(lin, (TX, TY), interpolation=cv2.INTER_AREA).reshape(-1, 3)
    amb = np.tensordot(luz, cor, axes=(0, 0)) * LUZ
    out = quarto + amb * (1 - A) + ref + tela
    # The lens: a tight glow, a wide veil and a hint of colour fringe.
    perto = cv2.resize(cv2.GaussianBlur(cv2.resize(tela, (W // 2, H // 2), interpolation=cv2.INTER_AREA), (0, 0), 4), (W, H))
    longe = cv2.resize(cv2.GaussianBlur(cv2.resize(tela, (W // 16, H // 16), interpolation=cv2.INTER_AREA), (0, 0), 14), (W, H), interpolation=cv2.INTER_CUBIC)
    halo = cv2.resize(cv2.GaussianBlur(cv2.resize(tela, (W // 8, H // 8), interpolation=cv2.INTER_AREA), (0, 0), 9), (W, H))
    out = (out * 0.95 + perto * 0.045 + halo * 0.05 + longe * 0.05) * vinheta * EXPO[f]
    # A soft shoulder outside the screen keeps the site's own colours on it.
    fora = 1 - np.exp(-out)
    joelho = np.where(out > 0.75, 0.75 + 0.25 * (1 - np.exp(-(out - 0.75) / 0.25)), out)
    out = joelho * A + fora * (1 - A)
    srgb = np.where(out <= 0.0031308, out * 12.92, 1.055 * np.clip(out, 1e-6, 1) ** (1 / 2.4) - 0.055)
    # Night footage: more noise in the dark, in colour too, and the phone's own sharpening.
    srgb = srgb.astype(np.float32)
    srgb += (srgb - cv2.GaussianBlur(srgb, (0, 0), 1.3)) * 0.35
    escuro = 1 - 0.72 * srgb.mean(-1, keepdims=True).clip(0, 1)
    srgb += (graos[(f * 5) % 8][..., None] * 0.021 + cromado[(f * 5) % 6] * 0.0045) * escuro
    return (srgb.clip(0, 1) * 255 + 0.5).astype(np.uint8)


if __name__ == "__main__":
    if len(sys.argv) > 4:
        os.makedirs(OUT, exist_ok=True)
        for f in map(int, sys.argv[4:]):
            cv2.imwrite(f"{OUT}/{f:04d}.png", quadro(f))
    else:
        p = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
             "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "12", "-preset", "medium",
             "-g", "15", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", OUT], stdin=subprocess.PIPE)
        with ProcessPoolExecutor(4) as ex:
            for img in ex.map(quadro, range(len(arq)), chunksize=4):
                p.stdin.write(img.tobytes())
        p.stdin.close()
        p.wait()
