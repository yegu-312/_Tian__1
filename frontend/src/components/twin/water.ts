import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { waterColor } from '@/utils/pondTwin'

export const AERATOR = new T.Vector3(3.8, 0, 1.5)
export const PROBE = new T.Vector3(-5, 0, 2.2)
export const SECTION_Z = 7.8

/** 一张无缝的多尺度高度场，同时用于风浪法线、扰动泡沫和塘底纹理。 */
function windMap() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const heights = new Float32Array(size * size)
  const random = () => T.MathUtils.seededRandom()
  for (let cells = 4; cells <= 128; cells *= 2) {
    const values = Float32Array.from({ length: cells * cells }, random)
    const sample = (x: number, y: number) => values[(y % cells) * cells + x % cells]
    for (let j = 0; j < heights.length; j++) {
      const u = (j % size) * cells / size
      const v = Math.floor(j / size) * cells / size
      const x = Math.floor(u), y = Math.floor(v)
      const k = T.MathUtils.smoothstep(u - x, 0, 1)
      const a = T.MathUtils.lerp(sample(x, y), sample(x + 1, y), k)
      const b = T.MathUtils.lerp(sample(x, y + 1), sample(x + 1, y + 1), k)
      heights[j] += (T.MathUtils.lerp(a, b, T.MathUtils.smoothstep(v - y, 0, 1)) - 0.5) / Math.sqrt(cells)
    }
  }
  const encode = (x: number) => T.MathUtils.clamp((x + 1) * 127.5, 0, 255)
  heights.forEach((h, i) => {
    const dx = heights[i % size === size - 1 ? i + 1 - size : i + 1] - h
    const dy = heights[(i + size) % heights.length] - h
    pixels.set([encode(dx * 12), encode(dy * 12), encode(h * 2.3), 255], i * 4)
  })
  const texture = new T.DataTexture(pixels, size, size)
  texture.minFilter = T.LinearMipMapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.wrapT = texture.wrapS = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const vertexShader = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vMirror;
  varying vec3 vWorld;
  uniform float uTime;
  void main(){
    vWorld = (modelMatrix * vec4(position,1.)).xyz;
    vMirror = textureMatrix * vec4(position,1.);
    // 贴近水面时压低远处波峰，避免透明网格沿视线重叠。
    float lift=smoothstep(.08,.28,abs(normalize(cameraPosition-vWorld).y));
    vWorld.y += lift*(.014*sin(vWorld.z*3.7 + vWorld.x + uTime*1.6)
                    + .009*cos(vWorld.x*4. - uTime*2.1));
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
  }
