"""Reviewed, finite Blender operations. Never execute code from source files."""
import hashlib
import json
import math
import os
import sys

import bpy

SCOPE = ("Development diagnostic: selected mesh geometry, material references, object transforms "
         "and hierarchy only; not complete scene semantics, architectural accuracy, or arbitrary Blender compatibility.")


class Refused(Exception):
    pass


def primitive(value):
    if value is None or isinstance(value, (str, bool, int)):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise Refused("Non-finite scene data is unsupported")
        return 0.0 if value == 0 else value
    if isinstance(value, bpy.types.ID):
        return {"id": value.name_full, "type": value.bl_rna.identifier}
    try:
        return [primitive(item) for item in value]
    except TypeError:
        return str(type(value).__name__)


def hashed(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()).hexdigest()


def simple_properties(value):
    # Only declared, non-pointer primitive RNA fields; no source expression evaluation.
    result = {}
    transient = {"rna_type", "name", "session_uid", "users", "tag", "is_updated", "is_updated_data", "is_runtime_data", "is_evaluated", "is_editmode"}
    for prop in value.bl_rna.properties:
        if prop.identifier in transient or prop.type not in {"BOOLEAN", "INT", "FLOAT", "STRING", "ENUM"}:
            continue
        try:
            result[prop.identifier] = primitive(getattr(value, prop.identifier))
        except (AttributeError, TypeError, ValueError):
            continue
    return result


def material_record(material):
    if not material:
        return None
    data = {"name": material.name_full, "properties": simple_properties(material)}
    if material.node_tree:
        tree = material.node_tree
        data["nodes"] = [{"name": n.name, "type": n.bl_idname, "properties": simple_properties(n),
                          "inputs": [{"name": s.name, "value": primitive(getattr(s, "default_value", None))} for s in n.inputs],
                          "image": getattr(getattr(n, "image", None), "name_full", None),
                          "node_group": getattr(getattr(n, "node_tree", None), "name_full", None)}
                         for n in sorted(tree.nodes, key=lambda n: n.name)]
        data["links"] = sorted((link.from_node.name, link.from_socket.identifier,
                                link.to_node.name, link.to_socket.identifier) for link in tree.links)
    return data


def mesh_fingerprint(mesh):
    digest = hashlib.sha256()
    def add(value):
        digest.update(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode())
        digest.update(b"\n")
    add({"name": mesh.name_full, "properties": simple_properties(mesh)})
    for vertex in mesh.vertices:
        add([primitive(vertex.co), sorted((g.group, g.weight) for g in vertex.groups)])
    for edge in mesh.edges:
        add([list(edge.vertices), edge.use_seam, edge.use_edge_sharp])
    for poly in mesh.polygons:
        add([list(poly.vertices), poly.material_index, poly.use_smooth])
    for layer in mesh.uv_layers:
        add(layer.name)
        for point in layer.data:
            add(primitive(point.uv))
    # Attribute values and shape keys are outside this first operation profile.
    add(sorted((a.name, a.data_type, a.domain) for a in mesh.attributes))
    return digest.hexdigest()


def all_ids():
    # user_map includes animation-owning IDs such as node trees and shape keys.
    result = list(bpy.data.user_map().keys())
    seen = {item.as_pointer() for item in result}
    for item in result:
        # Embedded material/world/scene trees need not be standalone Main IDs.
        for field in ('node_tree', 'shape_keys'):
            nested = getattr(item, field, None)
            if nested and nested.as_pointer() not in seen:
                result.append(nested)
                seen.add(nested.as_pointer())
    return result


def animated(value):
    return bool(getattr(value, "animation_data", None))


