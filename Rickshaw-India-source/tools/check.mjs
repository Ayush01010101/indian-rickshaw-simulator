import { open } from './browser.mjs'
const { browser, page } = await open(1440, 810)
try {
  await page.goto('http://127.0.0.1:5180/?inspect', { waitUntil: 'networkidle' })
  await page.click('#play')
  await page.waitForSelector('#hud', { state: 'visible', timeout: 45000 })
  await page.evaluate(async () => {
    const g = simulation

    const c = g.player.chassis
    for (const m of c.children.filter((m) => m.isMesh && m.name.startsWith('part'))) {
      const arr = []
      const a = m.geometry.attributes.position
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i) * 1.61,
          y = a.getY(i) * 1.83,
          z = a.getZ(i) * 2.78
        if (z > 1 && Math.abs(x) < 0.44) arr.push([x, y, z].map((n) => +n.toFixed(3)))
      }
      if (arr.length) console.log(m.name, JSON.stringify(arr.sort((a, b) => b[2] - a[2]).slice(0, 11)))
    }
    const v = g.life.people.find((w) => w.rig.obj.getObjectByName('Hips_01'))
    if (!v) return
    const rig = v.rig
    rig.mixer.stopAllAction()
    rig.obj.scale.setScalar(1)
    rig.obj.position.set(0, 0, 0)
    rig.obj.rotation.set(0, 0, 0)
    rig.mixer
      .clipAction(
        (
          await new (await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader()
            .setMeshoptDecoder(
              (await import('/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'))
                .MeshoptDecoder,
            )
            .loadAsync('/assets/people4.glb')
        ).animations.find((a) => a.name.includes('sitting_idle')),
      )
      .play()
    rig.mixer.update(0.1)
    rig.obj.updateMatrixWorld(true)
    rig.obj.traverse((n) => {
      if (n.name.match(/Hips|Upper_Arm|Lower_Arm|Foot|Head|Leg|Hand/))
        console.log(
          n.name,
          n.matrixWorld.elements
            .slice(12, 15)
            .map((x) => x.toFixed(2))
            .join(','),
        )
    })
  })
} finally {
  await browser.close()
}
