import * as THREE from 'three'
import type { Item } from '../lib/types'

// Stoff-Optik je Material (vereinfachte 3D-Darstellung, keine Stoffsimulation)
export function fabricProps(item: Item) {
  const m = (item.material || '').toLowerCase()
  if (/wildleder|suede/.test(m)) return { roughness: 1, sheen: 0.3, sheenRoughness: 0.9 }
  if (/leder|leather/.test(m)) return { roughness: 0.38, sheen: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 }
  if (/seide|satin|silk/.test(m)) return { roughness: 0.28, sheen: 0.6, sheenRoughness: 0.25, clearcoat: 0.1, clearcoatRoughness: 0.3 }
  if (/denim|jeans/.test(m) || item.pattern === 'denim') return { roughness: 0.92, sheen: 0.15, sheenRoughness: 0.8 }
  if (/wolle|strick|wool|kaschmir|mohair|fleece/.test(m) || item.pattern === 'strick') return { roughness: 0.95, sheen: 0.35, sheenRoughness: 0.8 }
  return { roughness: 0.85, sheen: 0.25, sheenRoughness: 0.7 }
}

const cache = new Map<string, THREE.Texture>()

/**
 * Musterstück aus dem Foto des Kleidungsstücks: ein Ausschnitt aus der Mitte wird
 * gespiegelt gekachelt, so landen Streifen, Karo, Blumen, Denim usw. auf der 3D-Form.
 */
export async function patternTexture(url: string, key: string): Promise<THREE.Texture | null> {
  if (cache.has(key)) return cache.get(key)!
  const img = new Image()
  img.src = url
  await img.decode().catch(() => null)
  if (!img.naturalWidth) return null
  const c = document.createElement('canvas')
  const w = img.naturalWidth, h = img.naturalHeight
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  // größtes vollständig deckendes Quadrat um die Mitte suchen
  const d = ctx.getImageData(0, 0, w, h).data
  const opaque = (x: number, y: number) => d[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 230
  let side = Math.min(w, h) * 0.45
  const cx = w / 2, cy = h * 0.42
  while (side > 24) {
    const hs = side / 2
    let ok = true
    for (let i = 0; i <= 8 && ok; i++) for (let j = 0; j <= 8 && ok; j++) if (!opaque(cx - hs + (side * i) / 8, cy - hs + (side * j) / 8)) ok = false
    if (ok) break
    side *= 0.8
  }
  const out = document.createElement('canvas')
  out.width = out.height = 256
  const o = out.getContext('2d')!
  // 2×2 gespiegelt → nahtlose Kachel
  const sx = cx - side / 2, sy = cy - side / 2
  for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    o.save()
    o.translate(fx === 1 ? 0 : 256, fy === 1 ? 0 : 256)
    o.scale(fx, fy)
    o.drawImage(c, sx, sy, side, side, 0, 0, 128, 128)
    o.restore()
  }
  const tex = new THREE.CanvasTexture(out)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}
