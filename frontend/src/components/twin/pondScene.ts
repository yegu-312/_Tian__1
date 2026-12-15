import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fishDepth, mixRgb, waterColor, type Rgb, type TwinState } from '@/utils/pondTwin'

export type ProbeKey = 'do' | 'temp' | 'ph'

export interface ProbeAnchor {
  key: ProbeKey
  x: number
  y: number
  visible: boolean
}

export interface PondSceneOptions {
  lowPower: boolean
  onPick: (key: ProbeKey) => void
  onAnchors: (anchors: ProbeAnchor[]) => void
}

/** 鱼塘为椭圆：长半轴、短半轴、水深（场景单位） */
const RX = 4
const RZ = 2.6
const DEPTH = 1.2
const FLOOR_RATIO = 0.82
const GROUND_HALF_X = 6.5
const GROUND_HALF_Z = 4.5

/** 增氧机位置：x、z、朝向 */
const AERATOR_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [-1.9, 0.9, 0.5],
  [2.0, -0.8, -0.4],
]
const PROBE_SPOTS: ReadonlyArray<{ key: ProbeKey; x: number; z: number; color: number }> = [
  { key: 'do', x: -0.4, z: -1.4, color: 0x22bed0 },
  { key: 'temp', x: 2.8, z: 0.9, color: 0xe65e63 },
  { key: 'ph', x: -3.0, z: -0.3, color: 0x6b6fd8 },
]

const MAX_SPIN = 7
const SPLASH_PER_AERATOR = 120
const ANOXIC_BOTTOM: Rgb = [0.07, 0.1, 0.08]
const ANCHOR_INTERVAL_MS = 100
const PICK_TOLERANCE_PX = 5

const WATER_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec2 uAer[2];
  uniform float uAerMix;
  varying vec3 vPos;
  varying vec3 vNormal;

  float wave(vec2 p) {
    float w = sin(p.x * 1.6 + uTime * 1.1) * 0.018
            + sin(p.y * 2.3 - uTime * 1.4) * 0.012
            + sin((p.x + p.y) * 3.1 + uTime * 2.0) * 0.006;
    for (int i = 0; i < 2; i++) {
      float d = distance(p, uAer[i]);
      w += uAerMix * 0.03 * sin(d * 9.0 - uTime * 7.0) * exp(-d * 1.1);
    }
    return w;
  }

  void main() {
    vec3 p = position;
    p.y += wave(p.xz);
    float e = 0.03;
    float hx = wave(p.xz + vec2(e, 0.0)) - wave(p.xz - vec2(e, 0.0));
    float hz = wave(p.xz + vec2(0.0, e)) - wave(p.xz - vec2(0.0, e));
    vNormal = normalize(vec3(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)));
    vPos = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const WATER_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLight;
  uniform vec2 uRadii;
  uniform vec3 uSunDir;
  varying vec3 vPos;
  varying vec3 vNormal;

  void main() {
    vec2 q = vPos.xz / uRadii;
    float r = dot(q, q);
    if (r > 1.0) discard;
    vec3 n = normalize(vNormal);
    vec3 viewDir = normalize(cameraPosition - vPos);
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
    float spec = pow(max(dot(reflect(-uSunDir, n), viewDir), 0.0), 60.0) * uLight;
    vec3 night = vec3(0.03, 0.07, 0.15);
    vec3 base = mix(uColor * 0.3 + night, uColor, 0.2 + 0.8 * uLight);
    vec3 sky = mix(vec3(0.12, 0.18, 0.34), vec3(0.78, 0.9, 0.97), uLight);
    vec3 color = base + fresnel * sky * 0.5 + spec * vec3(1.0, 0.95, 0.8);
    float edge = smoothstep(0.82, 1.0, r);
    gl_FragColor = vec4(color, mix(0.7, 0.9, edge));
  }
