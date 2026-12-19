// Run from the project root with original CC assets in .tools, as listed in the manifest.
import { NodeIO, Logger } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, flatten, join, weld, dedup, simplify, prune, metalRough } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
let meta =
  process.argv.length > 2
    ? JSON.parse(fs.readFileSync('public/models.json')).filter((m) => !process.argv.includes(m.id))
    : []
for (const file of 'auto12 auto18 cars4 cars28 cars46 cars14 cars32 cars55 cars72 cars10 cars21 people8 people10 people4 shop0 shop3 shop27 city35 city38 city3 city16 city0 city12 city30 city60 city9 city6 city23 city46 city15 prop6 prop17 prop66 prop42 prop47 prop56 detail0 detail11 detail37 detail45 walk37 walk43 walk20'.split(
  ' ',
)) {
  if (process.argv.length > 2 && !process.argv.includes(file)) continue
  try {
    const doc = await io.read('.tools/' + file + '.glb'),
      root = doc.getRoot()
    doc.setLogger(new Logger(Logger.Verbosity.ERROR))
    let count = () =>
      root
        .listMeshes()
        .reduce(
          (a, m) =>
            a +
            m
              .listPrimitives()
              .reduce((n, p) => n + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0),
          0,
        )
    let original = count()
    if (file === 'cars14')
      for (let n of root.listNodes())
        if (n.getMesh() && !['Object_4', 'Object_11', 'Object_16', 'Object_25'].includes(n.getName()))
          n.dispose()
    if (file === 'auto12') {
      let i = 0
      root.listScenes()[0].traverse((n) => {
        if (n.getMesh()) n.setName('part' + i++)
      })
    }
    if (file === 'shop3') {
      root.listAnimations().forEach((a) => a.dispose())
      root.listSkins().forEach((a) => a.dispose())
    }
    await doc.transform(metalRough())
    for (let m of root.listMaterials()) {
      if (file === 'auto12' && !['Windscreens', 'Visor'].includes(m.getName())) m.setAlphaMode('OPAQUE')
      if (file !== 'auto12') {
        m.setNormalTexture(null)
          .setMetallicRoughnessTexture(null)
          .setOcclusionTexture(null)
          .setMetallicFactor(0.04)
          .setRoughnessFactor(0.8)
      }
      if (file === 'city35') m.setName('wall')
    }
    const clean = prune({ keepLeaves: false })
    await doc.transform(clean, dedup(), weld())
    if (!file.startsWith('people') && file !== 'walk20' && !['auto12', 'cars14'].includes(file))
      await doc.transform(flatten(), join(), dedup())
    let limit = {
      detail37: 4000,
      walk37: 2200,
      shop0: 9500,
      shop27: 5200,
      city35: 6000,
      cars55: 8000,
      cars46: 6000,
      auto18: 6500,
      city23: 13000,
    }[file]
    if (limit)
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: limit / count(), error: 0.015 }))
    await doc.transform(prune())
    let size = file === 'auto12' || file.startsWith('city') || file === 'shop0' ? 1024 : 512
    let tex = root.listTextures()
    tex.forEach((t, i) => fs.writeFileSync('.tools/' + i + '.image', t.getImage()))
    if (tex.length)
      execFileSync(process.env.PY || 'python', ['tools/textures.py', String(size), String(tex.length), file])
    tex.forEach((t, i) => {
      let b = fs.readFileSync('.tools/' + i + '.image')
      t.setImage(b).setMimeType(b[0] === 255 ? 'image/jpeg' : 'image/png')
    })
    let optimized = count(),
      textures = [...new Set(tex.map((t) => t.getSize().join('×')))].join(', ') || 'material only'
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
    let path = 'public/assets/' + file + '.glb'
    await io.write(path, doc)
    let a = JSON.parse(fs.readFileSync('.tools/' + file + '.meta'))
    a.source = a.source.replace('none-', '')
    a.license = a.license === 'CC Attribution' ? 'CC BY 4.0' : 'CC0'
    meta.push({
      id: file,
      ...a,
      path,
      original,
      optimized,
      textures,
      attribution: a.license === 'CC0' ? 'Optional' : 'Credit author, source, changes and license',
    })
    console.log(file, original, optimized, fs.statSync(path).size)
  } catch (e) {
    console.error(file, e.message)
  }
}
fs.writeFileSync('public/models.json', JSON.stringify(meta, null, 2))
