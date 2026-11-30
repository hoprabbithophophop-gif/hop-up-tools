# 骨組みつきの人型素材(glb)を、ページで使う軽い形に書き出す。export_bodies.py と同じ形の JSON を作る。
# 素材: Ultimate Modular Men Pack / Ultimate Modular Women Pack (Quaternius, CC0)
#   https://poly.pizza/bundle/Ultimate-Modular-Men-Pack-ZiH8muWqwQ
#   https://poly.pizza/bundle/Ultimate-Modular-Women-Pack-aCBDXDdTNN
# 使い方(素材そのものは倉庫に入れない):
#   blender --background --disable-autoexec --python scripts/best-position/assets/export_glb_bodies.py -- <出力.json> <三角の目安> <名前=性別=glbのパス> ...
# 向きの決まり(出力): x=その人の右が＋, y=上, z=背中側が＋(顔は −z)。立ち姿は素材の骨組みの元の形(両腕を横に伸ばした形)。
import bpy, sys, json, os
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT, TARGET = args[0], int(args[1])
ITEMS = [a.split("=", 2) for a in args[2:]]

UPPER = ("UpperArm.",)
LOWER = ("LowerArm.", "Wrist.", "Index", "Middle", "Ring", "Pinky", "Thumb")


def conv(v):
    # 素材は顔が −y を向く(Blender に読み込んだ時)。出力では顔が −z
    return (-v.x, v.z, v.y)


def category(name, mesh):
    n = name.lower()
    if n.startswith("skin"):
        return "skin"
    if n.startswith("hair"):
        return "hair"
    if n.startswith("eye"):
        return "fixed"
    if "feet" in mesh.lower():
        return "shoes"
    if "legs" in mesh.lower():
        return "bottom"
    return "top"


