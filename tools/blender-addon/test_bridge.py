import base64
import json
import os
import socket
import sys
import tempfile
import unittest
from types import SimpleNamespace
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, os.path.dirname(__file__))
import nexus_blender_bridge as bridge  # noqa: E402


class FakeChildrenCollection(dict):
    def link(self, col):
        self[col.name] = col


class FakeCollection:
    def __init__(self, name):
        self.name = name
        self.objects = []
        self.children = FakeChildrenCollection()


class FakePolygon:
    def __init__(self):
        self.use_smooth = False


class FakeMeshObj:
    def __init__(self, name, obj_type="MESH"):
        self.name = name
        self.type = obj_type
        self.parent = None
        self.hide_viewport = False
        self.location = (0.0, 0.0, 0.0)
        self.rotation_euler = (0.0, 0.0, 0.0)
        self.scale = (1.0, 1.0, 1.0)
        self.keyframes = []
        self.data = SimpleNamespace(
            materials=[],
            vertices=[1, 2, 3, 4, 5, 6, 7, 8],
            polygons=[FakePolygon()],
            update=lambda: None,
        )
        self.pose = SimpleNamespace(bones={"Bone": SimpleNamespace(rotation_euler=(0.0, 0.0, 0.0))})
        self.modifiers = FakeCollectionMap(
            lambda name, type: SimpleNamespace(name=name, type=type, segments=1, levels=1, width=0.02, thickness=0.05, count=2, ratio=0.5, show_viewport=True)
        )

    def keyframe_insert(self, data_path="location", frame=1):
        self.keyframes.append((data_path, frame))


class FakeCollectionMap:
    def __init__(self, factory):
        self._items = {}
        self._factory = factory

    def get(self, key):
        return self._items.get(key)

    def new(self, *args, **kwargs):
        name = kwargs.get("name") or (args[0] if args else "Item")
        obj = self._factory(*args, **kwargs)
        self._items[name] = obj
        return obj

    def remove(self, obj, do_unlink=False):
        self._items.pop(getattr(obj, "name", ""), None)

    def __iter__(self):
        return iter(self._items.values())


