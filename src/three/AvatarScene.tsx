import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Avatar, Item } from '../lib/types'
import { CAT } from '../lib/categories'
import { imageUrl } from '../lib/store'
import {
  armGeometry, armTransform, bustDeform, torsoLathe, footGeometry, headGeometry, landmarks, lathe, legGeometry, legKeys, sleeveGeometry,
  skirtGeometry, sliceProfile, torsoGeometry, torsoKeys, type Landmarks,
} from './body'
import { fabricProps, patternTexture } from './fabric'

export type View = 'front' | 'side' | 'back'

function useMat(color: string, props: Record<string, number> = {}) {
  return useMemo(() => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, ...props }), [color, JSON.stringify(props)])
}

function Skin({ avatar, L, hideFeet }: { avatar: Avatar; L: Landmarks; hideFeet: boolean }) {
  const skin = useMat(avatar.skin, { roughness: 0.55, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd9c4') as any })
  const torso = useMemo(() => torsoGeometry(L), [L])
  const leg = useMemo(() => legGeometry(L), [L])
  const arm = useMemo(() => armGeometry(L), [L])
  const head = useMemo(() => headGeometry(L), [L])
  const foot = useMemo(() => footGeometry(L), [L])
  return (
    <group>
      <mesh geometry={torso} material={skin} castShadow />
      {[-1, 1].map((sd) => <mesh key={'l' + sd} geometry={leg} material={skin} position={[sd * L.legX, 0, 0]} castShadow />)}
      {[-1, 1].map((sd) => {
        const t = armTransform(L, sd as 1 | -1)
        return (
          <group key={'a' + sd} position={t.position} rotation={t.rotation}>
            <mesh geometry={arm} material={skin} castShadow />
            <mesh material={skin} position={[0, -0.06 * L.s, 0.004]} scale={[0.75, 1, 0.42]}>
              <capsuleGeometry args={[0.03 * L.s, 0.07 * L.s, 6, 12]} />
            </mesh>
          </group>
        )
      })}
      <mesh geometry={head} material={skin} position={[0, L.headC, 0.005]} castShadow />
      {/* dezentes Gesicht: Nase, Augen */}
      <mesh material={skin} position={[0, L.headC - 0.012 * L.s, 0.086 * L.s]} scale={[0.6, 1, 0.7]}><sphereGeometry args={[0.014 * L.s, 12, 10]} /></mesh>
      {[-1, 1].map((sd) => (
        <mesh key={'e' + sd} position={[sd * 0.026 * L.s, L.headC + 0.012 * L.s, 0.079 * L.s]} scale={[1.25, 0.7, 0.4]}>
          <sphereGeometry args={[0.0085 * L.s, 12, 10]} />
          <meshStandardMaterial color={avatar.eyes} roughness={0.25} />
        </mesh>
      ))}
      {!hideFeet && [-1, 1].map((sd) => <mesh key={'f' + sd} geometry={foot} material={skin} position={[sd * L.legX, 0.028 * L.s, 0.05 * L.s]} />)}
    </group>
  )
}

function Hair({ avatar, L }: { avatar: Avatar; L: Landmarks }) {
  const mat = useMat(avatar.hairColor, { roughness: 0.5, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(avatar.hairColor).offsetHSL(0, 0, 0.25) as any })
  const s = L.s, y = L.headC
  const cap = (
    <mesh material={mat} position={[0, y + 0.006 * s, -0.006 * s]} rotation={[-0.5, 0, 0]} scale={[0.08 * s, 0.104 * s, 0.097 * s]}>
      <sphereGeometry args={[1, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
    </mesh>
  )
  switch (avatar.hair) {
    case 'kurz':
      return <mesh material={mat} position={[0, y + 0.008 * s, -0.006 * s]} rotation={[-0.45, 0, 0]} scale={[0.077 * s, 0.1 * s, 0.093 * s]}><sphereGeometry args={[1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.48]} /></mesh>
    case 'bob':
      return (
        <group>
          {cap}
          <mesh material={mat} position={[0, y - 0.035 * s, -0.012 * s]} scale={[0.088 * s, 0.075 * s, 0.092 * s]}>
            <sphereGeometry args={[1, 32, 20, Math.PI * 0.15, Math.PI * 1.7, Math.PI * 0.25, Math.PI * 0.5]} />
          </mesh>
        </group>
      )
    case 'dutt':
      return <group>{cap}<mesh material={mat} position={[0, y + 0.06 * s, -0.07 * s]}><sphereGeometry args={[0.04 * s, 24, 18]} /></mesh></group>
    case 'zopf':
      return (
        <group>{cap}
          <mesh material={mat} position={[0, y - 0.09 * s, -0.095 * s]} rotation={[0.12, 0, 0]}><capsuleGeometry args={[0.022 * s, 0.17 * s, 6, 12]} /></mesh>
        </group>
      )
    case 'locken':
      return (
        <group>{cap}
          {Array.from({ length: 26 }, (_, i) => {
            const a = (i / 26) * Math.PI * 2 * 1.0, ring = i % 2
            if (Math.cos(a) > 0.55) return null
            return <mesh key={i} material={mat} position={[Math.sin(a) * 0.085 * s, y - (0.02 + ring * 0.05) * s, Math.cos(a) * 0.08 * s - 0.01 * s]}><sphereGeometry args={[0.03 * s, 12, 10]} /></mesh>
          })}
        </group>
      )
    default: // lang
      return (
        <group>{cap}
          <mesh material={mat} position={[0, y - 0.1 * s, -0.062 * s]} rotation={[0.08, 0, 0]} scale={[1, 1, 0.38]}>
            <capsuleGeometry args={[0.078 * s, 0.17 * s, 8, 24]} />
          </mesh>
        </group>
      )
  }
}

/** Nur echte Muster als Bildausschnitt übertragen; Uni und Denim bleiben Farbe (sonst landen Fotoreste auf der Form) */
const TEXTURED = new Set(['streifen', 'karo', 'blumen', 'punkte', 'print', 'leo', 'strick'])

function useGarmentMaterial(item: Item) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let on = true
    setTex(null)
    if (TEXTURED.has(item.pattern) && item.imageId) {
      imageUrl(item.imageId).then((u) => (u ? patternTexture(u, item.imageId!) : null)).then((t) => { if (on && t) setTex(t) })
    }
    return () => { on = false }
  }, [item.imageId, item.pattern])
  return useMemo(() => {
    const p = fabricProps(item)
    const m = new THREE.MeshPhysicalMaterial({
      color: tex ? '#ffffff' : item.color, side: THREE.DoubleSide, ...p, envMapIntensity: 0.55,
      sheenColor: new THREE.Color(item.color).offsetHSL(0, -0.1, 0.08),
    })
    if (tex) { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(5, 4); m.map = t }
    if (!item.owned) { m.transparent = true; m.opacity = 0.92 }
    return m
  }, [item.color, item.material, item.pattern, item.owned, tex])
}

function Garment({ item, L, layer }: { item: Item; L: Landmarks; layer: number }) {
  const mat = useGarmentMaterial(item)
  const s = L.s
  const geo = useMemo(() => {
    const off = (0.006 + layer * 0.007) * s
    const tk = torsoKeys(L)
    const torso = (y0: number, y1: number, o = off) => bustDeform(torsoLathe(sliceProfile(tk, y0, y1, o, 44), L, o), L, 1 + o / (0.05 * s))
    const legs = (y0: number, y1: number, o: number, flare = 0) => {
      const pts = sliceProfile(legKeys(L), y0, y1, o, 30)
      if (flare) pts.forEach((p, i) => (p.x += flare * (1 - i / (pts.length - 1)) ** 1.6))
      return lathe(pts, 0.96)
    }
    const len = item.length
    // Oberteile mit Ärmeln reichen bis knapp unter den Halsansatz (Schultern bedeckt)
    const top = L.neck - (0.012 - layer * 0.002) * s
    const g: { torso?: THREE.BufferGeometry; sleeve?: THREE.BufferGeometry; legs?: THREE.BufferGeometry; skirt?: THREE.BufferGeometry; extra?: 'hood' | 'collar' | 'shoe' | 'heel' | 'bag' | 'acc' } = {}
    switch (item.category) {
      case 'tshirt': g.torso = torso(L.hip - 0.02 * s, top); g.sleeve = sleeveGeometry(L, 0.7, off * 1.6, 0.004 * s); break
      case 'top': g.torso = torso(len === 'kurz' ? L.waist + 0.02 * s : L.hip, L.armpit + 0.012 * s); break
      case 'sport': g.torso = torso(L.underbust - 0.02 * s, L.armpit + 0.015 * s, 0.003 * s); break
      case 'hemd': case 'bluse':
        g.torso = torso(L.hip - 0.05 * s, top); g.sleeve = sleeveGeometry(L, 0.06, off * 1.4, item.category === 'bluse' ? 0.008 * s : 0); g.extra = 'collar'; break
      case 'pullover': g.torso = torso(L.hip - 0.03 * s, top, off + 0.005 * s); g.sleeve = sleeveGeometry(L, 0.04, off * 1.8 + 0.004 * s, 0.005 * s); break
      case 'hoodie': g.torso = torso(L.hip - 0.04 * s, top, off + 0.008 * s); g.sleeve = sleeveGeometry(L, 0.04, off * 2 + 0.005 * s, 0.006 * s); g.extra = 'hood'; break
      case 'jeans': case 'stoffhose': {
        const wide = item.fit === 'weit' || item.category === 'stoffhose'
        g.torso = torso(L.crotch - 0.01 * s, L.waist + 0.012 * s, off)
        g.legs = legs(L.ankle + 0.015 * s, L.legTop, off + (item.fit === 'eng' ? 0 : 0.004 * s), wide ? 0.03 * s : 0.006 * s)
        break
      }
      case 'shorts': g.torso = torso(L.crotch - 0.01 * s, L.waist + 0.01 * s, off); g.legs = legs(L.legTop - 0.15 * s, L.legTop, off + 0.012 * s, 0.012 * s); break
      case 'rock': {
        const hem = len === 'kurz' ? L.legTop - 0.17 * s : len === 'lang' ? L.ankle + 0.08 * s : L.knee - 0.02 * s
        g.skirt = skirtGeometry(L, L.waist + 0.01 * s, hem, item.fit === 'eng' ? 0.0 : 0.07 * s, off); break
      }
      case 'kleid': {
        const hem = len === 'kurz' ? L.legTop - 0.15 * s : len === 'lang' ? L.ankle + 0.06 * s : L.knee - 0.03 * s
        g.torso = torso(L.waist - 0.01 * s, L.armpit + 0.025 * s, off)
        g.skirt = skirtGeometry(L, L.waist, hem, item.fit === 'eng' ? 0.005 * s : 0.08 * s, off)
        break
      }
      case 'jacke': g.torso = torso(L.hip - 0.04 * s, top, 0.03 * s); g.sleeve = sleeveGeometry(L, 0.03, 0.02 * s, 0.004 * s); g.extra = 'collar'; break
      case 'mantel':
        g.torso = torso(L.waist, top, 0.034 * s); g.sleeve = sleeveGeometry(L, 0.02, 0.024 * s, 0.004 * s)
        g.skirt = skirtGeometry(L, L.waist + 0.005 * s, L.knee - 0.07 * s, 0.05 * s, 0.034 * s, L.depth + 0.04); g.extra = 'collar'; break
      case 'sneaker': g.extra = 'shoe'; break
      case 'schuhe': g.extra = 'heel'; break
      case 'tasche': g.extra = 'bag'; break
      case 'accessoire': g.extra = 'acc'; break
    }
    return g
  }, [item.category, item.length, item.fit, L, layer])

  const sleeves = geo.sleeve && [-1, 1].map((sd) => {
    const t = armTransform(L, sd as 1 | -1)
    return <mesh key={sd} geometry={geo.sleeve} material={mat} position={t.position} rotation={t.rotation} castShadow />
  })
  return (
    <group>
      {geo.torso && <mesh geometry={geo.torso} material={mat} castShadow />}
      {sleeves}
      {geo.legs && [-1, 1].map((sd) => <mesh key={'g' + sd} geometry={geo.legs} material={mat} position={[sd * L.legX, 0, 0]} castShadow />)}
      {geo.skirt && <mesh geometry={geo.skirt} material={mat} castShadow />}
      {geo.extra === 'collar' && (
        <mesh material={mat} position={[0, L.neck - 0.004 * s, 0.006 * s]} rotation={[Math.PI / 2 - 0.25, 0, 0]} scale={[1, L.depth + 0.15, 1]}>
          <torusGeometry args={[L.r.neck * 1.45, 0.011 * s, 10, 32]} />
        </mesh>
      )}
      {geo.extra === 'hood' && (
        <mesh material={mat} position={[0, L.neck + 0.005 * s, -0.055 * s]} rotation={[0.9, 0, 0]} scale={[1, 0.6, 1]}>
          <torusGeometry args={[0.07 * s, 0.03 * s, 12, 24, Math.PI]} />
        </mesh>
      )}
      {(geo.extra === 'shoe' || geo.extra === 'heel') && [-1, 1].map((sd) => (
        <group key={'s' + sd} position={[sd * L.legX, geo.extra === 'heel' ? 0.036 * s : 0.032 * s, 0.052 * s]} rotation={[geo.extra === 'heel' ? -0.12 : 0, 0, 0]}>
          <mesh material={mat} geometry={footGeometry(L, geo.extra === 'shoe' ? 0.011 : 0.006, geo.extra === 'shoe' ? 0.085 : 0.065)} castShadow />
          {geo.extra === 'shoe' && <mesh position={[0, -0.026 * s, 0]} scale={[1.05, 0.25, 1.04]} geometry={footGeometry(L, 0.012, 0.08)}><meshStandardMaterial color="#f3f1ec" roughness={0.7} /></mesh>}
          {geo.extra === 'heel' && <mesh material={mat} position={[0, -0.02 * s, -0.1 * s]}><cylinderGeometry args={[0.008 * s, 0.006 * s, 0.05 * s, 10]} /></mesh>}
        </group>
      ))}
      {geo.extra === 'bag' && (
        <group position={[L.r.hip + 0.06 * s, L.hip - 0.02 * s, 0.02 * s]} rotation={[0, 0, 0.08]}>
          <mesh material={mat} castShadow><boxGeometry args={[0.07 * s, 0.17 * s, 0.24 * s]} /></mesh>
          <mesh material={mat} position={[-0.02 * s, (L.shoulder - L.hip) / 2 + 0.05 * s, 0]} rotation={[0, 0, -0.12]}>
            <cylinderGeometry args={[0.005 * s, 0.005 * s, L.shoulder - L.hip + 0.02, 8]} />
          </mesh>
        </group>
      )}
      {geo.extra === 'acc' && (
        <mesh material={mat} position={[0, L.neck - 0.012 * s, 0.01 * s]} rotation={[Math.PI / 2 - 0.35, 0, 0]} scale={[1, L.depth + 0.2, 1]}>
          <torusGeometry args={[L.r.neck * 1.7, 0.006 * s, 8, 40]} />
        </mesh>
      )}
    </group>
  )
}

/** Reihenfolge der Ebenen: Unterteil, Oberteil, Kleid, Jacke außen */
function layerOf(i: Item) {
  const slot = CAT[i.category].slot
  return slot === 'bottom' ? 0 : slot === 'top' ? 1 : slot === 'onepiece' ? 1 : slot === 'outer' ? 3 : 0
}

function CameraRig({ view, L, controls }: { view: View; L: Landmarks; controls: React.RefObject<any> }) {
  const { camera, size } = useThree()
  const goal = useRef<number | null>(null)
  useEffect(() => { goal.current = view === 'front' ? 0 : view === 'side' ? Math.PI / 2 : Math.PI }, [view])
  useEffect(() => {
    const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180
    const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 0.6
    const fitH = (L.H * 0.56) / Math.tan(fov / 2)
    const fitW = (L.H * 0.3) / (Math.tan(fov / 2) * Math.max(0.3, aspect))
    const dist = Math.min(6.5, Math.max(fitH, fitW))
    camera.position.set(0, L.H * 0.55, dist)
    controls.current?.target.set(0, L.H * 0.5, 0)
    controls.current?.update()
  }, [L.H, camera, size.width, size.height])
  useFrame((_, dt) => {
    const c = controls.current
    if (!c || goal.current == null) return
    const cur = c.getAzimuthalAngle()
    let d = goal.current - cur
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    if (Math.abs(d) < 0.003) { goal.current = null; return }
    c.setAzimuthalAngle(cur + d * Math.min(1, dt * 7))
    c.update()
  })
  return null
}

/** meldet das erste gezeichnete Bild (für die Ladeanzeige) */
function FirstFrame({ onFrame }: { onFrame?: () => void }) {
  const done = useRef(false)
  useFrame(() => { if (!done.current) { done.current = true; requestAnimationFrame(() => onFrame?.()) } })
  return null
}

export default function AvatarScene({ avatar, items, view = 'front', spin = false, onReady, onFrame }: {
  avatar: Avatar; items: Item[]; view?: View; spin?: boolean; onReady?: (canvas: HTMLCanvasElement) => void; onFrame?: () => void; compact?: boolean
}) {
  const L = useMemo(() => landmarks(avatar), [avatar])
  const controls = useRef<any>(null)
  const worn = useMemo(() => [...items].sort((a, b) => layerOf(a) - layerOf(b)), [items])
  const hasShoes = worn.some((i) => CAT[i.category].slot === 'shoes')
  return (
    <Canvas
      shadows dpr={[1, 2]} gl={{ preserveDrawingBuffer: true, antialias: true }}
      camera={{ fov: 28, position: [0, L.H * 0.55, L.H * 2.4], near: 0.05, far: 40 }}
      onCreated={({ gl, camera, scene }) => { onReady?.(gl.domElement); if (import.meta.env.DEV) (window as any).__three = { camera, scene } }}
      aria-label="3D-Avatar"
    >
      <Suspense fallback={null}>
        <Environment resolution={256}>
          <Lightformer intensity={2.2} position={[0, 4, 3]} scale={[6, 3, 1]} />
          <Lightformer intensity={1.1} position={[-4, 2, -1]} rotation-y={Math.PI / 2} scale={[4, 4, 1]} color="#fff3e6" />
          <Lightformer intensity={0.9} position={[4, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[4, 3, 1]} color="#e9f0ff" />
          <Lightformer intensity={0.6} position={[0, 1, -4]} scale={[6, 2, 1]} />
        </Environment>
      </Suspense>
      <FirstFrame onFrame={onFrame} />
      <hemisphereLight args={['#fffaf2', '#d8cbbb', 0.55]} />
      <directionalLight position={[0, 0.9, 3]} intensity={0.45} />
      <directionalLight position={[1.5, 3.5, 2.5]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.025} />
      <group>
        <Skin avatar={avatar} L={L} hideFeet={hasShoes} />
        <Hair avatar={avatar} L={L} />
        {worn.map((it, i) => <Garment key={it.id} item={it} L={L} layer={layerOf(it) + (i > 0 && layerOf(worn[i - 1]) === layerOf(it) ? 1 : 0)} />)}
      </group>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.42} scale={2.4} blur={2.4} far={1.2} resolution={512} color="#3a2f28" />
      <OrbitControls ref={controls} enablePan={false} minDistance={0.7} maxDistance={7} minPolarAngle={0.35} maxPolarAngle={Math.PI / 1.85} autoRotate={spin} autoRotateSpeed={1.6} enableDamping />
      <CameraRig view={view} L={L} controls={controls} />
    </Canvas>
  )
}
