import * as THREE from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import type { DemGrid, GeoCollection } from '@/assets/geo'
import type { RegionStat } from '@/utils/screenRegions'
import {
  buildRegionShapes,
  collectBoundarySegments,
  createProjection,
  regionAnchor,
  shapeSegments,
  type MapBounds,
  type MapProjection,
  type RegionShape,
  type Segment,
  type XY,
} from '@/utils/screenGeo'
import {
  buildTerrainField,
  paintTerrain,
  regionIndexAt,
  terrainHeight,
  type TerrainField,
} from './terrain'

export type MapLevel = 'province' | 'city'

/** 底座下沿高度；地表最低处为 0，侧壁从这里一直包到真实地形边缘 */
const BASE_Y = -0.1
/** 最高山体在场景中的抬升量，市级地图范围小，略加大以保留起伏 */
const RELIEF: Record<MapLevel, number> = { province: 0.15, city: 0.17 }
const GRID_SEGMENTS = 360
const PICK_STEP = 4
const CAMERA_ELEVATION = 52
const WALL_STREAKS = 9

export interface MapLabelAnchor {
  adcode: string
  name: string
  stat: RegionStat
  x: number
  y: number
}

interface RegionEntry {
  id: number
  adcode: string
  name: string
  shape: RegionShape
  anchor: XY
  stat: RegionStat
}

interface CachedTerrain {
  field: TerrainField
  colors: Uint8Array
}

interface Disposable {
  dispose(): void
}

const terrainCache = new Map<string, CachedTerrain>()

