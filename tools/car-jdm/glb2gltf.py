"""Prepara o GLB original do "JDM style Drift Car" (SpatialNeglect, CC BY 4.0) para o jogo.

Uso: python -I glb2gltf.py <jdm_style_drift_car.glb do Sketchfab> <pasta de saida>
Precisa de: numpy, pillow.

- Mede em metros, com entre-eixos de 2,66 m, chao em y = 0 e carro centrado.
- Junta a carroceria por material; cada roda vira um no com pneu, disco e pinca.
- Apaga marcas das texturas: radio, bateria, lateral dos pneus e placa.
- Reduz as texturas de ate 4096 px para 1024 ou 512 px.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageStat

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
with open(src, "rb") as f:
    f.read(12)
    size, _ = struct.unpack("<II", f.read(8))
    source = json.loads(f.read(size))
    f.read(8)
    binary = f.read()
WHEELBASE = 2.66
# Pecas vistas de perto ficam com 1024 px; as outras, com 512
LARGE = {
    "wheel", "headlights", "Tail_Lights", "front_spoiler", "Licence_Plate", "gauges",
    "lcd_panel", "cockpit_buttons", "engine_bay", "Engine1", "Engine2",
}


def clean(material, kind, img):
    """Apaga as marcas. As caixas estao em pixels de uma textura de 4096."""
    k = img.width / 4096
    flat = {"normal": (128, 128, 255)}.get(kind)

    def rect(box):
        x0, y0, x1, y1 = (int(v * k) for v in box)
        ref = img.getpixel((max(0, x0 - 2), (y0 + y1) // 2))
        ImageDraw.Draw(img).rectangle((x0, y0, x1, y1), fill=flat or ref)

    if material == "cockpit_buttons":
        rect((135, 1840, 340, 2215))
    elif material == "Engine2":
        rect((2800, 30, 3115, 250))
    elif material == "wheel":
        a = np.array(img)
        yy, xx = np.mgrid[0 : img.height, 0 : img.width] / k
        r = np.hypot(xx - 1320, yy - 1329)
        ring = (r > 1012) & (r < 1215)
        a[ring] = flat or np.median(a[ring], axis=0)
        img = Image.fromarray(a)
    elif material == "Licence_Plate":
        if flat:
            return Image.new("RGB", img.size, flat)
        img = Image.new("RGB", (512, 512), "#e9ebec")
        d = ImageDraw.Draw(img)
        d.rectangle((0, 150, 511, 190), fill="#1f7a74")
        font = ImageFont.load_default(105)
        # A fonte embutida não tem "É": o acento é desenhado
        d.text((256, 275), "KABURE", fill="#1c1d21", font=font, anchor="mm", stroke_width=3)
        x = 256 + d.textlength("KABURE", font=font) / 2 - d.textlength("E", font=font) / 2
        d.line((x - 6, 226, x + 14, 206), fill="#1c1d21", width=11)
        # A peça lê a textura de baixo para cima
        img = ImageOps.flip(img)
    return img


gltf = {
    "asset": {
        "version": "2.0",
        "copyright": "CC BY 4.0, SpatialNeglect. Modificado.",
    },
    "scene": 0,
    "scenes": [{"nodes": []}],
    "nodes": [],
    "meshes": [],
    "materials": [],
    "textures": [],
    "images": [],
    "samplers": [{}],
    "accessors": [],
    "bufferViews": [],
}
blob = bytearray()


def accessor(arr, kind, target):
    while len(blob) % 4:
        blob.append(0)
    gltf["bufferViews"].append(
        {"buffer": 0, "byteOffset": len(blob), "byteLength": arr.nbytes, "target": target}
    )
    blob.extend(arr.tobytes())
    a = {
        "bufferView": len(gltf["bufferViews"]) - 1,
        "componentType": 5125 if arr.dtype == np.uint32 else 5126,
        "count": len(arr),
        "type": kind,
    }
    if kind == "VEC3":
        a["min"], a["max"] = arr.min(0).tolist(), arr.max(0).tolist()
    gltf["accessors"].append(a)
    return len(gltf["accessors"]) - 1


def texture(name, img):
    file = name + ".png"
    img.save(os.path.join(out, file))
    gltf["images"].append({"uri": file, "name": name})
    gltf["textures"].append({"source": len(gltf["images"]) - 1, "sampler": 0})
    return {"index": len(gltf["textures"]) - 1}


materials = {}


def material(index):
    if index in materials:
        return materials[index]
    old = source["materials"][index]
    name = old["name"]
    done = {}

    def read(info, kind):
        image = source["textures"][info["index"]]["source"]
        if (image, kind) not in done:
            view = source["bufferViews"][source["images"][image]["bufferView"]]
            start = view.get("byteOffset", 0)
            img = Image.open(io.BytesIO(binary[start : start + view["byteLength"]])).convert("RGB")
            img = clean(name, kind, img)
            limit = 1024 if name in LARGE else 512
            # Textura de uma cor so nao precisa de resolucao
            if max(ImageStat.Stat(img).stddev) < 1.5:
                limit = 16
            img.thumbnail((limit, limit), Image.LANCZOS)
            done[image, kind] = texture(f"{name}_{kind}", img)
        return done[image, kind]

    pbr = dict(old.get("pbrMetallicRoughness", {}))
    mat = {"name": name, "doubleSided": True, "pbrMetallicRoughness": pbr}
    for key, kind in [("baseColorTexture", "color"), ("metallicRoughnessTexture", "orm")]:
        if key in pbr:
            pbr[key] = read(pbr[key], kind)
    for key, kind in [("normalTexture", "normal"), ("emissiveTexture", "glow")]:
        if key in old:
            mat[key] = read(old[key], kind)
    if "emissiveTexture" in mat:
        mat["emissiveFactor"] = old.get("emissiveFactor", [1.0, 1.0, 1.0])
    gltf["materials"].append(mat)
    materials[index] = len(gltf["materials"]) - 1
    return materials[index]


def read_accessor(index):
    a = source["accessors"][index]
    view = source["bufferViews"][a["bufferView"]]
    dtype = {5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a["componentType"]]
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
    row = width * np.dtype(dtype).itemsize
    stride = view.get("byteStride", row)
    start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
    raw = np.frombuffer(binary, np.uint8, stride * (a["count"] - 1) + row, start)
    rows = np.lib.stride_tricks.as_strided(raw, (a["count"], row), (stride, 1))
    return np.ascontiguousarray(rows).view(dtype).reshape(a["count"], width)


def local_matrix(node):
    """Matriz para vetores em linha (p @ m)."""
    if "matrix" in node:
        return np.array(node["matrix"], float).reshape(4, 4)
    x, y, z, w = node.get("rotation", [0, 0, 0, 1])
    rot = np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
            [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
            [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
        ]
    )
    m = np.eye(4)
    m[:3, :3] = rot * np.array(node.get("scale", [1, 1, 1]), float)[:, None]
    m[3, :3] = node.get("translation", [0, 0, 0])
    return m


parts = []


def walk(index, parent):
    node = source["nodes"][index]
    m = local_matrix(node) @ parent
    for prim in source["meshes"][node["mesh"]]["primitives"] if "mesh" in node else []:
        at = prim["attributes"]
        p = read_accessor(at["POSITION"]).astype(float) @ m[:3, :3] + m[3, :3]
        n = read_accessor(at["NORMAL"]).astype(float) @ np.linalg.inv(m[:3, :3]).T
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        uv = (
            read_accessor(at["TEXCOORD_0"]).astype(float)
            if "TEXCOORD_0" in at
            else np.zeros((len(p), 2))
        )
        idx = read_accessor(prim["indices"]).astype(np.uint32).reshape(-1, 3)
        if np.linalg.det(m[:3, :3]) < 0:
            idx = idx[:, ::-1]
        parts.append([prim["material"], p, n, uv, idx])
    for child in node.get("children", []):
        walk(child, m)


for root in source["scenes"][source.get("scene", 0)]["nodes"]:
    walk(root, np.eye(4))

names = [m["name"] for m in source["materials"]]
# Cubos: centro de cada roda, na ordem DE, DD, TE, TD (+X = esquerda, +Z = frente)
hubs = [(q[1].min(0) + q[1].max(0)) / 2 for q in parts if names[q[0]] == "wheel"]
assert len(hubs) == 4
middle = np.mean(hubs, axis=0)
hubs.sort(key=lambda c: (c[2] < middle[2], c[0] < middle[0]))
scale = WHEELBASE / ((hubs[0][2] + hubs[1][2] - hubs[2][2] - hubs[3][2]) / 2)
ground = min(q[1][:, 1].min() for q in parts if names[q[0]] == "wheel")
shift = np.array([np.mean([h[0] for h in hubs]), ground, np.mean([h[2] for h in hubs])])
hubs = [(h - shift) * scale for h in hubs]
ON_WHEEL = {"wheel": "Tyre", "Brake_Disc": "Disc", "Brake_Caliper": "Caliper"}
groups = {}
for mat, p, n, uv, idx in parts:
    p = (p - shift) * scale
    name = names[mat]
    owner = -1
    if name in ON_WHEEL:
        c = (p.min(0) + p.max(0)) / 2
        owner = int(np.argmin([np.hypot(c[0] - h[0], c[2] - h[2]) for h in hubs]))
        p = p - hubs[owner]
    groups.setdefault((owner, name), [mat, []])[1].append((p, n, uv, idx))


def add_node(name, owner, material_name):
    mat, chunks = groups[(owner, material_name)]
    base, indices = 0, []
    for c in chunks:
        indices.append(c[3] + base)
        base += len(c[0])
    p, n, uv = (np.concatenate([c[i] for c in chunks]).astype(np.float32) for i in range(3))
    idx = np.concatenate(indices).astype(np.uint32).reshape(-1)
    prim = {
        "attributes": {
            "POSITION": accessor(p, "VEC3", 34962),
            "NORMAL": accessor(n, "VEC3", 34962),
            "TEXCOORD_0": accessor(uv, "VEC2", 34962),
        },
        "indices": accessor(idx, "SCALAR", 34963),
        "material": material(mat),
    }
    gltf["meshes"].append({"name": name, "primitives": [prim]})
    gltf["nodes"].append({"name": name, "mesh": len(gltf["meshes"]) - 1})
    print(f"{name:26}{len(idx) // 3:8} tri", np.round(p.min(0), 2), np.round(p.max(0), 2))
    return len(gltf["nodes"]) - 1


roots = gltf["scenes"][0]["nodes"]
for owner, name in list(groups):
    if owner < 0:
        roots.append(add_node("Body_" + name, owner, name))
for i, label in enumerate(["FrontL", "FrontR", "RearL", "RearR"]):
    kids = [add_node(f"{part}{label}", i, m) for m, part in ON_WHEEL.items()]
    gltf["nodes"].append(
        {"name": "Wheel" + label, "translation": hubs[i].tolist(), "children": kids}
    )
    roots.append(len(gltf["nodes"]) - 1)
gltf["buffers"] = [{"uri": "car.bin", "byteLength": len(blob)}]
open(os.path.join(out, "car.bin"), "wb").write(blob)
json.dump(gltf, open(os.path.join(out, "car.gltf"), "w"))
print("cubos (m)", np.round(hubs, 3).tolist())
