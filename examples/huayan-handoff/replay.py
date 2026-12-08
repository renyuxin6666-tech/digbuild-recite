"""Rebuild or independently check the altar study in Blender. Run with --python-exit-code 1."""
import json
from pathlib import Path
import sys

import bpy

folder = Path(__file__).resolve().parent
models = json.loads((folder / "evidence/measurements.json").read_bytes())["models"]
args = sys.argv[sys.argv.index("--") + 1:]
if len(args) != 2 or args[0] not in ("source", "edit", "check"):
    raise ValueError("Expected: source|edit|check <study-directory>")
mode, root = args[0], Path(args[1]).resolve()
root.mkdir(exist_ok=True, parents=True)
before, after = root / "source-study.blend", root / "returned-study.blend"

def geometry(rings):
    vertices, faces = [], []
    for ring in rings:
        x0, x1 = ring["x"]
        y0, y1 = ring["y"]
        vertices.extend((x, y, ring["localZ"]) for x, y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)])
    faces.append((3,2,1,0))
    for i in range(len(rings)-1):
        for j in range(4):
            a, b = i*4+j, i*4+(j+1)%4
            faces.append((a,b,b+4,a+4))
    faces.append(tuple(range(len(vertices)-4, len(vertices))))
    return vertices, faces

def check_model(obj, version):
    vertices, faces = geometry(models[version]["rings"])
    pt = lambda xyz: tuple(round(float(v), 5) for v in xyz)
    actual = [pt(v.co) for v in obj.data.vertices]
    expected = [pt(v) for v in vertices]
    def surface(points, polygons):
        return sorted(tuple(sorted(points[i] for i in polygon)) for polygon in polygons)
    assert sorted(actual) == sorted(expected), "Section coordinates differ"
    assert surface(actual, (p.vertices for p in obj.data.polygons)) == surface(expected, faces), "Faces differ"
    assert len(obj.data.edges) == models[version]["topology"]["edges"], "Edge count differs"
    assert pt(obj.location) == (0.0, 0.0, 0.0), "Study origin changed"

if mode == "check":
    for file, version in [(before,"source"),(after,"returned")]:
        bpy.ops.wm.open_mainfile(filepath=str(file), load_ui=False, use_scripts=False)
        check_model(bpy.data.objects["Altar"], version)
    print("Both teaching files reopened. Coordinates, faces and edges match the archived profiles.")
else:
    output = before if mode == "source" else after
    if output.exists():
        raise FileExistsError("Use a fresh study directory; an output already exists")
    if mode == "source":
        bpy.ops.wm.read_factory_settings(use_empty=True)
        obj = bpy.data.objects.new("Altar", bpy.data.meshes.new("Altar"))
        bpy.context.scene.collection.objects.link(obj)
    else:
        bpy.ops.wm.open_mainfile(filepath=str(before), load_ui=False, use_scripts=False)
        obj = bpy.data.objects["Altar"]
        check_model(obj, "source")
        obj.data.clear_geometry()
    version = "source" if mode == "source" else "returned"
    vertices, faces = geometry(models[version]["rings"])
    obj.data.from_pydata(vertices, [], faces)
    obj.data.update()
    check_model(obj, version)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_distance = 40
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
    print("Teaching file:", output)
