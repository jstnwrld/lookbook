// Produktlink importieren. Eine statische App darf fremde Shops nicht direkt lesen (CORS).
// Reihenfolge: 1) Microlink (Metadaten, CORS *, Gratis-Kontingent)  2) Jina Reader (Text)
// Viele große Shops (Zara, Zalando, H&M) sperren Bots → dann Screenshot/Foto als Weg.
// Es wird nur die Produkt-URL übertragen, keine persönlichen Daten.

export interface ImportedProduct {
  url: string; shop: string; name?: string; brand?: string; image?: string; price?: number; currency?: string
  description?: string; color?: string; material?: string; sizes?: string[]; source: string
}

export function shopName(url: string) {
  try {
    const h = new URL(url).hostname.replace(/^www\.|^m\./, '')
    const known: Record<string, string> = {
      'zara.com': 'Zara', 'hm.com': 'H&M', 'www2.hm.com': 'H&M', 'asos.com': 'ASOS', 'aboutyou.de': 'About You',
      'zalando.de': 'Zalando', 'nike.com': 'Nike', 'adidas.de': 'Adidas', 'mango.com': 'Mango', 'shop.mango.com': 'Mango',
      'massimodutti.com': 'Massimo Dutti', 'cos.com': 'COS', 'arket.com': 'Arket', 'uniqlo.com': 'Uniqlo', 'bershka.com': 'Bershka',
    }
    for (const [k, v] of Object.entries(known)) if (h === k || h.endsWith('.' + k)) return v
    const base = h.split('.').slice(-2, -1)[0] ?? h
    return base.charAt(0).toUpperCase() + base.slice(1)
  } catch { return 'Shop' }
}

const withTimeout = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal }

function parsePrice(s?: string | number | null): number | undefined {
  if (s == null) return undefined
  if (typeof s === 'number') return s
  const m = String(s).replace(/\s/g, '').match(/(\d{1,5}(?:[.,]\d{3})*(?:[.,]\d{1,2})?)/)
  if (!m) return undefined
  let v = m[1]
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.')
  else v = v.replace(/,/g, '')
  const n = parseFloat(v)
  return isFinite(n) ? n : undefined
}

async function viaMicrolink(url: string): Promise<Partial<ImportedProduct> | null> {
  const r = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}&meta=true`, { signal: withTimeout(15000) })
  const j = await r.json().catch(() => null)
  if (!j || j.status !== 'success') return null
  const d = j.data ?? {}
  const title = d.title && !/^https?:/.test(d.title) && !/access denied|robot|captcha|verif/i.test(d.title) ? d.title : undefined
  if (!title && !d.image?.url) return null
  return { name: title, image: d.image?.url, description: d.description, brand: d.publisher, source: 'Microlink' }
}

async function viaJina(url: string): Promise<Partial<ImportedProduct> | null> {
  const r = await fetch(`https://r.jina.ai/${url}`, { headers: { Accept: 'application/json', 'X-Return-Format': 'markdown' }, signal: withTimeout(20000) })
  if (!r.ok) return null
  const j = await r.json().catch(() => null)
  const d = j?.data
  if (!d || /access denied|captcha|verify you are/i.test(d.title + ' ' + (d.content ?? '').slice(0, 400))) return null
  const content: string = d.content ?? ''
  const img = content.match(/!\[[^\]]*\]\((https?:[^)\s]+\.(?:jpe?g|png|webp)[^)\s]*)\)/i)?.[1]
  const price = content.match(/(\d{1,4}[.,]\d{2})\s?(€|EUR)|€\s?(\d{1,4}[.,]\d{2})/)
  return {
    name: d.title || undefined, image: img, description: d.description || content.slice(0, 280),
    price: parsePrice(price?.[1] ?? price?.[3]), currency: price ? 'EUR' : undefined, source: 'Jina Reader',
  }
}

export async function importProduct(url: string): Promise<ImportedProduct> {
  const clean = url.trim()
  if (!/^https?:\/\//i.test(clean)) throw new Error('Bitte einen vollständigen Link einfügen (beginnt mit https://).')
  const base: ImportedProduct = { url: clean, shop: shopName(clean), source: '' }
  const tries = [viaMicrolink, viaJina]
  let merged: Partial<ImportedProduct> = {}
  for (const t of tries) {
    try {
      const r = await t(clean)
      if (r) merged = { ...r, ...Object.fromEntries(Object.entries(merged).filter(([, v]) => v != null)) }
      if (merged.name && merged.image) break
    } catch { /* nächster Weg */ }
  }
  if (!merged.name && !merged.image) {
    throw new Error(`${base.shop} lässt sich nicht automatisch auslesen (der Shop sperrt automatische Abrufe). Nutze auf der Produktseite das Lesezeichen „Zu Lookbook“ (Anleitung unter Entdecken) oder lade einen Screenshot vom Produkt hoch.`)
  }
  if (merged.name) merged.name = merged.name.replace(/\s*[|–-]\s*(ZARA|H&M|Zalando|ASOS|Nike|About You|Mango).*$/i, '').trim()
  return { ...base, ...merged, source: merged.source ?? '' }
}

/** Produktbild laden – über den Bild-Proxy von weserv (CORS *), damit es im Canvas verarbeitet werden kann */
export async function fetchImage(url: string): Promise<Blob> {
  const tries = [url, `https://images.weserv.nl/?url=${encodeURIComponent(url.replace(/^https?:\/\//, ''))}&w=1200&output=png`]
  for (const u of tries) {
    try { const r = await fetch(u, { signal: withTimeout(20000) }); if (r.ok) { const b = await r.blob(); if (b.type.startsWith('image/')) return b } } catch { /* weiter */ }
  }
  throw new Error('Das Produktbild konnte nicht geladen werden. Lade einen Screenshot hoch.')
}
