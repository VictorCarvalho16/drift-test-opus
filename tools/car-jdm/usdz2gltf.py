"""Converte o USDZ do "JDM style Drift Car" (SpatialNeglect, CC BY 4.0) para glTF.

Uso: python -I usdz2gltf.py <pasta com o USDZ extraido> <pasta de saida>
Precisa de: usd-core, numpy, pillow.

- Mede em metros, com entre-eixos de 2,66 m, chao em y = 0 e carro centrado.
- Junta a carroceria por material; cada roda vira um no com pneu, disco e pinca.
- Apaga marcas das texturas: radio, bateria, lateral dos pneus e placa.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from pxr import Usd, UsdGeom, UsdShade

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
stage = Usd.Stage.Open(glob.glob(src + "/*.usd*")[0])
WHEELBASE = 2.66
xform = UsdGeom.XformCache()


def clean(material, kind, img):
    """Apaga as marcas. O USD guarda as imagens de cabeca para baixo."""
    k = img.width / {"Licence_Plate": 256}.get(material, 512)
    d = ImageDraw.Draw(img)
    flat = {"normal": (128, 128, 255)}.get(kind)

    def rect(box):
        x0, y0, x1, y1 = (int(v * k) for v in box)
        ref = img.getpixel((max(0, x0 - 2), (y0 + y1) // 2))
        d.rectangle((x0, y0, x1, y1), fill=flat or ref)

    if material == "cockpit_buttons":
        rect((12, 222, 42, 290))
    elif material == "Engine2":
        rect((347, 1, 392, 34))
    elif material == "wheel":
        a = np.array(img)
        yy, xx = np.mgrid[0 : img.height, 0 : img.width] / k
        r = np.hypot(xx - 165, yy - 167)
        ring = (r > 126) & (r < 155)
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


def material(prim):
    name = prim.GetName()
    if name in materials:
        return materials[name]
    shader = next(
        s
        for s in map(UsdShade.Shader, Usd.PrimRange(prim))
        if s and s.GetIdAttr().Get() == "UsdPreviewSurface"
    )

    def read(key, kind):
        i = shader.GetInput(key)
        if i and i.HasConnectedSource():
            tex = UsdShade.Shader(i.GetConnectedSource()[0].GetPrim())
            path = os.path.join(src, tex.GetInput("file").Get().path)
            img = Image.open(path)
            img = img.convert("RGBA" if kind == "color" and img.mode == "RGBA" else "RGB")
            return clean(name, kind, img) if img.mode == "RGB" else img
        v = i.Get() if i else None
        return v

    pbr, mat = {}, {"name": name, "doubleSided": True}
    base = read("diffuseColor", "color")
    if isinstance(base, Image.Image):
        pbr["baseColorTexture"] = texture(name + "_color", base)
    else:
        pbr["baseColorFactor"] = [*map(float, base), 1.0]
    metal, rough = read("metallic", "metal"), read("roughness", "rough")
    if isinstance(metal, Image.Image) or isinstance(rough, Image.Image):
        size = max(i.size for i in (metal, rough) if isinstance(i, Image.Image))
        ch = [
            i.convert("L").resize(size)
            if isinstance(i, Image.Image)
            else Image.new("L", size, round(255 * float(i)))
            for i in (rough, metal)
        ]
        pbr["metallicRoughnessTexture"] = texture(
            name + "_orm", Image.merge("RGB", (Image.new("L", size, 255), *ch))
        )
    else:
        pbr["metallicFactor"], pbr["roughnessFactor"] = float(metal), float(rough)
    normal = read("normal", "normal")
    if isinstance(normal, Image.Image):
        mat["normalTexture"] = texture(name + "_normal", normal)
    glow = read("emissiveColor", "emissive")
    if isinstance(glow, Image.Image):
        mat["emissiveTexture"] = texture(name + "_glow", glow)
        mat["emissiveFactor"] = [1.0, 1.0, 1.0]
    mat["pbrMetallicRoughness"] = pbr
    gltf["materials"].append(mat)
    materials[name] = len(gltf["materials"]) - 1
    return materials[name]


parts = []
for prim in stage.Traverse():
    if not prim.IsA(UsdGeom.Mesh):
        continue
    mesh = UsdGeom.Mesh(prim)
    assert set(mesh.GetFaceVertexCountsAttr().Get()) == {3}
    m = np.array(xform.GetLocalToWorldTransform(prim))
    p = np.array(mesh.GetPointsAttr().Get(), float) @ m[:3, :3] + m[3, :3]
    n = np.array(mesh.GetNormalsAttr().Get(), float) @ np.linalg.inv(m[:3, :3]).T
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    st = UsdGeom.PrimvarsAPI(prim).GetPrimvar("st0")
    uv = np.array(st.Get(), float) if st else np.zeros((len(p), 2))
    uv[:, 1] = 1 - uv[:, 1]
    idx = np.array(mesh.GetFaceVertexIndicesAttr().Get(), np.uint32).reshape(-1, 3)
    if np.linalg.det(m[:3, :3]) < 0:
        idx = idx[:, ::-1]
    mat = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0].GetPrim()
    parts.append([mat, p, n, uv, idx])

# Cubos: centro de cada roda, na ordem DE, DD, TE, TD (+X = esquerda, +Z = frente)
hubs = [(q[1].min(0) + q[1].max(0)) / 2 for q in parts if q[0].GetName() == "wheel"]
hubs.sort(key=lambda c: (-round(c[2] / 50), -c[0]))
assert len(hubs) == 4
scale = WHEELBASE / ((hubs[0][2] + hubs[1][2] - hubs[2][2] - hubs[3][2]) / 2)
ground = min(q[1][:, 1].min() for q in parts if q[0].GetName() == "wheel")
shift = np.array([np.mean([h[0] for h in hubs]), ground, np.mean([h[2] for h in hubs])])
hubs = [(h - shift) * scale for h in hubs]
ON_WHEEL = {"wheel": "Tyre", "Brake_Disc": "Disc", "Brake_Caliper": "Caliper"}
groups = {}
for mat, p, n, uv, idx in parts:
    p = (p - shift) * scale
    name = mat.GetName()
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
