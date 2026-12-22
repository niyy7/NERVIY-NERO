# SPDX-License-Identifier: MIT
# NEXUS Blender Bridge Add-on — Blender Android 5.3.0-release & Desktop (4.0+)

bl_info = {
    "name": "NEXUS Blender Bridge",
    "author": "NEXUS AXIOM",
    "version": (1, 2, 0),
    "blender": (4, 0, 0),
    "location": "View3D > Sidebar (N) > NEXUS Bridge",
    "description": "Localhost-only authenticated HTTP + TCP bridge between NEXUS Android and Blender bpy main thread.",
    "category": "3D View",
}

import base64
import hmac
import json
import os
import queue
import secrets
import socketserver
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

try:
    import bpy  # type: ignore
except ImportError:  # Allows headless unit testing outside Blender
    bpy = None

try:
    import bmesh  # type: ignore
except ImportError:
    bmesh = None

ALLOWED_ACTIONS = frozenset({
    "inspect_scene",
    "organize_collection",
    "create_mesh",
    "edit_mesh",
    "add_modifier",
    "configure_modifier",
    "apply_modifier",
    "remove_modifier",
    "list_modifiers",
    "set_material",
    "set_transform",
    "setup_studio_lighting",
    "add_armature",
    "pose_bone",
    "add_keyframe",
    "set_timeline",
    "set_camera",
    "set_render_config",
    "render_preview",
    "viewport_capture",
    "create_restore_point",
    "restore_last_point",
    "export_glb",
    "save_blend",
    "delete_object",
    "clear_scene",
    "batch_commands",
})

DESTRUCTIVE_ACTIONS = frozenset({
    "delete_object",
    "clear_scene",
    "remove_modifier",
})

ALLOWED_MODIFIERS = frozenset({
    "BEVEL",
    "SUBSURF",
    "SOLIDIFY",
    "MIRROR",
    "ARRAY",
    "DECIMATE",
    "WIREFRAME",
})

ALLOWED_CORS_PREFIXES = (
    "http://127.0.0.1",
    "http://localhost",
    "https://127.0.0.1",
    "https://localhost",
    "https://nexus-nero.local",
    "https://nexus-axiom.local",
    "https://nexus-nero.com",
    "https://appassets.androidplatform.net",
    "file://",
)


def is_allowed_origin(origin):
    if not origin:
        return True
    low = str(origin).strip().lower()
    if low == "null":
        return True
    return any(low.startswith(prefix) for prefix in ALLOWED_CORS_PREFIXES)


def parse_hex_rgba(hex_color, default=(0.75, 0.8, 0.9, 1.0)):
    raw = str(hex_color or "").strip().lstrip("#")
    if len(raw) != 6:
        return default
    try:
        return (
            int(raw[0:2], 16) / 255.0,
            int(raw[2:4], 16) / 255.0,
            int(raw[4:6], 16) / 255.0,
            1.0,
        )
    except ValueError:
        return default


def safe_name(value, fallback="NexusObject"):
    text = "".join(ch if (ch.isalnum() or ch in "_-.") else "_" for ch in str(value or ""))
    return text[:64] or fallback


def resolve_safe_output_path(raw_path, default_filename, required_ext):
    """Confine file writes to Blender's active blend dir or temp dir unless a valid safe filename is supplied."""
    base_dir = tempfile.gettempdir()
    if bpy is not None and getattr(getattr(bpy, "data", None), "filepath", ""):
        blend_dir = os.path.dirname(os.path.abspath(bpy.data.filepath))
        if blend_dir and os.path.isdir(blend_dir):
            base_dir = blend_dir
    clean_name = safe_name(os.path.basename(str(raw_path or default_filename)), default_filename)
    if not clean_name.lower().endswith(required_ext):
        clean_name = f"{clean_name}{required_ext}"
    resolved = os.path.abspath(os.path.join(base_dir, clean_name))
    base_abs = os.path.abspath(base_dir)
    if not (resolved == base_abs or resolved.startswith(base_abs + os.sep)):
        raise ValueError("Caminho de arquivo fora do diretorio seguro permitido.")
    return resolved