`
const fragmentShader = /* glsl */ `
  uniform sampler2D tDiffuse, uWind;
  uniform float uLight, uTime, uSpin, uSection;
  uniform vec3 uWater, uSun, uWheel;
  varying vec4 vMirror;
  varying vec3 vWorld;
  void main(){
    vec2 p=vWorld.xz;
    vec2 corner=max(abs(p)-vec2(12.,6.),vec2(0.));
    float shore=4.0-length(corner);
    if(shore<-.05 || p.y>uSection) discard;
    vec2 local=p-uWheel.xz;
    local.x=abs(local.x)-1.08;
    float radius=length(local);
    float wave=cos(radius*14.-uTime*7.)*exp(-radius*.78)*uSpin;
    vec3 a=texture2D(uWind,p*vec2(.063,.15)+uTime*vec2(.009,-.02)).rgb;
    vec3 b=texture2D(uWind,p.yx*vec2(.29,.18)+uTime*vec2(.027,.017)).grb;
    vec2 slope=(a.xy+b.xy-1.)*.085+vec2(.007,.024)*sin(p.y*4.+uTime*1.6+p.x);
    slope+=wave*local/max(.1,radius)*.17;
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    vec3 V=normalize(cameraPosition-vWorld);
    float fresnel=pow(1.-clamp(mix(V.y,dot(V,N),.4),0.,1.),3.);
    // 远景与低视角用更柔和的倒影，避免树叶、栏杆的明暗边缘随波纹跳动。
    float distanceFade=smoothstep(6.,26.,distance(cameraPosition,vWorld));
    vec2 uv=clamp(vMirror.xy/vMirror.w+slope*mix(.085,.045,distanceFade),.002,.998);
    vec3 reflected=textureLod(tDiffuse,uv,.8+distanceFade+.6*fresnel).rgb;
    float nearBank=1.-smoothstep(0.,1.8,shore);
    float sunlight=pow(max(0.,dot(reflect(-uSun,N),V)),115.);
    vec3 base=mix(uWater,vec3(.081,.167,.101),nearBank*.48);
    base*= (.8+.35*a.b) * (.16+.84*uLight);
    vec3 col=mix(base,reflected,.09+.53*fresnel);
    col+=sunlight*vec3(.95,.85,.63)*uLight;
    float wake=length(vec2(local.x*1.6,local.y-.42));
    float froth=1.-smoothstep(.06,1.62,wake+(a.b+b.b-1.)*.9);
    col=mix(col,vec3(.78,.94,.95)*(.32+.68*uLight),froth*uSpin*(.6+.4*b.g));
    if(!gl_FrontFacing) col=vec3(.07,.45,.41)*(.3+.7*uLight)*(.61+a.b*.7+sunlight);
    gl_FragColor=vec4(col,gl_FrontFacing ? .82+.12*fresnel-.29*nearBank : 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** 塘底只保留底面和四壁。顶盖与镜像相机的裁剪面共面时，倒影会随视角成片闪烁。 */
function openBedGeometry() {
  const box = new T.BoxGeometry(31, 1, 19)
  const normal = box.getAttribute('normal')
  // BoxGeometry 的各面使用独立顶点，按法线去掉整个 +Y 面。
  const indices = Array.from(box.getIndex()!.array).filter(i => normal.getY(i) !== 1)
  box.clearGroups()
  box.setIndex(indices)
  return box
}

/** 额外截面仅在剖面镜头开启，正面透明，让真实的鱼群、探杆和水底透出。 */
function sectionFace() {
  const face = new T.Mesh(new T.PlaneGeometry(31.2, 1), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying float level;
      void main(){level=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float level;
      void main(){
        gl_FragColor=vec4(mix(vec3(.01,.16,.22),vec3(.13,.67,.69),level),.38);
        if(level>.988)gl_FragColor=vec4(.61,1.,1.,.85);
      }`,
  }))
  face.position.z = SECTION_Z
  face.renderOrder = 3
  return face
}

export class PondWater {
  readonly surface: Reflector
  readonly group = new T.Group()
  private readonly face = sectionFace()
  private readonly uniforms = {
    uWind: { value: windMap() }, uTime: { value: 0 }, uLight: { value: 1 },
    uSpin: { value: 0 }, uSection: { value: 0 }, uWater: { value: new T.Color() },
    uSun: { value: new T.Vector3() }, uWheel: { value: AERATOR },
  }
  private readonly bed = new T.Mesh(openBedGeometry(), new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: this.uniforms,
    vertexShader: `varying vec3 point;
      void main(){point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}`,
    fragmentShader: `
      uniform sampler2D uWind;
      uniform float uTime, uLight, uSection;
      varying vec3 point;
      void main(){
        if(point.z>uSection) discard;
        vec2 p=(point.xz+point.y*.5)*.25;
        vec3 a=texture2D(uWind,p*.46+uTime*.012).rgb;
        vec3 b=texture2D(uWind,p.yx*.63-uTime*.016).rgb;
        float rays=pow(max(0.,1.-abs(a.z-b.z)*3.),10.);
        float silt=texture2D(uWind,p*1.7).b;
        vec3 col=mix(vec3(.021,.085,.067),vec3(.24,.26,.15),silt)*(.6+.5*uLight);
        col+=rays*vec3(.085,.13,.09)*uLight;
        gl_FragColor=vec4(mix(col,vec3(.017,.16,.16),smoothstep(3.,16.,length(cameraPosition-point))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))

  constructor() {
    this.surface = new Reflector(new T.PlaneGeometry(32.2, 20.2, 136, 86), {
      textureWidth: 768, textureHeight: 432, multisample: 0,
      shader: {
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader, fragmentShader,
      },
    })
    const reflection = this.surface.getRenderTarget().texture
    // 动态反射每帧更新，生成 mip 链会在视角变化时产生闪烁。线性采样足够稳定，水面细节由风场法线提供。
    reflection.generateMipmaps = false
    reflection.minFilter = T.LinearFilter
    const material = this.surface.material as T.ShaderMaterial
    Object.assign(material.uniforms, this.uniforms)
    material.side = T.DoubleSide
    material.forceSinglePass = true
    material.transparent = true
    material.depthTest = true
    material.depthWrite = false
    this.surface.rotation.x = -Math.PI / 2
    this.surface.renderOrder = 1
    this.group.add(this.surface, this.bed, this.face)
  }

  setQuality(size: number) {
    this.surface.getRenderTarget().setSize(size, Math.round(size * 9 / 16))
  }

  step(time: number, daylight: number, stress: number, spin: number, sun: T.Vector3, depth: number, cutZ: number) {
    const u = this.uniforms
    u.uTime.value = time
    u.uLight.value = daylight
    u.uWater.value.setRGB(...waterColor(stress))
    u.uSpin.value = spin
    u.uSun.value.copy(sun).normalize()
    u.uSection.value = cutZ
    this.bed.position.y = -depth / 2
    this.bed.scale.y = depth
    this.face.position.y = -depth / 2
    this.face.scale.y = depth
    this.face.visible = cutZ === SECTION_Z
  }

  dispose() {
    this.uniforms.uWind.value.dispose()
    this.surface.dispose()
  }
}
