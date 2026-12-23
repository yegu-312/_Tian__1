"""Generate the AquaGuard site, with all dimensions in metres. See docs/twin-farm.md."""
from collections import defaultdict
from math import cos, sin, pi, tau, atan
from pathlib import Path
from itertools import pairwise
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector


HERE = Path(__file__).resolve().parent
EXPORT = HERE.parents[1] / 'frontend' / 'public' / 'twin'
RNG = np.random.default_rng(731)
random.seed(608)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


def noise(n, cells):
    """Periodic value noise for seamless, packed base colour maps."""
    values = RNG.uniform(-1, 1, (cells, cells))
    q = np.arange(n) * cells / n
    base = q.astype(int)
    frac = q - base
    smooth = frac * frac * (3 - 2 * frac)
    nxt = (base + 1) % cells
    rows = values[:, base] * (1 - smooth) + values[:, nxt] * smooth
    return rows[base] * (1 - smooth[:, None]) + rows[nxt] * smooth[:, None]


def texture(name, base, size, strengths):
    # Blender's generated 8-bit images expect untransformed sRGB channel values.
    tone = sum(noise(size, cells) * factor for cells, factor in strengths)
    pebbles = RNG.standard_normal((size, size))
    if name == 'Meadow':
        yellow = np.clip(noise(size, 12) + tone / 34, 0, 1)
        rgb = np.array(base) + (tone + pebbles * 20)[:, :, None]
        rgb += yellow[:, :, None] * [27, 1, 17]
    elif name == 'Revetment':
        # v runs uphill, with the waterline around 0.43.
        h = np.arange(size)[:, None] / size
        level = h + 0.032 * noise(size, 7) + 0.013 * noise(size, 63)
        wet = np.clip((0.58 - level) * 13, 0, 1)
        algae = np.exp(-((level - 0.46) / 0.072)**2)
        rgb = np.array(base) + (tone + pebbles * 11)[:, :, None]
        rgb -= wet[:, :, None] * [59, 47, 38] + algae[:, :, None] * [23, 12, 34]
    else:
        pits = np.minimum(pebbles + 1.5, 0) * 41
        rgb = np.array(base) + (tone + pebbles * 10 + pits)[:, :, None]
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb / 255, 0, 1)
    img = bpy.data.images.new(name, width=size, height=size, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    img.pack()
    return img


materials = {}


def paint(key, colour='ffffff', rough=0.68, metal=0, image=None):
    m = bpy.data.materials.new(key)
    node = m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Roughness'].default_value = rough
    node.inputs['Metallic'].default_value = metal
    if image:
        tex = m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.location = (-430, 430)
        m.node_tree.links.new(tex.outputs['Color'], node.inputs['Base Color'])
    else:
        col = [float(v / 255) ** 2.2 for v in bytes.fromhex(colour)] + [1]
        node.inputs['Base Color'].default_value = col
        m.diffuse_color = col
    materials[key] = m


grain = [(3, 13), (8, 7), (24, 9), (56, 5), (192, 4)]
paint('Grass', image=texture('Meadow', [104, 130, 64], 512, [(4, 25), (14, 11), (58, 14), (230, 12)]))
paint('Stone', image=texture('Concrete', [167, 163, 148], 384, grain))
paint('Slope', image=texture('Revetment', [162, 153, 134], 512, grain))
paint('Shadow', '343f40')
paint('Slate', '546463')
paint('Enamel', 'e9ece5', .36, .12)
paint('Galvanized', 'a4b7ba', .37, .47)
paint('Cladding', 'dfdaca')
paint('Roof', '3c6d82', .43, .3)
paint('Rib', '608894', .48, .28)
paint('Windows', '477487', .16, .39)
paint('Solar', '233e62', .26, .4)
paint('Timber', 'a47853')
paint('Teak', '8a6145')
paint('Pump', '197f89', .39, .22)
paint('Warning', 'e6592a', .5)
paint('Safety', 'efaf3f', .5)
paint('LampGlass', 'fff5d8', .24)

# Batch by material. Separate islands remain selectable within each Blender mesh.
parts = defaultdict(lambda: ([], [], []))


def mesh(key, points, faces, uv=None):
    vertices, polygons, coords = parts[key]
    k = len(vertices)
    vertices.extend(points)
    polygons.extend(tuple(k + i for i in f) for f in faces)
    if uv:
        coords.extend(uv)
    elif key == 'Stone':
        # Oblique projection also maps the vertical sides of slabs and kerbs.
        coords.extend(((x + z * .63) / 3.1, (y + z * .72) / 3.1) for x, y, z in points)
    elif key == 'Grass':
        coords.extend((x / 15, y / 15) for x, y, z in points)


QUADS = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(key, x, y, z, w, d, h, tilt=0):
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    rot = Matrix.Rotation(tilt, 3, 'X')
    points = [Vector((x, y, z)) + rot @ Vector((i*w/2, j*d/2, k*h/2))
              for k in (-1, 1) for i, j in corners]
    mesh(key, points, QUADS)


def rod(key, a, b, r, n=10):
    rot = (Vector(b) - Vector(a)).to_track_quat('Z', 'Y').to_matrix()
    ring = [rot @ Vector((r*cos(tau*i/n), r*sin(tau*i/n), 0)) for i in range(n)]
    ends = [tuple(reversed(range(n))), tuple(range(n, n*2))]
    sides = [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]
    mesh(key, [Vector(p) + v for p in (a, b) for v in ring], ends + sides)


def post(key, x, y, z0, z1, r, n=10):
    rod(key, (x, y, z0), (x, y, z1), r, n)


def path(key, nodes, r, n=10):
    for a, b in pairwise(nodes):
        rod(key, a, b, r, n)


def circle(x, y, z, radius, axis='y', count=32):
    for i in range(count+1):
        c = radius*cos(i*tau/count)
        s = radius*sin(i*tau/count)
        yield (x+c, y, z+s) if axis == 'y' else (x+c, y+s, z)


def site():
    # Quarter-arc slope and shoulders. Three.js (x, elevation, -y).
    edge = []
    for i, (cx, cy) in enumerate(((12, 6), (-12, 6), (-12, -6), (12, -6))):
        for j in range(13):
            a = pi/2*(i+j/12)
            edge.append((cx, cy, cos(a), sin(a)))
    edge.append(edge[0])

    def ring(d, h):
        return [Vector((cx + (4+d)*nx, cy + (4+d)*ny, h)) for cx, cy, nx, ny in edge]

    def strip(key, inner, outer):
        dist = 0
        for a, b, c, d in zip(inner, outer, outer[1:], inner[1:]):
            u = dist + (c - b).length / 3.8
            uv = [(dist, .01), (dist, .99), (u, .99), (u, .01)] if key == 'Slope' else None
            mesh(key, [a, b, c, d], [(0, 1, 2, 3)], uv)
            dist = u

    strip('Slope', ring(-.975, -.60), ring(1.3, .8))
    strip('Slate', ring(1.3, .8), ring(1.3, .86))
    strip('Stone', ring(1.3, .86), ring(1.47, .86))
    strip('Slate', ring(1.47, .86), ring(1.47, .8))
    strip('Stone', ring(1.47, .8), ring(2.76, .8))
    strip('Slate', ring(2.76, .8), ring(2.79, .8))
    strip('Grass', ring(2.79, .8), ring(82, .8))
    for a, b, c, d in zip(ring(1.3, .804), ring(2.76, .804), ring(2.76, .804)[1:], ring(1.3, .804)[1:]):
        steps = max(1, round((c-b).length/2.4))
        for i in range(steps):
            p, q = a.lerp(d, i/steps), b.lerp(c, i/steps)
            rod('Slate', p, q, .009, 4)
            normal = (q-p).normalized()
            joint = p - normal * 2.1 - Vector((0, 0, 1.292))
            rod('Slate', joint, p, .012, 4)
    # Stone breakwater fragments and gravel along the grass verge.
    for _ in range(500):
        x, y = random.uniform(-11.98, 11.98), random.choice((-1, 1)) * random.uniform(12.81, 13.13)
        r = random.uniform(.015, .065)
        rod(random.choice(('Stone', 'Slate')), (x,y,.78), (x+r*.15, y, .8+r*.35), r, 5)


def roof(x, y, h, w, d, pitch, solar=False):
    # Dual pitch standing-seam metal roof, verge boards and a ridge cap.
    for side in (-1, 1):
        tilt = -side * atan(pitch)
        span = d / (2 * cos(tilt))
        centre_y = y + side*d/4
        mid = h + d*pitch/4
        box('Roof', x, centre_y, mid, w, span, .11, tilt)
        for i in np.linspace(-w/2+.06, w/2-.06, int(w/.27)):
            box('Rib', x+i, centre_y, mid+.065, .025, span, .045, tilt)
        box('Roof', x, y+side*d/2, h-.04, w, .12, .22)
    rod('Rib', (x-w/2-.03,y,h+d*pitch/2), (x+w/2+.03,y,h+d*pitch/2), .108, 12)
    if not solar:
        return
    a = atan(pitch)
    for i in range(-4, 5):
        xp = x + i * 1.115
        yp = y - d * .26
        zp = h + .24*d*pitch + .194
        box('Galvanized', xp, yp, zp, 1.095, 2.11, .075, a)
        box('Solar', xp, yp, zp+.041, 1.038, 2.052, .019, a)
        for v in (-.346, -.173, 0, .173, .346):
            box('Rib', xp+v, yp, zp+.055, .009, 2.04, .008, a)
        for v in range(-5, 6):
            s = v*.17
            box('Rib', xp, yp+s*cos(a), zp+.055+s*sin(a), 1.04, .012, .008, a)
        for s in (-.74, .74):
            box('Galvanized', xp, yp+s, zp-.104+s*pitch, 1.11, .075, .12)


def lodge():
    x, y = -8.5, 15.49
    box('Stone', x,y,.885, 11.41,5.42,.17)
    box('Cladding', x,y,2.43, 10.8,4.78,2.94)
    box('Slate', x,y,1.12, 10.84,4.82,.32)
    for j in (13.095, 17.885):
        for i in (-13.9, -10.9, -7.95, -5.05, -3.1):
            box('Enamel', i, j, 2.435, .115, .122, 2.96)
        # Sills, transoms, blinds, and door.
        for i in (-12.4, -9.4, -6.5):
            box('Shadow', i,j,2.57, 2.25,.10,1.54)
            box('Windows', i,j,2.565, 2.12,.127,1.43)
            for shift in (-.356,.356):
                box('Cladding', i+shift,j,2.56, .036,.148,1.46)
            box('Cladding', i,j,2.995, 2.15,.15,.043)
            box('Enamel', i,j,1.815, 2.35,.27,.073)
            for k in range(4):
                box('Galvanized', i,j,3.06+k*.065, 2.1,.14,.013)
        box('Shadow', -4.06,j,2.145, 1.46,.109,2.36)
        box('Pump', -4.06,j,2.13, 1.34,.134,2.32)
        box('Windows', -4.06,j,2.66, 1.12,.146,.91)
        box('Galvanized', -4.61,j,2.08, .041,.24,.334)
        box('Galvanized', -4.06,j,1.17, 1.3,.136,.32)
    for s in (-1,1):
        gable = x + s*5.4
        tri = [(gable, y-2.39,3.9), (gable, y+2.39,3.9), (gable,y,4.51)]
        mesh('Cladding', tri, [(0,1,2) if s == 1 else (2,1,0)])
        for j in (14.7,16.1):
            box('Shadow', gable, j,2.91, .09,1.01,.89)
            for i in range(11):
                box('Galvanized', gable, j,2.54+i*.074, .19,.93,.052)
        gutter = x + s*5.27
        post('Galvanized', gutter,12.925,.96,3.62,.055)
        rod('Galvanized',(gutter,12.925,3.62),(gutter,12.52,3.85),.055)
        for i in range(4):
            post('Slate', gutter,12.925,1.2+i*.72,1.235+i*.72,.065)
    roof(x, y, 3.836, 11.71, 5.98, .235, True)
    # External split air conditioners with grille, bracket and trunking.
    for j in (14.78,16.33):
        box('Enamel', -2.89,j,1.71, .39,1.04,.72)
        for offset in (-.34,.34):
            box('Slate', -2.86,j+offset,1.31, .52,.063,.081)
        rod('Shadow', (-2.69,j-.1,1.72), (-2.68,j-.1,1.72), .277, 24)
        for i in range(-6,7):
            l = (.275**2-(i*.04)**2)**.5
            box('Enamel', -2.668,j-.1,1.72+i*.04, .016,l*2,.012)
        path('Enamel', [(-2.8,j+.51,1.72),(-2.8,j+.59,1.68),(-2.8,j+.59,1.14),(-3.1,j+.59,1.1)], .028)
    # Porch canopy and service step.
    box('Stone', -4.06,12.6,.85, 1.86,.45,.1)
    box('Roof', -4.06,12.49,3.54, 2.08,1.48,.09,.14)
    for i in (-4.98,-3.14):
        rod('Galvanized', (i,11.82,3.44), (i,13.08,2.99), .03)
    box('LampGlass', -4.06,13.005,3.43, .6,.19,.07)
    # Radio mast, lightning rod and two directional antennas.
    post('Galvanized', -12.85,16.7,3.95,6.64,.044)
    post('Slate', -12.85,16.7,6.58,7.05,.015)
    for k in (5.28,5.84):
        box('Galvanized', -12.85,16.7,k,.69,.043,.067)
        for sign in (-1,1):
            box('Enamel', -12.85+sign*.345,16.7,k,.097,.12,.47)


def lifebuoy(x,y,z):
    pts = list(circle(x,y,z,.331))
    for i,(a,b) in enumerate(zip(pts,pts[1:])):
        rod('Enamel' if i%8 in (3,4) else 'Warning',a,b,.073,10)
    path('Enamel', circle(x,y,z,.423), .01, 6)
    for dx in (-.24,.24):
        for dz in (-.24,.24):
            rod('Enamel', (x+dx,y,z+dz),(x+dx*1.27,y,z+dz*1.27),.013,6)


def jetty():
    for x in (-4.9,-3.1):
        box('Shadow', x,8.86,.73,.14,5.84,.16)
        for y in (6.11,7.82,9.53,11.24):
            post('Slate',x,y,-2.4,.835,.115)
            post('Galvanized',x,y,.91,1.92,.039)
            post('Safety',x,y,.92,1.04,.076)
        for h in (1.41, 1.91):
            rod('Galvanized', (x,6.11,h), (x,11.24,h),.036)
    for j in range(32):
        y = 6.055+j*.18
        box('Timber' if random.random()<.68 else 'Teak',-4,y,.86, 2.087,.173,.1)
        for x in (-4.9,-3.1):
            post('Shadow',x,y,.906,.913,.016,6)
    # Lower front gate allows access to the swim ladder.
    for x in (-4.29,-3.71):
        path('Galvanized', [(x,6.38,.91),(x,6.38,1.36),(x,6.31,1.444),(x,5.92,1.444),
                            (x,5.81,1.34),(x,5.81,-1.18)], .029)
    for i in range(7):
        rod('Galvanized',(-4.29,5.81,.76-.285*i),(-3.71,5.81,.76-.285*i),.027)
    for y in (6.05, 10.46):
        post('Galvanized',-4.9,y,.93,2.44,.03)
        lifebuoy(-4.9,y-.08,1.73)
    # Toe boards and caution bands.
    for x in (-5,-3):
        box('Safety', x,8.76,.966, .039,5.39,.095)


def pumps():
    box('Stone', 8,14,.89, 4.16,2.63,.18)
    roof(8,14,3.37,4.56,2.91,.23)
    for x in (6.12,9.88):
        for y in (12.95,15):
            box('Galvanized', x,y,2.21, .11,.11,2.54)
            box('Slate', x,y,1.08, .23,.23,.23)
        box('Slate', x,14,3.29, .09,2.59,.13)
        rod('Slate', (x,12.9,3.35), (x,14,3.66),.05)
        rod('Slate', (x,15.1,3.35), (x,14,3.66),.05)
    # Parallel intakes, pump skids, valve hand wheels, motor cooling fins.
    for x in (6.82,8.1):
        box('Slate',x,14,1.051,.77,1.78,.15)
        rod('Pump',(x,13.2,1.423),(x,13.62,1.423),.322,20)
        rod('Galvanized',(x,13.62,1.423),(x,13.9,1.423),.21,14)
        rod('Pump',(x,13.9,1.423),(x,14.69,1.423),.258,20)
        for i in range(12):
            dx, dz = .26*cos(i*tau/12), .26*sin(i*tau/12)
            rod('Pump',(x+dx,13.98,1.423+dz),(x+dx,14.57,1.423+dz),.024,6)
        pts = [(x,13.28,1.43), (x,9.53,1.43)]
        for a in np.linspace(.19, pi/2, 6):
            pts.append((x,9.53-.38*sin(a),1.05+.38*cos(a)))
        pts.append((x,9.15,-1.43))
        path('Galvanized',pts,.137,16)
        for y in (10.43,12.67):
            box('Shadow',x,y,1,.078,.074,.68)
            rod('Slate',(x,y-.048,1.43),(x,y+.048,1.43),.159,16)
        for y in (11.05,11.43):
            rod('Pump',(x,y-.045,1.43),(x,y+.045,1.43),.19,16)
        post('Pump',x,11.24,1.43,1.79,.093)
        post('Galvanized',x,11.24,1.79,1.89,.046)
        path('Warning',circle(x,11.24,1.89,.22,'z',16),.022,6)
        for i in range(3):
            rod('Warning',(x,11.24,1.89),(x+.22*cos(i*tau/3),11.24+.22*sin(i*tau/3),1.89),.016,6)
    # Power enclosure with handle, indicator, breaker and louvres.
    box('Slate',9.264,13.635,1.69,.867,.54,1.45)
    box('Enamel',9.264,13.599,1.77,.84,.56,1.32)
    box('Roof',9.264,13.589,2.432,.89,.64,.061)
    box('Solar',9.264,13.305,2.145,.48,.043,.213)
    box('Shadow',9.578,13.264,1.689,.044,.095,.258)
    for i,k in enumerate(('Pump','Warning','Safety')):
        x = 9.123+i*.146
        rod(k,(x,13.308,1.884),(x,13.266,1.884),.036)
    for i in range(6):
        box('Galvanized',9.264,13.298,1.26+i*.039,.52,.037,.021)


def lighting():
    for x,y in [(-16,11.6),(2,13.26),(16,11.6),(-18.7,-5.16)]:
        box('Stone',x,y,.917,.41,.41,.246)
        post('Slate',x,y,1.03,1.54,.105)
        post('Galvanized',x,y,1.52,5.01,.061)
        path('Galvanized',[(x,y,4.33),(x,y-.31,4.74),(x,y-1.126,4.74)],.045)
        box('Slate',x,y-1.17,4.716,.38,.7,.127)
        box('LampGlass',x,y-1.17,4.642,.33,.635,.036)
        box('Enamel',x,y,5.056,.98,.66,.056,.353)
        box('Solar',x,y-.015,5.09,.95,.612,.028,.353)
    for y in range(-10,15,2):
        post('Slate',19.1,y,.8,2.14,.044)
        post('Galvanized',19.1,y,2.12,2.167,.051)
        if y<14:
            for i in range(1,10):
                post('Slate',19.1,y+i*.2,.98,2.05,.014,6)
    for z in (1, 2.02):
        rod('Slate',(19.1,-10,z),(19.1,14,z),.031)


def assemble():
    for key, (points, polygons, coords) in parts.items():
        m = bpy.data.meshes.new(key)
        m.from_pydata(points, [], polygons)
        if coords:
            uv = m.uv_layers.new(name='UVMap')
            for loop in m.loops:
                uv.data[loop.index].uv = coords[loop.vertex_index]
        m.materials.append(materials[key])
        m.update()
        obj = bpy.data.objects.new(key, m)
        bpy.context.collection.objects.link(obj)


if __name__ == '__main__':
    site()
    lodge()
    jetty()
    pumps()
    lighting()
    assemble()
    EXPORT.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'farm.blend'), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(EXPORT / 'farm.glb'), export_format='GLB',
                              export_yup=True, export_image_format='JPEG', export_jpeg_quality=90)

