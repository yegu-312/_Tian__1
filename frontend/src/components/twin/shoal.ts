import * as THREE from 'three'
import { fishDepth } from '@/utils/pondTwin'

/** 以米为单位的等弧长游线，给探杆、转子和水下镜头留净空。鱼群数量仅用于示意。 */
function lane(count: number, speed: number, depthBias: number, points: [number, number][]) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true)
  return { path, length: path.getLength(), count, speed, depthBias, distance: 0 }
}

// 鱼鼻朝本地 +X。位移波由躯干向尾尖传递，按位移的一阶导数同步调整法线。
const FLEX = /* glsl */ `
  #include <beginnormal_vertex>
  float seed = float(gl_InstanceID) * 2.39996;
  float t = max(0.0, 0.19 - position.x);
  float wave = uBeat * (1.0 + 0.09 * sin(seed)) + seed - t * 6.5;
  float sway = 0.33 * t * t * sin(wave);
  objectNormal.x += objectNormal.z * (0.66 * t * sin(wave) - 2.145 * t * t * cos(wave));
`

export class Shoal {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly body = new THREE.Object3D()
  private readonly ahead = new THREE.Vector3()
  private readonly beat = { value: 0 }
  private readonly lanes = [
    lane(16, 0.85, -0.075, [[0, 4.24], [5, 4.84], [10, 2], [10, -2.8], [4.6, -5.4],
      [-3, -5.85], [-10.4, -3.8], [-10, 2.8], [-5, 4.75]]),
    lane(14, -0.64, 0.083, [[0, 3.24], [4.9, 3.81], [8.7, 1.6], [8, -2.2], [4.4, -4.3],
      [-2.8, -4.65], [-8.8, -2.8], [-8.6, 1.92], [-5, 3.75]]),
    lane(10, 0.53, -0.017, [[0, 0.27], [3.6, -1.31], [6.7, -1.87], [4.1, -3.1],
      [-1.3, -3.46], [-6.9, -2.12], [-5, 0.2]]),
  ]

  constructor(carp: THREE.Group) {
    const source = carp.getObjectByName('Carp')
    if (!(source instanceof THREE.Mesh) || !(source.material instanceof THREE.MeshStandardMaterial)) {
      throw new Error('鱼群模型缺少 Carp 网格或标准材质')
    }
    const { geometry, material } = source
    material.emissive.set(0x947f5a)
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uBeat = this.beat
      shader.vertexShader = 'uniform float uBeat;\n' + shader.vertexShader
        .replace('#include <beginnormal_vertex>', FLEX)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sway;')
    }
    const count = this.lanes.reduce((n, group) => n + group.count, 0)
    this.mesh = new THREE.InstancedMesh(geometry, material, count)
    this.mesh.name = 'Shoal'
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.body.rotation.order = 'YXZ'
    for (let i = 0; i < count; i++) {
      const silver = 0.5 + 0.5 * Math.sin(i * 13.9)
      this.mesh.setColorAt(i, new THREE.Color(1.38 - 0.55 * silver, 1.08, 0.86 + silver * 0.83))
    }
  }

  step(dt: number, time: number, stress: number, depth: number, spin: number, underwater: boolean) {
    const activity = 1 - 0.56 * stress + 0.12 * spin * stress
    this.beat.value += dt * (4.5 + 5 * activity)
    const targetDepth = fishDepth(stress)
    this.mesh.material.emissiveIntensity = underwater ? 0.23 : 0.035
    let index = 0
    for (const group of this.lanes) {
      const { path, speed, count, length, depthBias } = group
      group.distance = (group.distance + dt * speed * activity + length) % length
      for (let i = 0; i < count; i++, index++) {
        const seed = index * 2.4
        const phase = time * 0.73 + seed
        // 相邻游鱼间距随时间轻微浮动，归一化弧长避免急弯处出现聚团或跳帧。
        const u = (1 + (group.distance + 0.16 * Math.sin(phase)) / length + (i + 0.19 * Math.sin(seed)) / count) % 1
        const pos = path.getPointAt(u, this.body.position)
        const delta = path.getPointAt((1 + u + Math.sign(speed) * 0.005) % 1, this.ahead).sub(pos).normalize()
        const drift = 0.135 * Math.sin(phase * 0.9)
        pos.x += delta.z * drift
        pos.z -= delta.x * drift
        const scale = 0.84 + 0.19 * Math.cos(seed)
        const layer = depthBias + 0.084 * Math.sin(seed) + 0.044 * Math.sin(phase)
        pos.y = -Math.max(0.25 * scale + 0.025, depth * (targetDepth + layer * (1 - stress)))
        this.body.rotation.set(0.07 * Math.cos(phase), -Math.atan2(delta.z, delta.x), 0.18 * stress - 0.055 * Math.cos(phase))
        this.body.scale.setScalar(scale)
        this.body.updateMatrix()
        this.mesh.setMatrixAt(index, this.body.matrix)
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

