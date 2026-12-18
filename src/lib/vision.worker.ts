/// <reference lib="webworker" />
// Läuft im Hintergrund-Thread: Mode-Erkennung (Marqo FashionSigLIP, Apache-2.0)
// und optional KI-Freistellen (RMBG-1.4 von BRIA, für private Nutzung frei). Alles lokal im Browser.
import { env, AutoProcessor, SiglipVisionModel, RawImage, pipeline } from '@huggingface/transformers'
import embeds from './embeds.json'

env.allowLocalModels = false
env.useBrowserCache = true

const SIGLIP = 'Marqo/marqo-fashionSigLIP'
// BiRefNet_lite brach am 18.12.2026 in transformers.js 3.8.1 auf WebGPU und WASM ab, RMBG-1.4 läuft auf beiden
const RMBG = 'briaai/RMBG-1.4'

let proc: any = null
let vision: any = null
let seg: any = null

const post = (m: any) => (self as any).postMessage(m)
const progress = (stage: string) => (p: any) => {
  if (p?.status === 'progress' && p.total) post({ type: 'progress', stage, loaded: p.loaded, total: p.total, file: p.file })
}

async function loadVision() {
  if (vision) return
  const hasGPU = !!(self.navigator as any).gpu
  proc = await AutoProcessor.from_pretrained(SIGLIP)
  vision = await SiglipVisionModel.from_pretrained(SIGLIP, {
    model_file_name: 'vision_model', dtype: 'q4',
    device: hasGPU ? 'wasm' : 'wasm', // q4 läuft auf WASM am stabilsten (auch iPhone)
    progress_callback: progress('Mode-Erkennung'),
  } as any)
}

function rank(vec: number[], group: keyof typeof embeds) {
  const list = (embeds as any)[group] as [string, number[]][]
  const scores = list.map(([k, e]) => [k, e.reduce((a, x, i) => a + x * vec[i], 0)] as [string, number])
  const max = Math.max(...scores.map((s) => s[1]))
  const exps = scores.map(([k, s]) => [k, Math.exp((s - max) * 100)] as [string, number])
  const sum = exps.reduce((a, [, e]) => a + e, 0)
  return exps.map(([k, e]) => ({ id: k, p: e / sum })).sort((a, b) => b.p - a.p)
}

self.onmessage = async (ev: MessageEvent) => {
  const { id, kind, blob } = ev.data
  try {
    if (kind === 'classify') {
      await loadVision()
      const img = await RawImage.fromBlob(blob)
      const out = await vision(await proc(img))
      const v: number[] = out.image_embeds.tolist()[0]
      const n = Math.hypot(...v)
      const vec = v.map((x) => x / n)
      post({ id, ok: true, result: {
        category: rank(vec, 'category'), pattern: rank(vec, 'pattern'), style: rank(vec, 'style'),
        material: rank(vec, 'material'), fit: rank(vec, 'fit'), length: rank(vec, 'length'),
      } })
    } else if (kind === 'segment') {
      if (!seg) {
        const gpu = !!(await (self.navigator as any).gpu?.requestAdapter?.().catch(() => null))
        const load = (device: string, dtype: string) => pipeline('image-segmentation', RMBG, {
          device, dtype, progress_callback: progress('KI-Freistellen'),
        } as any)
        // WebGPU mit fp16 (88 MB, ca. 1–2 s), sonst WASM mit q8 (44 MB, ca. 9 s)
        seg = gpu ? await load('webgpu', 'fp16').catch(() => load('wasm', 'q8')) : await load('wasm', 'q8')
      }
      const img = await RawImage.fromBlob(blob)
      const res = await seg(img)
      const mask = (Array.isArray(res) ? res[0] : res).mask as any
      post({ id, ok: true, result: { width: mask.width, height: mask.height, channels: mask.channels, data: mask.data } })
    } else if (kind === 'warmup') {
      await loadVision(); post({ id, ok: true, result: null })
    }
  } catch (e: any) {
    post({ id, ok: false, error: String(e?.message ?? e) })
  }
}
