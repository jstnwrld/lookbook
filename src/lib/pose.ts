// Körperproportionen aus einem Ganzkörperfoto schätzen (MediaPipe Pose Landmarker, Apache-2.0).
// Läuft im Browser, das Foto verlässt das Gerät nicht. Ergebnis ist eine Schätzung, kein 3D-Scan.
import type { Avatar } from './types'

const VERSION = '1.4.0'
export async function estimateBody(img: HTMLImageElement | ImageBitmap): Promise<Partial<Avatar> & { confidence: number }> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
  const fileset = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`)
  const lm = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' },
    runningMode: 'IMAGE', numPoses: 1,
  })
  const res = lm.detect(img as any)
  lm.close()
  const p = res.landmarks?.[0]
  if (!p) throw new Error('Keine Person erkannt. Bitte ein Ganzkörperfoto von vorne, Arme leicht vom Körper.')
  const w = 'naturalWidth' in img ? img.naturalWidth : img.width, h = 'naturalHeight' in img ? img.naturalHeight : img.height
  const P = (i: number) => ({ x: p[i].x * w, y: p[i].y * h, v: p[i].visibility ?? 1 })
  const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
  const need = [0, 11, 12, 23, 24, 27, 28]
  const vis = need.map((i) => P(i).v)
  if (Math.min(...vis) < 0.5) throw new Error('Kopf bis Füße müssen gut sichtbar sein.')
  const shoulderW = d(P(11), P(12)), hipW = d(P(23), P(24))
  const midHip = { x: (P(23).x + P(24).x) / 2, y: (P(23).y + P(24).y) / 2 }
  const midAnkle = { x: (P(27).x + P(28).x) / 2, y: (P(27).y + P(28).y) / 2 }
  const top = P(0).y - shoulderW * 0.45  // Scheitel ≈ über der Nase
  const total = midAnkle.y - top
  const legRatio = d(midHip, midAnkle) / total   // typisch ≈ 0.47
  const swRatio = shoulderW / total               // typisch ≈ 0.20
  const hipRatio = hipW / shoulderW               // Gelenkpunkte: typisch ≈ 0.72 (w), 0.62 (m)
  const clamp = (x: number, a = 0.8, b = 1.2) => Math.min(b, Math.max(a, x))
  return {
    legs: clamp(legRatio / 0.47, 0.85, 1.15),
    shoulders: clamp(swRatio / 0.205),
    hips: clamp(hipRatio / 0.72),
    confidence: Math.min(...vis),
  }
}