`

const WALL_VERTEX = /* glsl */ `
  varying float vT;
  void main() {
    vT = position.y / ${DEPTH.toFixed(2)} + 0.5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const WALL_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform float uLight;
  varying float vT;
  void main() {
    vec3 color = mix(uBottom, uTop, smoothstep(0.0, 1.0, vT));
    gl_FragColor = vec4(color * (0.3 + 0.7 * uLight), 1.0);
  }
`

interface Fish {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  phase: number
  depthOffset: number
  scale: number
}

interface Aerator {
  wheel: THREE.Group
  x: number
  z: number
}

function toColor(rgb: Rgb): THREE.Color {
  return new THREE.Color(rgb[0], rgb[1], rgb[2])
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function lerpAngle(from: number, to: number, t: number): number {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + diff * Math.min(1, t)
}

export class PondTwinScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
  private readonly controls: OrbitControls
  private readonly options: PondSceneOptions

  private readonly sun = new THREE.DirectionalLight(0xfff4e0, 1.2)
  private readonly hemi = new THREE.HemisphereLight(0xdff3ff, 0x5a6b4a, 0.8)
  private readonly waterUniforms = {
    uTime: { value: 0 },
    uAer: { value: AERATOR_SPOTS.map(([x, z]) => new THREE.Vector2(x, z)) },
    uAerMix: { value: 0 },
    uColor: { value: new THREE.Color() },
    uLight: { value: 1 },
    uRadii: { value: new THREE.Vector2(RX, RZ) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  }
  private readonly wallUniforms = {
    uTop: { value: new THREE.Color() },
    uBottom: { value: new THREE.Color() },
    uLight: { value: 1 },
  }

  private readonly aerators: Aerator[] = []
  private readonly probes: THREE.Group[] = []
  private readonly probeLamps: THREE.MeshStandardMaterial[] = []
  private readonly fishMesh: THREE.InstancedMesh
  private readonly fish: Fish[] = []
  private readonly splash: THREE.Points
  private readonly splashVel: Float32Array
  private readonly splashLife: Float32Array

  private readonly dummy = new THREE.Object3D()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly projected = new THREE.Vector3()

  /** 目标值来自实时数据，当前值逐帧平滑逼近，避免每 3 秒跳变一次 */
  private target: TwinState | null = null
  private stress = 0
  private daylight = 1
  private spin = 0

  private width = 1
  private height = 1
  private time = 0
  private last = 0
  private lastAnchor = 0
  private frame = 0
  private running = false
  private downX = 0
  private downY = 0

  constructor(container: HTMLElement, options: PondSceneOptions) {
    this.options = options
    this.renderer = new THREE.WebGLRenderer({
      antialias: !options.lowPower,
      alpha: true,
      powerPreference: options.lowPower ? 'low-power' : 'high-performance',
    })
    this.renderer.setPixelRatio(options.lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x000000, 0)
    container.appendChild(this.renderer.domElement)

    this.camera.position.set(0, 6.5, 9.5)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.minDistance = 6
    this.controls.maxDistance = 15
    this.controls.minPolarAngle = 0.35
    this.controls.maxPolarAngle = 1.2
    this.controls.autoRotate = !options.lowPower
    this.controls.autoRotateSpeed = 0.4
    this.controls.target.set(0, -0.3, 0)
    this.controls.addEventListener('start', this.stopAutoRotate)

    this.scene.add(this.hemi, this.sun)
    this.buildTerrain()
    this.buildWater()
    this.buildAerators()
    this.buildProbes()
    this.buildReeds(options.lowPower ? 18 : 42)
    this.fishMesh = this.buildFish(options.lowPower ? 36 : 72)
    const splash = this.buildSplash()
    this.splash = splash.points
    this.splashVel = splash.vel
    this.splashLife = splash.life

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp)
  }

  update(state: TwinState) {
    if (!this.target) {
      this.stress = state.stress
      this.daylight = state.daylight
      this.spin = state.aeratorOn ? MAX_SPIN : 0
    }
    this.target = state
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.camera.aspect = this.width / this.height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(this.width, this.height, false)
  }

  /** 卡片滚出视口或页面隐藏时暂停渲染 */
  setActive(active: boolean) {
    if (active === this.running) return
    this.running = active
    if (active) {
      this.last = performance.now()
      this.frame = requestAnimationFrame(this.animate)
    } else {
      cancelAnimationFrame(this.frame)
    }
  }

  dispose() {
    this.setActive(false)
    this.controls.removeEventListener('start', this.stopAutoRotate)
    this.controls.dispose()
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp)
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      mesh.geometry?.dispose()
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(material)) material.forEach((m) => m.dispose())
      else material?.dispose()
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  // ---------- 构建 ----------

  private buildTerrain() {
    const outline = new THREE.Shape()
    outline.moveTo(-GROUND_HALF_X, -GROUND_HALF_Z)
    outline.lineTo(GROUND_HALF_X, -GROUND_HALF_Z)
    outline.lineTo(GROUND_HALF_X, GROUND_HALF_Z)
    outline.lineTo(-GROUND_HALF_X, GROUND_HALF_Z)
    outline.closePath()
    const hole = new THREE.Path()
    hole.absellipse(0, 0, RX, RZ, 0, Math.PI * 2, true, 0)
    outline.holes.push(hole)

    const groundGeo = new THREE.ShapeGeometry(outline, 96)
    groundGeo.rotateX(-Math.PI / 2)
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ color: 0x9fcb86 }))
    ground.position.y = 0.02

    // 只保留四个侧面，做成「沙盘切面」，顶面让给地表与塘口
    const skirtHeight = DEPTH + 0.22
    const soil = new THREE.MeshLambertMaterial({ color: 0x8a6c4c })
    const hidden = new THREE.MeshBasicMaterial({ visible: false })
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(GROUND_HALF_X * 2, skirtHeight, GROUND_HALF_Z * 2),
      [soil, soil, hidden, hidden, soil, soil],
    )
    skirt.position.y = 0.02 - skirtHeight / 2

    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, FLOOR_RATIO, DEPTH, 96, 1, true),
      new THREE.ShaderMaterial({
        uniforms: this.wallUniforms,
        vertexShader: WALL_VERTEX,
        fragmentShader: WALL_FRAGMENT,
        side: THREE.BackSide,
      }),
    )
    wall.scale.set(RX, 1, RZ)
    wall.position.y = -DEPTH / 2

    const floorGeo = new THREE.CircleGeometry(1, 64)
    floorGeo.rotateX(-Math.PI / 2)
    const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ color: 0x5d5440 }))
    floor.scale.set(RX * FLOOR_RATIO, 1, RZ * FLOOR_RATIO)
    floor.position.y = -DEPTH

    this.scene.add(ground, skirt, wall, floor)
  }

  private buildWater() {
    const geometry = new THREE.PlaneGeometry(RX * 2, RZ * 2, 160, 104)
    geometry.rotateX(-Math.PI / 2)
    const water = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.waterUniforms,
        vertexShader: WATER_VERTEX,
        fragmentShader: WATER_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    )
    water.renderOrder = 1
    this.scene.add(water)
  }

  private buildAerators() {
    const float = new THREE.MeshLambertMaterial({ color: 0xf2f5f7 })
    const motor = new THREE.MeshLambertMaterial({ color: 0x168fdb })
    const paddle = new THREE.MeshLambertMaterial({ color: 0xe8a23a })

    for (const [x, z, yaw] of AERATOR_SPOTS) {
      const group = new THREE.Group()
      for (const side of [-1, 1]) {
        const pontoon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 16), float)
        pontoon.rotation.z = Math.PI / 2
        pontoon.position.set(0, 0.04, side * 0.26)
        group.add(pontoon)
      }
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.22), motor)
      box.position.set(0, 0.22, 0)
      group.add(box)

      const wheel = new THREE.Group()
      wheel.position.set(0, 0.12, 0)
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), float)
      axle.rotation.z = Math.PI / 2
      wheel.add(axle)
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.03), paddle)
        blade.position.set(0, Math.cos(angle) * 0.14, Math.sin(angle) * 0.14)
        blade.rotation.x = angle
        wheel.add(blade)
      }
      group.add(wheel)
      group.position.set(x, 0, z)
      group.rotation.y = yaw
      this.scene.add(group)
      this.aerators.push({ wheel, x, z })
    }
  }

  private buildProbes() {
    const body = new THREE.MeshLambertMaterial({ color: 0xffffff })
    const pole = new THREE.MeshLambertMaterial({ color: 0x9aa9b5 })
    for (const spot of PROBE_SPOTS) {
      const group = new THREE.Group()
      group.userData.key = spot.key
      const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 20), body)
      buoy.position.y = 0.05
      const lampMaterial = new THREE.MeshStandardMaterial({
        color: spot.color,
        emissive: spot.color,
        emissiveIntensity: 0.4,
      })
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), lampMaterial)
      lamp.position.y = 0.17
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6), pole)
      rod.position.y = -0.42
      // 放大的隐形拾取体，探头本身太小，直接点很难点中
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false }),
      )
      hit.position.y = 0.1
      group.add(buoy, lamp, rod, hit)
      group.position.set(spot.x, 0, spot.z)
      this.scene.add(group)
      this.probes.push(group)
      this.probeLamps.push(lampMaterial)
    }
  }

  private buildReeds(count: number) {
    const geometry = new THREE.ConeGeometry(0.035, 0.5, 5)
    geometry.translate(0, 0.25, 0)
    const reeds = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color: 0x5f9a4c }), count)
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2)
      const ring = rand(1.03, 1.16)
      this.dummy.position.set(Math.cos(angle) * RX * ring, 0.02, Math.sin(angle) * RZ * ring)
      this.dummy.rotation.set(rand(-0.15, 0.15), 0, rand(-0.15, 0.15))
      this.dummy.scale.setScalar(rand(0.6, 1.4))
      this.dummy.updateMatrix()
      reeds.setMatrixAt(i, this.dummy.matrix)
    }
    this.scene.add(reeds)
  }

  private buildFish(count: number): THREE.InstancedMesh {
    const body = new THREE.SphereGeometry(1, 12, 8)
    body.scale(0.16, 0.06, 0.045)
    const tail = new THREE.ConeGeometry(0.05, 0.09, 4)
    tail.rotateZ(Math.PI / 2)
    tail.scale(1, 1, 0.3)
    tail.translate(-0.19, 0, 0)
    // SphereGeometry 带 index、ConeGeometry 也带 index，属性集合一致才能合并
    const geometry = mergeGeometries([body, tail])
    if (!geometry) throw new Error('鱼体几何合并失败')
    body.dispose()
    tail.dispose()

    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color: 0xffffff }), count)
    const color = new THREE.Color()
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2)
      const r = Math.sqrt(Math.random()) * 0.7
      this.fish.push({
        x: Math.cos(angle) * RX * r,
        z: Math.sin(angle) * RZ * r,
        y: -DEPTH * fishDepth(0),
        heading: rand(0, Math.PI * 2),
        speed: rand(0.35, 0.6),
        phase: rand(0, Math.PI * 2),
        depthOffset: rand(-1, 1),
        scale: rand(0.8, 1.25),
      })
      color.setHSL(rand(0.05, 0.1), rand(0.45, 0.7), rand(0.45, 0.6))
      mesh.setColorAt(i, color)
    }
    this.scene.add(mesh)
    return mesh
  }

  private buildSplash() {
    const total = SPLASH_PER_AERATOR * AERATOR_SPOTS.length
    const positions = new Float32Array(total * 3).fill(-50)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.05,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    )
    points.frustumCulled = false
    points.renderOrder = 2
    this.scene.add(points)
    return { points, vel: new Float32Array(total * 3), life: new Float32Array(total) }
  }

  // ---------- 逐帧 ----------

  private animate = () => {
    if (!this.running) return
    this.frame = requestAnimationFrame(this.animate)
    const now = performance.now()
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    this.time += dt

    this.step(dt)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)

    if (now - this.lastAnchor > ANCHOR_INTERVAL_MS) {
      this.lastAnchor = now
      this.emitAnchors()
    }
  }

  private step(dt: number) {
    const target = this.target
    if (!target) return
    const k = 1 - Math.exp(-dt * 1.5)
    this.stress += (target.stress - this.stress) * k
    this.daylight += (target.daylight - this.daylight) * k
    this.spin += ((target.aeratorOn ? MAX_SPIN : 0) - this.spin) * (1 - Math.exp(-dt * 0.9))
    const spinRatio = this.spin / MAX_SPIN

    this.applyLighting(target.pondHour)
    this.applyWater(spinRatio)
    for (const aerator of this.aerators) aerator.wheel.rotation.x += this.spin * dt
    this.stepSplash(dt, spinRatio)
    this.stepFish(dt, spinRatio)
    this.stepProbes()
  }

  private applyLighting(hour: number) {
    const light = this.daylight
    const angle = ((hour - 6) / 12) * Math.PI
    this.sun.position.set(Math.cos(angle) * 8, Math.max(Math.sin(angle) * 8, 0.6), 3)
    this.sun.intensity = 0.15 + 1.35 * light
    this.hemi.intensity = 0.35 + 0.6 * light
    this.hemi.color.setRGB(0.2 + 0.68 * light, 0.27 + 0.68 * light, 0.45 + 0.55 * light)
    this.waterUniforms.uSunDir.value.copy(this.sun.position).normalize()
  }

  private applyWater(spinRatio: number) {
    const top = waterColor(this.stress)
    const bottom = mixRgb([top[0] * 0.45, top[1] * 0.45, top[2] * 0.45], ANOXIC_BOTTOM, 0.3 + 0.7 * this.stress)
    const light = 0.2 + 0.8 * this.daylight
    this.waterUniforms.uTime.value = this.time
    this.waterUniforms.uAerMix.value = spinRatio
    this.waterUniforms.uColor.value.copy(toColor(top))
    this.waterUniforms.uLight.value = light
    this.wallUniforms.uTop.value.copy(toColor(top))
    this.wallUniforms.uBottom.value.copy(toColor(bottom))
    this.wallUniforms.uLight.value = light
  }

  private stepSplash(dt: number, spinRatio: number) {
    const attr = this.splash.geometry.getAttribute('position') as THREE.BufferAttribute
    const pos = attr.array as Float32Array
    const vel = this.splashVel
    for (let i = 0; i < this.splashLife.length; i++) {
      const j = i * 3
      this.splashLife[i] -= dt
      if (this.splashLife[i] <= 0) {
        if (spinRatio > 0.15 && Math.random() < spinRatio) {
          const aerator = this.aerators[Math.floor(i / SPLASH_PER_AERATOR)]
          pos[j] = aerator.x + rand(-0.3, 0.3)
          pos[j + 1] = 0.05
          pos[j + 2] = aerator.z + rand(-0.3, 0.3)
          vel[j] = rand(-0.6, 0.6)
          vel[j + 1] = rand(0.8, 1.8) * spinRatio
          vel[j + 2] = rand(-0.6, 0.6)
          this.splashLife[i] = rand(0.4, 0.9)
        } else {
          pos[j + 1] = -50
        }
        continue
      }
      vel[j + 1] -= 4.5 * dt
      pos[j] += vel[j] * dt
      pos[j + 1] += vel[j + 1] * dt
      pos[j + 2] += vel[j + 2] * dt
      if (pos[j + 1] < 0) this.splashLife[i] = 0
    }
    attr.needsUpdate = true
  }

  /** 简化群游：随机游走 + 边界回拉；缺氧时减速上浮、聚向增氧机，即「浮头」 */
  private stepFish(dt: number, spinRatio: number) {
    const stress = this.stress
    const depth = fishDepth(stress)
    const limitX = RX * FLOOR_RATIO
    const limitZ = RZ * FLOOR_RATIO

    this.fish.forEach((f, i) => {
      f.heading += Math.sin(this.time * 0.7 + f.phase * 3) * 0.8 * dt

      const q = (f.x / limitX) ** 2 + (f.z / limitZ) ** 2
      if (q > 0.7) f.heading = lerpAngle(f.heading, Math.atan2(-f.z, -f.x), dt * (q - 0.7) * 8)

      if (stress > 0.3 && spinRatio > 0.2) {
        const near = this.aerators[i % this.aerators.length]
        f.heading = lerpAngle(f.heading, Math.atan2(near.z - f.z, near.x - f.x), dt * stress * 0.8)
      }

      const speed = f.speed * (1 - 0.55 * stress)
      f.x += Math.cos(f.heading) * speed * dt
      f.z += Math.sin(f.heading) * speed * dt
      const targetY = -DEPTH * Math.min(0.92, depth + f.depthOffset * 0.18 * (1 - stress))
      f.y += (targetY - f.y) * (1 - Math.exp(-dt * 1.2))

      const wag = Math.sin(this.time * (8 + 4 * f.speed) + f.phase) * 0.18
      this.dummy.position.set(f.x, f.y, f.z)
      this.dummy.rotation.order = 'YXZ'
      this.dummy.rotation.set(0, -f.heading + wag, stress * 0.5)
      this.dummy.scale.setScalar(f.scale)
      this.dummy.updateMatrix()
      this.fishMesh.setMatrixAt(i, this.dummy.matrix)
    })
    this.fishMesh.instanceMatrix.needsUpdate = true
  }

  private stepProbes() {
    const glow = 0.4 + 1.6 * (1 - this.daylight)
    this.probes.forEach((probe, i) => {
      probe.position.y = Math.sin(this.time * 1.4 + i * 2) * 0.015
      this.probeLamps[i].emissiveIntensity = glow
    })
  }

  private emitAnchors() {
    const anchors = this.probes.map((probe) => {
      this.projected.set(probe.position.x, 0.45, probe.position.z).project(this.camera)
      return {
        key: probe.userData.key as ProbeKey,
        x: ((this.projected.x + 1) / 2) * this.width,
        y: ((1 - this.projected.y) / 2) * this.height,
        visible: this.projected.z < 1,
      }
    })
    this.options.onAnchors(anchors)
  }

  // ---------- 交互 ----------

  private stopAutoRotate = () => {
    this.controls.autoRotate = false
  }

  private onPointerDown = (event: PointerEvent) => {
    this.downX = event.clientX
    this.downY = event.clientY
  }

  /** 拖拽旋转视角时不算点击 */
  private onPointerUp = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - this.downX, event.clientY - this.downY) > PICK_TOLERANCE_PX) return
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObjects(this.probes, true)[0]
    if (!hit) return
    let node: THREE.Object3D | null = hit.object
    while (node && !node.userData.key) node = node.parent
    if (node) this.options.onPick(node.userData.key as ProbeKey)
  }
}
