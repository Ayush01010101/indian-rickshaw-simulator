import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { pi } from './network'
type Part = { geometry: T.BufferGeometry; material: T.Material; name: string }
export type Item = {
  id: string
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  yaw: number
  tint: number
  tilt?: number
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export const parts = new Map<string, Part[]>(),
  rigs = new Map<string, GLTF>()
const turns: Record<string, number> = {
  detail37: 1,
  city0: 1,
  city15: 1,
  city16: 2,
  city38: 2,
  shop27: 2,
  shop0: 1,
  cars4: 1,
  cars28: -141 / 90,
  cars46: 2,
  cars32: 1,
  cars55: 2,
  cars21: -1,
  prop56: 1,
  sedan: 1,
  hatch: 1,
  suv: -1,
  coupe: 2,
}
export function register(id: string, geometry: T.BufferGeometry, material: T.Material) {
  parts.set(id, [{ geometry, material, name: id }])
}
export const assets = async (progress: (n: number) => void) => {
  const files: { id: string }[] = await (await fetch('/models.json')).json()
  let done = 0
  await Promise.all(
    files.map(async ({ id }) => {
      const g = await loader.loadAsync('/assets/' + id + '.glb')
      progress(++done / files.length)
      if (id.startsWith('people') || id === 'walk20') {
        rigs.set(id, g)
        return
      }
      g.scene.updateMatrixWorld(true)
      const groups: Record<string, T.Mesh[]> = {}
      g.scene.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        const key =
          id === 'cars14'
            ? (
                { Object_4: 'sedan', Object_11: 'hatch', Object_16: 'suv', Object_25: 'coupe' } as Record<
                  string,
                  string
                >
              )[o.name]
            : id
        ;(groups[key] ??= []).push(o)
      })
      for (const [key, meshes] of Object.entries(groups)) {
        const rot = new T.Matrix4().makeRotationY(((turns[key] || 0) * pi) / 2)
        const box = new T.Box3()
        for (const m of meshes) {
          const v = new T.Vector3(),
            mat = rot.clone().multiply(m.matrixWorld)
          for (let i = 0; i < m.geometry.attributes.position.count; i++)
            box.expandByPoint(v.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(mat))
        }
        const mid = box.getCenter(new T.Vector3()),
          s = box.getSize(new T.Vector3())
        const center = new T.Matrix4()
          .makeScale(1 / s.x, 1 / s.y, 1 / s.z)
          .multiply(new T.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z))
          .multiply(rot)
        const list: Part[] = []
        for (const m of meshes) {
          const geo = m.geometry.clone()
          for (const attr of ['position', 'normal', 'tangent']) {
            const a = geo.attributes[attr]
            if (!a || a.array instanceof Float32Array) continue
            const b = new T.Float32BufferAttribute(new Float32Array(a.count * a.itemSize), a.itemSize)
            for (let i = 0; i < a.count; i++)
              for (let j = 0; j < a.itemSize; j++) b.setComponent(i, j, a.getComponent(i, j))
            geo.setAttribute(attr, b)
          }
          geo.applyMatrix4(center.clone().multiply(m.matrixWorld))
          const mat = m.material as T.MeshStandardMaterial
          if (id === 'auto12') {
            if (mat.name === 'Windscreens' || mat.name === 'Visor') {
              mat.transparent = true
              mat.opacity = 0.19
              mat.depthWrite = false
              mat.side = T.FrontSide
            } else if (mat.name === 'body') {
              mat.map = null
              mat.color.set(0x20222a)
              mat.metalness = 0.34
              mat.roughness = 0.37
            } else if (mat.name === 'conopy_trim' || mat.name === 'Canopy') {
              mat.map = null
              mat.color.set(mat.name === 'Canopy' ? 0xffffff : 0xfcaa11)
              mat.roughness = 0.68
              if (mat.name === 'Canopy') {
                // Use object-space paint masks to keep the trim sharp on the curved canvas.
                mat.onBeforeCompile = (shader) => {
                  shader.vertexShader =
                    'varying vec3 localCoord;\n' +
                    shader.vertexShader.replace(
                      '#include <begin_vertex>',
                      '#include <begin_vertex>\n localCoord=position;',
                    )
                  shader.fragmentShader =
                    'varying vec3 localCoord;\n' +
                    shader.fragmentShader.replace(
                      '#include <color_fragment>',
                      `
       #include <color_fragment>
       float y=localCoord.y;
       bool yellow = (y<.555 && y>.403) || (localCoord.z<-.278 && y<.932);
       vec3 vinyl=vec3(.015,.017,.019);
       vec3 ochre=vec3(1.,.42,.005);
       diffuseColor.rgb *= yellow ? ochre : vinyl;
       if(abs(y-.569)<.004)diffuseColor.rgb=ochre;
       if(abs(y-.415)<.006)diffuseColor.rgb=vec3(.67,.021,.006);
       if(localCoord.z>.395 && abs(localCoord.x)<.325 && abs(y-.62)<.045)diffuseColor.rgb=vinyl;
      `,
                    )
                }
              }
            }
          } else {
            if (id === 'cars72') mat.color.set(0x455153)
            if (id.startsWith('prop') && mat.transparent) {
              mat.alphaTest = 0.4
              mat.transparent = false
            }
          }
          list.push({ geometry: geo, material: mat, name: m.name })
        }
        parts.set(key, list)
      }
    }),
  )
  register(
    'paving',
    new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new T.MeshStandardMaterial({ roughness: 1 }),
  )
  register('paint', new T.PlaneGeometry(1, 1).rotateX(-pi / 2), new T.MeshStandardMaterial({ roughness: 1 }))
  register('wire', new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x252227 }))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!,
    gradient = ctx.createRadialGradient(64, 64, 9, 64, 64, 64)
  gradient.addColorStop(0, '#000b')
  gradient.addColorStop(0.62, '#0007')
  gradient.addColorStop(1, '#0000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  register(
    'contact',
    new T.PlaneGeometry(1, 1).rotateX(-pi / 2),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  )
}
export function model(id: string, w: number, h: number, d: number) {
  const group = new T.Group()
  for (const p of parts.get(id)!) {
    const o = new T.Mesh(p.geometry, p.material)
    o.scale.set(w, h, d)
    o.name = p.name
    o.castShadow = !p.material.transparent
    o.receiveShadow = true
    group.add(o)
  }
  return group
}
export function pedestrian(id: string) {
  const g = rigs.get(id)!,
    obj = clone(g.scene),
    mixer = new T.AnimationMixer(obj)
  const act = (s: string) =>
    mixer.clipAction(g.animations.find((a) => a.name.toLowerCase().includes(s)) || g.animations[0])
  const walk = act('walk'),
    idle = act('idle'),
    talk = act('talking')
  walk.play()
  const tint = new T.Color().setHSL(Math.random(), 0.6, 0.43 + Math.random() * 0.22)
  obj.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.castShadow = true
    o.material = o.material.clone()
    const m = o.material
    if (id === 'people10') {
      if (m.name === 'skin') m.color.set(0xae704a)
      if (m.name === 'blouse') m.color.copy(tint)
      if (m.name === 'shorts') m.color.set(0x24354e)
      if (m.name === 'material') m.color.set(0x483c35)
    } else if (id === 'people8') {
      m.color.copy(tint)
      m.onBeforeCompile = (shader: T.WebGLProgramParametersWithUniforms) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
      #ifdef USE_MAP
       vec3 texel=texture2D(map,vMapUv).rgb;
       diffuseColor.rgb=texel.r>texel.b*1.25?texel*vec3(.54,.38,.25):texel*(texel.r<.17?vec3(1.):diffuseColor.rgb);
      #endif
    `,
        )
      }
    } else m.color.lerp(tint, 0.43)
  })
  const k = 0.9 + Math.random() * 0.14
  obj.scale.multiplyScalar(k)
  return { obj, mixer, walk, idle, talk }
}
// One reusable instance buffer per material/geometry. Chunks own placements only.
export class Batches {
  batches = new Map<string, T.InstancedMesh[]>()
  refs = new Map<string, number>()
  dummy = new T.Object3D()
  color = new T.Color()
  constructor(public scene: T.Scene) {}
  begin() {
    this.refs.clear()
  }
  put(p: Item, shadow: boolean) {
    const key = p.id + (shadow ? '+' : '-')
    let meshes = this.batches.get(key),
      i = this.refs.get(key) || 0
    if (!meshes || i === meshes[0].instanceMatrix.count) {
      const old = meshes
      meshes = parts.get(p.id)!.map(({ geometry, material }, j) => {
        const m = new T.InstancedMesh(geometry, material, Math.max(32, i * 2))
        m.frustumCulled = false
        m.castShadow = shadow && !material.transparent
        m.receiveShadow = true
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        if (old) {
          const prev = old[j]
          m.instanceMatrix.array.set(prev.instanceMatrix.array)
          m.setColorAt(0, this.color)
          m.instanceColor!.array.set(prev.instanceColor!.array)
          this.scene.remove(prev)
          prev.dispose()
        }
        this.scene.add(m)
        return m
      })
      this.batches.set(key, meshes)
    }
    const o = this.dummy
    o.position.set(p.x, p.y, p.z)
    o.rotation.set(p.tilt || 0, p.yaw, 0, 'YXZ')
    o.scale.set(p.w, p.h, p.d)
    o.updateMatrix()
    this.color.set(p.tint)
    for (const m of meshes) {
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, this.color)
    }
    this.refs.set(key, i + 1)
  }
  end() {
    for (const [key, arr] of this.batches)
      for (const m of arr) {
        m.count = this.refs.get(key) || 0
        m.visible = m.count > 0
        if (m.visible) {
          m.instanceMatrix.needsUpdate = true
          m.instanceColor!.needsUpdate = true
        }
      }
  }
}
