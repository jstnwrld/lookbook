import type { CategoryId, Pattern, StyleTag } from './types'

export interface Ranked { id: string; p: number }
export interface Recognition {
  category: Ranked[]; pattern: Ranked[]; style: Ranked[]; material: Ranked[]; fit: Ranked[]; length: Ranked[]
}

type Listener = (p: { stage: string; loaded: number; total: number }) => void
let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>()
const listeners = new Set<Listener>()

function w() {
  if (worker) return worker
  worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (ev) => {
    const m = ev.data
    if (m.type === 'progress') { listeners.forEach((l) => l(m)); return }
    const p = pending.get(m.id); if (!p) return
    pending.delete(m.id)
    m.ok ? p.res(m.result) : p.rej(new Error(m.error))
  }
  worker.onerror = (e) => { pending.forEach((p) => p.rej(new Error(e.message || 'Fehler in der Erkennung'))); pending.clear() }
  return worker
}

function call<T>(kind: string, blob?: Blob): Promise<T> {
  const id = ++seq
  return new Promise<T>((res, rej) => { pending.set(id, { res, rej }); w().postMessage({ id, kind, blob }) })
}

export const onModelProgress = (l: Listener) => { listeners.add(l); return () => listeners.delete(l) }
export const recognize = (b: Blob) => call<Recognition>('classify', b)
export const segmentAI = (b: Blob) =>
  call<{ width: number; height: number; channels: number; data: Uint8Array }>('segment', b)
export const hasWebGPU = () => typeof navigator !== 'undefined' && 'gpu' in navigator

export const top = <T extends string>(r: Ranked[]) => r[0]?.id as T
export type { CategoryId, Pattern, StyleTag }
