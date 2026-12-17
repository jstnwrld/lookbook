import * as THREE from 'three'
import type { Avatar } from '../lib/types'

// Prozeduraler Körper: alle Formen werden aus Profilkurven gedreht (LatheGeometry).
// Kleidung nutzt dieselben Profile mit etwas Abstand, so passt sie zu jedem Körper.

export interface Landmarks {
  H: number; s: number
  ankle: number; knee: number; crotch: number; hip: number; waist: number; underbust: number; bust: number
  armpit: number; shoulder: number; neck: number; chin: number; headC: number
  r: { crotch: number; hip: number; waist: number; underbust: number; bust: number; armpit: number; shoulder: number; neck: number }
  legX: number; legTop: number
  armLen: number; armAngle: number; shoulderX: number; shoulderY: number
  female: boolean; depth: number
}

export function landmarks(a: Avatar): Landmarks {
  const H = a.height / 100
  const s = (H / 1.68) * (0.9 + 0.1 * a.weight)
  const f = a.sex === 'weiblich'
  const crotch = H * 0.468 * (0.9 + 0.1 * a.legs)
  const neck = H * 0.835
  const t = (k: number) => crotch + k * (neck - crotch)
  const fill = a.weight
  const r = f
    ? { crotch: 0.1 * a.hips, hip: 0.172 * a.hips, waist: 0.122 * a.waist, underbust: 0.128, bust: 0.142 * (0.85 + 0.15 * a.bust), armpit: 0.148, shoulder: 0.168 * a.shoulders, neck: 0.047 }
    : { crotch: 0.1 * a.hips, hip: 0.158 * a.hips, waist: 0.142 * a.waist, underbust: 0.152, bust: 0.162 * (0.9 + 0.1 * a.bust), armpit: 0.17, shoulder: 0.198 * a.shoulders, neck: 0.058 }
  for (const k of Object.keys(r) as (keyof typeof r)[]) r[k] *= s * (k === 'neck' ? 1 : fill)
  const shoulderY = t(0.855)
  return {
    H, s, female: f, depth: f ? 0.7 : 0.66,
    ankle: H * 0.045, knee: crotch * 0.56, crotch,
    hip: t(0.12), waist: t(0.4), underbust: t(0.56), bust: t(0.64), armpit: t(0.78), shoulder: shoulderY, neck,
    chin: H * 0.872, headC: H * 0.932,
    r, legX: r.hip * 0.47, legTop: crotch + 0.1 * s,
    armLen: H * 0.335 * (0.95 + 0.05 * a.legs), armAngle: 0.2, shoulderX: Math.max(r.shoulder * 0.84, r.armpit + 0.004 * s), shoulderY: shoulderY - 0.018 * s,
  }
}

const v = (x: number, y: number) => new THREE.Vector2(Math.max(0.0005, x), y)

/** glättet Stützpunkte (r,y) zu einer feinen Kurve */
function smooth(pts: [number, number][], n = 48) {
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)))
  return curve.getPoints(n)
}

export function torsoKeys(L: Landmarks): [number, number][] {
  const { r } = L
  return [
    [r.crotch * 0.9, L.crotch + 0.005 * L.s],
    [r.hip * 0.9, L.crotch + 0.05 * L.s],
    [r.hip, L.hip],
    [(r.hip + r.waist) / 2 + 0.006 * L.s, (L.hip + L.waist) / 2],
    [r.waist, L.waist],
    [r.underbust, L.underbust],
    [r.bust, L.bust],
    [Math.max(r.armpit, r.bust * 0.98), L.armpit],
    ...shoulderArc(L),
    [r.neck, L.neck + 0.02 * L.s],
    [r.neck * 0.95, L.chin + 0.005],
  ]
}

