"""Create one broadleaf tree for instanced use. Seeded, no external textures."""
from math import sin, cos, tau
from pathlib import Path
from random import Random

import bpy
import numpy as np
from mathutils import Vector


EXPORT = Path(__file__).resolve().parents[2] / 'frontend' / 'public' / 'twin'
bpy.ops.wm.read_factory_settings(use_empty=True)
u = Random(137).uniform


def canopy_map():
    """A twig with paired leaflets and contrasting veins."""
    size = 512
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[:, :, :3] = [.38, .53, .17]

    def floret(x, y, theta, length, width, colour, wood=False):
        s, c = sin(theta), cos(theta)
        extent = length + width
        i, j = max(0, int(x-extent)), min(size, int(x+extent))
        k, l = max(0, int(y-extent)), min(size, int(y+extent))
        dy, dx = np.ogrid[k:l, i:j]
        f = ((dx-x)*s+(dy-y)*c) / length
        g = ((dx-x)*c-(dy-y)*s) / width
        silhouette = 1 if wood else np.sin(np.clip(f, 0, 1)*np.pi)**.83 * (.96+.05*np.cos(f*30))
        inside = (abs(g) < silhouette) & (f > 0) & (f < 1)
        pixels = rgba[k:l, i:j]
        shade = np.ones_like(g) if wood else (.84 + .16*f + .08*g + (abs(g)<.05)*.19)
        pixels[inside, :3] = shade[inside, None] * colour
        pixels[inside, 3] = 1

    brown = (.31, .245, .11)
    floret(256, 2, -.04, 430, 3, brown, True)
    for j in range(9):
        for side in (-1, 1):
            y = 45 + j*41 + u(-9, 9)
            x = 256 - .04*y
            angle = side*u(.74, 1.36)
            span = min(u(144, 197), (438-y)/cos(angle))
            floret(x, y, angle, span, 1.7, brown, True)
            for _ in range(8):
                pos = u(.11, 1)*span
                for sign in (-1, 1):
                    tone = u(.62, 1.14) * (.79 + .25*y/430)
                    colour = np.array([u(.39, .56), u(.555, .676), u(.141, .25)]) * tone
                    floret(x+sin(angle)*pos, y+cos(angle)*pos, angle+sign*u(.46, 1.41),
                           u(33, 69), u(9, 18), colour)
    for _ in range(19):
        floret(240, u(318, 422), u(-1.4, 1.4), u(43, 75), u(9, 17), [.5, .62, .19])
    rgba[[0, -1], :, 3] = 0
    rgba[:, [0, -1], 3] = 0
    img = bpy.data.images.new('OakCluster', width=size, height=size, alpha=True)
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    img.pack()
    return img


def leaves_material():
    m = bpy.data.materials.new('OakLeaves')
    n, links = m.node_tree.nodes, m.node_tree.links
    surface = n.get('Principled BSDF')
    texture = n.new('ShaderNodeTexImage')
    texture.image = canopy_map()
    cutout = n.new('ShaderNodeMath')
    cutout.operation = 'GREATER_THAN'
    cutout.inputs[1].default_value = .37
    links.new(texture.outputs['Alpha'], cutout.inputs[0])
    links.new(cutout.outputs[0], surface.inputs['Alpha'])
    links.new(texture.outputs['Color'], surface.inputs['Base Color'])
    surface.inputs['Roughness'].default_value = .89
    return m


def mesh(material, points, faces, coords=None):
    m = bpy.data.meshes.new(material.name)
    m.from_pydata(points, [], faces)
    if coords:
        uv = m.uv_layers.new(name='UVMap')
        for loop in m.loops:
            uv.data[loop.index].uv = coords[loop.vertex_index]
    m.materials.append(material)
    m.update()
    obj = bpy.data.objects.new(material.name, m)
    bpy.context.collection.objects.link(obj)


wood, rings, bark_uv, foliage, quads, texcoords = [], [], [], [], [], []
up = Vector((0, 0, 1))


