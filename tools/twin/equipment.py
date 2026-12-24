"""AquaGuard — generate the editable equipment library and its three web assets.
Run with Blender 5.2 LTS in background mode. Units are metres, Z up until GLB export.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from functools import lru_cache

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

SOURCE = Path(__file__).resolve().parent
DEST = SOURCE.parents[1] / 'frontend' / 'public' / 'twin'
STEEL, INK, WHITE = 0xb8c5c9, 0x1b2930, 0xeaf0e9
OCEAN, DEEP, CYAN = 0x117db3, 0x09436d, 0x47c1de
ORANGE, AMBER, RUST = 0xf47f18, 0xffb626, 0xae480f


@lru_cache(None)
def rgb(value):
    # Palette constants are sRGB. Blender FLOAT_COLOR stores linear RGB.
    return tuple(((n / 255 + .055) / 1.055) ** 2.4 if n > 10 else n / 3294.6
                 for n in (value >> 16, (value >> 8) & 255, value & 255))


def mix(a, b, amount):
    return tuple(x + (y - x) * amount for x, y in zip(a, b))


def material(name, metal=.04, rough=.42, texture=None):
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    color = nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Paint'
    color.location = (-570, 200)
    output = color.outputs['Color']
    if texture:
        img = nodes.new('ShaderNodeTexImage')
        img.image = texture
        img.location = (-810, 530)
        multiply = nodes.new('ShaderNodeMixRGB')
        multiply.blend_type = 'MULTIPLY'
        multiply.inputs[0].default_value = 1
        multiply.location = (-320, 390)
        link(img.outputs['Color'], multiply.inputs[1])
        link(output, multiply.inputs[2])
        output = multiply.outputs[0]
    link(output, shader.inputs['Base Color'])
    return mat


class Part:
    """One local pivot and one PBR material per part. Group paint via vertex colours."""
    def __init__(self, name, mat, origin=(0, 0, 0)):
        self.name, self.mat, self.origin = name, mat, origin
        self.xyz, self.faces, self.colors, self.uvs, self.smooth = [], [], [], [], []

    def point(self, xyz, color, uv=(.996, .5)):
        self.xyz.append(xyz)
        self.colors.append(rgb(color) if isinstance(color, int) else color)
        self.uvs.append(uv)
        return len(self.xyz) - 1

    def face(self, ids, smooth=False):
        self.faces.append(ids)
        self.smooth.append(smooth)

    def bridge(self, near, far, smooth=True, close=True):
        for i in range(0 if close else 1, len(near)):
            self.face((near[i - 1], near[i], far[i], far[i - 1]), smooth)

    def solid(self, rings, smooth=False):
        self.face(tuple(reversed(rings[0])))
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b, smooth)
        self.face(rings[-1])

    def loft(self, profile, count=24, center=(0, 0), smooth=True):
        # Stack (height, radius, colour) samples along the vertical axis.
        self.solid([[self.point((center[0] + r*cos(a), center[1] + r*sin(a), z), color)
                    for a in angles(count)] for z, r, color in profile], smooth)

    def box(self, center, size, color, bevel=0, rot=Matrix.Identity(3)):
        half = Vector(size) / 2
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2)
        for v in bm.verts:
            v.co *= half
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, profile=.5)
        offset = len(self.xyz)
        bm.verts.index_update()
        for v in bm.verts:
            self.point(rot @ v.co + Vector(center), color)
        for f in bm.faces:
            self.face([v.index + offset for v in f.verts])
        bm.free()

    def tube(self, path, radius, color, count=10, smooth=True):
        path = [Vector(p) for p in path]
        rings = []
        for i, p in enumerate(path):
            axis = (path[min(i + 1, len(path) - 1)] - path[max(0, i - 1)]).normalized()
            if i == 0:
                u = axis.orthogonal().normalized()
            v = axis.cross(u).normalized()
            u = v.cross(axis)
            rings.append([self.point(p + radius * (cos(a)*u + sin(a)*v), color) for a in angles(count)])
        self.solid(rings, smooth)

    def rod(self, a, b, radius, color, count=10):
        self.tube([a, b], radius, color, count, smooth=count > 6)

    def ellipsoid(self, center, radii, color, count=12):
        def latitude(t):
            return [self.point(Vector(center) + Vector((radii[0]*cos(a)*cos(t),
                               radii[1]*sin(a)*cos(t), radii[2]*sin(t))), color) for a in angles(count)]
        self.solid([latitude(3 * (i / 6 - .5)) for i in range(7)], True)

    def build(self, textured=False):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.xyz, [], self.faces)
        mesh.polygons.foreach_set('use_smooth', self.smooth)
        attr = mesh.color_attributes.new('Paint', 'FLOAT_COLOR', 'POINT')
        attr.data.foreach_set('color', np.array([(*c, 1) for c in self.colors], dtype='f').ravel())
        if textured:
            uv = mesh.uv_layers.new(name='Flank')
            uv.data.foreach_set('uv', np.array([self.uvs[loop.vertex_index] for loop in mesh.loops], dtype='f').ravel())
        # Set outward winding after mirrored fins and curled blades are joined.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(self.mat)
        if mesh.validate(verbose=True):
            raise ValueError(f'Invalid geometry in {self.name}')
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = self.origin
        bpy.context.scene.collection.objects.link(obj)
        return obj


def angles(count):
    return [tau * i / count for i in range(count)]


def rotor(name, sign, mat):
    # Blade plates curve in the tangential direction. Inner loops cut real drainage
    # holes with walls, so the paddles still show daylight at grazing angles.
    wheel = Part(name, mat, (sign*1.08, 0, .34))
    wheel.rod((-.39, 0, 0), (.39, 0, 0), .069, RUST, 16)
    for x in (-.225, .225):
        wheel.rod((x - .036, 0, 0), (x + .036, 0, 0), .105, ORANGE, 16)
    for a in angles(8):
        def blade(x, r, offset=0):
            depth = 1.86 * (r - .355)**2 + offset
            return (x, cos(a) * depth - sin(a) * r, sin(a) * depth + cos(a) * r)

        for x in (-.225, .225):
            wheel.rod(blade(x, .07), blade(x, .39), .029, ORANGE, 6)
            wheel.rod(blade(x, .29), blade(x, .522, -.022), .013, RUST, 5)
            for r in (.36, .47):
                wheel.rod(blade(x, r, -.031), blade(x, r, .031), .017, STEEL, 6)
        # Eight nodes per aperture, with equal perimeter vertices on the outer frame.
        for k in range(-2, 3):
            sides = []
            for side in (-1, 1):
                inner, outer = [], []
                for theta in angles(8):
                    c, s = cos(theta), sin(theta)
                    inner.append(wheel.point(blade(.15*k+.043*c, .423+.062*s, side*.008), ORANGE))
                    edge = (.15*k + .075*round(c), .423+.102*round(s))
                    outer.append(wheel.point(blade(*edge, side*.008), AMBER if s > .5 else ORANGE))
                if side < 0:
                    wheel.bridge(outer, inner)
                else:
                    wheel.bridge(inner, outer)
                sides.append((inner, outer))
            wheel.bridge(sides[0][0], sides[1][0])
            top, bottom = sides[0][1], sides[1][1]
            for j in range(8):
                if (j in (7, 0) and k < 2) or (j in (3, 4) and k > -2):
                    continue
                m = (j + 1) % 8
                wheel.face((top[m], top[j], bottom[j], bottom[m]))
        wheel.rod(blade(-.376, .522), blade(.376, .522), .012, AMBER, 6)
    wheel.build()


def aerator():
    frame = Part('Frame', material('Brushed stainless', .67, .36))
    shell = Part('Pontoons', material('UV stable PE', .06, .36))
    blade_mat = material('Amber PA', .08, .32)
    for side, name in ((-1, 'RotorLeft'), (1, 'RotorRight')):
        rotor(name, side, blade_mat)
        # Rotomoulded pontoons with raised ends, edge seams and reinforced ribs.
        x = side * 1.635
        def section(y, w, h, z, color):
            return [shell.point((x + w*u, y, z + h*v), color) for u, v in
                    ((-1,.65), (-.76,1), (.76,1), (1,.65), (1,-.6), (.72,-1), (-.72,-1), (-1,-.6))]
        ends = [(1.1, .119, .057, .094, OCEAN), (1.065, .153, .095, .075, OCEAN),
                (.935, .165, .144, .033, OCEAN), (.75, .165, .163, .012, OCEAN)]
        shell.solid([section(-y, *p) for y, *p in ends] + [section(*p) for p in reversed(ends)])
        for y in (-.9, -.67, -.45, -.225, 0, .225, .45, .67, .9):
            height = .15 if abs(y) > .8 else .17
            shell.solid([section(y+k, .174, height, .176-height, DEEP) for k in (-.023, .023)])
        for edge in (-1, 1):
            shell.box((x+edge*.169, 0, .026), (.014, 1.96, .027), CYAN)
            shell.box((x, edge*.8, .178), (.227, .106, .016), WHITE, .006)
            frame.rod((x, edge*.996, .16), (x, edge*.996, .2), .046, INK, 12)
            frame.rod((x, edge*.996, .199), (x, edge*.996, .21), .034, STEEL, 6)
        # Upper drive and bearing mounted on the longitudinal frame.
        frame.box((x, 0, .211), (.096, 1.42, .066), STEEL, .005)
        frame.box((x, 0, .279), (.13, .24, .071), INK, .012)
        frame.rod((side*.19, 0, .34), (side*1.74, 0, .34), .037, STEEL, 16)
        for a, b, r, color in ((.18,.25,.104,DEEP),(.25,.35,.087,INK),(.35,.41,.073,STEEL),
                                (.55,.635,.055,INK),(1.497,1.55,.056,INK),
                                (1.56,1.698,.081,DEEP),(1.72,1.757,.048,STEEL)):
            frame.rod((side*a,0,.34), (side*b,0,.34), r, color, 16)
        for y in (-.68,.68):
            frame.rod((x,y,.24), (x,y,.318), .023, INK, 6)
            frame.rod((x,y,.317), (x,y,.331), .017, STEEL, 6)
    for sign in (-1, 1):
        frame.box((.166*sign, 0, .204), (.055, 1.43, .074), STEEL, .006)
    for y in (-.68,.68):
        frame.box((0, y, .273), (3.53, .086, .057), STEEL, .006)
        for sign in (-1, 1):
            frame.box((1.766*sign, y, .273), (.01,.073,.047), INK)
            frame.box((1.458*sign, y, .303), (.22,.063,.006), AMBER)
    # Gearbox, cooling fins, terminal box, motor cover and cable conduit.
    shell.box((0, 0, .349), (.4, .38, .234), DEEP, .046)
    shell.box((0, 0, .447), (.432, .413, .032), OCEAN, .008)
    for a in angles(8):
        x, y = .188*cos(a), .188*sin(a)
        frame.rod((x,y,.458), (x,y,.479), .018, STEEL, 6)
    shell.loft([(.46,.176, DEEP), (.505,.176, DEEP), (.521,.14, OCEAN),
                (.749,.14, OCEAN), (.767,.181, DEEP), (.82,.181, DEEP)], 24)
    for a in angles(18):
        shell.box((.152*cos(a),.152*sin(a),.636), (.041,.01,.226), CYAN, rot=Matrix.Rotation(a,3,'Z'))
    shell.box((0,-.177,.635), (.19,.082,.162), DEEP, .012)
    shell.box((0,-.223,.64), (.145,.012,.082), WHITE, .004)
    for z in (.618,.636,.654):
        shell.box((-.016,-.23,z), (.095,.003,.007), DEEP)
    shell.tube([(.074,-.184,.609), (.175,-.235,.608), (.236,-.304,.476), (.202,-.349,.296),
                (.15,-.455,.267), (.155,-.608,.256), (.312,-.652,.25), (1.67,-.65,.249)], .018, INK)
    # Marine-white vented rain hood, overhanging drip lip, high visibility stripe.
    shell.loft([(.813,.223, DEEP), (.843,.248, WHITE), (.875,.23, WHITE), (.95,.117, WHITE),
                (.962,.074, WHITE), (.968,.018, WHITE)], 32)
    shell.loft([(.813,.237,AMBER),(.834,.252, AMBER)],32)
    frame.build()
    shell.build()


def probe():
    hull = Part('Buoy', material('Reflective orange', .03, .37))
    mast = Part('Mast', material('Marine hardware', .53, .36))
    light = Part('Beacon', material('Status LED', 0, .2), (0,0,1.45))
    hull.loft([(-.153,.302,RUST),(-.111,.431,RUST),(-.05,.513,ORANGE),
               (.11,.519,ORANGE),(.174,.469,AMBER),(.225,.305,AMBER)], 40)
    for z, radius, color, height in ((.016,.55,INK,.062), (.033,.554,WHITE,.024),
            (.211,.31,INK,.034),(.242,.29,WHITE,.045),(.287,.238,STEEL,.021)):
        hull.loft([(z,radius,color), (z+height,radius,color)], 40)
    hull.loft([(.29,.186,DEEP),(.302,.195,WHITE),(.459,.195,WHITE),
               (.47,.208,INK),(.482,.208,AMBER),(.522,.16,AMBER)],32)
    # Stainless lifting loops, bolts and raised reflective stripes.
    for a in angles(8):
        x, y = .256*cos(a), .256*sin(a)
        mast.rod((x,y,.286),(x,y,.306),.014,STEEL,6)
        hull.box((.421*cos(a),.421*sin(a),.192), (.138,.11,.012), WHITE,
                 rot=Matrix.Rotation(a,3,'Z') @ Matrix.Rotation(.31,3,'Y'))
    for a in angles(4):
        mast.tube([(.372*cos(a)-.058*sin(a)*cos(t), .372*sin(a)+.058*cos(a)*cos(t),
                    .199+.089*sin(t)) for t in np.linspace(0,pi,10)], .011, STEEL, 8)
    # Multi-sensor cage protected by three longitudinal struts.
    mast.loft([(-.467,.061,INK),(-.182,.061,INK),(-.147,.115,STEEL)], 16)
    for a in angles(3):
        x, y = .091*cos(a), .091*sin(a)
        mast.rod((x,y,-.802),(x,y,-.13),.009,STEEL,8)
        mast.rod((.5*x,.5*y,-.674),(.5*x,.5*y,-.436),.022,STEEL)
        hull.rod((.5*x,.5*y,-.722),(.5*x,.5*y,-.66),.017,DEEP)
    for z in (-.815,-.44):
        mast.loft([(z,.114,INK),(z+.034,.114,INK)],18)
    mast.rod((0,0,.51),(0,0,1.39),.043,STEEL,16)
    for z in (.61, 1.12, 1.23):
        mast.loft([(z,.053,DEEP), (z+.04,.053,DEEP)], 16)
    for side in (-1,1):
        # Twin tilted photovoltaic panels, cell gaps and silver collection strips.
        tilt = Matrix.Rotation(side * .52,3,'Y')
        center = Vector((side*.224,0,.851))
        mast.rod((0,0,.564),center,.018,STEEL)
        mast.rod((0,0,.955),center,.018,STEEL)
        mast.box(center,(.355,.48,.038),STEEL,.006,tilt)
        hull.box(center + tilt @ Vector((0,0,.02)),(.332,.457,.006),DEEP,rot=tilt)
        for i in range(3):
            for j in range(4):
                pos = center + tilt @ Vector(((i-1)*.106,(j-1.5)*.11,.024))
                hull.box(pos,(.102,.105,.005),0x172745,rot=tilt)
                mast.box(pos + tilt @ Vector((0,0,.003)),(.002,.107,.001),0x8ca6c2,rot=tilt)
    mast.box((.093,0,1.184), (.233,.053,.027), STEEL, .006)
    mast.loft([(1.18,.028,INK),(1.268,.025,INK),(1.278,.011,INK),(1.711,.005,DEEP)],12,(.18,0))
    hull.loft([(1.315,.045,DEEP),(1.367,.088,DEEP),(1.385,.088,INK)],24)
    hull.loft([(1.514,.084,INK),(1.531,.084,INK),(1.568,.051,WHITE)],24)
    light.loft([(-.067,.068,WHITE),(-.051,.078,WHITE),(.051,.078,WHITE),(.067,.068,WHITE)],24)
    for z in (1.413,1.45,1.486):
        hull.loft([(z,.08,AMBER),(z+.005,.08,AMBER)],24)
    hull.build()
    mast.build()
    light.build()


def scales():
    """An embedded atlas. Rows overlap like shingles and taper out at the gills."""
    h, w = 256, 512
    v, u = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    yy = v * 20
    xx = u * 44 + .5 * (np.floor(yy) % 2)
    lane = yy % 1 - .5
    arc = (xx - 1.6 * lane**2) % 1
    edge = np.minimum(1-arc, arc)
    hilite = .48 + .34*arc - .28*abs(lane)
    vein = .12 * np.exp(-((arc-.18)/.074)**2)
    luminance = hilite + vein - .32*np.exp(-(edge/.074)**2)
    luminance += .04 * np.random.default_rng(37).normal(size=(h,w))
    weight = np.clip((.686-u)*32, 0, 1) * np.clip((.48-abs(v-.5))*7, 0, 1)
    pixels = np.ones((h,w,4), dtype='f')
    pixels[:,:,:3] = (1 - weight * (1 - np.clip(luminance,.12,1)))[:,:,None]
    img = bpy.data.images.new('Carp-scales', width=w, height=h, alpha=False)
    img.pixels.foreach_set(pixels.ravel())
    img.update()
    img.pack()
    return img


def carp():
    skin = material('Copper and silver', .14, .36, scales())
    fish = Part('Carp', skin)
    # x, half girth, lower & upper outline in the sagittal plane.
    sections = [(-.251,.012,-.026,.024),(-.223,.018,-.036,.034),(-.19,.021,-.039,.035),
        (-.151,.029,-.047,.045),(-.102,.042,-.069,.064),(-.04,.057,-.083,.089),
        (.026,.067,-.1,.116),(.09,.073,-.111,.131),(.145,.071,-.111,.138),
        (.189,.069,-.103,.129),(.23,.065,-.093,.11),(.262,.061,-.082,.095),
        (.284,.056,-.071,.084),(.314,.047,-.061,.069),(.343,.038,-.052,.043),
        (.37,.026,-.041,.016),(.384,.016,-.031,-.003)]
    rings = []
    for x, width, low, high in sections:
        ring = []
        for a in angles(20):
            mid = .5*(high + low)
            h = sin(a)
            z = mid + h*.5*(high - low)
            y = width * cos(a) * (1-.095*h)
            belly, side, back = rgb(0xfff1cd), rgb(0xd8ad66), rgb(0x48493b)
            shade = mix(side, back if h>0 else belly, abs(h)**1.1)
            ring.append(fish.point((x, y, z), shade, ((x+.259)/.735, .5+.42*h)))
        rings.append(ring)
    fish.solid(rings, True)

    # Fin rays are a corrugated two-sided membrane. Paired vertices at both
    # edges keep a thin silhouette in overhead views without alpha overdraw.
    def fin(root, end, outline, rays, axis=(0,1,0), tint=0xb76131):
        ray_color, membrane = rgb(0xe5b06f), rgb(tint)
        coords = [Vector(p) for p in outline]
        ribs = []
        for i in range(rays*2+1):
            u = i/(rays*2)
            j = min(len(coords)-2,int(u*(len(coords)-1)))
            dst = coords[j].lerp(coords[j+1],u*(len(coords)-1)-j)
            src = Vector(root).lerp(Vector(end),u)
            color = membrane if i%2 else mix(membrane,ray_color,.51)
            rib = []
            for side, t in ((1,0),(1,.56),(1,1),(-1,1),(-1,.56),(-1,0)):
                p = src.lerp(dst,t)
                p.x -= t*(1-t)*.025
                p += Vector(axis) * side * (.0009 + .003*(1-t)) * (1 if i%2 else 1.55)
                rib.append(fish.point(p, mix(color, rgb(0x522d21), .48*t**5)))
            ribs.append(rib)
        fish.solid(ribs, True)

    fin((-.233,0,-.026),(-.233,0,.026), [(-.394,0,-.115),(-.372,0,-.092),
        (-.345,0,-.065),(-.321,0,-.041),(-.31,0,-.018),(-.306,0,0),(-.312,0,.024),
        (-.329,0,.05),(-.357,0,.078),(-.396,0,.114),(-.414,0,.142)], 20)
    fin((-.147,0,.037),(.155,0,.12), [(-.202,0,.075),(-.114,0,.104),
        (-.06,0,.125),(.016,0,.15),(.048,0,.174),(.064,0,.222),(.084,0,.204)], 14, tint=0x76513b)
    fin((-.143,0,-.041),(-.073,0,-.063), [(-.199,0,-.096),(-.172,0,-.117),(-.129,0,-.122)], 5)
    for s in (-1,1):
        fin((.014,s*.025,-.081),(.068,s*.029,-.076),[(-.092,s*.069,-.117),
             (-.055,s*.071,-.141),(-.027,s*.064,-.139)],5,axis=(0,s,1))
        fin((.173,s*.051,-.061),(.214,s*.055,-.02),[(.071,s*.108,-.111),
             (.079,s*.131,-.092),(.123,s*.152,-.065)],8,axis=(0,s,1))
        # Operculum, a curved dark gill syphon and layered iris with catchlight.
        fish.ellipsoid((.257,s*.045,.003),(.052,.019,.071),0xc29c69)
        fish.tube([(.242,s*.058,.061),(.219,s*.063,.03),(.216,s*.065,-.006),
                   (.222,s*.062,-.036),(.247,s*.047,-.064)],.0025,0x623e2c,6)
        for y, r, color in ((.046,.022,0x453529),(.051,.018,0xffc556),(.056,.012,0x151c1c)):
            fish.ellipsoid((.309,s*y,.027),(r,.008,r),color,10)
        fish.ellipsoid((.313,s*.063,.032),(.003,.002,.003),WHITE,6)
        # Two pairs of barbels extending back from the downturned lips.
        for length in (.039,.075):
            fish.tube([(.37,s*.019,-.027),(.36,s*.029,-.038),
                      (.37-length*.54,s*.042,-.065),(.37-length,s*.056,-.071)],.0023,0xaa7146,5)
    fish.ellipsoid((.383,0,-.025),(.012,.024,.009),0x542820)
    for z in (-.035,-.014):
        fish.ellipsoid((.38,0,z),(.017,.025,.009),0xc1805c)
    fish.build(textured=True)


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    DEST.mkdir(parents=True, exist_ok=True)
    original = bpy.context.scene
    for build in (aerator, probe, carp):
        scene = original if build is aerator else bpy.data.scenes.new(build.__name__)
        scene.name = build.__name__
        bpy.context.window.scene = scene
        build()
        bpy.context.view_layer.update()
        bpy.ops.export_scene.gltf(filepath=str(DEST / (scene.name + '.glb')), use_active_scene=True,
                                  export_vertex_color='ACTIVE', export_format='GLB', export_animations=False,
                                  export_cameras=False, export_lights=False, export_yup=True)
    bpy.context.window.scene = original
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.shading.color_type = 'VERTEX'
            area.spaces.active.region_3d.view_distance = 4
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / 'equipment.blend'), compress=True)


if __name__ == '__main__':
    export()