def make_fake_bpy():
    scene_col = FakeCollection("Scene Collection")
    scene = SimpleNamespace(
        name="Scene",
        collection=scene_col,
        camera=None,
        frame_current=1,
        frame_start=1,
        frame_end=250,
        frame_set=lambda f: setattr(scene, "frame_current", f),
        render=SimpleNamespace(
            filepath="",
            engine="BLENDER_EEVEE_NEXT",
            resolution_x=1920,
            resolution_y=1080,
            resolution_percentage=100,
            fps=24,
        ),
        eevee=SimpleNamespace(taa_render_samples=64),
        cycles=SimpleNamespace(samples=128),
    )
    objects = FakeCollectionMap(lambda name, object_data=None: FakeMeshObj(name))

    def make_mat(name):
        bsdf_inputs = {
            "Base Color": SimpleNamespace(default_value=(0, 0, 0, 1)),
            "Metallic": SimpleNamespace(default_value=0.0),
            "Roughness": SimpleNamespace(default_value=0.5),
            "Alpha": SimpleNamespace(default_value=1.0),
            "Emission Color": SimpleNamespace(default_value=(0, 0, 0, 1)),
            "Emission Strength": SimpleNamespace(default_value=0.0),
        }
        return SimpleNamespace(
            name=name,
            use_nodes=False,
            node_tree=SimpleNamespace(nodes={"Principled BSDF": SimpleNamespace(inputs=bsdf_inputs)}),
        )

    def add_prim(kind, location=(0, 0, 0)):
        obj = FakeMeshObj(f"{kind}_obj")
        obj.location = location
        objects._items[obj.name] = obj
        ctx.active_object = obj

    def render_write(write_still=True):
        if scene.render.filepath:
            with open(scene.render.filepath, "wb") as fh:
                fh.write(b"\x89PNG\r\n\x1a\nFAKEPNG")

    def export_glb(filepath="", export_format="GLB"):
        with open(filepath, "wb") as fh:
            fh.write(b"glTF\x02\x00\x00\x00")

    def save_blend(filepath=""):
        data.filepath = filepath
        with open(filepath, "wb") as fh:
            fh.write(b"BLENDER-v503")

    ctx = SimpleNamespace(
        scene=scene,
        active_object=None,
        view_layer=SimpleNamespace(objects=SimpleNamespace(active=None)),
    )
    data = SimpleNamespace(
        filepath="",
        is_dirty=False,
        collections=FakeCollectionMap(lambda name: FakeCollection(name)),
        objects=objects,
        materials=FakeCollectionMap(make_mat),
        lights=FakeCollectionMap(lambda name, type="AREA": SimpleNamespace(name=name, type=type, energy=100.0)),
        cameras=FakeCollectionMap(lambda name: SimpleNamespace(name=name)),
    )
    return SimpleNamespace(
        app=SimpleNamespace(version_string="5.3.0-release (Android ARM64)", version=(5, 3, 0)),
        context=ctx,
        data=data,
        ops=SimpleNamespace(
            mesh=SimpleNamespace(
                primitive_cube_add=lambda location=(0, 0, 0): add_prim("cube", location),
                primitive_cylinder_add=lambda location=(0, 0, 0): add_prim("cyl", location),
                primitive_cone_add=lambda location=(0, 0, 0): add_prim("cone", location),
                primitive_torus_add=lambda location=(0, 0, 0): add_prim("torus", location),
                primitive_uv_sphere_add=lambda location=(0, 0, 0): add_prim("sphere", location),
                primitive_plane_add=lambda location=(0, 0, 0): add_prim("plane", location),
                primitive_ico_sphere_add=lambda location=(0, 0, 0): add_prim("ico", location),
                primitive_monkey_add=lambda location=(0, 0, 0): add_prim("monkey", location),
            ),
            object=SimpleNamespace(
                armature_add=lambda location=(0, 0, 0): add_prim("armature", location),
                modifier_apply=lambda modifier="": None,
            ),
            render=SimpleNamespace(opengl=render_write, render=render_write),
            ed=SimpleNamespace(undo_push=lambda message="": None, undo=lambda: None),
            export_scene=SimpleNamespace(gltf=export_glb),
            wm=SimpleNamespace(save_as_mainfile=save_blend),
        ),
    )


