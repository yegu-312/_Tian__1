import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export type Device = 'aerator' | 'probe'
export type View = 'home' | Device | 'dive' | 'slice' | 'tour'
const tour: Exclude<View, 'tour'>[] = ['home', 'aerator', 'probe', 'dive', 'home']

/** 所有机位共用同一台相机与控制器，巡航过程中拖动即可接手。 */
export class CameraRig {
  readonly camera = new T.PerspectiveCamera(45, 1, 0.055, 430)
  private readonly orbit: OrbitControls
  private readonly from = new T.Vector3()
  private readonly aim = new T.Vector3()
  private readonly to = new T.Vector3()
  private readonly target = new T.Vector3()
  private duration = 0
  private elapsed = 0
  private leg = 0
  private cruising = false
  private manual = false
  view: Exclude<View, 'tour'> = 'home'
  depth = 2.6

  constructor(canvas: HTMLCanvasElement, private onInterrupt: (view: View) => void) {
    this.orbit = new OrbitControls(this.camera, canvas)
    this.orbit.enablePan = false
    this.orbit.addEventListener('start', this.interrupt)
    this.move('home', true)
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height
    this.camera.fov = T.MathUtils.clamp(45 * Math.sqrt(1.72 / this.camera.aspect), 40, 75)
    this.camera.updateProjectionMatrix()
  }

  private interrupt = () => {
    if (this.cruising) this.onInterrupt(this.view)
    this.cruising = false
    this.manual = true
    this.duration = 0
  }

  move(key: View, instant = false) {
    this.leg = 0
    this.cruising = key === 'tour'
    this.focus(key === 'tour' ? 'home' : key, instant)
  }

  private focus(view: typeof this.view, instant = false) {
    this.manual = false
    this.view = view
    const dive = view === 'dive', slice = view === 'slice'
    const controls = this.orbit
    controls.enabled = !slice
    controls.minPolarAngle = dive ? 1.53 : .22
    controls.maxPolarAngle = dive ? 1.66 : 1.46
    controls.minDistance = dive ? 3 : view === 'home' ? 5 : 2.4
    controls.maxDistance = dive ? 7.8 : 39
    this.from.copy(this.camera.position)
    this.aim.copy(controls.target)
    this.elapsed = 0
    this.duration = instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : this.cruising ? 3.6 : 1.05
    switch (view) {
      case 'home': this.to.set(10, 13.5, 23); this.target.set(0, .15, -1.1); break
      case 'aerator': this.to.set(6.55, 1.96, 6.5); this.target.set(3.8, .46, 1.5); break
      case 'probe': this.to.set(-2.5, 1.58, 4.84); this.target.set(-5, .74, 2.2); break
      case 'dive': this.to.set(0, -this.depth * .48, 5.7); this.target.set(0, -this.depth * .5, -2); break
      case 'slice': this.to.set(0, 3.3, 23); this.target.set(0, -.65, 3); break
    }
    if (!this.duration) this.interpolate(1)
  }

  private interpolate(k: number) {
    this.camera.position.lerpVectors(this.from, this.to, k)
    this.orbit.target.lerpVectors(this.aim, this.target, k)
    this.camera.lookAt(this.orbit.target)
  }

  step(dt: number) {
    this.elapsed += dt
    if (this.cruising && this.elapsed > 8) {
      this.leg = (this.leg + 1) % tour.length
      this.focus(tour[this.leg])
    }
    if (this.duration > 0) {
      this.interpolate(T.MathUtils.smootherstep(this.elapsed, 0, this.duration))
      if (this.elapsed >= this.duration) this.duration = 0
    } else if (this.cruising && this.view !== 'dive') {
      this.camera.position.sub(this.orbit.target).applyAxisAngle(T.Object3D.DEFAULT_UP, dt * .055).add(this.orbit.target)
      this.camera.lookAt(this.orbit.target)
    } else if (this.manual) this.orbit.update()
  }

  dispose() {
    this.orbit.removeEventListener('start', this.interrupt)
    this.orbit.dispose()
  }
}
