import { dominantColors } from './color'

export async function loadBitmap(b: Blob): Promise<ImageBitmap> {
  return await createImageBitmap(b, { imageOrientation: 'from-image' } as any)
}

export function toCanvas(bmp: ImageBitmap | HTMLImageElement, max = 1024) {
  const w0 = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width
  const h0 = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height
  const s = Math.min(1, max / Math.max(w0, h0))
  const c = document.createElement('canvas')
  c.width = Math.round(w0 * s); c.height = Math.round(h0 * s)
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, 0, 0, c.width, c.height)
  return c
}

export const canvasBlob = (c: HTMLCanvasElement, type = 'image/png', q = 0.92) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht gespeichert werden'))), type, q))

/**
 * Schnelles Freistellen ohne KI: Hintergrund per Flutfüllung vom Rand aus
 * (funktioniert gut bei Kleidung auf ruhigem Untergrund: Bett, Boden, Wand, Bügel).
 */
export function quickCutout(src: HTMLCanvasElement, tolerance = 26): HTMLCanvasElement {
  const { width: w, height: h } = src
  const ctx = src.getContext('2d', { willReadFrequently: true })!
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  // Lab-ähnliche Helligkeit/Farbe: einfache gewichtete Distanz
  const dist = (i: number, r: number, g: number, b: number) => {
    const dr = d[i] - r, dg = d[i + 1] - g, db = d[i + 2] - b
    return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3
  }
  const bg = new Uint8Array(w * h)
  // Herkunft jedes Hintergrundpixels: verhindert, dass die Füllung über weiche Kanten ins Teil „wandert“
  const origin = new Int32Array(w * h)
  const stack: number[] = []
  const seed = (x: number, y: number) => { const p = y * w + x; if (!bg[p]) { bg[p] = 1; origin[p] = p; stack.push(p) } }
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1) }
  for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y) }
  // lokale Referenzfarbe = Farbe des Nachbarn (erlaubt Verläufe im Hintergrund)
  while (stack.length) {
    const p = stack.pop()!
    const x = p % w, y = (p / w) | 0, i = p * 4
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const o = origin[p] * 4, or = d[o], og = d[o + 1], ob = d[o + 2]
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]
    for (const q of nb) {
      if (q < 0 || bg[q]) continue
      if (dist(q * 4, r, g, b) < tolerance * 0.55 && dist(q * 4, or, og, ob) < tolerance * 1.4) { bg[q] = 1; origin[q] = origin[p]; stack.push(q) }
    }
  }
  // größte Vordergrund-Fläche behalten (Krümel entfernen)
  const lab = new Int32Array(w * h).fill(-1)
  let best = -1, bestSize = 0, n = 0
  for (let p = 0; p < w * h; p++) {
    if (bg[p] || lab[p] >= 0) continue
    let size = 0; const st = [p]; lab[p] = n
    while (st.length) {
      const q = st.pop()!; size++
      const x = q % w, y = (q / w) | 0
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1])
        if (r >= 0 && !bg[r] && lab[r] < 0) { lab[r] = n; st.push(r) }
    }
    if (size > bestSize) { bestSize = size; best = n }
    n++
  }
  const alpha = new Uint8ClampedArray(w * h)
  for (let p = 0; p < w * h; p++) alpha[p] = lab[p] === best ? 255 : 0
  return applyMask(src, alpha, w, h, 1)
}

/** Maske (0–255 je Pixel) auf das Bild legen, Kante weich, auf Inhalt zuschneiden */
export function applyMask(src: HTMLCanvasElement, mask: Uint8ClampedArray | Uint8Array, mw: number, mh: number, channels: number): HTMLCanvasElement {
  const { width: w, height: h } = src
  const ctx = src.getContext('2d', { willReadFrequently: true })!
  const img = ctx.getImageData(0, 0, w, h)
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const mx = Math.min(mw - 1, Math.floor((x * mw) / w)), my = Math.min(mh - 1, Math.floor((y * mh) / h))
    let a = mask[(my * mw + mx) * channels]
    // weiche Kante: Mittel mit Nachbarn
    if (a > 0 && a < 255) a = a
    img.data[(y * w + x) * 4 + 3] = a
    if (a > 40) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y }
  }
  ctx.putImageData(img, 0, 0)
  if (x1 <= x0 || y1 <= y0) return src
  const pad = Math.round(Math.max(w, h) * 0.03)
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad)
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
  const octx = out.getContext('2d')!
  octx.filter = 'blur(0.4px)'
  octx.drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out
}

export function colorsOf(c: HTMLCanvasElement) {
  return dominantColors(c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height))
}

/** Anteil freigestellter Fläche – zur Plausibilitätsprüfung des schnellen Freistellens */
export function opaqueShare(c: HTMLCanvasElement) {
  const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data
  let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 128) n++
  return n / (d.length / 16)
}

/** Mehrfarbig (Streifen, Blumen, Patchwork)? Dann liefert der Mittelwert der Farben nur ein falsches Grau. */
export function isMulticolor(c: HTMLCanvasElement) {
  const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data
  const bins = new Array(6).fill(0)
  let all = 0, sat = 0
  for (let i = 0; i < d.length; i += 4 * 7) {
    if (d[i + 3] < 200) continue
    all++
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
    if (mx - mn < 0.15 || l < 0.12 || l > 0.92) continue
    sat++
    let h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4
    bins[Math.floor(h) % 6]++
  }
  if (!all || sat / all < 0.3) return false
  return bins.filter((n) => n / sat > 0.12).length >= 3
}
