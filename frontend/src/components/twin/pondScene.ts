import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { daylightAt, visualDepth, type TwinState } from '@/utils/pondTwin'
import { CameraRig, type Device, type View } from './camera'
import { buildLandscape } from './landscape'
import { PondWater, PROBE, AERATOR, SECTION_Z } from './water'
import { Shoal } from './shoal'
import { Spray } from './spray'

export type Quality = 'low' | 'medium' | 'high'
const presets = {
  low: { dpr: .8, mirror: 320, fps: 30 },
  medium: { dpr: 1, mirror: 640, fps: 45 },
  high: { dpr: 1.6, mirror: 1024, fps: 60 },
}
export interface Anchor { device: Device; x: number; y: number }
interface SceneEvents {
  progress(percent: number, label: string): void
  pick(view: View): void
  interrupt(view: View): void
  anchors(points: Anchor[]): void
  failed(error: Error): void
}

function disposeTree(root: T.Object3D) {
  const textures = new Set<T.Texture>()
  root.traverse(node => {
    if (!(node instanceof T.Mesh || node instanceof T.Points)) return
    node.geometry.dispose()
    if (node instanceof T.InstancedMesh) node.dispose()
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value)
      material.dispose()
    }
  })
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
    texture.dispose()
  }
}

function skyDome() {
  return new T.Mesh(new T.SphereGeometry(240, 40, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { sun: { value: new T.Vector3() }, day: { value: 1 } },
    vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
      uniform float day;
      uniform vec3 sun;
      void main(){
        vec3 v=normalize(ray);
        vec3 blue=mix(vec3(.79,.92,.98),vec3(.05,.33,.75),smoothstep(.0,.68,v.y));
        float dir=max(dot(sun,v),0.);
        vec3 col=mix(vec3(.006,.023,.076),blue,day);
        col+=vec3(1.,.72,.40)*(pow(dir,14.)*.32+pow(dir,1024.)*3.)*day;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
}

export class PondTwinScene {
  private readonly scene = new T.Scene()
  private readonly rig: CameraRig
  private readonly renderer: T.WebGLRenderer
  private readonly sky = skyDome()
  private readonly fog = new T.Fog(0xcbddeb, 25, 125)
  private readonly sun = new T.DirectionalLight(0xffefd7)
  private readonly fill = new T.HemisphereLight(0xe3f5ff, 0xa8a07b)
  private readonly water = new PondWater()
  private readonly spray = new Spray()
  private readonly lamps: T.MeshStandardMaterial[] = []
  private readonly rotors: T.Object3D[] = []
  private readonly devices = new Map<Device, T.Group>()
  private readonly section = new T.Plane(new T.Vector3(0, 0, -1), 150)
  private readonly resize: ResizeObserver
  private shoal!: Shoal
  private beacon!: T.MeshStandardMaterial
  private data: TwinState | null = null
  private overrideHour: number | null = null
  private stress = 0
  private spin = 0
  private light = 1
  private time = 0
  private last = 0
  private lastAnchors = 0
  private lastShadow = -1
  private frame = 0
  private ready = false
  private disposed = false
  private fps = 45
  private readonly down = new T.Vector2()
  private readonly ray = new T.Raycaster()
  private readonly point = new T.Vector3()

  constructor(private host: HTMLElement, private events: SceneEvents, quality: Quality) {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
    if (!context) throw new Error('当前浏览器无法启用 WebGL 2，请检查硬件加速设置。')
    const renderer = this.renderer = new T.WebGLRenderer({ canvas, context })
    // 部分集显只有普通颜色缓冲区，改用 8 位反射贴图以免水面变黑。
    if (!context.getExtension('EXT_color_buffer_float') && !context.getExtension('EXT_color_buffer_half_float')) {
      this.water.surface.getRenderTarget().texture.type = T.UnsignedByteType
    }
    renderer.debug.onShaderError = (gl, program, vs, fs) => {
      console.error(gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs))
      throw new Error('当前显卡未能编译三维材质，请切换浏览器或更新驱动。')
    }
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.02
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.localClippingEnabled = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = .037
    this.sun.shadow.bias = -.00035
    Object.assign(this.sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: .5, far: 115 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.scene.fog = this.fog
    this.spray.group.position.copy(AERATOR)
    this.scene.add(this.sky, this.sun, this.fill, this.spray.group, this.water.group)
    this.rig = new CameraRig(canvas, events.interrupt)
    canvas.addEventListener('pointerdown', this.startPick)
    canvas.addEventListener('pointerup', this.endPick)
    canvas.addEventListener('webglcontextlost', this.lost)
    host.append(canvas)
    this.setQuality(quality)
    this.resize = new ResizeObserver(this.fit)
    this.resize.observe(host)
    document.addEventListener('visibilitychange', this.sync)
  }

  async load() {
    const loader = new GLTFLoader()
    let count = 0
    const read = async (name: string, label: string) => {
      const asset = await loader.loadAsync(`/twin/${name}.glb`)
      if (this.disposed) disposeTree(asset.scene)
      else {
        this.scene.add(asset.scene)
        this.events.progress(8 + ++count * 12, label + '已加载')
      }
      return asset.scene
    }
    this.events.progress(8, '读取本地三维资源')
    const [farm, oak, aerator, probe, carp] = await Promise.all([
      read('farm', '养殖场'), read('oak', '植被'), read('aerator', '增氧设备'), read('probe', '监测浮标'), read('carp', '鱼群'),
    ])
    if (this.disposed) return
    this.shoal = new Shoal(carp)
    const trees = buildLandscape(oak)
    this.scene.remove(carp, oak)
    this.scene.add(this.shoal.mesh, trees)
    this.devices.set('aerator', aerator)
    this.devices.set('probe', probe)
    aerator.position.copy(AERATOR)
    probe.position.copy(PROBE)
    for (const name of ['RotorLeft', 'RotorRight']) {
      const wheel = aerator.getObjectByName(name)
      if (!wheel) throw new Error('增氧机模型缺少叶轮 ' + name)
      this.rotors.push(wheel)
    }
    const beacon = probe.getObjectByName('Beacon')
    if (!(beacon instanceof T.Mesh)) throw new Error('监测浮标缺少指示灯')
    this.beacon = beacon.material
    for (const root of [farm, trees, aerator, probe]) root.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      node.castShadow = node.name !== 'MountainRidges'
      node.receiveShadow = true
      const material = node.material
      if (root === farm || root === trees) material.clippingPlanes = [this.section]
      if (material.name === 'LampGlass' || material.name === 'Windows') this.lamps.push(material)
      if (material.map) material.map.anisotropy = 4
    })
    this.events.progress(74, '预编译光照、水面与鱼群材质')
    this.draw(0, true)
    await this.renderer.compileAsync(this.scene, this.rig.camera)
    if (this.disposed) return
    for (const [i, key] of (['dive', 'slice', 'aerator', 'home'] as const).entries()) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      if (this.disposed) return
      this.events.progress(80 + i * 5, '准备水下、剖面与设备镜头')
      this.rig.move(key, true)
      this.draw(0, key !== 'home')
    }
    this.ready = true
    this.events.progress(100, '场景就绪')
    this.sync()
  }

  update(data: TwinState | null, hour: number | null, avgDepth: number | null) {
    const depth = visualDepth(avgDepth)
    if (depth !== this.rig.depth) {
      this.rig.depth = depth
      if (this.rig.view === 'dive') this.rig.move('dive', true)
    }
    if (!this.data || !data) {
      this.stress = data?.stress ?? 0
      this.spin = Number(data?.aeratorOn ?? false)
      this.light = daylightAt(hour ?? data?.pondHour ?? 12)
    }
    this.data = data
    this.overrideHour = hour
  }

  move(key: View) { this.rig.move(key) }

  setQuality(quality: Quality) {
    const { dpr, mirror, fps } = presets[quality]
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, dpr))
    this.water.setQuality(mirror)
    this.fps = fps
    this.fit()
  }

  private fit = () => {
    const { clientWidth: w, clientHeight: h } = this.host
    if (w && h) {
      this.rig.resize(w, h)
      this.renderer.setSize(w, h, false)
    }
  }

  private lighting(daylight: number, hour: number, dive: boolean) {
    const angle = Math.PI * (hour - 6) / 12
    this.sun.position.set(Math.cos(angle) * 32 - 16, 18 + daylight * 33, 24)
    this.sun.intensity = .46 + 2.45 * daylight
    this.sun.color.set(0xb0cfff).lerp(new T.Color(0xffeed6), daylight)
    this.fill.intensity = .72 + daylight * 1.02
    this.fill.color.set(0x6a9bea).lerp(new T.Color(0xe4f4ff), daylight)
    this.sky.material.uniforms.sun.value.copy(this.sun.position).normalize()
    this.sky.material.uniforms.day.value = daylight
    this.fog.color.set(0x203957).lerp(new T.Color(0xd9ecf6), daylight)
    if (dive) this.fog.color.set(0x267e78).multiplyScalar(.34 + .66 * daylight)
    this.fog.near = dive ? .65 : 23
    this.fog.far = dive ? 13 : 125
    for (const lamp of this.lamps) {
      lamp.emissive.setHex(0xffb465)
      lamp.emissiveIntensity = (1 - daylight) ** 3 * (lamp.name === 'Windows' ? .64 : 3)
    }
    this.beacon.emissive.set(this.data?.level === 'bad' ? 0xff3027 : this.data?.level === 'warn' ? 0xffa31a : 0x20ffcd)
    this.beacon.emissiveIntensity = 1.8 + Math.sin(3.7 * this.time)
  }

  private draw(dt: number, warmUp = false) {
    this.time += dt
    this.rig.step(dt)
    const { camera, depth, view } = this.rig
    const hour = this.overrideHour ?? this.data?.pondHour ?? 12
    const k = 1 - Math.exp(-dt * 2.6)
    this.light += (daylightAt(hour) - this.light) * k
    this.stress += ((this.data?.stress ?? 0) - this.stress) * k
    this.spin += (Number(this.data?.aeratorOn ?? false) - this.spin) * k
    const spin = warmUp ? 1 : this.spin
    const underwater = camera.position.y < 0
    this.section.constant = view === 'slice' ? SECTION_Z : 150
    this.lighting(this.light, hour, underwater)
    for (const wheel of this.rotors) wheel.rotation.x -= dt * spin * 7
    this.devices.get('probe')!.position.y = .02 * Math.sin(this.time * 1.57)
    this.water.step(this.time, this.light, this.stress, spin, this.sun.position, depth, this.section.constant)
    this.shoal.step(dt, this.time, this.stress, depth, spin, underwater)
    this.spray.step(this.time, spin, this.light, depth)
    if (this.time - this.lastShadow > (spin > .05 ? .12 : .65) || !dt) {
      this.renderer.shadowMap.needsUpdate = true
      this.lastShadow = this.time
    }
    this.renderer.render(this.scene, camera)
    if (this.ready && this.time - this.lastAnchors > .04) {
      const points: Anchor[] = []
      if (view === 'home') {
        for (const [device, model] of this.devices) {
          const p = this.point.copy(model.position)
          p.y += device === 'probe' ? 1.57 : .97
          p.project(camera)
          if (Math.abs(p.z) < 1 && Math.abs(p.x) < .85 && Math.abs(p.y) < .72) {
            points.push({ device, x: (p.x + 1) * 50, y: (1 - p.y) * 50 })
          }
        }
      }
      this.events.anchors(points)
      this.lastAnchors = this.time
    }
  }

  private startPick = (e: PointerEvent) => { this.down.set(e.clientX, e.clientY) }
  private endPick = (e: PointerEvent) => {
    if (!this.ready || this.rig.view === 'dive' || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) return
    const rect = this.host.getBoundingClientRect()
    this.ray.setFromCamera(new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2), this.rig.camera)
    for (const [key, device] of this.devices) {
      if (this.ray.intersectObject(device, true).length) {
        this.events.pick(key)
        return
      }
    }
  }

  private lost = (event: Event) => {
    event.preventDefault()
    this.events.failed(new Error('显卡资源已被浏览器回收，请重载场景。'))
  }
  private animate = (now: number) => {
    const elapsed = now - this.last
    if (elapsed >= 1000 / this.fps - 1) {
      this.last = now
      try { this.draw(Math.min(elapsed * .001, .06)) }
      catch (error) {
        this.events.failed(error instanceof Error ? error : new Error(String(error)))
        return
      }
    }
    this.frame = requestAnimationFrame(this.animate)
  }
  private sync = () => {
    cancelAnimationFrame(this.frame)
    if (this.ready && !document.hidden) {
      this.last = 0
      this.frame = requestAnimationFrame(this.animate)
    }
  }

  dispose() {
    this.ready = false
    this.disposed = true
    this.sync()
    this.resize.disconnect()
    document.removeEventListener('visibilitychange', this.sync)
    const canvas = this.renderer.domElement
    canvas.removeEventListener('webglcontextlost', this.lost)
    canvas.removeEventListener('pointerdown', this.startPick)
    canvas.removeEventListener('pointerup', this.endPick)
    this.rig.dispose()
    this.water.dispose()
    this.sun.shadow.dispose()
    disposeTree(this.scene)
    this.renderer.dispose()
    canvas.remove()
  }
}