class BridgeCommandProcessor:
    """Executes only typed, allowlisted bpy operations on Blender's main thread."""

    def __init__(self, bpy_mod=None, bmesh_mod=None):
        self.bpy = bpy_mod if bpy_mod is not None else bpy
        self.bmesh = bmesh_mod if bmesh_mod is not None else bmesh
        self.restore_points = []
        self.render_status = {
            "state": "IDLE",
            "engine": "",
            "lastOutputPath": "",
            "lastRenderedAt": None,
            "error": "",
        }

    def _require_bpy(self):
        if self.bpy is None:
            raise RuntimeError("Modulo bpy do Blender indisponivel neste ambiente.")
        return self.bpy

    def get_blender_version_str(self):
        b = self.bpy
        if b is None or not hasattr(b, "app"):
            return "Blender Stub (Test Mode)"
        ver = getattr(b.app, "version_string", None)
        if ver:
            return str(ver)
        tup = getattr(b.app, "version", (5, 3, 0))
        return ".".join(str(x) for x in tup)

    def get_project_info(self):
        b = self.bpy
        if b is None or not hasattr(b, "data"):
            return {"projectName": "Sem Projeto", "projectPath": "", "isDirty": False}
        fp = str(getattr(b.data, "filepath", "") or "")
        name = os.path.basename(fp) if fp else "untitled.blend"
        is_dirty = bool(getattr(b.data, "is_dirty", False))
        return {"projectName": name, "projectPath": fp, "isDirty": is_dirty}

    def _scene_snapshot_meta(self, label="Auto Snapshot"):
        b = self._require_bpy()
        objects = [getattr(o, "name", "") for o in getattr(b.data, "objects", [])]
        return {
            "id": f"rp_{int(time.time() * 1000)}",
            "label": safe_name(label, "RestorePoint"),
            "createdAt": time.time(),
            "objectNames": objects,
            "objectCount": len(objects),
        }

    def _vec3_list(self, vec, default=(0.0, 0.0, 0.0)):
        try:
            return [round(float(vec[0]), 4), round(float(vec[1]), 4), round(float(vec[2]), 4)]
        except Exception:
            return list(default)

    def inspect_scene(self):
        b = self._require_bpy()
        scene = b.context.scene
        render = getattr(scene, "render", None)
        proj = self.get_project_info()

        collections = []
        for col in getattr(b.data, "collections", []):
            col_objs = [getattr(o, "name", "") for o in getattr(col, "objects", [])]
            collections.append({"name": getattr(col, "name", "Collection"), "objectCount": len(col_objs), "objects": col_objs})

        objects = []
        active_obj = getattr(b.context, "active_object", None)
        active_name = getattr(active_obj, "name", "") if active_obj is not None else ""
        for obj in getattr(b.data, "objects", []):
            obj_mats = []
            data = getattr(obj, "data", None)
            if data is not None and hasattr(data, "materials"):
                obj_mats = [getattr(m, "name", "") for m in data.materials if m is not None]
            obj_mods = []
            for mod in getattr(obj, "modifiers", []):
                obj_mods.append({
                    "name": getattr(mod, "name", ""),
                    "type": getattr(mod, "type", ""),
                    "showViewport": bool(getattr(mod, "show_viewport", True)),
                })
            verts = len(getattr(data, "vertices", [])) if data is not None and hasattr(data, "vertices") else 0
            parent_obj = getattr(obj, "parent", None)
            objects.append({
                "name": getattr(obj, "name", "Object"),
                "type": getattr(obj, "type", "EMPTY"),
                "parent": getattr(parent_obj, "name", "") if parent_obj is not None else "",
                "visible": not bool(getattr(obj, "hide_viewport", False)),
                "location": self._vec3_list(getattr(obj, "location", (0, 0, 0))),
                "rotation": self._vec3_list(getattr(obj, "rotation_euler", (0, 0, 0))),
                "scale": self._vec3_list(getattr(obj, "scale", (1, 1, 1)), (1.0, 1.0, 1.0)),
                "vertexCount": verts,
                "materials": obj_mats,
                "modifiers": obj_mods,
            })

        samples = 64
        engine = str(getattr(render, "engine", "BLENDER_EEVEE_NEXT") or "BLENDER_EEVEE_NEXT")
        if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
            samples = int(getattr(scene.eevee, "taa_render_samples", 64))
        elif hasattr(scene, "cycles") and hasattr(scene.cycles, "samples"):
            samples = int(getattr(scene.cycles, "samples", 64))

        return {
            "ok": True,
            "action": "inspect_scene",
            "blenderVersion": self.get_blender_version_str(),
            "project": proj,
            "scene": {
                "name": getattr(scene, "name", "Scene"),
                "activeObject": active_name,
                "objectCount": len(objects),
                "collectionCount": len(collections),
                "frameCurrent": int(getattr(scene, "frame_current", 1)),
                "frameStart": int(getattr(scene, "frame_start", 1)),
                "frameEnd": int(getattr(scene, "frame_end", 250)),
                "fps": int(getattr(render, "fps", 24)) if render else 24,
                "engine": engine,
                "resolutionX": int(getattr(render, "resolution_x", 1920)) if render else 1920,
                "resolutionY": int(getattr(render, "resolution_y", 1080)) if render else 1080,
                "resolutionPercentage": int(getattr(render, "resolution_percentage", 100)) if render else 100,
                "samples": samples,
            },
            "collections": collections,
            "objects": objects,
            "renderStatus": dict(self.render_status),
        }

    def execute(self, cmd):
        if not isinstance(cmd, dict):
            return {"ok": False, "status": 400, "error": "Payload de comando invalido."}

        action = str(cmd.get("action") or "").strip()
        if action not in ALLOWED_ACTIONS:
            return {
                "ok": False,
                "status": 403,
                "error": f"Operacao '{action or 'desconhecida'}' bloqueada pela allowlist do NEXUS Bridge.",
            }

        if action in DESTRUCTIVE_ACTIONS and cmd.get("confirmDestructive") is not True:
            return {
                "ok": False,
                "status": 409,
                "requiresConfirmation": True,
                "error": f"Operacao destrutiva '{action}' exige confirmacao explicita (confirmDestructive=true).",
            }

        b = self._require_bpy()
        target = safe_name(cmd.get("target") or cmd.get("name") or "NexusTarget")
        params = cmd.get("params") if isinstance(cmd.get("params"), dict) else {}

        if action == "batch_commands":
            t0 = time.monotonic()
            raw_list = params.get("commands") if isinstance(params.get("commands"), list) else (
                cmd.get("commands") if isinstance(cmd.get("commands"), list) else []
            )
            commands = [c for c in raw_list[:64] if isinstance(c, dict)]
            if not commands:
                return {"ok": False, "status": 400, "error": "Nenhuma operacao valida informada em batch_commands."}

            batch_confirm_destr = cmd.get("confirmDestructive") is True or params.get("confirmDestructive") is True
            batch_confirm_over = cmd.get("confirmOverwrite") is True or params.get("confirmOverwrite") is True

            # Pre-validate entire batch atomically before executing any step
            for idx, sub in enumerate(commands):
                sub_action = str(sub.get("action") or "").strip()
                if sub_action not in ALLOWED_ACTIONS or sub_action == "batch_commands":
                    return {
                        "ok": False,
                        "status": 403,
                        "failedIndex": idx,
                        "error": f"Operacao '{sub_action or 'desconhecida'}' bloqueada no lote pela allowlist.",
                    }
                if sub_action in DESTRUCTIVE_ACTIONS and not (batch_confirm_destr or sub.get("confirmDestructive") is True):
                    return {
                        "ok": False,
                        "status": 409,
                        "requiresConfirmation": True,
                        "failedIndex": idx,
                        "error": f"Lote contem operacao destrutiva '{sub_action}' sem confirmDestructive=true.",
                    }

            if params.get("autoRestorePoint"):
                self.restore_points.append(self._scene_snapshot_meta(f"Antes de lote ({len(commands)} ops)"))

            results = []
            continue_on_error = bool(params.get("continueOnError", False))
            for idx, sub in enumerate(commands):
                merged_sub = dict(sub)
                if batch_confirm_destr and "confirmDestructive" not in merged_sub:
                    merged_sub["confirmDestructive"] = True
                if batch_confirm_over and "confirmOverwrite" not in merged_sub:
                    merged_sub["confirmOverwrite"] = True
                sub_res = self.execute(merged_sub)
                results.append(sub_res)
                if not sub_res.get("ok") and not continue_on_error:
                    return {
                        "ok": False,
                        "status": int(sub_res.get("status", 400)),
                        "requiresConfirmation": bool(sub_res.get("requiresConfirmation")),
                        "action": "batch_commands",
                        "failedIndex": idx,
                        "executedCount": len(results),
                        "totalCount": len(commands),
                        "results": results,
                        "error": sub_res.get("error", f"Falha na etapa {idx + 1} do lote."),
                    }

            elapsed_ms = max(1, int(round((time.monotonic() - t0) * 1000)))
            out = {
                "ok": True,
                "action": "batch_commands",
                "executedCount": len(results),
                "totalCount": len(commands),
                "elapsedMs": elapsed_ms,
                "results": results,
            }
            if params.get("inspectAfter", True):
                out["sceneSnapshot"] = self.inspect_scene()
            return out

        if action == "inspect_scene":
            return self.inspect_scene()

        if action == "organize_collection":
            col = b.data.collections.get(target) or b.data.collections.new(target)
            children = b.context.scene.collection.children
            if col.name not in children and hasattr(children, "link"):
                children.link(col)
            return {"ok": True, "action": action, "collection": col.name}

        if action == "create_mesh":
            shape = str(params.get("shape") or cmd.get("shape") or "cube").lower()
            loc = tuple(float(x) for x in (params.get("location") or [0.0, 0.0, 0.0])[:3])
            mesh_ops = b.ops.mesh
            if shape == "cylinder":
                mesh_ops.primitive_cylinder_add(location=loc)
            elif shape == "cone":
                mesh_ops.primitive_cone_add(location=loc)
            elif shape == "torus":
                mesh_ops.primitive_torus_add(location=loc)
            elif shape in ("sphere", "uv_sphere"):
                mesh_ops.primitive_uv_sphere_add(location=loc)
            elif shape == "plane" and hasattr(mesh_ops, "primitive_plane_add"):
                mesh_ops.primitive_plane_add(location=loc)
            elif shape == "ico_sphere" and hasattr(mesh_ops, "primitive_ico_sphere_add"):
                mesh_ops.primitive_ico_sphere_add(location=loc)
            elif shape == "monkey" and hasattr(mesh_ops, "primitive_monkey_add"):
                mesh_ops.primitive_monkey_add(location=loc)
            else:
                mesh_ops.primitive_cube_add(location=loc)
            obj = getattr(b.context, "active_object", None)
            if obj is not None:
                obj.name = target
                if "rotation" in params:
                    obj.rotation_euler = tuple(float(v) for v in params["rotation"][:3])
                if "scale" in params:
                    obj.scale = tuple(float(v) for v in params["scale"][:3])
            return {"ok": True, "action": action, "object": target, "shape": shape}

        if action == "edit_mesh":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado para edicao de malha."}
            op_kind = str(params.get("operation") or "subdivide").lower()
            data = getattr(obj, "data", None)
            if op_kind in ("shade_smooth", "shade_flat"):
                smooth = op_kind == "shade_smooth"
                for poly in getattr(data, "polygons", []):
                    poly.use_smooth = smooth
                return {"ok": True, "action": action, "object": obj.name, "operation": op_kind}

            if self.bmesh is not None and data is not None and hasattr(data, "vertices"):
                bm = self.bmesh.new()
                bm.from_mesh(data)
                if op_kind == "subdivide":
                    cuts = max(1, min(6, int(params.get("cuts", 1))))
                    self.bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
                elif op_kind == "extrude_scale":
                    factor = max(0.05, min(5.0, float(params.get("scale", 1.15))))
                    res = self.bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
                    verts = [ele for ele in res.get("geom", []) if isinstance(ele, self.bmesh.types.BMVert)]
                    self.bmesh.ops.scale(bm, vec=(factor, factor, factor), verts=verts)
                elif op_kind == "inset_faces":
                    thickness = max(0.001, min(1.0, float(params.get("thickness", 0.08))))
                    self.bmesh.ops.inset_individual(bm, faces=bm.faces[:], thickness=thickness)
                elif op_kind == "merge_by_distance":
                    dist = max(0.0001, min(1.0, float(params.get("distance", 0.001))))
                    self.bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=dist)
                else:
                    bm.free()
                    return {"ok": False, "status": 400, "error": f"Operacao de malha '{op_kind}' nao suportada."}
                bm.to_mesh(data)
                bm.free()
                if hasattr(data, "update"):
                    data.update()
                return {
                    "ok": True,
                    "action": action,
                    "object": obj.name,
                    "operation": op_kind,
                    "vertexCount": len(getattr(data, "vertices", [])),
                }
            return {"ok": True, "action": action, "object": obj.name, "operation": op_kind}

        if action == "list_modifiers":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado."}
            mods = [{
                "name": getattr(m, "name", ""),
                "type": getattr(m, "type", ""),
                "showViewport": bool(getattr(m, "show_viewport", True)),
            } for m in getattr(obj, "modifiers", [])]
            return {"ok": True, "action": action, "object": obj.name, "modifiers": mods}

        if action == "add_modifier":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado para modificador."}
            mod_type = str(params.get("type") or "BEVEL").upper()
            if mod_type not in ALLOWED_MODIFIERS:
                return {"ok": False, "status": 400, "error": f"Modificador '{mod_type}' nao permitido."}
            mod_name = safe_name(params.get("name") or f"Nexus_{mod_type}")
            mod = obj.modifiers.new(name=mod_name, type=mod_type)
            if mod_type == "BEVEL":
                if hasattr(mod, "segments"):
                    mod.segments = max(1, min(16, int(params.get("segments", 3))))
                if hasattr(mod, "width"):
                    mod.width = float(params.get("width", 0.02))
            elif mod_type == "SUBSURF" and hasattr(mod, "levels"):
                mod.levels = max(1, min(5, int(params.get("levels", 2))))
            elif mod_type == "SOLIDIFY" and hasattr(mod, "thickness"):
                mod.thickness = float(params.get("thickness", 0.05))
            elif mod_type == "ARRAY" and hasattr(mod, "count"):
                mod.count = max(1, min(64, int(params.get("count", 3))))
            elif mod_type == "DECIMATE" and hasattr(mod, "ratio"):
                mod.ratio = max(0.05, min(1.0, float(params.get("ratio", 0.5))))
            return {"ok": True, "action": action, "object": obj.name, "modifier": mod_type, "modifierName": mod.name}

        if action == "configure_modifier":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado."}
            mod_name = str(params.get("modifierName") or "")
            mod = obj.modifiers.get(mod_name) if hasattr(obj.modifiers, "get") else None
            if mod is None:
                for candidate in getattr(obj, "modifiers", []):
                    if getattr(candidate, "name", "") == mod_name:
                        mod = candidate
                        break
            if mod is None:
                return {"ok": False, "status": 404, "error": f"Modificador '{mod_name}' nao encontrado."}
            if "showViewport" in params and hasattr(mod, "show_viewport"):
                mod.show_viewport = bool(params["showViewport"])
            if "segments" in params and hasattr(mod, "segments"):
                mod.segments = max(1, min(16, int(params["segments"])))
            if "levels" in params and hasattr(mod, "levels"):
                mod.levels = max(1, min(5, int(params["levels"])))
            if "width" in params and hasattr(mod, "width"):
                mod.width = float(params["width"])
            if "thickness" in params and hasattr(mod, "thickness"):
                mod.thickness = float(params["thickness"])
            return {"ok": True, "action": action, "object": obj.name, "modifierName": getattr(mod, "name", mod_name)}

        if action == "apply_modifier":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado."}
            mod_name = str(params.get("modifierName") or "")
            if hasattr(b.context, "view_layer") and hasattr(b.context.view_layer, "objects"):
                b.context.view_layer.objects.active = obj
            if hasattr(b.ops, "object") and hasattr(b.ops.object, "modifier_apply"):
                b.ops.object.modifier_apply(modifier=mod_name)
            return {"ok": True, "action": action, "object": obj.name, "applied": mod_name}

        if action == "remove_modifier":
            self.restore_points.append(self._scene_snapshot_meta(f"Antes de remover modificador {target}"))
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado."}
            mod_name = str(params.get("modifierName") or "")
            mod = obj.modifiers.get(mod_name) if hasattr(obj.modifiers, "get") else None
            if mod is None:
                return {"ok": False, "status": 404, "error": f"Modificador '{mod_name}' nao encontrado."}
            obj.modifiers.remove(mod)
            return {"ok": True, "action": action, "object": obj.name, "removed": mod_name}

        if action == "set_material":
            mat_name = safe_name(params.get("materialName") or target, "NexusMaterial")
            mat = b.data.materials.get(mat_name) or b.data.materials.new(mat_name)
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF") if getattr(mat, "node_tree", None) else None
            rgba = parse_hex_rgba(params.get("color") or "#2ac8ff")
            em_rgba = parse_hex_rgba(params.get("emissionColor") or params.get("color") or "#2ac8ff")
            if bsdf is not None:
                if "Base Color" in bsdf.inputs:
                    bsdf.inputs["Base Color"].default_value = rgba
                if "Metallic" in bsdf.inputs:
                    bsdf.inputs["Metallic"].default_value = max(0.0, min(1.0, float(params.get("metalness", 0.85))))
                if "Roughness" in bsdf.inputs:
                    bsdf.inputs["Roughness"].default_value = max(0.0, min(1.0, float(params.get("roughness", 0.25))))
                if "Alpha" in bsdf.inputs and "alpha" in params:
                    bsdf.inputs["Alpha"].default_value = max(0.0, min(1.0, float(params.get("alpha", 1.0))))
                if "Emission Color" in bsdf.inputs:
                    bsdf.inputs["Emission Color"].default_value = em_rgba
                elif "Emission" in bsdf.inputs:
                    bsdf.inputs["Emission"].default_value = em_rgba
                if "Emission Strength" in bsdf.inputs:
                    bsdf.inputs["Emission Strength"].default_value = max(0.0, float(params.get("emission", 0.0)))
            obj = b.data.objects.get(str(params.get("objectName") or "")) or getattr(b.context, "active_object", None)
            if obj is not None and hasattr(obj, "data") and hasattr(obj.data, "materials"):
                if mat.name not in [m.name for m in obj.data.materials if m]:
                    obj.data.materials.append(mat)
            return {"ok": True, "action": action, "material": mat.name, "object": getattr(obj, "name", "")}

        if action == "set_transform":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado."}
            if "location" in params:
                obj.location = tuple(float(v) for v in params["location"][:3])
            if "rotation" in params:
                obj.rotation_euler = tuple(float(v) for v in params["rotation"][:3])
            if "scale" in params:
                obj.scale = tuple(float(v) for v in params["scale"][:3])
            return {
                "ok": True,
                "action": action,
                "object": obj.name,
                "location": self._vec3_list(obj.location),
                "rotation": self._vec3_list(obj.rotation_euler),
                "scale": self._vec3_list(obj.scale, (1.0, 1.0, 1.0)),
            }

        if action == "setup_studio_lighting":
            light_data = b.data.lights.get("NexusKeyLight") or b.data.lights.new(name="NexusKeyLight", type="AREA")
            light_data.energy = float(params.get("energy", 450.0))
            light_obj = b.data.objects.get("NexusKeyLight") or b.data.objects.new(name="NexusKeyLight", object_data=light_data)
            light_obj.location = (4.0, -3.5, 5.0)
            if light_obj.name not in [o.name for o in b.context.scene.collection.objects]:
                b.context.scene.collection.objects.link(light_obj)
            return {"ok": True, "action": action, "light": light_obj.name}

        if action == "add_armature":
            loc = tuple(float(x) for x in (params.get("location") or [0.0, 0.0, 0.0])[:3])
            b.ops.object.armature_add(location=loc)
            arm = getattr(b.context, "active_object", None)
            if arm is not None:
                arm.name = target
            return {"ok": True, "action": action, "armature": target}

        if action == "pose_bone":
            arm = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            bone_name = safe_name(params.get("bone") or "Bone", "Bone")
            rot = tuple(float(v) for v in (params.get("rotation") or [0.0, 0.0, 0.0])[:3])
            if arm is not None and getattr(arm, "pose", None):
                pb = arm.pose.bones.get(bone_name)
                if pb is not None:
                    pb.rotation_euler = rot
                    return {"ok": True, "action": action, "armature": arm.name, "bone": bone_name}
            return {"ok": False, "status": 404, "error": f"Osso '{bone_name}' nao encontrado na armature."}

        if action == "set_timeline":
            scene = b.context.scene
            if "frameStart" in params:
                scene.frame_start = max(0, int(params["frameStart"]))
            if "frameEnd" in params:
                scene.frame_end = max(1, int(params["frameEnd"]))
            if "frameCurrent" in params:
                scene.frame_set(int(params["frameCurrent"]))
            if "fps" in params and hasattr(scene, "render"):
                scene.render.fps = max(1, min(240, int(params["fps"])))
            return {
                "ok": True,
                "action": action,
                "frameCurrent": int(getattr(scene, "frame_current", 1)),
                "frameStart": int(getattr(scene, "frame_start", 1)),
                "frameEnd": int(getattr(scene, "frame_end", 250)),
                "fps": int(getattr(getattr(scene, "render", None), "fps", 24)),
            }

        if action == "add_keyframe":
            obj = b.data.objects.get(target) or getattr(b.context, "active_object", None)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado para keyframe."}
            frame = int(params.get("frame", 1))
            data_path = str(params.get("dataPath") or "location")
            if data_path not in {"location", "rotation_euler", "scale"}:
                return {"ok": False, "status": 400, "error": "dataPath deve ser location, rotation_euler ou scale."}
            b.context.scene.frame_set(frame)
            obj.keyframe_insert(data_path=data_path, frame=frame)
            return {"ok": True, "action": action, "object": obj.name, "frame": frame, "dataPath": data_path}

        if action == "set_camera":
            cam = b.data.objects.get(target) or getattr(b.context.scene, "camera", None)
            if cam is None:
                cam_data = b.data.cameras.new(name=target)
                cam = b.data.objects.new(name=target, object_data=cam_data)
                b.context.scene.collection.objects.link(cam)
                b.context.scene.camera = cam
            cam.location = tuple(float(v) for v in (params.get("location") or [3.2, -4.4, 2.2])[:3])
            return {"ok": True, "action": action, "camera": cam.name}

        if action == "set_render_config":
            scene = b.context.scene
            render = scene.render
            requested_engine = str(params.get("engine") or "").strip().upper()
            if requested_engine:
                engine_aliases = {
                    "EEVEE": "BLENDER_EEVEE_NEXT",
                    "BLENDER_EEVEE": "BLENDER_EEVEE_NEXT",
                    "BLENDER_EEVEE_NEXT": "BLENDER_EEVEE_NEXT",
                    "CYCLES": "CYCLES",
                    "WORKBENCH": "BLENDER_WORKBENCH",
                    "BLENDER_WORKBENCH": "BLENDER_WORKBENCH",
                }
                resolved_engine = engine_aliases.get(requested_engine)
                if not resolved_engine:
                    return {"ok": False, "status": 400, "error": f"Render engine '{requested_engine}' nao permitido."}
                try:
                    render.engine = resolved_engine
                except Exception:
                    if resolved_engine == "BLENDER_EEVEE_NEXT":
                        render.engine = "BLENDER_EEVEE"
            if "resolutionX" in params:
                render.resolution_x = max(64, min(7680, int(params["resolutionX"])))
            if "resolutionY" in params:
                render.resolution_y = max(64, min(4320, int(params["resolutionY"])))
            if "resolutionPercentage" in params:
                render.resolution_percentage = max(10, min(200, int(params["resolutionPercentage"])))
            if "samples" in params:
                s = max(1, min(4096, int(params["samples"])))
                if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
                    scene.eevee.taa_render_samples = s
                if hasattr(scene, "cycles") and hasattr(scene.cycles, "samples"):
                    scene.cycles.samples = s
            return {
                "ok": True,
                "action": action,
                "engine": str(getattr(render, "engine", "")),
                "resolutionX": int(getattr(render, "resolution_x", 1920)),
                "resolutionY": int(getattr(render, "resolution_y", 1080)),
                "resolutionPercentage": int(getattr(render, "resolution_percentage", 100)),
            }

        if action == "create_restore_point":
            meta = self._scene_snapshot_meta(params.get("label") or target)
            try:
                if hasattr(b.ops, "ed") and hasattr(b.ops.ed, "undo_push"):
                    b.ops.ed.undo_push(message=meta["label"])
            except Exception:
                pass
            self.restore_points.append(meta)
            self.restore_points = self.restore_points[-20:]
            return {"ok": True, "action": action, "restorePoint": meta, "count": len(self.restore_points)}

        if action == "restore_last_point":
            if not self.restore_points:
                return {"ok": False, "status": 404, "error": "Nenhum ponto de restauracao registrado."}
            popped = self.restore_points.pop()
            if hasattr(b.ops, "ed") and hasattr(b.ops.ed, "undo"):
                b.ops.ed.undo()
            return {"ok": True, "action": action, "restored": popped, "remaining": len(self.restore_points)}

        if action in ("render_preview", "viewport_capture"):
            tmp_path = os.path.join(tempfile.gettempdir(), f"nexus_blender_vp_{int(time.time() * 1000)}.png")
            b.context.scene.render.filepath = tmp_path
            self.render_status = {
                "state": "RENDERING",
                "engine": str(getattr(b.context.scene.render, "engine", "")),
                "lastOutputPath": tmp_path,
                "lastRenderedAt": time.time(),
                "error": "",
            }
            try:
                if action == "viewport_capture" and hasattr(b.ops.render, "opengl"):
                    b.ops.render.opengl(write_still=True)
                else:
                    b.ops.render.render(write_still=True)
                image_b64 = ""
                if os.path.exists(tmp_path):
                    with open(tmp_path, "rb") as fh:
                        image_b64 = base64.b64encode(fh.read()).decode("ascii")
                    try:
                        os.remove(tmp_path)
                    except OSError:
                        pass
                self.render_status["state"] = "COMPLETE"
                self.render_status["lastRenderedAt"] = time.time()
                return {
                    "ok": True,
                    "action": action,
                    "mimeType": "image/png",
                    "imageBase64": image_b64,
                    "hasImage": bool(image_b64),
                    "renderStatus": dict(self.render_status),
                }
            except Exception as exc:
                self.render_status["state"] = "ERROR"
                self.render_status["error"] = str(exc)
                return {"ok": False, "status": 500, "error": f"Falha ao renderizar: {exc}", "renderStatus": dict(self.render_status)}

        if action == "export_glb":
            out_path = resolve_safe_output_path(params.get("filename") or target, "nexus_scene.glb", ".glb")
            if os.path.exists(out_path) and cmd.get("confirmOverwrite") is not True and cmd.get("confirmDestructive") is not True:
                return {
                    "ok": False,
                    "status": 409,
                    "requiresConfirmation": True,
                    "filepath": out_path,
                    "error": f"Arquivo '{os.path.basename(out_path)}' ja existe. Confirme a sobrescrita antes de exportar.",
                }
            b.ops.export_scene.gltf(filepath=out_path, export_format="GLB")
            glb_b64 = ""
            if params.get("returnBase64") and os.path.exists(out_path) and os.path.getsize(out_path) <= 12 * 1024 * 1024:
                with open(out_path, "rb") as fh:
                    glb_b64 = base64.b64encode(fh.read()).decode("ascii")
            return {
                "ok": True,
                "action": action,
                "filepath": out_path,
                "filename": os.path.basename(out_path),
                "glbBase64": glb_b64,
            }

        if action == "save_blend":
            out_path = resolve_safe_output_path(params.get("filename") or target, "nexus_project.blend", ".blend")
            if os.path.exists(out_path) and cmd.get("confirmOverwrite") is not True and cmd.get("confirmDestructive") is not True:
                return {
                    "ok": False,
                    "status": 409,
                    "requiresConfirmation": True,
                    "filepath": out_path,
                    "error": f"Projeto '{os.path.basename(out_path)}' ja existe. Confirme a sobrescrita antes de salvar.",
                }
            b.ops.wm.save_as_mainfile(filepath=out_path)
            return {
                "ok": True,
                "action": action,
                "filepath": out_path,
                "filename": os.path.basename(out_path),
                "project": self.get_project_info(),
            }

        if action == "delete_object":
            self.restore_points.append(self._scene_snapshot_meta(f"Antes de deletar {target}"))
            obj = b.data.objects.get(target)
            if obj is None:
                return {"ok": False, "status": 404, "error": f"Objeto '{target}' nao encontrado."}
            b.data.objects.remove(obj, do_unlink=True)
            return {"ok": True, "action": action, "deleted": target}

        if action == "clear_scene":
            self.restore_points.append(self._scene_snapshot_meta("Antes de limpar cena"))
            removed = 0
            for obj in list(b.data.objects):
                if getattr(obj, "type", "") not in ("CAMERA", "LIGHT"):
                    b.data.objects.remove(obj, do_unlink=True)
                    removed += 1
            return {"ok": True, "action": action, "removedCount": removed}

        return {"ok": False, "status": 400, "error": "Acao nao implementada."}


