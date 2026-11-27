# 観客の体の素材(CC0)を、ページで使う軽い形(頂点・三角・色分け・骨への付き具合)に書き出す。
# 素材: LowPoly Posed Humans / Quaternius / CC0  https://opengameart.org/content/lowpoly-posed-humans
# 使い方(素材の zip を広げたフォルダを SRC に渡す。素材そのものは倉庫に入れない):
#   blender --background --disable-autoexec --python scripts/best-position/assets/export_bodies.py -- <SRC> <出力.json>
# 向きの決まり(出力): x=その人の右が＋, y=上, z=背中側が＋(顔は −z)。単位は素材のまま(身長は meta.height)。
import bpy, sys, json, os

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = args[0], args[1]

UPPER = ("UpperArm.", "LeftArm", "RightArm")
LOWER = ("LowerArm.", "Palm.", "MiddleHand.", "Fingers.", "Thumb", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand")
HANDS = ("Palm.", "MiddleHand.", "Fingers.", "Thumb", "LeftHand", "RightHand")


def conv(v):
    return (-v.x, v.z, v.y)


def load_mesh(path):
    bpy.ops.wm.open_mainfile(filepath=path)
    ob = [o for o in bpy.data.objects if o.type == "MESH"][0]
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def tris_of(ob):
    me = ob.data
    me.calc_loop_triangles()
    return [[int(i) for i in t.vertices] + [t.material_index] for t in me.loop_triangles]


def export_body(path):
    ob = load_mesh(path)
    me = ob.data
    names = {g.index: g.name for g in ob.vertex_groups}
    mw = ob.matrix_world
    pos, wts, raw = [], [], []
    stats = {}
    for v in me.vertices:
        p = conv(mw @ v.co)
        left = p[0] < 0
        w = {"body": 0.0, "upL": 0.0, "loL": 0.0, "upR": 0.0, "loR": 0.0}
        hand = 0.0
        for g in v.groups:
            n = names[g.group]
            if g.weight <= 0:
                continue
            stats[n] = stats.get(n, 0) + 1
            if n.startswith(UPPER):
                w["upL" if left else "upR"] += g.weight
            elif n.startswith(LOWER):
                w["loL" if left else "loR"] += g.weight
                if n.startswith(HANDS):
                    hand += g.weight
            else:
                w["body"] += g.weight
        s = sum(w.values()) or 1.0
        if sum(w.values()) == 0:
            w["body"] = 1.0
        pos.append(p)
        wts.append([round(w[k] / s, 3) for k in ("body", "upL", "loL", "upR", "loR")])
        raw.append((w, hand / s))
    print("GROUPS", os.path.basename(path), sorted(stats.items()))

    def joint(a, b, side):
        # 2つの骨の両方に付いている頂点の重心(関節の位置)
        sx = sy = sz = sw = 0.0
        for p, (w, hand) in zip(pos, raw):
            k = w[a] * w[b]
            if k > 0 and ((p[0] < 0) == (side == "L")):
                sx += p[0] * k; sy += p[1] * k; sz += p[2] * k; sw += k
        return [round(sx / sw, 4), round(sy / sw, 4), round(sz / sw, 4)] if sw else None

    def wrist(side):
        sx = sy = sz = sw = 0.0
        for p, (w, hand) in zip(pos, raw):
            lo = w["lo" + side]
            k = min(hand, max(0.0, lo - hand)) if lo > 0 else 0
            if k > 0:
                sx += p[0] * k; sy += p[1] * k; sz += p[2] * k; sw += k
        if not sw:
            return None
        return [round(sx / sw, 4), round(sy / sw, 4), round(sz / sw, 4)]

    def hand_tip(side):
        ys = [p for p, (w, hand) in zip(pos, raw) if hand > 0.5 and ((p[0] < 0) == (side == "L"))]
        if not ys:
            return None
        n = len(ys)
        return [round(sum(p[i] for p in ys) / n, 4) for i in range(3)]

    height = max(p[1] for p in pos)
    head = [p for p, i in zip(pos, range(len(pos))) if any(names[g.group] == "Head" and g.weight > 0.6 for g in me.vertices[i].groups)]
    mats = [m.name for m in me.materials]
    cols = [[round(c, 3) for c in m.diffuse_color[:3]] for m in me.materials]
    out = {
        "pos": [round(c, 4) for p in pos for c in p],
        "w": wts,
        "tris": tris_of(ob),
        "mats": mats, "matColors": cols,
        "meta": {
            "height": round(height, 4),
            "minY": round(min(p[1] for p in pos), 4),
            "shoulderL": joint("body", "upL", "L"), "elbowL": joint("upL", "loL", "L"), "wristL": wrist("L"), "handL": hand_tip("L"),
            "shoulderR": joint("body", "upR", "R"), "elbowR": joint("upR", "loR", "R"), "wristR": wrist("R"), "handR": hand_tip("R"),
            "headMin": [round(min(p[i] for p in head), 4) for i in range(3)],
            "headMax": [round(max(p[i] for p in head), 4) for i in range(3)],
        },
    }
    # 高さごとの幅と厚み(体の形を計算側の部品に合わせるため)。腕(upper/lower)を除いた胴と脚
    prof = []
    H = height
    for k in range(20):
        y0, y1 = H * k / 20, H * (k + 1) / 20
        sel = [p for p, (w, hand) in zip(pos, raw) if y0 <= p[1] <= y1 and w["body"] > 0.5]
        if sel:
            prof.append([round(y0 / H, 2), round(max(abs(p[0]) for p in sel), 3), round(min(p[2] for p in sel), 3), round(max(p[2] for p in sel), 3)])
    out["meta"]["profile"] = prof
    print("META", os.path.basename(path), json.dumps(out["meta"]))
    return out


def export_hair(path):
    ob = load_mesh(path)
    me = ob.data
    mw = ob.matrix_world
    pos = [conv(mw @ v.co) for v in me.vertices]
    mn = [round(min(p[i] for p in pos), 4) for i in range(3)]
    mx = [round(max(p[i] for p in pos), 4) for i in range(3)]
    print("HAIR", os.path.basename(path), len(pos), mn, mx)
    return {"pos": [round(c, 4) for p in pos for c in p], "tris": [t[:3] for t in tris_of(ob)], "min": mn, "max": mx}


data = {
    "female": export_body(os.path.join(SRC, "Female", "Female Poses", "Female_Standing.blend")),
    "male": export_body(os.path.join(SRC, "Male", "Male Poses", "Male_Standing.blend")),
    "hairF": [export_hair(os.path.join(SRC, "Female", "Female Hairstyles", "Female_Hairstyle_%d.blend" % i)) for i in range(1, 5)],
    "hairM": [export_hair(os.path.join(SRC, "Male", "Male Hairstyles", "Male_Hairstyle_%d.blend" % i)) for i in range(1, 5)],
}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(data, f, separators=(",", ":"))
print("WROTE", OUT, os.path.getsize(OUT))
