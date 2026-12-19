import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { rigs } from './assets'

// Pose the arms of the seated animation in vehicle coordinates.
export function seatDriver() {
  const file = rigs.get('people4')!,
    obj = clone(file.scene)
  const mixer = new T.AnimationMixer(obj)
  mixer.clipAction(file.animations.find((a) => a.name.endsWith('sitting_idle'))!).play()
  mixer.update(0.1)
  obj.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.castShadow = true
      m.material = m.material.clone()
      m.material.color.set(0xe8bb8c)
    }
  })
  obj.scale.setScalar(0.91)
  obj.rotation.y = Math.PI
  obj.position.set(0, 0.238, -0.314)
  obj.updateMatrixWorld(true)
  const position = (o: T.Object3D) => o.getWorldPosition(new T.Vector3())
  function reach(arm: T.Object3D, end: T.Object3D, target: T.Vector3) {
    const origin = position(arm),
      q = arm.parent!.getWorldQuaternion(new T.Quaternion())
    const rot = new T.Quaternion().setFromUnitVectors(
      position(end).sub(origin).normalize(),
      target.sub(origin).normalize(),
    )
    arm.quaternion.premultiply(q.clone().invert().multiply(rot).multiply(q))
    obj.updateMatrixWorld(true)
  }
  for (const left of [true, false]) {
    const upper = obj.getObjectByName(left ? 'Upper_Arm_L_027' : 'Upper_Arm_R_046')!
    const lower = upper.children[0],
      hand = lower.children[0],
      s = left ? -1 : 1
    reach(upper, lower, new T.Vector3(0.26 * s, 1.07, -0.153))
    reach(lower, hand, new T.Vector3(0.28 * s, 0.979, -0.44))
  }
  return obj
}
export function livery(chassis: T.Object3D) {
  // Text and reflective tape follow the rear curvature using the existing canopy UV projection.
  const decal = document.createElement('canvas')
  decal.width = 1024
  decal.height = 256
  const c = decal.getContext('2d')!
  c.fillStyle = '#f9ad0b'
  c.fillRect(0, 0, 1024, 256)
  c.fillStyle = '#35211a'
  c.font = '700 112px "Noto Sans Devanagari", Arial'
  c.textAlign = 'center'
  c.fillText('माझी मुंबई', 512, 144)
  for (const side of [-1, 1]) {
    c.save()
    c.translate(512 + side * 365, 100)
    c.scale(side, 1)
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.moveTo(-100, 22 * i - 24)
      c.lineTo(66 - i * 19, 22 * i - 24)
      c.lineTo(52 - i * 19, 22 * i - 10)
      c.lineTo(-100, 22 * i - 10)
      c.fill()
    }
    c.restore()
  }
  const tex = new T.CanvasTexture(decal)
  tex.colorSpace = T.SRGBColorSpace
  const roof = chassis.getObjectByName('part3') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const material = roof.material.clone()
  const base = roof.material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.uniforms.paint = { value: tex }
    shader.fragmentShader =
      'uniform sampler2D paint;\n' +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
   if(localCoord.z>.37 && abs(localCoord.x)<.286 && abs(localCoord.y-.48)<.058){
    diffuseColor.rgb=texture2D(paint,vec2(localCoord.x/.572+.5,(localCoord.y-.48)/.116+.5)).rgb;
   }
   #include <roughnessmap_fragment>
  `,
      )
  }
  roof.material = material
  for (const id of ['part0', 'part1']) {
    const m = chassis.getObjectByName(id)!.clone()
    m.name = 'left_' + id
    m.scale.x *= -1
    chassis.add(m)
  }
}
