import * as THREE from 'three'

// position 是发射点，aSeed 保存稳定的相位、初速度和粒径种子。升力、重力及散射在 GPU 计算。
const vertexShader = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime, uSpin, uDepth, uHeight;
  varying float vAlpha, vBubble;
  varying vec2 vAxis;
  void main() {
    vec3 p = position;
    float phase = aSeed.x;
    float speed = aSeed.y;
    float scatter = aSeed.z * 2.0 - 1.0;
    float size = aSeed.w;
    float width;
    vec3 velocity;
    vBubble = step(position.y, -0.01);
    if (vBubble > 0.5) {
      float climb = fract(phase + uTime * (0.36 + speed * 0.57));
      float current = sin(phase * 127.0 + uTime * 4.0);
      p.y = -0.03 - (1.0 - climb) * min(uDepth * 0.82, 1.65) * (0.3 + speed * 0.7);
      p.x += scatter * (0.15 + climb * 0.43) + current * 0.042;
      p.z += climb * 0.4 + scatter * 0.19 + 0.027 * current;
      width = 0.006 + size * size * 0.028;
      velocity = vec3(0., 1., 0.);
      vAlpha = 0.7 * smoothstep(0.0, 0.1, climb) * (1.0 - smoothstep(0.88, 1.0, climb));
    } else {
      float fine = step(size, 0.52);
      float lift = (1.36 + 2.28 * speed + 0.4 * fine);
      float age = fract(phase + uTime * 4.905 / lift);
      float t = age * lift / 4.905;
      velocity = vec3(scatter * 0.84, lift - 9.81 * t, 1.12 + size + speed * 0.35);
      p.xz += velocity.xz * t * uSpin;
      p.y += (lift - 4.905 * t) * t * uSpin * uSpin;
      width = mix(0.058, 0.009, fine) * (0.62 + 0.6 * size) * (1.0 - 0.48 * age);
      vAlpha = (0.55 + 0.28 * fine) * (1.0 - smoothstep(0.84, 1.0, age));
    }
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    vec2 direction = (mat3(modelViewMatrix) * velocity).xy;
    vAxis = normalize(direction * vec2(1., -1.) + vec2(0.0001));
    float px = width * uHeight * projectionMatrix[1][1] / max(-2.0 * view.z, 0.01);
    gl_PointSize = clamp(px, 1.0, 44.0);
    // 水面材质透明，隔水观察时弱化另一侧的粒子。
    float above = smoothstep(-0.1, 0.1, cameraPosition.y);
    vAlpha *= mix(0.13, 1.0, abs(vBubble - above));
    vAlpha *= uSpin * min(1., px * 0.8) * smoothstep(0.05, 0.36, -view.z);
  }
`

const fragmentShader = /* glsl */ `
  varying float vAlpha, vBubble;
  varying vec2 vAxis;
  uniform float uLight;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r = length(q);
    if (r >= 1.0) discard;
    float shape;
    if (vBubble > 0.5) {
      float rim = smoothstep(0.43, 0.8, r) * (1.0 - smoothstep(0.8, 1.0, r));
      float sparkle = 1.0 - smoothstep(0., 0.46, length(q + vec2(.26, .42)));
      shape = .1 + rim * .64 + sparkle;
    } else {
      vec2 aligned = vec2(dot(q, vAxis), dot(q, vec2(-vAxis.y, vAxis.x)));
      shape = 1.0 - smoothstep(0.17, 1.0, length(aligned * vec2(1., 1.65)));
    }
    vec3 tint = mix(vec3(.3, .55, .78), vec3(1.22, 1.37, 1.41), uLight);
    gl_FragColor = vec4(tint, vAlpha * shape);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export class Spray {
  readonly group = new THREE.Group()
  private readonly uniforms = {
    uSpin: { value: 0 }, uLight: { value: 1 }, uDepth: { value: 1 }, uTime: { value: 0 }, uHeight: { value: 1 },
  }

  constructor() {
    const sprayCount = 2400
    const count = sprayCount + 800
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const wheel = i % 2 === 0 ? 1.08 : -1.08
      const bubble = i >= sprayCount
      positions[i * 3] = wheel + (Math.random() - 0.5) * 0.72
      positions[i * 3 + 1] = bubble ? -0.1 : 0.005
      positions[i * 3 + 2] = bubble ? Math.random() * 0.86 - 0.37 : 0.27 + Math.random() * 0.18
    }
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.34, 0.78), 3.1)
    const cloud = new THREE.Points(geometry, new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, depthWrite: false,
    }))
    const viewport = new THREE.Vector4()
    cloud.onBeforeRender = (renderer) => { this.uniforms.uHeight.value = renderer.getCurrentViewport(viewport).w }
    cloud.renderOrder = 2
    this.group.add(cloud)
  }

  step(time: number, spin: number, daylight: number, depth: number) {
    this.group.visible = spin > 0.02
    this.uniforms.uTime.value = time
    this.uniforms.uSpin.value = spin
    this.uniforms.uDepth.value = depth
    this.uniforms.uLight.value = daylight
  }
}

