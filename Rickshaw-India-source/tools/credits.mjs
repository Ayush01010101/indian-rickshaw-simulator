import fs from 'node:fs'
const glbs = JSON.parse(fs.readFileSync('public/models.json'))
const cc = 'https://creativecommons.org/licenses/by/4.0/',
  zero = 'https://creativecommons.org/publicdomain/zero/1.0/'
const surfaces = [
  ['Asphalt Track · diffuse', 'Dimitrios Savva', 'asphalt_track', 'asphalt.jpg', '2048×2048'],
  ['Asphalt Track · OpenGL normal', 'Dimitrios Savva', 'asphalt_track', 'normal.jpg', '1024×1024'],
  ['Concrete Floor 02', 'Rob Tuytel', 'concrete_floor_02', 'concrete.jpg', '1024×1024'],
  ['Kloppenheim 06 (Pure Sky)', 'Greg Zaal and Jarod Guest', 'kloppenheim_06_puresky', 'sky.hdr', '1024×512'],
  ['Dry Ground Rocks', 'Rob Tuytel', 'dry_ground_rocks', 'dry_ground_rocks.jpg', '2048×2048'],
  ['Aerial Grass Rock', 'Rob Tuytel', 'aerial_grass_rock', 'aerial_grass_rock.jpg', '2048×2048'],
  [
    'Market recorded audio',
    'Aishatu98',
    'https://commons.wikimedia.org/wiki/File:Market_recorded_audio.ogg',
    'market.ogg',
    'Ogg Vorbis',
  ],
  [
    'Car Horn',
    '15HPanska_Ruttner_Jan',
    'https://commons.wikimedia.org/wiki/File:Car_Horn.wav',
    'horn.wav',
    '48 kHz WAV',
  ],
].map(([name, creator, src, file, textures]) => ({
  name,
  creator,
  source: src.startsWith('https') ? src : 'https://polyhaven.com/a/' + src,
  path: 'public/assets/' + file,
  textures,
  original: null,
  optimized: null,
  license: 'CC0',
  licenseURL: zero,
  attribution: 'Optional',
}))
const mods =
  'Converted and compressed for WebGL. Materials, coordinates, scale and texture sizes adapted. Some meshes joined, selected from collections or simplified. Game-specific paint, decals, poses and lighting applied at runtime.'
const all = [...glbs.map((m) => ({ ...m, licenseURL: cc, changes: mods })), ...surfaces]
for (const a of all) if (!fs.existsSync(a.path)) throw Error(a.path)
const art = {
  name: 'Mumbai title screen',
  creator: 'OpenAI imagegen, generated for this project',
  path: 'public/assets/cover.png',
  source: 'ARTWORK.md',
  license: 'Generated artwork',
  original: null,
  optimized: null,
  textures: '1672×941',
  attribution: 'See ARTWORK.md',
}
const voices = JSON.parse(fs.readFileSync('src/lines.json')).flatMap((line, i) =>
  ['m', 'f'].map((gender) => {
    const path = 'public/assets/voices/' + line.id + '-' + gender + '.ogg'
    if (!fs.existsSync(path)) throw Error(path)
    return {
      name: line.caption,
      path,
      creator: 'Rickshaw India · original dialogue',
      voice: (gender === 'm' ? ['hm_omega', 'hm_psi'] : ['hf_alpha', 'hf_beta'])[i % 2],
      source: 'https://huggingface.co/hexgrad/Kokoro-82M',
      license: 'Generated speech (Kokoro model under Apache-2.0)',
      attribution: 'See ASSET_CREDITS.md',
      original: null,
      optimized: null,
      textures: '24 kHz mono Ogg Vorbis',
    }
  }),
)
fs.writeFileSync('public/asset-manifest.json', JSON.stringify([...all, art, ...voices], null, 2))
const safe = (s) => s.replaceAll('|', '&#124;')
fs.writeFileSync(
  'ASSET_CREDITS.md',
  `# Asset credits

The game loads all assets from this project. The [manifest](public/asset-manifest.json) records the source links, paths, licenses, archive locations, texture resolutions and triangle counts.

## Models

Each model below is licensed under [CC BY 4.0](${cc}). Please retain the credits, model links, license and adaptation notice with redistribution. The model creators do not endorse this project.

${mods} The rickshaw uses a Mumbai black and yellow livery. The city bus has been recolored red. Counts are triangles across mesh primitives before and after processing, excluding scene instancing. The complete source pack count appears for models extracted from a collection. “Material only” means the file has no image textures.

Downloaded from [Objaverse 1.0](https://huggingface.co/datasets/allenai/objaverse), Deitke et al., Allen Institute for AI, 2022. The database is available under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). Individual objects retain their own licenses. All ${glbs.length} source IDs were cross-checked against Sketchfab's public license metadata.

| Model and original source | Creator | License | Local file | Original | Optimized | Textures or format |
|---|---|---|---|---:|---:|---|
${all.map((a) => '| [' + safe(a.name) + '](' + a.source + ') | ' + safe(a.creator) + ' | [' + a.license + '](' + a.licenseURL + ') | `' + a.path + '` | ' + (a.original ?? '—') + ' | ' + (a.optimized ?? '—') + ' | ' + a.textures + ' |').join('\n')}

The non-model files listed under CC0 are public-domain dedications. Credit is optional. Car Horn was [originally published on Freesound](https://freesound.org/people/15HPanska_Ruttner_Jan/sounds/461679/). The game plays short excerpts at different pitches. The market bed is a general recording and its location is unspecified. Other sounds are synthesized by Web Audio.

## Crash dialogue

The 20 original Hindi lines in [lines.json](src/lines.json) were rendered offline into 40 mono clips using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) with the Hindi voices hm_omega, hm_psi, hf_alpha and hf_beta. [The ONNX release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) was used with kokoro-onnx 0.6.1 and eSpeak NG phonemization. Only the generated audio is shipped. The machine-readable manifest records the voice and path for each clip.

## Artwork and code

[Title artwork](ARTWORK.md) was generated for the menu. All gameplay scenes are rendered in WebGL. The interface uses Anton, Barlow, Barlow Condensed and Noto Sans Devanagari via Fontsource. See [license notices](public/licenses) for the fonts, Lucide, Three.js, meshoptimizer and Rapier. Shop graphics, street markings and registration graphics are generated by the game.
`,
)
