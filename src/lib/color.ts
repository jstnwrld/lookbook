import type { RGB } from './types'

export const hex = ({ r, g, b }: RGB) =>
  '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

export function parseHex(h: string): RGB {
  const s = h.replace('#', '')
  const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function toHsl({ r, g, b }: RGB) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
  }
  return { h, s, l }
}

/** Farbfamilien, nach denen Stylist und Filter arbeiten */
export type ColorFamily =
  | 'schwarz' | 'weiss' | 'grau' | 'beige' | 'braun' | 'navy' | 'blau' | 'denim'
  | 'gruen' | 'oliv' | 'gelb' | 'orange' | 'rot' | 'bordeaux' | 'rosa' | 'lila' | 'creme'

export const FAMILY_LABEL: Record<ColorFamily, string> = {
  schwarz: 'Schwarz', weiss: 'Weiß', grau: 'Grau', beige: 'Beige', braun: 'Braun', navy: 'Navy',
  blau: 'Blau', denim: 'Jeansblau', gruen: 'Grün', oliv: 'Oliv', gelb: 'Gelb', orange: 'Orange',
  rot: 'Rot', bordeaux: 'Bordeaux', rosa: 'Rosa', lila: 'Lila', creme: 'Creme',
}

export const NEUTRALS: ColorFamily[] = ['schwarz', 'weiss', 'grau', 'beige', 'navy', 'creme', 'braun', 'denim']

export function family(hexColor: string): ColorFamily {
  const { h, s, l } = toHsl(parseHex(hexColor))
  if (l < 0.13) return 'schwarz'
  if (l > 0.9 && s < 0.35) return 'weiss'
  if (s < 0.12) return l > 0.82 ? 'weiss' : l < 0.2 ? 'schwarz' : 'grau'
  if (h >= 20 && h < 50 && s < 0.45 && l > 0.7) return 'creme'
  if (h >= 15 && h < 55 && s < 0.55 && l >= 0.55) return 'beige'
  if (h >= 10 && h < 45 && l < 0.55) return 'braun'
  if (h >= 200 && h < 250 && l < 0.3) return 'navy'
  if (h >= 195 && h < 230 && s < 0.5 && l >= 0.3 && l < 0.65) return 'denim'
  if (h >= 345 || h < 10) return l < 0.32 ? 'bordeaux' : l > 0.72 ? 'rosa' : 'rot'
  if (h >= 10 && h < 40) return 'orange'
  if (h >= 40 && h < 65) return s < 0.5 && l < 0.5 ? 'oliv' : 'gelb'
  if (h >= 65 && h < 95) return l < 0.45 ? 'oliv' : 'gruen'
  if (h >= 95 && h < 175) return 'gruen'
  if (h >= 175 && h < 255) return 'blau'
  if (h >= 255 && h < 300) return 'lila'
  return l > 0.6 ? 'rosa' : l < 0.3 ? 'bordeaux' : 'rosa'
}

export const colorName = (h: string) => FAMILY_LABEL[family(h)]

/**
 * Hauptfarben eines (freigestellten) Bildes per k-means.
 * Ignoriert transparente Pixel und – ohne Alpha – den Rand (Hintergrund).
 */
export function dominantColors(img: ImageData, k = 4): { color: string; share: number }[] {
  const { data, width, height } = img
  const px: number[][] = []
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 6000)))
  let hasAlpha = false
  for (let i = 3; i < data.length; i += 4 * 50) if (data[i] < 250) { hasAlpha = true; break }
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4
      if (data[i + 3] < 200) continue
      if (!hasAlpha) {
        const mx = Math.min(x, width - x) / width, my = Math.min(y, height - y) / height
        if (mx < 0.15 || my < 0.12) continue
      }
      px.push([data[i], data[i + 1], data[i + 2]])
    }
  }
  if (px.length === 0) return [{ color: '#888888', share: 1 }]
  let cent = Array.from({ length: k }, (_, j) => px[Math.floor((j + 0.5) * px.length / k)].slice())
  const assign = new Array(px.length).fill(0)
  for (let it = 0; it < 10; it++) {
    for (let i = 0; i < px.length; i++) {
      let best = 0, bd = Infinity
      for (let j = 0; j < k; j++) {
        const d = (px[i][0] - cent[j][0]) ** 2 + (px[i][1] - cent[j][1]) ** 2 + (px[i][2] - cent[j][2]) ** 2
        if (d < bd) { bd = d; best = j }
      }
      assign[i] = best
    }
    const sums = cent.map(() => [0, 0, 0, 0])
    for (let i = 0; i < px.length; i++) { const s = sums[assign[i]]; s[0] += px[i][0]; s[1] += px[i][1]; s[2] += px[i][2]; s[3]++ }
    cent = sums.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cent[j]))
  }
  const counts = cent.map((_, j) => assign.filter((a) => a === j).length)
  return cent
    .map((c, j) => ({ color: hex({ r: c[0], g: c[1], b: c[2] }), share: counts[j] / px.length }))
    .filter((c) => c.share > 0.04)
    .sort((a, b) => b.share - a.share)
}

/**
 * Wie gut passen zwei Farben zusammen? 0 … 1
 * Regeln: Neutrale passen zu allem, Ton-in-Ton passt, Komplementär/analog als Akzent,
 * zwei kräftige, nicht verwandte Farben eher nicht.
 */
export function harmony(a: string, b: string): number {
  const fa = family(a), fb = family(b)
  const na = NEUTRALS.includes(fa), nb = NEUTRALS.includes(fb)
  if (na && nb) {
    if ((fa === 'schwarz' && fb === 'navy') || (fa === 'navy' && fb === 'schwarz')) return 0.55
    if ((fa === 'schwarz' && fb === 'braun') || (fa === 'braun' && fb === 'schwarz')) return 0.6
    return 0.9
  }
  if (na || nb) return 0.85
  const ha = toHsl(parseHex(a)), hb = toHsl(parseHex(b))
  let d = Math.abs(ha.h - hb.h); if (d > 180) d = 360 - d
  if (fa === fb) return 0.8                      // Ton in Ton
  if (d < 35) return 0.75                         // analog
  if (d > 150) return ha.s > 0.6 && hb.s > 0.6 ? 0.45 : 0.65 // komplementär
  return ha.s > 0.55 && hb.s > 0.55 ? 0.3 : 0.5
}