class BlenderBridgeTests(unittest.TestCase):
    def setUp(self):
        self.fake_bpy = make_fake_bpy()
        self.proc = bridge.BridgeCommandProcessor(self.fake_bpy)
        self.runtime = bridge.BridgeRuntime(
            processor=self.proc,
            token="test-pair-token-123",
            host="127.0.0.1",
            port=0,
            tcp_port=0,
            direct_exec=True,
        )
        self.runtime.start()
        self.base = f"http://127.0.0.1:{self.runtime.port}"

    def tearDown(self):
        self.runtime.stop()

    def _req(self, path, method="GET", body=None, token="test-pair-token-123"):
        headers = {}
        if token is not None:
            headers["X-Nexus-Bridge-Token"] = token
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        req = Request(f"{self.base}{path}", data=data, headers=headers, method=method)
        try:
            with urlopen(req, timeout=3) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def _tcp_req(self, msg):
        with socket.create_connection(("127.0.0.1", self.runtime.tcp_port), timeout=3) as sock:
            sock.sendall((json.dumps(msg) + "\n").encode("utf-8"))
            line = sock.makefile("r", encoding="utf-8").readline()
            return json.loads(line)

    def test_health_and_token_gate(self):
        status, data = self._req("/health", token=None)
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertTrue(data["requiresToken"])
        self.assertFalse(data["authorized"])
        self.assertEqual(data["blenderVersion"], "5.3.0-release (Android ARM64)")
        self.assertGreater(data["tcpPort"], 0)

        status_bad, _ = self._req("/command", method="POST", body={"action": "create_mesh"}, token="wrong-token")
        self.assertEqual(status_bad, 401)

    def test_tcp_fallback_handshake_inspect_and_transform(self):
        tcp_bad = self._tcp_req({"id": "1", "type": "inspect", "token": "wrong"})
        self.assertFalse(tcp_bad["ok"])
        self.assertEqual(tcp_bad["status"], 401)

        tcp_create = self._tcp_req({
            "id": "2",
            "type": "command",
            "token": "test-pair-token-123",
            "payload": {"action": "create_mesh", "target": "TcpCube", "params": {"shape": "cube", "location": [1.0, 2.0, 3.0]}},
        })
        self.assertTrue(tcp_create["ok"])

        tcp_inspect = self._tcp_req({"id": "3", "type": "inspect", "token": "test-pair-token-123"})
        self.assertTrue(tcp_inspect["ok"])
        self.assertEqual(tcp_inspect["scene"]["objectCount"], 1)
        self.assertEqual(tcp_inspect["objects"][0]["name"], "TcpCube")

    def test_allowlist_and_destructive_confirmation_gate(self):
        status, data = self._req(
            "/command",
            method="POST",
            body={"action": "run_custom_python_script", "code": "__import__('os').system('id')"},
        )
        self.assertEqual(status, 403)
        self.assertFalse(data["ok"])

        # Omitting confirmDestructive must STILL block destructive actions (409)
        s_del_no_confirm, d_del = self._req(
            "/command",
            method="POST",
            body={"action": "delete_object", "target": "Anything"},
        )
        self.assertEqual(s_del_no_confirm, 409)
        self.assertTrue(d_del["requiresConfirmation"])

    def test_modeling_mesh_material_render_save_and_export(self):
        s1, d1 = self._req("/command", method="POST", body={"action": "create_mesh", "target": "Espada", "params": {"shape": "cube"}})
        self.assertEqual(s1, 200)
        self.assertTrue(d1["ok"])

        s_tr, d_tr = self._req("/command", method="POST", body={"action": "set_transform", "target": "Espada", "params": {"location": [0.5, 1.0, 2.0]}})
        self.assertEqual(s_tr, 200)
        self.assertEqual(d_tr["location"], [0.5, 1.0, 2.0])

        s_mesh, d_mesh = self._req("/command", method="POST", body={"action": "edit_mesh", "target": "Espada", "params": {"operation": "shade_smooth"}})
        self.assertEqual(s_mesh, 200)
        self.assertEqual(d_mesh["operation"], "shade_smooth")

        s2, d2 = self._req("/command", method="POST", body={"action": "add_modifier", "target": "Espada", "params": {"type": "BEVEL", "segments": 3}})
        self.assertEqual(s2, 200)
        self.assertEqual(d2["modifier"], "BEVEL")

        s_mat, d_mat = self._req("/command", method="POST", body={"action": "set_material", "target": "MatEspada", "params": {"objectName": "Espada", "color": "#38bdf8", "metalness": 0.9}})
        self.assertEqual(s_mat, 200)
        self.assertEqual(d_mat["material"], "MatEspada")

        s_rc, d_rc = self._req("/command", method="POST", body={"action": "set_render_config", "params": {"engine": "CYCLES", "resolutionX": 1280, "resolutionY": 720, "samples": 32}})
        self.assertEqual(s_rc, 200)
        self.assertEqual(d_rc["engine"], "CYCLES")

        s_tl, d_tl = self._req("/command", method="POST", body={"action": "set_timeline", "params": {"frameStart": 1, "frameEnd": 120, "fps": 30}})
        self.assertEqual(s_tl, 200)
        self.assertEqual(d_tl["fps"], 30)

        s_ins, d_ins = self._req("/inspect")
        self.assertEqual(s_ins, 200)
        self.assertEqual(d_ins["scene"]["resolutionX"], 1280)
        self.assertEqual(d_ins["objects"][0]["materials"], ["MatEspada"])

        unique_name = f"test_nexus_{os.getpid()}"
        blend_path = os.path.join(tempfile.gettempdir(), f"{unique_name}.blend")
        glb_path = os.path.join(tempfile.gettempdir(), f"{unique_name}.glb")
        for p in (blend_path, glb_path):
            if os.path.exists(p):
                os.remove(p)

        s_save, d_save = self._req("/command", method="POST", body={"action": "save_blend", "params": {"filename": unique_name}})
        self.assertEqual(s_save, 200)
        self.assertTrue(os.path.exists(d_save["filepath"]))

        # Overwrite attempt without confirmOverwrite must return 409
        s_save_ow, _ = self._req("/command", method="POST", body={"action": "save_blend", "params": {"filename": unique_name}})
        self.assertEqual(s_save_ow, 409)

        # Overwrite with confirmOverwrite=True succeeds
        s_save_ok, _ = self._req("/command", method="POST", body={"action": "save_blend", "confirmOverwrite": True, "params": {"filename": unique_name}})
        self.assertEqual(s_save_ok, 200)

        s_glb, d_glb = self._req("/command", method="POST", body={"action": "export_glb", "params": {"filename": unique_name, "returnBase64": True}})
        self.assertEqual(s_glb, 200)
        self.assertTrue(base64.b64decode(d_glb["glbBase64"]).startswith(b"glTF"))

        for p in (blend_path, glb_path):
            if os.path.exists(p):
                os.remove(p)

    def test_batch_pipeline_http_and_tcp_with_security_gate(self):
        # 1. Batch with destructive command without confirmation must abort cleanly (409) before mutating scene
        s_block, d_block = self._req(
            "/batch",
            method="POST",
            body={
                "commands": [
                    {"action": "create_mesh", "target": "ShouldNotExist", "params": {"shape": "cube"}},
                    {"action": "delete_object", "target": "ShouldNotExist"},
                ]
            },
        )
        self.assertEqual(s_block, 409)
        self.assertTrue(d_block["requiresConfirmation"])
        self.assertIsNone(self.fake_bpy.data.objects.get("ShouldNotExist"))

        # 2. Batch with forbidden action must block (403) before mutating scene
        s_forb, _ = self._req(
            "/batch",
            method="POST",
            body={
                "commands": [
                    {"action": "create_mesh", "target": "BlockedObj", "params": {"shape": "cube"}},
                    {"action": "run_custom_python_script", "code": "print(1)"},
                ]
            },
        )
        self.assertEqual(s_forb, 403)
        self.assertIsNone(self.fake_bpy.data.objects.get("BlockedObj"))

        # 3. Optimized single-roundtrip HTTP /batch build + sceneSnapshot
        s_ok, d_ok = self._req(
            "/batch",
            method="POST",
            body={
                "inspectAfter": True,
                "commands": [
                    {"action": "organize_collection", "target": "BatchSword"},
                    {"action": "create_mesh", "target": "BatchBlade", "params": {"shape": "cube", "location": [0, 0, 1.0]}},
                    {"action": "add_modifier", "target": "BatchBlade", "params": {"type": "BEVEL", "segments": 3}},
                    {"action": "set_material", "target": "BatchMat", "params": {"objectName": "BatchBlade", "color": "#2ac8ff", "metalness": 0.9}},
                ],
            },
        )
        self.assertEqual(s_ok, 200)
        self.assertTrue(d_ok["ok"])
        self.assertEqual(d_ok["executedCount"], 4)
        self.assertEqual(d_ok["sceneSnapshot"]["scene"]["objectCount"], 1)

        # 4. TCP JSON-lines batch pipelining
        tcp_batch = self._tcp_req({
            "id": "batch_tcp_1",
            "type": "batch",
            "token": "test-pair-token-123",
            "payload": {
                "inspectAfter": True,
                "commands": [
                    {"action": "create_mesh", "target": "TcpBatchCrystal", "params": {"shape": "cone", "location": [1.5, 0, 0]}},
                    {"action": "set_material", "target": "CrystalMat", "params": {"objectName": "TcpBatchCrystal", "color": "#34d399"}},
                ],
            },
        })
        self.assertTrue(tcp_batch["ok"])
        self.assertEqual(tcp_batch["executedCount"], 2)
        self.assertEqual(tcp_batch["sceneSnapshot"]["scene"]["objectCount"], 2)


if __name__ == "__main__":
    unittest.main()