/** runde Schulterlinie: Viertelellipse von der Schulterspitze zum Halsansatz */
function shoulderArc(L: Landmarks): [number, number][] {
  const { r } = L
  const x0 = r.neck * 1.3, x1 = Math.max(r.armpit, r.bust * 0.98)
  const yTop = L.neck - 0.004 * L.s, yTip = L.shoulder - 0.012 * L.s
  const out: [number, number][] = []
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    // i=0: Schulterspitze (außen), i=5: Halsansatz
    const x = x0 + (x1 - x0) * Math.cos(a)
    const y = yTip + (yTop - yTip) * Math.sin(a)
    out.push([x, y])
  }
  return out
}

/** Oberkörper vorn/hinten oberhalb der Achsel weich abflachen:
 *  Schultern bleiben breit, werden aber nach oben zum Hals hin flach (kein Zylinder). */
function frontLimit(L: Landmarks, y: number, extra: number) {
  const zArm = (Math.max(L.r.armpit, L.r.bust * 0.98) + extra) * L.depth
  const zNeck = (L.r.neck + extra) * 0.98
  const y0 = L.armpit - 0.02 * L.s, y1 = L.neck
  if (y <= y0) return Infinity
  const t = Math.min(1, (y - y0) / (y1 - y0))
  const e = t * t * (3 - 2 * t)
  return zArm + (zNeck - zArm) * e
}
const softMin = (a: number, b: number, k: number) => (b === Infinity ? a : -k * Math.log(Math.exp(-a / k) + Math.exp(-b / k)))

/** Lathe für den Oberkörper mit abgeflachter Schulterpartie */
export function torsoLathe(points: THREE.Vector2[], L: Landmarks, extra = 0, segs = 64) {
  const g = new THREE.LatheGeometry(points, segs)
  const pos = g.attributes.position as THREE.BufferAttribute
  const k = 0.006 * L.s
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), z = pos.getZ(i) * (L.depth + (extra > 0 ? 0.02 : 0))
    const lim = frontLimit(L, y, extra)
    pos.setZ(i, Math.sign(z) * softMin(Math.abs(z), lim, k))
  }
  g.computeVertexNormals()
  return g
}

/** Teilprofil zwischen y0 und y1 mit Abstand off; flare weitet nach unten */
export function sliceProfile(keys: [number, number][], y0: number, y1: number, off: number, n = 40) {
  const pts = smooth(keys, 120)
  const out: THREE.Vector2[] = []
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n
    let k = 0
    while (k < pts.length - 2 && pts[k + 1].y < y) k++
    const a = pts[k], b = pts[k + 1]
    const t = b.y === a.y ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)))
    out.push(v(a.x + (b.x - a.x) * t + off, y))
  }
  return out
}

export function lathe(points: THREE.Vector2[], depth = 1, segs = 48) {
  const g = new THREE.LatheGeometry(points, segs)
  g.scale(1, 1, depth)
  g.computeVertexNormals()
  return g
}

/** Brust als weiche Ausformung der Vorderseite (statt aufgesetzter Kugeln) */
export function bustDeform(g: THREE.BufferGeometry, L: Landmarks, scale = 1) {
  if (!L.female) return g
  const pos = g.attributes.position as THREE.BufferAttribute
  const amt = 0.042 * L.s * scale * (L.r.bust / (0.142 * L.s))
  const cx = L.r.bust * 0.42, sy = 0.055 * L.s, sx = 0.05 * L.s
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    if (z <= 0) continue
    const fy = Math.exp(-(((y - (L.bust - 0.008 * L.s)) / sy) ** 2))
    const fx = Math.exp(-(((Math.abs(x) - cx) / sx) ** 2))
    const front = Math.min(1, z / (L.r.bust * L.depth * 0.6))
    pos.setZ(i, z + amt * fy * fx * front)
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
  return g
}

export function torsoGeometry(L: Landmarks) {
  const keys = torsoKeys(L)
  const pts = [v(0.0005, L.crotch - 0.01 * L.s), ...smooth(keys, 64)]
  return bustDeform(torsoLathe(pts, L), L)
}

