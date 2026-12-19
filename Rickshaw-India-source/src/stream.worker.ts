import { generate } from './lots'
self.onmessage = ({ data: { key, lod } }) => {
  self.postMessage({ key, lod, items: generate(key, lod) })
}