class _LoopbackTcpServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


class BridgeRuntime:
    """Coordinates loopback HTTP + TCP JSON-lines requests with Blender's main thread via queue + bpy.app.timers."""

    def __init__(self, processor=None, token="", host="127.0.0.1", port=8765, tcp_port=None, direct_exec=False):
        self.processor = processor or BridgeCommandProcessor()
        self.token = str(token or "").strip() or secrets.token_urlsafe(18)
        self.host = "127.0.0.1" if host not in ("127.0.0.1", "localhost") else host
        self.port = int(port if port is not None else 8765)
        self.tcp_port = int(tcp_port) if tcp_port is not None else (0 if self.port == 0 else self.port + 1)
        self.direct_exec = bool(direct_exec)
        self.queue = queue.Queue()
        self.httpd = None
        self.tcpd = None
        self.thread = None
        self.tcp_thread = None
        self.running = False

    def verify_token(self, candidate):
        if not self.token:
            return False
        return hmac.compare_digest(str(candidate or "").strip().encode("utf-8"), self.token.encode("utf-8"))

    def submit_command(self, cmd, timeout_sec=12.0):
        if self.direct_exec:
            try:
                return self.processor.execute(cmd)
            except Exception as exc:
                return {"ok": False, "status": 500, "error": str(exc)}
        done = threading.Event()
        box = {}
        self.queue.put((cmd, done, box))
        if not done.wait(timeout_sec):
            return {"ok": False, "status": 504, "error": "Timeout aguardando main thread do Blender."}
        return box.get("result") or {"ok": False, "status": 500, "error": "Resposta vazia da main thread."}

    def drain_once(self):
        processed = 0
        while not self.queue.empty():
            try:
                cmd, done, box = self.queue.get_nowait()
            except queue.Empty:
                break
            try:
                box["result"] = self.processor.execute(cmd)
            except Exception as exc:
                box["result"] = {"ok": False, "status": 500, "error": str(exc)}
            finally:
                done.set()
                processed += 1
        return processed

    def build_health_payload(self, authorized):
        proj = self.processor.get_project_info()
        return {
            "ok": True,
            "bridge": "nexus_blender_bridge",
            "version": "1.2.0",
            "supportsBatch": True,
            "blenderVersion": self.processor.get_blender_version_str(),
            "project": proj,
            "host": self.host,
            "port": self.port,
            "tcpPort": self.tcp_port,
            "transports": ["http", "tcp-jsonl"],
            "requiresToken": True,
            "authorized": authorized,
            "renderStatus": dict(self.processor.render_status),
            "allowedActions": sorted(ALLOWED_ACTIONS),
            "restorePointsCount": len(self.processor.restore_points),
        }

    def start(self):
        if self.running:
            return
        runtime = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                return

            def _send_cors(self, origin):
                if is_allowed_origin(origin):
                    self.send_header("Access-Control-Allow-Origin", origin or "*")
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Nexus-Bridge-Token")

            def _send_json(self, status, payload):
                origin = self.headers.get("Origin", "")
                if origin and not is_allowed_origin(origin):
                    status = 403
                    payload = {"ok": False, "error": "Origem CORS bloqueada pelo NEXUS Blender Bridge."}
                body = json.dumps(payload).encode("utf-8")
                self.close_connection = True
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self._send_cors(origin)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                self.wfile.flush()

            def do_OPTIONS(self):
                origin = self.headers.get("Origin", "")
                if origin and not is_allowed_origin(origin):
                    self.send_response(403)
                    self.end_headers()
                    return
                self.send_response(204)
                self._send_cors(origin)
                self.end_headers()

            def do_GET(self):
                parsed = urlparse(self.path)
                req_token = self.headers.get("X-Nexus-Bridge-Token", "")
                authorized = runtime.verify_token(req_token)

                if parsed.path == "/health":
                    self._send_json(200, runtime.build_health_payload(authorized))
                    return

                if not authorized:
                    self._send_json(401, {"ok": False, "error": "Pairing token invalido ou ausente (header X-Nexus-Bridge-Token)."})
                    return

                if parsed.path == "/inspect":
                    res = runtime.submit_command({"action": "inspect_scene"})
                    status = int(res.get("status", 200 if res.get("ok") else 400))
                    self._send_json(status, res)
                    return

                if parsed.path == "/viewport-capture":
                    res = runtime.submit_command({"action": "viewport_capture"})
                    status = int(res.get("status", 200 if res.get("ok") else 400))
                    self._send_json(status, res)
                    return

                if parsed.path == "/restore-points":
                    self._send_json(200, {"ok": True, "restorePoints": runtime.processor.restore_points})
                    return

                self._send_json(404, {"ok": False, "error": "Endpoint nao encontrado."})

            def do_POST(self):
                parsed = urlparse(self.path)
                length = max(0, min(262144, int(self.headers.get("Content-Length", "0") or 0)))
                raw = self.rfile.read(length) if length > 0 else b"{}"

                req_token = self.headers.get("X-Nexus-Bridge-Token", "")
                if not runtime.verify_token(req_token):
                    self._send_json(401, {"ok": False, "error": "Pairing token invalido ou ausente (header X-Nexus-Bridge-Token)."})
                    return

                try:
                    data = json.loads(raw.decode("utf-8"))
                except Exception:
                    self._send_json(400, {"ok": False, "error": "JSON invalido."})
                    return

                if parsed.path == "/command":
                    res = runtime.submit_command(data)
                    status = int(res.get("status", 200 if res.get("ok") else 400))
                    self._send_json(status, res)
                    return

                if parsed.path == "/batch":
                    batch_cmd = {
                        "action": "batch_commands",
                        "confirmDestructive": bool(data.get("confirmDestructive")),
                        "confirmOverwrite": bool(data.get("confirmOverwrite")),
                        "params": data if "commands" in data else (data.get("params") if isinstance(data.get("params"), dict) else {}),
                    }
                    res = runtime.submit_command(batch_cmd)
                    status = int(res.get("status", 200 if res.get("ok") else 400))
                    self._send_json(status, res)
                    return

                if parsed.path == "/viewport-capture":
                    res = runtime.submit_command({"action": "viewport_capture"})
                    status = int(res.get("status", 200 if res.get("ok") else 400))
                    self._send_json(status, res)
                    return

                self._send_json(404, {"ok": False, "error": "Endpoint nao encontrado."})

        class TcpHandler(socketserver.StreamRequestHandler):
            def handle(self):
                while runtime.running:
                    line = self.rfile.readline(262144)
                    if not line:
                        break
                    req_id = None
                    try:
                        msg = json.loads(line.decode("utf-8").strip())
                    except Exception:
                        resp = {"ok": False, "status": 400, "error": "JSON-line invalido."}
                        self.wfile.write((json.dumps(resp) + "\n").encode("utf-8"))
                        self.wfile.flush()
                        continue

                    req_id = msg.get("id")
                    msg_type = str(msg.get("type") or "command").lower()
                    authorized = runtime.verify_token(msg.get("token", ""))
                    if msg_type == "health":
                        resp = runtime.build_health_payload(authorized)
                    elif not authorized:
                        resp = {"ok": False, "status": 401, "error": "Pairing token TCP invalido ou ausente."}
                    elif msg_type == "ping":
                        resp = {"ok": True, "pong": True, "blenderVersion": runtime.processor.get_blender_version_str()}
                    elif msg_type == "inspect":
                        resp = runtime.submit_command({"action": "inspect_scene"})
                    elif msg_type == "batch":
                        payload = msg.get("payload") if isinstance(msg.get("payload"), dict) else msg
                        resp = runtime.submit_command({
                            "action": "batch_commands",
                            "confirmDestructive": bool(payload.get("confirmDestructive")),
                            "confirmOverwrite": bool(payload.get("confirmOverwrite")),
                            "params": payload if "commands" in payload else (payload.get("params") if isinstance(payload.get("params"), dict) else {}),
                        })
                    else:
                        payload = msg.get("payload") if isinstance(msg.get("payload"), dict) else msg
                        resp = runtime.submit_command(payload)

                    if req_id is not None:
                        resp = {**resp, "id": req_id}
                    self.wfile.write((json.dumps(resp) + "\n").encode("utf-8"))
                    self.wfile.flush()

        self.httpd = ThreadingHTTPServer((self.host, self.port), Handler)
        self.port = int(self.httpd.server_address[1])

        try:
            self.tcpd = _LoopbackTcpServer((self.host, self.tcp_port), TcpHandler)
            self.tcp_port = int(self.tcpd.server_address[1])
        except OSError:
            # Fallback if default tcp_port is busy: bind ephemeral loopback port
            self.tcpd = _LoopbackTcpServer((self.host, 0), TcpHandler)
            self.tcp_port = int(self.tcpd.server_address[1])

        self.running = True
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.tcp_thread = threading.Thread(target=self.tcpd.serve_forever, daemon=True)
        self.tcp_thread.start()

        if bpy is not None and hasattr(bpy, "app") and hasattr(bpy.app, "timers"):
            def _timer_tick():
                if not runtime.running:
                    return None
                runtime.drain_once()
                return 0.05

            bpy.app.timers.register(_timer_tick, persistent=True)

    def stop(self):
        self.running = False
        if self.httpd is not None:
            try:
                self.httpd.shutdown()
                self.httpd.server_close()
            except Exception:
                pass
            self.httpd = None
        if self.tcpd is not None:
            try:
                self.tcpd.shutdown()
                self.tcpd.server_close()
            except Exception:
                pass
            self.tcpd = None


