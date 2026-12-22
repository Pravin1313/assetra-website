"""Turns build_hall.py's output into the small files the page loads.   python3 pack_hall.py <work dir> <assets/journey>"""
import gzip, json, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

W, OUT = sys.argv[1], sys.argv[2]
NAMES = ["wall", "floor", "wood", "dark", "brass", "paper", "tea", "screen"]
raw = open(f"{W}/hall_raw.glb", "rb").read()
n = struct.unpack("<I", raw[12:16])[0]
j = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
T = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}; C = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}


def acc(i):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
    o = v.get("byteOffset", 0) + a.get("byteOffset", 0); k = C[a["type"]]
    return np.frombuffer(blob, T[a["componentType"]], a["count"] * k, o).reshape(-1, k)


P, N, U, L, I, groups, base = [], [], [], [], [], [], 0
for k, p in enumerate(j["meshes"][0]["primitives"]):
    at = p["attributes"]; idx = acc(p["indices"]).ravel().astype(np.uint32) + base
    groups.append([NAMES[k], int(sum(len(x) for x in I)), len(idx)])
    P.append(acc(at["POSITION"])); N.append(acc(at["NORMAL"])); U.append(acc(at["TEXCOORD_0"])); L.append(acc(at["TEXCOORD_1"])); I.append(idx); base += len(P[-1])
P, N, U, L, I = map(np.concatenate, (P, N, U, L, I))
q = lambda a, s, t: np.round(a * s).astype(t)
pos = np.zeros((len(P), 4), np.int16); pos[:, :3] = q(P, 1500, np.int16)
nor = np.zeros((len(P), 4), np.int8); nor[:, :3] = q(N, 127, np.int8)
parts = [pos.tobytes(), nor.tobytes(), q(U, 3000, np.int16).tobytes(), q(np.clip(L, 0, 1), 65535, np.uint16).tobytes(), I.tobytes()]
head = json.dumps({"v": len(P), "i": len(I), "groups": groups}).encode(); head += b" " * (-(len(head) + 4) % 4)
data = struct.pack("<I", len(head)) + head + b"".join(parts)
open(f"{OUT}/hall.pack", "wb").write(gzip.compress(data, 9))
print("verts", len(P), "raw", len(data))

if "geo" not in sys.argv:
    sky, sun, direct = np.load(f"{W}/light.npy")
    MAX = 3.0; SUNMAX = 14 * .5 / np.pi * 1.02   # direct never exceeds strength * cos / pi
    soft = lambda a: np.stack([nd.gaussian_filter(nd.median_filter(a[..., c], 3), .7) for c in range(3)], -1)
    lm = np.clip(soft(sky + sun), 0, MAX)
    img = lambda a, m: Image.fromarray((np.sqrt(np.clip(a / m, 0, 1))[::-1] * 255 + .5).astype(np.uint8))
    img(lm, MAX).save(f"{OUT}/hall-light.webp", quality=88, method=6)
    mask = direct[..., 0]; print("sun max", mask.max())
    Image.fromarray((np.clip(mask / mask.max(), 0, 1)[::-1] * 255).astype(np.uint8)).save(f"{OUT}/hall-sun.webp", quality=82, method=6)

    stone = np.asarray(Image.open(f"{W}/jali.png").convert("L")) > 128
    Image.fromarray(np.uint8(~stone) * 255).resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/jali.webp", quality=86, method=6)
    px = 5.2 / stone.shape[1]
    d = (nd.distance_transform_edt(~stone) - nd.distance_transform_edt(stone)) * px   # metres, + in the holes
    s = np.clip(.5 + d / .16, 0, 1)
    Image.fromarray((s * 255).astype(np.uint8)).resize((1024, 1100), Image.BICUBIC).save(f"{OUT}/jali-depth.webp", quality=94, method=6)
    for name, src, size in (("wall", "wall.jpg", 768), ("floor", "floor.jpg", 768), ("wood", "wood.jpg", 768)):
        Image.open(f"{W}/{src}").convert("RGB").resize((size, size), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=78, method=6)