def probe():
    objects = []
    ids = all_ids()
    has_drivers = any(getattr(getattr(item, "animation_data", None), "drivers", ()) for item in ids)
    has_animation = any(animated(item) for item in ids)
    for obj in sorted(bpy.data.objects, key=lambda item: item.name):
        linked = bool(obj.library or obj.override_library or (obj.data and (obj.data.library or obj.data.override_library)))
        content = {"name": obj.name, "type": obj.type, "parent": obj.parent.name if obj.parent else None,
                   "children": sorted(child.name for child in obj.children),
                   "data": obj.data.name_full if obj.data else None,
                   "mesh": mesh_fingerprint(obj.data) if obj.type == 'MESH' else simple_properties(obj.data) if obj.data else None,
                   "materials": [material_record(slot.material) for slot in obj.material_slots],
                   "constraints": [simple_properties(c) for c in obj.constraints],
                   "modifiers": [simple_properties(m) for m in obj.modifiers],
                   "vertex_groups": [(g.name, g.index) for g in obj.vertex_groups],
                   "collections": sorted(c.name for c in obj.users_collection),
                   "hide_render": obj.hide_render, "hide_viewport": obj.hide_viewport,
                   "linked": linked}
        transforms = {"location": primitive(obj.location), "rotation_mode": obj.rotation_mode,
                      "rotation_euler": primitive(obj.rotation_euler), "rotation_quaternion": primitive(obj.rotation_quaternion),
                      "rotation_axis_angle": primitive(obj.rotation_axis_angle), "scale": primitive(obj.scale),
                      "delta_location": primitive(obj.delta_location), "delta_rotation_euler": primitive(obj.delta_rotation_euler),
                      "delta_rotation_quaternion": primitive(obj.delta_rotation_quaternion), "delta_scale": primitive(obj.delta_scale),
                      "matrix_world": [primitive(row) for row in obj.matrix_world],
                      "matrix_parent_inverse": [primitive(row) for row in obj.matrix_parent_inverse]}
        content["fixedTransforms"] = {key: value for key, value in transforms.items() if key not in {"location", "matrix_world"}}
        is_animated = animated(obj) or (bool(obj.data) and animated(obj.data))
        editable = (obj.type in {'MESH', 'EMPTY'} and not linked and not is_animated and
                    not obj.constraints and not obj.modifiers and not obj.parent and not obj.children and
                    not (obj.type == 'MESH' and obj.data.shape_keys))
        objects.append({"name": obj.name, "type": obj.type, "editable": bool(editable),
                        "location": primitive(obj.location), "fingerprint": hashed({"content": content, "transforms": transforms}),
                        "contentFingerprint": hashed(content), "parent": content['parent'], "children": content['children'],
                        "linked": linked, "constraintCount": len(obj.constraints), "modifierCount": len(obj.modifiers),
                        "animated": bool(is_animated)})
    dependencies = []
    for kind, entries in [('library', bpy.data.libraries), ('image', bpy.data.images), ('font', bpy.data.fonts),
                          ('sound', bpy.data.sounds), ('movieclip', bpy.data.movieclips), ('volume', bpy.data.volumes),
                          ('cache_file', bpy.data.cache_files)]:
        for entry in entries:
            filepath = getattr(entry, 'filepath', '')
            if not filepath or filepath == '<builtin>':
                continue
            packed = bool(getattr(entry, 'packed_file', None) or getattr(entry, 'packed_files', ()))
            dependencies.append({"path": filepath, "kind": kind, "packed": packed})
    dependencies.sort(key=lambda item: (item['kind'], item['path']))
    return {"blenderVersion": bpy.app.version_string, "objects": objects, "dependencies": dependencies,
            "units": {"system": bpy.context.scene.unit_settings.system, "scaleLength": bpy.context.scene.unit_settings.scale_length},
            "hasDrivers": bool(has_drivers), "hasAnimation": bool(has_animation), "hasLinkedLibraries": bool(bpy.data.libraries),
            "verificationScope": SCOPE}


def main(request):
    if request.get('action') not in {'inspect', 'transform'}:
        raise Refused('Unsupported operation')
    bpy.ops.wm.open_mainfile(filepath=request['inputPath'], load_ui=False, use_scripts=False)
    # No driver evaluation, operators, or expressions from the source are invoked.
    before = probe()
    if request['action'] == 'inspect':
        return before
    operation = request.get('operation', {})
    if set(operation) != {'kind', 'objectName', 'location'} or operation['kind'] != 'set_object_location':
        raise Refused('Unsupported operation')
    location = operation['location']
    if not isinstance(location, list) or len(location) != 3 or any(not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x) or abs(x) > 1e6 for x in location):
        raise Refused('Invalid target location')
    if before['hasDrivers'] or before['hasAnimation'] or before['hasLinkedLibraries']:
        raise Refused('Animation, drivers and linked libraries are outside this operation profile')
    if any(not d['packed'] for d in before['dependencies']):
        raise Refused('External dependencies must be self-contained before transformation')
    if any(o['constraintCount'] or o['modifierCount'] or o['linked'] for o in before['objects']):
        raise Refused('Constraints, modifiers and linked objects are outside this operation profile')
    target = next((obj for obj in before['objects'] if obj['name'] == operation['objectName']), None)
    if not target or not target['editable']:
        raise Refused('Target must be an editable local mesh or empty without hierarchy or animation')
    if os.path.exists(request['outputPath']):
        raise Refused('Output already exists')
    obj = bpy.data.objects[operation['objectName']]
    obj.location = location
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=request['outputPath'], check_existing=False, copy=True, relative_remap=False)
    return {'before': before}


if __name__ == '__main__':
    request_file = sys.argv[sys.argv.index('--') + 1]
    with open(request_file, encoding='utf-8') as stream:
        request = json.load(stream)
    try:
        result = {'ok': True, 'value': main(request)}
        exit_code = 0
    except Exception as error:
        result = {'ok': False, 'code': 'BLENDER_OPERATION_REFUSED' if isinstance(error, Refused) else 'BLENDER_FAILED',
                  'message': str(error)[:500]}
        exit_code = 1
    with open(request['reportPath'], 'x', encoding='utf-8') as stream:
        json.dump(result, stream, ensure_ascii=False, allow_nan=False)
    if exit_code:
        raise SystemExit(exit_code)
