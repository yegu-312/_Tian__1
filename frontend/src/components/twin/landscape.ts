import * as T from 'three'

const TAU = Math.PI * 2

/** 只在场景创建时布景，固定种子让镜头复位和重新打开时的植被位置一致。 */
export function buildLandscape(oak: T.Group): T.Group {
  const site = new T.Group()
  let seed = 766
  const random = () => ((seed = 16807 * seed % 2147483647) / 2147483647)
  const range = (low: number, high: number) => low + random() * (high - low)
  const transform = new T.Object3D()
  const trees: T.Matrix4[] = []
  const shades: T.Color[] = []

  function plant(x: number, z: number, size: number) {
    transform.position.set(x, .79, z)
    transform.rotation.set(0, random() * TAU, 0)
    transform.scale.set(size, size * range(.86, 1.12), size)
    transform.updateMatrix()
    trees.push(transform.matrix.clone())
    shades.push(new T.Color(range(.62, 1.18), range(.76, 1.09), range(.58, 1.05)))
  }
  // 近处树列避开管理房、泵站和南侧的默认机位。外层林带打散天际线。
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) plant(side * range(24, 29), i * 4.9 - 18 + random(), range(.64, 1.1))
  }
  for (let i = 0; i < 11; i++) plant(-21 + i * 4.25 + random(), -range(22, 29), range(.75, 1.33))
  for (let i = 0; i < 41; i++) {
    const angle = (i + random() * .59) * TAU / 41
    const radius = range(46, 59)
    plant(Math.sin(angle) * radius, Math.cos(angle) * radius, range(.89, 1.59))
  }
  oak.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const grove = new T.InstancedMesh(node.geometry, node.material, trees.length)
    grove.name = node.name
    grove.castShadow = true
    grove.receiveShadow = true
    trees.forEach((matrix, index) => {
      grove.setMatrixAt(index, matrix)
      grove.setColorAt(index, shades[index])
    })
    site.add(grove)
  })

  const grass = new T.InstancedMesh(blades(), new T.MeshLambertMaterial({
    vertexColors: true, side: T.DoubleSide,
  }), 2100)
  let count = 0
  function tuft(x: number, y: number, z: number, height: number) {
    transform.position.set(x, y, z)
    transform.rotation.y = random() * TAU
    transform.scale.set(height * range(.73, 1.38), height, height)
    transform.updateMatrix()
    grass.setMatrixAt(count, transform.matrix)
    grass.setColorAt(count++, new T.Color(range(.58, 1.26), range(.65, 1.1), range(.55, 1.14)))
  }
  // 芦苇分簇生长于近水线。护坡外移 1.3 m 对应抬升 0.8 m。
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const centre = range(-5.6, 5.6)
      for (let j = 0; j < 22; j++) {
        const d = range(-.20, .04)
        tuft(side * (16 + d), d * .8 / 1.3 - .05, centre + range(-.82, .82), range(.31, .94))
      }
    }
    for (let i = 0; i < 390; i++) {
      const z = range(-12, 15)
      tuft(side * (18.93 + 4.2 * random() ** 3), .766, z, range(.09, .51))
      const x = range(-18, 18)
      const avoid = side < 0 && ((x > -15 && x < -2) || (x > 5 && x < 11))
      tuft(x, .768, side * ((avoid ? 18.8 : 13) + 6.5 * random() ** 3), range(.11, .44))
    }
  }
  grass.count = count
  grass.receiveShadow = true
  grass.name = 'MeadowTufts'
  site.add(grass, hills())
  return site
}

/** 一个草簇仅 18 个三角面，根部深、尖端浅，双向可见。 */
function blades() {
  const vertices: number[] = [], colors: number[] = [], faces: number[] = []
  for (let i = 0; i < 6; i++) {
    const x = Math.cos(i * 2.4), z = Math.sin(i * 2.4), k = 5 * i
    const height = .71 + .3 * Math.cos(i * 1.9)
    for (const [reach, h, w] of [[.03, 0, .032], [.14, .54, .024], [.36, 1, 0]]) {
      for (const sign of w ? [-1, 1] : [1]) {
        vertices.push(x * reach + sign * w * z, height * h, z * reach - sign * w * x)
        colors.push(.035 + .29 * h, .066 + .39 * h, .009 + .06 * h)
      }
    }
    faces.push(k, k+1, k+2, k+2, k+1, k+3, k+2, k+3, k+4)
  }
  return colouredMesh(vertices, faces, colors)
}

/** 三层连续山脊与草地交叠，由场景的雾和日照统一着色。 */
function hills() {
  const vertices: number[] = [], colors: number[] = [], faces: number[] = []
  const segments = 320
  const tint = new T.Color()
  const palettes = [0x446943, 0x3e6756, 0x507072]
  for (let layer = 0; layer < 3; layer++) {
    const base = vertices.length / 3
    for (let row = 0; row <= 6; row++) {
      for (let i = 0; i < segments; i++) {
        const a = i * TAU / segments, p = a + layer * 2.134
        const folds = Math.sin(p * 6) + .53 * Math.sin(13 * p) + .31 * Math.sin(25 * p) + .14 * Math.sin(51 * p)
        const radius = 42 + layer * 20 + (row * 5.4) + 3 * Math.sin(p * 8) + 2.1 * Math.cos(p * 15)
        const rise = (11 + layer * 7 + 4.6 * folds) * (row === 6 ? .5 : row / 5)
        const texture = Math.sin(107 * a + row) * .45 + Math.sin(17 * a + row * 1.7) * .8
        vertices.push(radius * Math.cos(a), rise + texture - 1, radius * Math.sin(a))
        tint.setHex(palettes[layer]).multiplyScalar(.91 + .17 * texture + .08 * folds)
        colors.push(tint.r, tint.g, tint.b)
        if (row < 6) {
          const v = base + row * segments + i, w = base + row * segments + (i + 1) % segments
          faces.push(v, w, v + segments, w, w + segments, v + segments)
        }
      }
    }
  }
  const mountains = new T.Mesh(colouredMesh(vertices, faces, colors), new T.MeshLambertMaterial({ vertexColors: true }))
  mountains.name = 'MountainRidges'
  return mountains
}

function colouredMesh(vertices: number[], faces: number[], colors: number[]) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}
