"""A self-contained, synthetic door and reference object for the ReCite example."""
import sys
import bpy

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_cube_add(location=(0, 0, 1))
bpy.context.object.name = "EntranceDoor"
bpy.context.object.dimensions = (0.9, 0.12, 2)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.mesh.primitive_cube_add(location=(4, 0, 1))
bpy.context.object.name = "StairCore"
bpy.context.scene.unit_settings.system = "METRIC"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index("--") + 1])
