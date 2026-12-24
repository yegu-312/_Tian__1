"""Daylight assembly preview for the asset documentation. No application data."""
from math import sin, cos, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'frontend' / 'public' / 'twin'
rng = Random(766)
u = rng.uniform


def load(name, x=0, y=0):
    bpy.ops.import_scene.gltf(filepath=str(ASSETS / (name + '.glb')))
    objects = list(bpy.context.selected_objects)
    for obj in objects:
        if obj.parent is None:
            obj.location += Vector((x, y, 0))
    return objects


def material(name, rgb, rough=.82):
    m = bpy.data.materials.new(name)
    surface = m.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = (*rgb, 1)
    surface.inputs['Roughness'].default_value = rough
    return m


def mesh(name, verts, faces, mat):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(verts, [], faces)
    geometry.materials.append(mat)
    for face in geometry.polygons:
        face.use_smooth = True
    geometry.update()
    bpy.context.collection.objects.link(bpy.data.objects.new(name, geometry))


def water():
    # The precomputed ripple and reflections approximate the interactive water shader.
    mat = material('Pond', (.018, .137, .146), .076)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['IOR'].default_value = 1.44
    shader.inputs['Metallic'].default_value = .40
    n, links = mat.node_tree.nodes, mat.node_tree.links
    uv = n.new('ShaderNodeTexCoord')
    scale = n.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    scale.inputs[1].default_value = (20, 40, 1)
    links.new(uv.outputs['Generated'], scale.inputs[0])
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 3.6
    noise.inputs['Detail'].default_value = 4
    links.new(scale.outputs['Vector'], noise.inputs['Vector'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .46
    bump.inputs['Distance'].default_value = .059
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    mesh('Pond', [(-17,-11,0),(17,-11,0),(17,11,0),(-17,11,0)], [(0,1,2,3)], mat)


def splash():
    # Local spray arcs around both paddles, only for the still image.
    verts, faces = [], []
    for side in (-1, 1):
        for i in range(1480):
            t = u(0,1)
            x = 3.8 + 1.08*side + u(-.43,.43) + u(-.34,.34)*t
            y = -1.5 - .26 - t*u(.36,2.35)
            z = .025 + 4*t*(1-t)*u(.08,.72) if i < 420 else u(.003,.029)
            r = u(.007,.026) if i < 420 else u(.015,.061)*(1.1-t)
            k = len(verts)
            verts.extend([(x-r,y-r,z), (x+r,y-r,z), (x,y+r,z), (x,y,z+1.45*r)])
            faces.extend([(k,k+1,k+3), (k+1,k+2,k+3), (k+2,k,k+3)])
    mesh('Spray', verts, faces, material('AeratedWater',(.68,.84,.83),.14))


def grove():
    template = load('oak')
    sites = [(side*u(22, 27), i*4.3-14) for side in (-1, 1) for i in range(10)]
    sites += [(i*3.4-30, u(22, 28)) for i in range(18)]
    sites += [(i*3.1-58, u(32, 47)) for i in range(34)]
    sites += [(u(-46, -31), u(-10, 27)) for _ in range(21)]
    for x,y in sites:
        size = u(.8, 1.41)
        matrix = Matrix.Translation((x,y,.79)) @ Matrix.Rotation(u(0,tau),4,'Z') @ Matrix.Scale(size,4)
        for obj in template:
            clone = obj.copy()
            bpy.context.collection.objects.link(clone)
            clone.matrix_world = matrix @ obj.matrix_world
    for obj in template:
        bpy.data.objects.remove(obj, do_unlink=True)

    for layer, col in enumerate([(.082,.173,.108), (.14,.218,.221), (.18,.269,.318)]):
        verts, faces = [], []
        for i in range(320):
            a = tau*i/320
            folds = sin(7*a+layer) + .54*sin(17*a) + .27*cos(39*a)
            r = 65+layer*16
            h = 9+layer*4.2+folds*2.2
            for dist,z in ((r-24,0), (r-11,h*.6+u(-1,1)), (r,h+u(-.68,.68))):
                verts.append((dist*cos(a), dist*sin(a),z))
            for j in (0,1):
                k = i*3+j
                q = (k+3) % 960
                faces.append((k,q,q+1,k+1))
        mat = material('Hillside', tuple(v*.36 for v in col))
        surface = mat.node_tree.nodes.get('Principled BSDF')
        surface.inputs['Emission Color'].default_value = (.24,.37,.43,1)
        surface.inputs['Emission Strength'].default_value = .7 + layer*.24
        mesh('Ridge', verts, faces, mat)


def reeds():
    for layer, col in enumerate([(.09,.19,.028), (.176,.283,.046), (.39,.43,.11)]):
        verts, faces = [], []
        for side in (-1, 1):
            for j in range(480):
                if j < 90:
                    x = side * u(15.74,16.06)
                    y = rng.choice((-5, -3, 2, 4)) + u(-1,1)
                    z, h = -.19, u(.37,1.1)
                elif j < 250:
                    x,y = side*u(18.85,21), u(-11,14)
                    z,h = .76, u(.2,.47)
                else:
                    x,y = u(-16,16), side*(-12.89 - 2*u(0,1)**3)
                    if y>0 and (-15 < x < -2 or 5 < x < 11):
                        continue
                    z,h = .76, u(.16,.43)
                for _ in range(6):
                    a = u(0,tau)
                    dx,dy = .32*h*cos(a), .32*h*sin(a)
                    k = len(verts)
                    verts.extend([(x-dy*.123,y+dx*.123,z), (x+dy*.123,y-dx*.123,z), (x+dx,y+dy,z+h*u(.5,1))])
                    faces.append((k,k+1,k+2))
        mesh('Reeds', verts, faces, material('GrassBlade',col))


def preview():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    load('farm')
    load('aerator',3.8,-1.5)
    load('probe',-5,-2.2)
    grove()
    water()
    reeds()
    splash()
    s = bpy.context.scene
    s.world = bpy.data.worlds.new('Day')
    s.world.color = (.58, .82, 1.17)
    bpy.ops.object.light_add(type='SUN')
    light = bpy.context.object
    light.rotation_euler = (.53, -.38, -.25)
    light.data.energy = 6.3
    light.data.angle = .101
    light.data.color = (1, .91, .72)
    bpy.ops.object.camera_add(location=(10,-23,13.5))
    s.camera = bpy.context.object
    s.camera.rotation_euler = (Vector((0,.45,.15)) - s.camera.location).to_track_quat('-Z','Y').to_euler()
    s.camera.data.lens = 21.6
    s.camera.data.clip_end = 220
    s.render.engine = 'CYCLES'
    s.cycles.samples = 25
    s.cycles.max_bounces = 3
    s.cycles.use_denoising = True
    s.render.resolution_x = 1920
    s.render.resolution_y = 1080
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'JPEG'
    s.render.image_settings.quality = 96
    s.render.filepath = str(ROOT / 'docs' / 'twin-preview.jpg')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    preview()