def export(name, sex, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    if arm.animation_data:
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and len(o.material_slots) > 0]
    # 部分(体・脚・足・頭)ごとに、面へ印を付けてから1つにまとめる(同じ色分けが複数の部分で使われているため)
    parts = []
    for m in meshes:
        k = len(parts)
        parts.append(m.name)
        at = m.data.attributes.new("bp_part", "INT", "FACE")
        for f in m.data.polygons:
            at.data[f.index].value = k
    # 骨組みの元の形で、形を固める(骨組みが形を動かした後の位置を、そのまま頂点にする。骨への付き具合は残る)
    dg = bpy.context.evaluated_depsgraph_get()
    for m in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        mw = m.matrix_world.copy()
        ev = m.evaluated_get(dg)
        new = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        new.transform(mw)
        m.modifiers.clear()
        m.parent = None
        m.matrix_world.identity()
        m.data = new
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    # 同じ場所にある点をまとめる(読み込むと面ごとに点が分かれているため。まとめないと軽くした時に形が崩れる)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.object.mode_set(mode="OBJECT")
    # 軽くする(三角の数を目安まで減らす)
    tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris0 > TARGET:
        d = ob.modifiers.new("dec", "DECIMATE")
        d.ratio = TARGET / tris0
        d.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier="dec")
    # どの面にも使われていない点を消す
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    me = ob.data
    me.calc_loop_triangles()
    names = {g.index: g.name for g in ob.vertex_groups}
    mw = ob.matrix_world
    pos, wts = [], []
    for v in me.vertices:
        p = conv(mw @ v.co)
        w = {"body": 0.0, "upL": 0.0, "loL": 0.0, "upR": 0.0, "loR": 0.0}
        for g in v.groups:
            n = names.get(g.group, "")
            if g.weight <= 0:
                continue
            side = "L" if n.endswith(".L") else "R" if n.endswith(".R") else None
            if side and n.startswith(UPPER):
                w["up" + side] += g.weight
            elif side and n.startswith(LOWER):
                w["lo" + side] += g.weight
            else:
                w["body"] += g.weight
        s = sum(w.values())
        if s == 0:
            w["body"] = 1.0
            s = 1.0
        pos.append(p)
        wts.append([round(w[k] / s, 3) for k in ("body", "upL", "loL", "upR", "loR")])
    # 関節: 2つの部分の両方に付いている頂点の重心(骨組みの置き場所は形と物差しが違うので使わない)
    raw = []
    for v in me.vertices:
        hand = 0.0
        for g in v.groups:
            n = names.get(g.group, "")
            if n.startswith(("Middle", "Index", "Ring", "Pinky")):
                hand += g.weight
        raw.append(hand)
    def cen(fn):
        sx = sy = sz = sw = 0.0
        for p, w, h in zip(pos, wts, raw):
            k = fn(p, w, h)
            if k > 0:
                sx += p[0] * k; sy += p[1] * k; sz += p[2] * k; sw += k
        return [round(sx / sw, 4), round(sy / sw, 4), round(sz / sw, 4)] if sw else None
    joints = {}
    for s2, ui, li in (("L", 1, 2), ("R", 3, 4)):
        neg = s2 == "L"
        side = lambda p: (p[0] < 0) == neg
        joints["shoulder" + s2] = cen(lambda p, w, h: w[0] * w[ui] if side(p) else 0)
        joints["elbow" + s2] = cen(lambda p, w, h: w[ui] * w[li] if side(p) else 0)
        joints["hand" + s2] = cen(lambda p, w, h: h if side(p) and h > 0.5 else 0)
        joints["wrist" + s2] = joints["hand" + s2]
    pa = me.attributes["bp_part"].data
    # 色分けの種類: 肌・髪・目は色分けの名前で、ほかは部分(体=上の服・脚=下の服・足=靴・頭=上の服の小物)で決める
    def cat_of(mi, part):
        n = (me.materials[mi].name if me.materials[mi] else "").lower()
        if n.startswith("skin"): return "skin"
        if n.startswith("hair"): return "hair"
        if n.startswith("eye"): return "fixed"
        pn = parts[part].lower()
        # 頭の部分の、肌でも目でもない色分けは髪(耳飾りなどの小物は素材の色のまま)
        if "head" in pn: return "fixed" if ("earring" in n or "gold" in n) else "hair"
        if "feet" in pn: return "shoes"
        if "legs" in pn: return "bottom"
        return "top"
    keymap, mats = {}, []
    tris = []
    for t in me.loop_triangles:
        key = (t.material_index, cat_of(t.material_index, pa[t.polygon_index].value))
        if key not in keymap:
            mt = me.materials[key[0]]
            c = list(mt.diffuse_color[:3]) if mt else [0.5, 0.5, 0.5]
            if mt and mt.use_nodes:
                for nd in mt.node_tree.nodes:
                    if nd.type == "BSDF_PRINCIPLED":
                        c = list(nd.inputs["Base Color"].default_value[:3])
            keymap[key] = len(mats)
            mats.append({"name": mt.name if mt else "", "cat": key[1], "color": [round(x, 4) for x in c]})
        tris.append([int(i) for i in t.vertices] + [keymap[key]])
    ys = [p[1] for p in pos]
    out = {
        "name": name, "sex": sex,
        "pos": [round(c, 4) for p in pos for c in p], "w": wts, "tris": tris,
        "mats": [m["name"] for m in mats], "matInfo": mats,
        "meta": {"height": round(max(ys), 4), "minY": round(min(ys), 4), **{k: [round(c, 4) for c in v] for k, v in joints.items()}, "tpose": True},
    }
    print("MODEL", name, sex, "verts", len(pos), "tris", tris0, "->", len(tris), "H", round(max(ys) - min(ys), 3), "joints", json.dumps(out["meta"]))
    print("  MATS", [(m["name"], m["cat"]) for m in mats])
    return out


data = [export(n, s, p) for n, s, p in ITEMS]
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(data, f, separators=(",", ":"))
print("WROTE", OUT, os.path.getsize(OUT))