def radial(a):
    return Vector((cos(a), sin(a), 0))


def limb(points, radii, sides):
    start = len(wood)
    normal = (points[-1] - points[0]).to_track_quat('Z', 'Y').to_matrix()
    for j, (p, r) in enumerate(zip(points, radii)):
        for i in range(sides + 1):
            wood.append(p + normal @ radial(tau*i/sides)*r*(1+.1*sin(tau*3*i/sides+j)))
            bark_uv.append((i/sides, j*.73))
            if j and i < sides:
                a = start + (sides+1)*(j-1) + i
                rings.append((a, a+1, a+sides+2, a+sides+1))


def sprout(p, a, size):
    for _ in range(5):
        azimuth = a + u(-1.98, 1.98)
        branch = radial(azimuth) * u(.36, .95) + up * u(-.45, 1.08)
        branch.normalize()
        w = branch.cross(up)
        w.normalize()
        side = (w + branch.cross(w)*u(-2.4, 2.4)).normalized() * size * .49
        tip = p + branch * size
        k = len(foliage)
        foliage.extend([p-side, p+side, tip+side, tip-side])
        texcoords.extend([(0,0), (1,0), (1,1), (0,1)])
        quads.append((k, k+1, k+2, k+3))


def bark_material():
    random = np.random.default_rng(308)
    size = 256
    rgba = np.ones((size, size, 4), dtype=np.float32)
    vertical, horizontal = np.ogrid[:size, :size]
    x = horizontal + np.sin(vertical*tau/size) * 1.6 + random.normal(size=(size,size)) * .43
    bands = random.uniform(-.84, .85, size)
    ridges = bands[x.astype(int) % size] + .4*np.cos((x+vertical*.25)*tau/8)
    rgba[:, :, :3] = [.325, .237, .172] + ridges[:, :, None] * .12
    image = bpy.data.images.new('OakBark', width=size, height=size, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    bark = bpy.data.materials.new('OakBark')
    shader = bark.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .9
    texture = bark.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    bark.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    return bark


def oak():
    centre = Vector((0, 0, 0))
    trunk = [centre, up*.42, Vector((.12,-.06,1.6)), Vector((-.16,.15,2.4)),
             Vector((-.09,.24,3.48)), Vector((.35,.12,4.38)), Vector((.19,.09,5.43)), up*6.5]
    limb(trunk, [.38,.23,.186,.154,.124,.09,.054,.016], 10)
    for i in range(8):
        v = radial(i*2.4)
        limb([up*.48, v*.36+up*.11, v*u(.56,.91)], [.164,.096,.01], 5)
    for i in range(16):
        angle = 2.39996*i
        tier = i/15
        a = trunk[2+int(tier*4.99)]
        b = a + radial(angle) * u(.42,.84) + up*u(.54,1.09)
        c = b + radial(angle+u(-.43,.43))*(1.09 - tier*.68) + up*u(.25,.61)
        d = c + radial(angle+u(-.52,.52))*(.48 - tier*.36) + up*u(.49,.81)
        limb([a,b,c,d], [.119 - tier*.069,.064,.034,.009], 6)
        sprout(d,angle,u(1,1.52))
        for j in range(4):
            root = b if j < 2 else c
            side = angle + (1 if j%2 else -1)*u(.58,1.61)
            e = root + radial(side)*u(.22,.41) + up*u(.12,.49)
            f = e + radial(side+u(-.58,.58))*u(.32,.67) + up*u(-.23,.48)
            limb([root,e,f], [.041,.024,.007], 4)
            sprout(f,side,u(.87,1.35))
    for i in range(3):
        sprout(trunk[-1], i*2.3, 1.24)
    for vertex in wood + foliage:
        vertex.z *= .86
    mesh(bark_material(), wood, rings, bark_uv)
    mesh(leaves_material(), foliage, quads, texcoords)


if __name__ == '__main__':
    oak()
    EXPORT.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(EXPORT / 'oak.glb'), export_format='GLB', export_yup=True)