const TERRAIN_VERTEX = /* glsl */ `
  uniform sampler2D regionMap;
  uniform float hoverId;
  uniform float hoverMix;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    if (hoverId > 0.5 && hoverMix > 0.01) {
      float id = floor(texture2D(regionMap, uv).r * 255.0 + 0.5);
      float hovered = 1.0 - step(0.5, abs(id - hoverId));
      pos.y += hovered * hoverMix * 0.022;
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

/** 区域编号图逐像素裁出省/市轮廓，并按编号给悬停、选中区域提亮 */
const TERRAIN_FRAGMENT = /* glsl */ `
  uniform sampler2D colorMap;
  uniform sampler2D regionMap;
  uniform float hoverId;
  uniform float hoverMix;
  uniform float selectId;
  uniform float pulse;
  varying vec2 vUv;

  void main() {
    float id = floor(texture2D(regionMap, vUv).r * 255.0 + 0.5);
    if (id < 0.5) discard;

    vec3 color = texture2D(colorMap, vUv).rgb;
    float selected = 1.0 - step(0.5, abs(id - selectId));
    float hovered = (1.0 - step(0.5, abs(id - hoverId))) * hoverMix * (1.0 - selected);
    color *= 1.0 + hovered * 0.14 + selected * (0.2 + pulse * 0.05);
    color += vec3(0.0, 0.018, 0.024) * (hovered + selected * 1.3);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

function emptyStat(adcode: string, name: string): RegionStat {
  return {
    adcode,
    name,
    approved: 0,
    pending: 0,
    warnings: 0,
    pendingCreate: 0,
    pendingDispose: 0,
  }
}

/** 侧壁竖向渐变：顶边亮青，向下沉入深海蓝，并带少量竖向流光 */
function createSideTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas 2D，无法生成地图侧壁纹理')

  const gradient = context.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#b4ffff')
  gradient.addColorStop(0.08, '#3fd6f2')
  gradient.addColorStop(0.3, '#0d77b4')
  gradient.addColorStop(0.68, '#043a72')
  gradient.addColorStop(1, '#021638')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 256)

  for (let index = 0; index < 18; index += 1) {
    const x = (index * 37) % 64
    context.fillStyle = `rgba(130, 245, 255, ${0.03 + (index % 3) * 0.014})`
    context.fillRect(x, 0, 1 + (index % 2), 256)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

function createShadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas 2D，无法生成地图投影')

  const gradient = context.createRadialGradient(128, 128, 12, 128, 128, 124)
  gradient.addColorStop(0, 'rgba(0, 12, 30, 0.62)')
  gradient.addColorStop(0.55, 'rgba(0, 16, 38, 0.34)')
  gradient.addColorStop(1, 'rgba(0, 20, 45, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function loadTerrain(
  mapName: string,
  shapes: RegionShape[],
  projection: MapProjection,
  dem: DemGrid,
): CachedTerrain {
  const cached = terrainCache.get(mapName)
  if (cached) return cached
  const field = buildTerrainField(shapes, projection, dem)
  const terrain = { field, colors: paintTerrain(field) }
  terrainCache.set(mapName, terrain)
  return terrain
}

export class ScreenMapScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
  private readonly contentGroup = new THREE.Group()
  private readonly selectionGroup = new THREE.Group()
  private readonly entries = new Map<string, RegionEntry>()
  private readonly entryById: RegionEntry[] = []
  private readonly stats = new Map<string, RegionStat>()
  private readonly sideTexture: THREE.Texture
  private readonly wallMaterial: THREE.MeshBasicMaterial
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly clock = new THREE.Clock()
  private readonly lineMaterials: LineMaterial[] = []
  private readonly contentResources: Disposable[] = []
  private readonly selectionResources: Disposable[] = []

  private field: TerrainField | null = null
  private relief = RELIEF.province
  private gridCell = 0.01
  private terrainMaterial: THREE.ShaderMaterial | null = null
  private pickMesh: THREE.Mesh | null = null
  private selectionGlow: LineMaterial | null = null
  private selectedCode: string | null = null
  private hoverCode: string | null = null
  private hoverMix = 0
  private width = 1
  private height = 1
  private frame = 0
  private disposed = false
  private cameraFocus = new THREE.Vector3()
  private cameraTransition: { frame: number; resolve: (completed: boolean) => void } | null = null

  constructor(container: HTMLElement) {
    this.width = Math.max(1, container.clientWidth)
    this.height = Math.max(1, container.clientHeight)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(this.width, this.height, false)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(this.renderer.domElement)

    this.scene.add(this.contentGroup, this.selectionGroup)
    this.sideTexture = createSideTexture()
    this.wallMaterial = new THREE.MeshBasicMaterial({
      map: this.sideTexture,
      side: THREE.DoubleSide,
      toneMapped: false,
    })

    this.frame = requestAnimationFrame(this.animate)
  }

  setData(geo: GeoCollection, mapName: string, level: MapLevel, dem: DemGrid) {
    this.clearContent()

    const projection = createProjection(geo)
    const shapes = buildRegionShapes(geo.features, projection).filter(
      (shape) => shape.polygons.length > 0,
    )
    const terrain = loadTerrain(mapName, shapes, projection, dem)
    this.field = terrain.field
    this.relief = RELIEF[level]
    this.gridCell = Math.max(projection.bounds.width, projection.bounds.height) / GRID_SEGMENTS

    shapes.forEach((shape, index) => {
      const adcode = String(shape.feature.properties.adcode)
      const name = shape.feature.properties.name
      const entry: RegionEntry = {
        id: index + 1,
        adcode,
        name,
        shape,
        anchor: regionAnchor(shape, projection),
        stat: this.stats.get(adcode) ?? emptyStat(adcode, name),
      }
      this.entries.set(adcode, entry)
      this.entryById.push(entry)
    })

    const { all, outer } = collectBoundarySegments(shapes)
    this.buildTerrainMesh(terrain)
    this.buildWalls(outer)
    this.buildBoundaryLines(all, outer)
    this.buildShadow(projection.bounds)
    this.setSelected(this.selectedCode)
    this.applyHover()
    this.fitCamera()
    this.renderer.render(this.scene, this.camera)
  }

  setStats(stats: RegionStat[]) {
    this.stats.clear()
    for (const stat of stats) this.stats.set(stat.adcode, stat)
    for (const entry of this.entries.values()) {
      entry.stat = this.stats.get(entry.adcode) ?? emptyStat(entry.adcode, entry.name)
    }
  }

  setSelected(code: string | null) {
    this.selectedCode = code
    this.clearSelection()

    const entry = code ? this.entries.get(code) : undefined
    if (this.terrainMaterial) this.terrainMaterial.uniforms.selectId.value = entry?.id ?? 0
    if (!entry) return

    const segments = shapeSegments(entry.shape)
    const glow = this.createLineMaterial(this.selectionResources, {
      color: 0x3fe8ff,
      linewidth: 7,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
    })
    const core = this.createLineMaterial(this.selectionResources, {
      color: 0x9cf6ff,
      linewidth: 1.8,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    })
    this.selectionGlow = glow
    this.addLines(segments, glow, this.selectionGroup, this.selectionResources, 5, this.draped(0.008))
    this.addLines(segments, core, this.selectionGroup, this.selectionResources, 6, this.draped(0.01))
  }

  setHover(code: string | null) {
    if (this.hoverCode === code) return
    this.hoverCode = code
    this.hoverMix = 0
    this.applyHover()
  }

  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    for (const material of this.lineMaterials) material.resolution.set(width, height)
    this.fitCamera()
    this.renderer.render(this.scene, this.camera)
  }

  getLabels(): MapLabelAnchor[] {
    this.camera.updateMatrixWorld()
    const vector = new THREE.Vector3()
    return this.entryById.map((entry) => {
      vector
        .set(entry.anchor[0], this.heightAt(entry.anchor) + 0.015, -entry.anchor[1])
        .project(this.camera)
      return {
        adcode: entry.adcode,
        name: entry.name,
        stat: entry.stat,
        x: (vector.x * 0.5 + 0.5) * this.width,
        y: (-vector.y * 0.5 + 0.5) * this.height,
      }
    })
  }

  /** 正交相机下屏幕横向每像素对应的实地千米数；地图数据尚未就绪时为 null */
  kmPerPixel(): number | null {
    if (!this.field) return null
    return (((this.camera.right - this.camera.left) / this.width) * this.field.metersPerUnit) / 1000
  }

  flyToRegion(adcode: string, onUpdate: () => void) {
    const entry = this.entries.get(adcode)
    if (!entry || entry.shape.polygons.length === 0) return Promise.resolve(false)

    this.cancelCameraTransition()
    const points = entry.shape.polygons.flatMap((polygon) => polygon.outer)
    const minX = Math.min(...points.map(([x]) => x))
    const maxX = Math.max(...points.map(([x]) => x))
    const minY = Math.min(...points.map(([, y]) => y))
    const maxY = Math.max(...points.map(([, y]) => y))
    const focus = new THREE.Vector3((minX + maxX) / 2, (BASE_Y + this.relief) / 2, -(minY + maxY) / 2)
    const elevation = THREE.MathUtils.degToRad(CAMERA_ELEVATION)
    const direction = new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation))

    const framingCamera = this.camera.clone()
    framingCamera.position.copy(focus).addScaledVector(direction, 12)
    framingCamera.lookAt(focus)
    framingCamera.updateMatrixWorld()

    const corner = new THREE.Vector3()
    let halfWidth = 0
    let halfHeight = 0
    for (const [x, z] of points) {
      for (const y of [BASE_Y, this.relief]) {
        corner.set(x, y, -z).applyMatrix4(framingCamera.matrixWorldInverse)
        halfWidth = Math.max(halfWidth, Math.abs(corner.x))
        halfHeight = Math.max(halfHeight, Math.abs(corner.y))
      }
    }

    const availableWidth = (this.camera.right - this.camera.left) / 2
    const availableHeight = (this.camera.top - this.camera.bottom) / 2
    const targetZoom = Math.min(availableWidth / halfWidth, availableHeight / halfHeight) * 0.9
    const startFocus = this.cameraFocus.clone()
    const startZoom = this.camera.zoom
    const startedAt = performance.now()
    const duration = 850

    return new Promise<boolean>((resolve) => {
      const transition = { frame: 0, resolve }
      this.cameraTransition = transition

      const animate = (now: number) => {
        if (this.cameraTransition !== transition) return
        const progress = Math.min((now - startedAt) / duration, 1)
        const eased = progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2

        this.cameraFocus.lerpVectors(startFocus, focus, eased)
        this.camera.zoom = startZoom + (targetZoom - startZoom) * eased
        this.camera.position.copy(this.cameraFocus).addScaledVector(direction, 12)
        this.camera.lookAt(this.cameraFocus)
        this.camera.updateProjectionMatrix()
        onUpdate()

        if (progress === 1) {
          this.cameraTransition = null
          resolve(true)
          return
        }
        transition.frame = requestAnimationFrame(animate)
      }

      transition.frame = requestAnimationFrame(animate)
    })
  }

  pick(clientX: number, clientY: number): RegionStat | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (!this.pickMesh || !this.field || !rect.width || !rect.height) return null

    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.camera.updateMatrixWorld()
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObject(this.pickMesh, false)[0]
    if (!hit) return null
    const id = regionIndexAt(this.field, hit.point.x, -hit.point.z)
    return id ? this.entryById[id - 1].stat : null
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.cancelCameraTransition()
    this.clearContent()
    this.wallMaterial.dispose()
    this.sideTexture.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private animate = () => {
    if (this.disposed) return
    const delta = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime
    const pulse = (Math.sin(elapsed * 2.4) + 1) / 2

    this.hoverMix += (1 - this.hoverMix) * Math.min(1, delta * 10)
    if (this.terrainMaterial) {
      this.terrainMaterial.uniforms.hoverMix.value = this.hoverMix
      this.terrainMaterial.uniforms.pulse.value = pulse
    }
    if (this.selectionGlow) this.selectionGlow.opacity = 0.08 + pulse * 0.08

    this.renderer.render(this.scene, this.camera)
    this.frame = requestAnimationFrame(this.animate)
  }

  private heightAt(point: XY) {
    if (!this.field) return 0
    return this.relief * terrainHeight(this.field, point[0], point[1])
  }

  private hoverLiftAt(point: XY) {
    if (!this.field || !this.hoverCode || this.hoverMix < 0.01) return 0
    const entry = this.entries.get(this.hoverCode)
    if (!entry) return 0
    const id = regionIndexAt(this.field, point[0], point[1])
    return id === entry.id ? this.hoverMix * 0.022 : 0
  }

  private draped(lift: number) {
    return (point: XY) => this.heightAt(point) + lift + this.hoverLiftAt(point)
  }

  private applyHover() {
    const entry = this.hoverCode ? this.entries.get(this.hoverCode) : undefined
    if (this.terrainMaterial) this.terrainMaterial.uniforms.hoverId.value = entry?.id ?? 0
    this.renderer.domElement.style.cursor = entry ? 'pointer' : 'default'
  }

  private fitCamera() {
    if (!this.field) return
    this.cancelCameraTransition()
    const aspect = this.width / this.height
    const { minX, maxX, minY, maxY } = this.field.bounds
    const target = new THREE.Vector3((minX + maxX) / 2, (BASE_Y + this.relief) / 2, -(minY + maxY) / 2)
    this.cameraFocus.copy(target)
    const elevation = THREE.MathUtils.degToRad(CAMERA_ELEVATION)
    const direction = new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation))
    this.camera.position.copy(target).addScaledVector(direction, 12)
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(target)
    this.camera.updateMatrixWorld()

    const inverse = this.camera.matrixWorldInverse
    const corner = new THREE.Vector3()
    let halfWidth = 0
    let halfHeight = 0
    for (const x of [minX, maxX]) {
      for (const y of [BASE_Y, this.relief]) {
        for (const z of [-maxY, -minY]) {
          corner.set(x, y, z).applyMatrix4(inverse)
          halfWidth = Math.max(halfWidth, Math.abs(corner.x))
          halfHeight = Math.max(halfHeight, Math.abs(corner.y))
        }
      }
    }

    const visibleHalfHeight = Math.max(halfHeight, halfWidth / aspect) * 1.16
    this.camera.left = -visibleHalfHeight * aspect
    this.camera.right = visibleHalfHeight * aspect
    this.camera.top = visibleHalfHeight
    this.camera.bottom = -visibleHalfHeight
    this.camera.zoom = 1
    this.camera.updateProjectionMatrix()
  }

  private cancelCameraTransition() {
    if (!this.cameraTransition) return
    cancelAnimationFrame(this.cameraTransition.frame)
    this.cameraTransition.resolve(false)
    this.cameraTransition = null
  }

  /** 规则网格按真实高程抬升；只保留覆盖区域的格子，轮廓由片元着色器按编号图精确裁切 */
  private createGridGeometry(cols: number, rows: number) {
    const field = this.field as TerrainField
    const { minX, minY, width, height } = field.bounds
    const vertexCount = (cols + 1) * (rows + 1)
    const positions = new Float32Array(vertexCount * 3)
    const uvs = new Float32Array(vertexCount * 2)
    const inside = new Uint8Array(vertexCount)

    for (let row = 0; row <= rows; row += 1) {
      for (let col = 0; col <= cols; col += 1) {
        const index = row * (cols + 1) + col
        const point: XY = [minX + (col / cols) * width, minY + (row / rows) * height]
        positions[index * 3] = point[0]
        positions[index * 3 + 1] = this.heightAt(point)
        positions[index * 3 + 2] = -point[1]
        uvs[index * 2] = col / cols
        uvs[index * 2 + 1] = row / rows
        inside[index] = regionIndexAt(field, point[0], point[1]) ? 1 : 0
      }
    }

    const indices: number[] = []
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const a = row * (cols + 1) + col
        const b = a + 1
        const c = a + cols + 1
        const d = c + 1
        const centerInside = regionIndexAt(
          field,
          minX + ((col + 0.5) / cols) * width,
          minY + ((row + 0.5) / rows) * height,
        )
        if (!inside[a] && !inside[b] && !inside[c] && !inside[d] && !centerInside) continue
        indices.push(a, b, c, b, d, c)
      }
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeBoundingSphere()
    return geometry
  }

  private buildTerrainMesh(terrain: CachedTerrain) {
    const { field } = terrain
    const colorMap = new THREE.DataTexture(terrain.colors, field.cols, field.rows)
    colorMap.colorSpace = THREE.SRGBColorSpace
    colorMap.magFilter = THREE.LinearFilter
    colorMap.minFilter = THREE.LinearMipmapLinearFilter
    colorMap.generateMipmaps = true
    colorMap.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    colorMap.needsUpdate = true

    const regionMap = new THREE.DataTexture(
      field.regions,
      field.cols,
      field.rows,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    )
    regionMap.unpackAlignment = 1
    regionMap.needsUpdate = true

    this.terrainMaterial = new THREE.ShaderMaterial({
      uniforms: {
        colorMap: { value: colorMap },
        regionMap: { value: regionMap },
        hoverId: { value: 0 },
        hoverMix: { value: 0 },
        selectId: { value: 0 },
        pulse: { value: 0 },
      },
      vertexShader: TERRAIN_VERTEX,
      fragmentShader: TERRAIN_FRAGMENT,
    })

    const longest = Math.max(field.bounds.width, field.bounds.height)
    const cols = Math.max(8, Math.round((GRID_SEGMENTS * field.bounds.width) / longest))
    const rows = Math.max(8, Math.round((GRID_SEGMENTS * field.bounds.height) / longest))
    const surface = this.createGridGeometry(cols, rows)
    const mesh = new THREE.Mesh(surface, this.terrainMaterial)
    mesh.renderOrder = 1
    this.contentGroup.add(mesh)

    const pickGeometry = this.createGridGeometry(
      Math.ceil(cols / PICK_STEP),
      Math.ceil(rows / PICK_STEP),
    )
    this.pickMesh = new THREE.Mesh(pickGeometry)
    this.pickMesh.visible = false
    this.contentGroup.add(this.pickMesh)

    this.contentResources.push(colorMap, regionMap, this.terrainMaterial, surface, pickGeometry)
  }

  /** 外轮廓逐段立起侧壁，顶边贴着真实山体高度，底边统一落在底座 */
  private buildWalls(outer: Segment[]) {
    const positions: number[] = []
    const uvs: number[] = []
    let along = 0

    for (const [a, b] of outer) {
      const topA = this.heightAt(a) + 0.002
      const topB = this.heightAt(b) + 0.002
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const u0 = along * WALL_STREAKS
      const u1 = (along + length) * WALL_STREAKS
      along += length

      positions.push(
        a[0], BASE_Y, -a[1], b[0], BASE_Y, -b[1], b[0], topB, -b[1],
        a[0], BASE_Y, -a[1], b[0], topB, -b[1], a[0], topA, -a[1],
      )
      uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1)
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    const walls = new THREE.Mesh(geometry, this.wallMaterial)
    this.contentGroup.add(walls)
    this.contentResources.push(geometry)
  }

  private buildBoundaryLines(all: Segment[], outer: Segment[]) {
    const resources = this.contentResources
    const group = this.contentGroup
    const base = () => BASE_Y + 0.002

    const border = this.createLineMaterial(resources, {
      color: 0x9dfff0,
      linewidth: 1.1,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
    })
    this.addLines(all, border, group, resources, 2, this.draped(0.004))

    const glowWide = this.createLineMaterial(resources, {
      color: 0x2fdcff,
      linewidth: 14,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
    })
    this.addLines(outer, glowWide, group, resources, 2, this.draped(0.004))

    const glow = this.createLineMaterial(resources, {
      color: 0x52ecff,
      linewidth: 5,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
    })
    this.addLines(outer, glow, group, resources, 3, this.draped(0.005))

    const core = this.createLineMaterial(resources, {
      color: 0xc8fdff,
      linewidth: 1.3,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
    })
    this.addLines(outer, core, group, resources, 4, this.draped(0.006))

    const baseGlow = this.createLineMaterial(resources, {
      color: 0x1fd8ff,
      linewidth: 16,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
    })
    this.addLines(outer, baseGlow, group, resources, 1, base)

    const baseCore = this.createLineMaterial(resources, {
      color: 0x66eaff,
      linewidth: 1.5,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
    })
    this.addLines(outer, baseCore, group, resources, 1, base)
  }

  /** 线段按地形网格间距细分后再贴地，避免长边穿进山体 */
  private addLines(
    segments: Segment[],
    material: LineMaterial,
    group: THREE.Group,
    resources: Disposable[],
    renderOrder: number,
    heightOf: (point: XY) => number,
  ) {
    if (!segments.length) return
    const positions: number[] = []
    for (const [a, b] of segments) {
      const pieces = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / this.gridCell))
      let previous: XY = a
      for (let step = 1; step <= pieces; step += 1) {
        const t = step / pieces
        const next: XY = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        positions.push(
          previous[0], heightOf(previous), -previous[1],
          next[0], heightOf(next), -next[1],
        )
        previous = next
      }
    }

    const geometry = new LineSegmentsGeometry()
    geometry.setPositions(positions)
    resources.push(geometry)

    const line = new LineSegments2(geometry, material)
    line.renderOrder = renderOrder
    group.add(line)
  }

  private createLineMaterial(
    resources: Disposable[],
    parameters: ConstructorParameters<typeof LineMaterial>[0],
  ) {
    const material = new LineMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      ...parameters,
    })
    material.resolution.set(this.width, this.height)
    this.lineMaterials.push(material)
    resources.push(material)
    return material
  }

  private buildShadow(bounds: MapBounds) {
    const texture = createShadowTexture()
    const geometry = new THREE.PlaneGeometry(bounds.width * 1.55, bounds.height * 1.4)
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      toneMapped: false,
    })
    const shadow = new THREE.Mesh(geometry, material)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(
      (bounds.minX + bounds.maxX) / 2,
      BASE_Y - 0.03,
      -(bounds.minY + bounds.maxY) / 2,
    )
    shadow.renderOrder = -1
    this.contentGroup.add(shadow)
    this.contentResources.push(texture, geometry, material)
  }

  private releaseResources(resources: Disposable[]) {
    for (const resource of resources) {
      resource.dispose()
      if (!(resource instanceof LineMaterial)) continue
      const index = this.lineMaterials.indexOf(resource)
      if (index >= 0) this.lineMaterials.splice(index, 1)
    }
    resources.length = 0
  }

  private clearSelection() {
    this.selectionGlow = null
    this.releaseResources(this.selectionResources)
    this.selectionGroup.clear()
  }

  private clearContent() {
    this.clearSelection()
    this.releaseResources(this.contentResources)
    this.contentGroup.clear()
    this.entries.clear()
    this.entryById.length = 0
    this.terrainMaterial = null
    this.pickMesh = null
    this.field = null
  }
}