_ACTIVE_RUNTIME = None


def get_runtime(port=8765, token=""):
    global _ACTIVE_RUNTIME
    if _ACTIVE_RUNTIME is None:
        _ACTIVE_RUNTIME = BridgeRuntime(port=port, token=token)
    return _ACTIVE_RUNTIME


if bpy is not None:
    from bpy.types import AddonPreferences, Operator, Panel  # type: ignore
    from bpy.props import IntProperty, StringProperty  # type: ignore

    class NexusBridgePreferences(AddonPreferences):
        bl_idname = __name__
        port: IntProperty(name="Porta Localhost", default=8765, min=1024, max=65534)
        pairing_token: StringProperty(name="Token de Pareamento", default="")

        def draw(self, context):
            layout = self.layout
            if not self.pairing_token:
                self.pairing_token = secrets.token_urlsafe(18)
            layout.label(text="Escuta somente em 127.0.0.1 (HTTP + TCP Fallback)")
            layout.prop(self, "port")
            layout.prop(self, "pairing_token")
            layout.operator("nexus.regenerate_bridge_token", icon="FILE_REFRESH")

    class NEXUS_OT_regenerate_token(Operator):
        bl_idname = "nexus.regenerate_bridge_token"
        bl_label = "Gerar Novo Token"

        def execute(self, context):
            prefs = context.preferences.addons[__name__].preferences
            prefs.pairing_token = secrets.token_urlsafe(18)
            if _ACTIVE_RUNTIME is not None:
                _ACTIVE_RUNTIME.token = prefs.pairing_token
            return {"FINISHED"}

    class NEXUS_OT_toggle_bridge(Operator):
        bl_idname = "nexus.toggle_bridge"
        bl_label = "Iniciar / Parar NEXUS Bridge"

        def execute(self, context):
            prefs = context.preferences.addons[__name__].preferences
            if not prefs.pairing_token:
                prefs.pairing_token = secrets.token_urlsafe(18)
            rt = get_runtime(port=prefs.port, token=prefs.pairing_token)
            if rt.running:
                rt.stop()
                self.report({"INFO"}, "NEXUS Blender Bridge parado.")
            else:
                rt.port = prefs.port
                rt.tcp_port = prefs.port + 1
                rt.token = prefs.pairing_token
                rt.start()
                self.report({"INFO"}, f"NEXUS Bridge ativo em 127.0.0.1:{rt.port} (HTTP) / :{rt.tcp_port} (TCP)")
            return {"FINISHED"}

    class NEXUS_PT_bridge_panel(Panel):
        bl_label = "NEXUS Bridge"
        bl_idname = "NEXUS_PT_bridge_panel"
        bl_space_type = "VIEW_3D"
        bl_region_type = "UI"
        bl_category = "NEXUS Bridge"

        def draw(self, context):
            layout = self.layout
            prefs = context.preferences.addons[__name__].preferences
            if not prefs.pairing_token:
                prefs.pairing_token = secrets.token_urlsafe(18)
            rt = _ACTIVE_RUNTIME
            running = bool(rt and rt.running)
            layout.label(text=f"Status: {'ONLINE' if running else 'OFFLINE'}")
            layout.label(text=f"HTTP: 127.0.0.1:{prefs.port}")
            layout.label(text=f"TCP: 127.0.0.1:{prefs.port + 1}")
            layout.prop(prefs, "pairing_token", text="Token")
            layout.operator("nexus.toggle_bridge", text="Parar Bridge" if running else "Iniciar Bridge")
            layout.operator("nexus.regenerate_bridge_token", text="Novo Token")

    CLASSES = (
        NexusBridgePreferences,
        NEXUS_OT_regenerate_token,
        NEXUS_OT_toggle_bridge,
        NEXUS_PT_bridge_panel,
    )

    def register():
        for cls in CLASSES:
            bpy.utils.register_class(cls)

    def unregister():
        if _ACTIVE_RUNTIME is not None:
            _ACTIVE_RUNTIME.stop()
        for cls in reversed(CLASSES):
            bpy.utils.unregister_class(cls)
