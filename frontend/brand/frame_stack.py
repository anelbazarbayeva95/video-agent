# Renders the Kadr 3D mark (a stack of slide mounts; one frame lifts out) with
# Blender. See build_sheet.py for how to run it and pack the result.
# Kadr 3D mark: a stack of slide mounts; one electric frame lifts out.
import bpy, math, sys
from mathutils import Vector, Euler
argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "out"
N = int(argv[1]) if len(argv) > 1 else 36
RES = int(argv[2]) if len(argv) > 2 else 480
SAMPLES = int(argv[3]) if len(argv) > 3 else 48
ONLY = [int(x) for x in argv[4].split(",")] if len(argv) > 4 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = RES
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"
sc.render.threads_mode = "AUTO"

def mat(name, color, rough=0.35, metal=0.0, emit=None, strength=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if "Coat Weight" in b.inputs: b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m

def srgb(h):
    h = h.lstrip("#"); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= 0.04045 else ((x+0.055)/1.055)**2.4 for x in c)

M_BODY = mat("body", srgb("#16161A"), rough=0.32, coat=0.6)
M_FILM = mat("film", srgb("#2A2A31"), rough=0.12, coat=1.0)
M_HERO = mat("hero", srgb("#F6F6F8"), rough=0.28, coat=0.8)
M_BLUE = mat("blue", srgb("#2E6BFF"), rough=0.2, emit=srgb("#2E6BFF"), strength=1.1)

W, H, T = 2.0, 2.0, 0.14          # slide mount
WW, WH = 1.36, 0.92               # window (3:2 film frame)

def slide(name, body, film):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object; o.name = name; o.scale = (W, T, H)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.mesh.primitive_cube_add(size=1)
    c = bpy.context.object; c.scale = (WW, T*3, WH)
    bpy.ops.object.transform_apply(scale=True)
    bv = c.modifiers.new("b", "BEVEL"); bv.width = 0.06; bv.segments = 4
    bo = o.modifiers.new("cut", "BOOLEAN"); bo.object = c; bo.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="cut")
    bpy.data.objects.remove(c)
    bv = o.modifiers.new("bev", "BEVEL"); bv.width = 0.045; bv.segments = 5; bv.limit_method = "ANGLE"
    o.data.materials.clear(); o.data.materials.append(body)
    bpy.ops.object.shade_smooth()
    # film in the window
    bpy.ops.mesh.primitive_cube_add(size=1)
    f = bpy.context.object; f.scale = (WW+0.04, T*0.25, WH+0.04)
    bpy.ops.object.transform_apply(scale=True)
    f.data.materials.append(film); f.parent = o
    return o

COUNT = 6
HERO = 2                           # index of the chosen frame
slides = [slide(f"s{i}", M_HERO if i == HERO else M_BODY, M_BLUE if i == HERO else M_FILM) for i in range(COUNT)]

# shadow catcher
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -1.02))
g = bpy.context.object; g.is_shadow_catcher = True

# lights
def area(loc, rot, energy, size, color=(1, 1, 1)):
    bpy.ops.object.light_add(type="AREA", location=loc, rotation=rot)
    l = bpy.context.object; l.data.energy = energy; l.data.size = size; l.data.color = color
area((-4, -5, 6), (math.radians(50), 0, math.radians(-35)), 260, 6)
area((5, -3, 3), (math.radians(65), 0, math.radians(55)), 120, 5, (0.7, 0.82, 1))
area((0, 5, 4), (math.radians(-60), 0, 0), 140, 6)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.22

# camera
bpy.ops.object.camera_add(location=(5.6, -8.4, 4.3))
cam = bpy.context.object; sc.camera = cam; cam.data.lens = 78
tgt = bpy.data.objects.new("t", None); sc.collection.objects.link(tgt); tgt.location = (0.1, 0, 0.5)
tc = cam.constraints.new("TRACK_TO"); tc.target = tgt; tc.track_axis = "TRACK_NEGATIVE_Z"; tc.up_axis = "UP_Y"

def ease(x): return x*x*(3-2*x)
def clamp(x): return max(0.0, min(1.0, x))

def pose(t):
    """t in 0..1: tight stack -> fanned out, chosen frame lifted and turned to camera."""
    fan = ease(clamp(t/0.6))
    lift = ease(clamp((t-0.3)/0.7))
    gap0, gap1 = 0.19, 0.62
    for i, o in enumerate(slides):
        k = i - (COUNT-1)/2
        y = k*(gap0 + (gap1-gap0)*fan)
        x = k*0.16*fan
        rz = math.radians(-7*k*fan)
        z = 0.0
        if i == HERO:
            z = 1.5*lift
            y -= 0.35*lift
            x += 0.1*lift
            rz = math.radians(-7*k*fan*(1-lift) + 16*lift)
            o.rotation_euler = Euler((math.radians(-7*lift), 0, rz))
        else:
            o.rotation_euler = Euler((0, 0, rz))
        o.location = (x, y, z)

frames = ONLY if ONLY else range(N)
for i in frames:
    pose(i/(N-1))
    sc.render.filepath = f"{OUT}/f{i:03d}.png"
    bpy.ops.render.render(write_still=True)
print("done")
