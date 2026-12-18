// Kopf-Übernahme: setzt den Kopf aus dem gespeicherten Abbild passgenau in ein neues Look-Bild.
// Grund: Bildgeneratoren (z. B. ChatGPT) zeichnen das Gesicht bei jedem Bild leicht anders.
// So bleibt das Gesicht in allen Looks exakt das aus dem Abbild.
// Läuft komplett auf dem Gerät (MediaPipe Face Landmarker, Apache-2.0). Kein Bild verlässt das Gerät.

const VERSION = '1.4.0'
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

type Pt = { x: number; y: number }
type FL = import('@mediapipe/tasks-vision').FaceLandmarker
let landmarker: Promise<FL> | null = null

function getLandmarker(): Promise<FL> {
  landmarker ??= (async () => {
    const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision')
    const fileset = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`)
    return FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL },
      runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: 0.4,
    })
  })().catch((e) => { landmarker = null; throw e })
  return landmarker
}

function toCanvas(bmp: ImageBitmap, x = 0, y = 0, w = bmp.width, h = bmp.height, scale = 1) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * scale); c.height = Math.round(h * scale)
  c.getContext('2d')!.drawImage(bmp, x, y, w, h, 0, 0, c.width, c.height)
  return c
}

/** Gesichtspunkte in Pixeln. Bei Ganzkörperbildern ist das Gesicht klein: dann im oberen Bildteil vergrößert suchen. */
async function face(bmp: ImageBitmap): Promise<Pt[] | null> {
  const lm = await getLandmarker()
  const tries: [number, number, number, number, number][] = [
    [0, 0, bmp.width, bmp.height, 1],
    [0, 0, bmp.width, bmp.height * 0.45, 2],
    [bmp.width * 0.2, 0, bmp.width * 0.6, bmp.height * 0.3, 3],
  ]
  for (const [x, y, w, h, s] of tries) {
    const c = toCanvas(bmp, x, y, w, h, s)
    const r = lm.detect(c)
    const p = r.faceLandmarks?.[0]
    if (p?.length) return p.map((q) => ({ x: x + q.x * w, y: y + q.y * h }))
  }
  return null
}

// stabile Punkte: Augenwinkel, Nasenrücken, Nasenspitze, Mundwinkel, Kinn, Stirn, Wangen
const KEY = [33, 133, 362, 263, 168, 1, 61, 291, 152, 10, 234, 454]

/** Ähnlichkeitstransformation (Drehung, Maßstab, Verschiebung) von a nach b, kleinste Quadrate (Umeyama) */
function similarity(a: Pt[], b: Pt[]) {
  const n = a.length
  const ma = a.reduce((s, p) => ({ x: s.x + p.x / n, y: s.y + p.y / n }), { x: 0, y: 0 })
  const mb = b.reduce((s, p) => ({ x: s.x + p.x / n, y: s.y + p.y / n }), { x: 0, y: 0 })
  let sxx = 0, sxy = 0, va = 0
  for (let i = 0; i < n; i++) {
    const ax = a[i].x - ma.x, ay = a[i].y - ma.y, bx = b[i].x - mb.x, by = b[i].y - mb.y
    sxx += ax * bx + ay * by
    sxy += ax * by - ay * bx
    va += ax * ax + ay * ay
  }
  const ang = Math.atan2(sxy, sxx)
  const s = Math.hypot(sxx, sxy) / va
  const c = Math.cos(ang) * s, si = Math.sin(ang) * s
  const tx = mb.x - (c * ma.x - si * ma.y), ty = mb.y - (si * ma.x + c * ma.y)
  return { a: c, b: si, c: -si, d: c, e: tx, f: ty, scale: s, angle: (ang * 180) / Math.PI,
    apply: (p: Pt) => ({ x: c * p.x - si * p.y + tx, y: si * p.x + c * p.y + ty }) }
}

/** Gaußähnliche Unschärfe (3× Box) auf einer Float-Maske */
function blur(m: Float32Array, w: number, h: number, sigma: number) {
  const r = Math.max(1, Math.round(sigma * 0.9))
  const tmp = new Float32Array(m.length)
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let acc = 0; const row = y * w
      for (let x = -r; x <= r; x++) acc += m[row + Math.min(w - 1, Math.max(0, x))]
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / (2 * r + 1)
        acc += m[row + Math.min(w - 1, x + r + 1)] - m[row + Math.max(0, x - r)]
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
      for (let y = 0; y < h; y++) {
        m[y * w + x] = acc / (2 * r + 1)
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
      }
    }
  }
}

export interface HeadResult { blob: Blob; applied: boolean; reason?: string }

/** Kopf aus `abbild` in `look` einsetzen. Findet sich kein passendes Gesicht, kommt das Bild unverändert zurück. */
export async function transferHead(abbild: Blob, look: Blob): Promise<HeadResult> {
  const [A, B] = await Promise.all([createImageBitmap(abbild), createImageBitmap(look)])
  try {
    const [fa, fb] = await Promise.all([face(A), face(B)])
    if (!fa) return { blob: look, applied: false, reason: 'Im Abbild wurde kein Gesicht gefunden.' }
    if (!fb) return { blob: look, applied: false, reason: 'Im neuen Bild wurde kein Gesicht gefunden.' }
    const T = similarity(KEY.map((i) => fa[i]), KEY.map((i) => fb[i]))
    const faceW = Math.hypot(fb[454].x - fb[234].x, fb[454].y - fb[234].y)
    const resid = KEY.reduce((s, i) => { const p = T.apply(fa[i]); return s + Math.hypot(p.x - fb[i].x, p.y - fb[i].y) }, 0) / KEY.length
    if (T.scale < 0.4 || T.scale > 2.5 || Math.abs(T.angle) > 20 || resid > faceW * 0.15)
      return { blob: look, applied: false, reason: 'Das Gesicht im neuen Bild ist zu anders gedreht oder verdeckt.' }

    const W = B.width, H = B.height
    // Abbild in die Lage des neuen Bildes bringen
    const warp = document.createElement('canvas'); warp.width = W; warp.height = H
    const wg = warp.getContext('2d')!
    wg.setTransform(T.a, T.b, T.c, T.d, T.e, T.f)
    wg.drawImage(A, 0, 0)
    const out = toCanvas(B)
    const og = out.getContext('2d', { willReadFrequently: true })!

    // Maske: Ellipse um Gesicht, Ohren und Haare (in Koordinaten des neuen Bildes)
    const P = (i: number) => T.apply(fa[i])
    const top = P(10), chin = P(152), l = P(234), r = P(454)
    const fh = Math.hypot(chin.x - top.x, chin.y - top.y), fw = Math.hypot(r.x - l.x, r.y - l.y)
    const cx = (l.x + r.x) / 2, yTop = top.y - fh * 0.62, yBot = chin.y + fh * 0.32
    const cy = (yTop + yBot) / 2, ry = (yBot - yTop) / 2, rx = fw * 0.78
    const sigma = Math.max(3, fw * 0.08)
    const x0 = Math.max(0, Math.floor(cx - rx - 3 * sigma)), x1 = Math.min(W, Math.ceil(cx + rx + 3 * sigma))
    const y0 = Math.max(0, Math.floor(yTop - 3 * sigma)), y1 = Math.min(H, Math.ceil(yBot + 3 * sigma))
    const w = x1 - x0, h = y1 - y0
    if (w < 8 || h < 8) return { blob: look, applied: false, reason: 'Gesicht zu klein.' }

    const src = wg.getImageData(x0, y0, w, h).data
    const dstImg = og.getImageData(x0, y0, w, h), dst = dstImg.data
    const m = new Float32Array(w * h)
    // Prüfung: Der Rand um den Kopf (Hintergrund über Kinnhöhe, außerhalb des Gesichts) muss zum Abbild passen.
    // Sonst stammt das Bild nicht vom Abbild ab (fremdes Foto, anderer Hintergrund oder Ausschnitt).
    const fcx = cx, fcy = (top.y + chin.y) / 2
    let ringDiff = 0, ringN = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x + x0 - cx) / rx, dy = (y + y0 - cy) / ry
      const inside = dx * dx + dy * dy <= 1
      m[y * w + x] = inside ? 1 : 0
      if (!inside || y + y0 > chin.y) continue
      const ex = (x + x0 - fcx) / (fw * 0.62), ey = (y + y0 - fcy) / (fh * 0.85)
      if (ex * ex + ey * ey <= 1) continue
      const k = (y * w + x) * 4
      ringDiff += (Math.abs(src[k] - dst[k]) + Math.abs(src[k + 1] - dst[k + 1]) + Math.abs(src[k + 2] - dst[k + 2])) / 3
      ringN++
    }
    if (ringN > 50 && ringDiff / ringN > 30)
      return { blob: look, applied: false, reason: 'Das Bild passt nicht zum Abbild (anderer Hintergrund oder Ausschnitt).' }
    blur(m, w, h, sigma)
    // Unterhalb des Kinns nur mischen, wo altes und neues Bild ähnlich sind: Kragen und Schals bleiben
    const chinY = chin.y - fh * 0.02, fade = Math.max(6, fh * 0.1)
    for (let y = 0; y < h; y++) {
      const f = Math.min(1, Math.max(0, (y + y0 - chinY) / fade))
      if (f === 0) continue
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4
        const d = (Math.abs(src[k] - dst[k]) + Math.abs(src[k + 1] - dst[k + 1]) + Math.abs(src[k + 2] - dst[k + 2])) / 3
        const keep = Math.exp(-((d / 18) ** 2))
        m[y * w + x] *= 1 - f * (1 - keep)
      }
    }
    blur(m, w, h, Math.max(1.5, fw * 0.02))
    for (let i = 0; i < w * h; i++) {
      const a = m[i]; if (a <= 0.001) continue
      const k = i * 4
      dst[k] = src[k] * a + dst[k] * (1 - a)
      dst[k + 1] = src[k + 1] * a + dst[k + 1] * (1 - a)
      dst[k + 2] = src[k + 2] * a + dst[k + 2] * (1 - a)
    }
    og.putImageData(dstImg, x0, y0)
    const blob = await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht gespeichert werden'))), 'image/jpeg', 0.92))
    return { blob, applied: true }
  } finally {
    A.close(); B.close()
  }
}