export function legKeys(L: Landmarks): [number, number][] {
  const s = L.s, rh = L.r.hip / (0.172 * s)
  return [
    [0.026 * s, L.ankle],
    [0.034 * s, L.ankle + 0.06 * s],
    [0.052 * s, L.knee - 0.16 * s],
    [0.045 * s, L.knee],
    [0.06 * s * rh, L.knee + 0.12 * s],
    [0.08 * s * rh, L.legTop - 0.11 * s],
    [0.088 * s * rh, L.legTop - 0.05 * s],
    [0.082 * s * rh, L.legTop],
  ]
}
export function legGeometry(L: Landmarks) {
  const pts = [v(0.0005, L.ankle - 0.01), ...smooth(legKeys(L), 50)]
  return lathe(pts, 0.94)
}

/** Arm als Lathe entlang y (0 = Handgelenk, armLen = Schulter), danach gedreht */
export function armKeys(L: Landmarks): [number, number][] {
  const s = L.s, len = L.armLen, m = L.female ? 1 : 1.18
  return [
    [0.022 * s * m, 0], [0.03 * s * m, len * 0.18], [0.034 * s * m, len * 0.4], [0.03 * s * m, len * 0.5],
    [0.037 * s * m, len * 0.66], [0.043 * s * m, len * 0.84], [0.047 * s * m, len * 0.95], [0.036 * s * m, len + 0.03 * s], [0.0005, len + 0.048 * s],
  ]
}
export function armGeometry(L: Landmarks) { return lathe(smooth(armKeys(L), 40), 1, 28) }

export function armTransform(L: Landmarks, side: 1 | -1) {
  // Armwurzel an der Schulter, Arm hängt leicht abgespreizt (A-Pose)
  const ang = L.armAngle
  const pos = new THREE.Vector3(side * L.shoulderX + side * Math.sin(ang) * L.armLen, L.shoulderY - Math.cos(ang) * L.armLen, 0)
  return { position: pos, rotation: new THREE.Euler(0, 0, side * ang) }
}

/** Ärmel: Teilprofil des Arms von Länge 'from' bis Schulter */
export function sleeveGeometry(L: Landmarks, from01: number, off: number, puff = 0) {
  // bis über die Schulterkappe, oben geschlossen – sonst schaut die Haut heraus
  const keys = armKeys(L).slice(0, -1)
  const capY = L.armLen + 0.03 * L.s
  const y0 = L.armLen * from01
  const pts = sliceProfile(keys.map(([r, y]) => [r, y] as [number, number]), y0, capY, off, 24)
  if (puff) pts.forEach((p, i) => (p.x += puff * Math.sin((i / (pts.length - 1)) * Math.PI)))
  const rTop = pts[pts.length - 1].x
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    pts.push(new THREE.Vector2(Math.max(0.0005, rTop * Math.cos(a)), capY + (0.018 * L.s + off) * Math.sin(a)))
  }
  return lathe(pts, 1, 28)
}

export function skirtGeometry(L: Landmarks, yTop: number, yHem: number, flare: number, off: number, depth = 0.82) {
  const top = sliceProfile(torsoKeys(L), Math.min(yTop, L.hip), yTop, off, 10)
  const startR = top[top.length - 1]?.x ?? L.r.waist + off
  const hipR = L.r.hip + off * 1.4
  const pts: THREE.Vector2[] = []
  const n = 24
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const y = yTop + (yHem - yTop) * t
    const passHip = y > L.hip ? startR + (hipR - startR) * ((yTop - y) / Math.max(0.001, yTop - L.hip)) : hipR + flare * ((L.hip - y) / Math.max(0.001, L.hip - yHem))
    pts.push(v(passHip, y))
  }
  return lathe(pts.reverse(), depth)
}

export function headGeometry(L: Landmarks) {
  const g = new THREE.SphereGeometry(1, 40, 32)
  g.scale(0.073 * L.s, 0.097 * L.s, 0.088 * L.s)
  return g
}

export function footGeometry(L: Landmarks, off = 0, height = 0.06) {
  const g = new THREE.CapsuleGeometry((0.036 + off) * L.s, 0.16 * L.s, 6, 16)
  g.rotateX(Math.PI / 2)
  g.scale(1, (height / 0.07) * 0.75, 1)
  return g
}
