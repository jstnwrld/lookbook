// Barcode/QR (barcode-detector Polyfill auf zxing-wasm, MIT) und Etiketten-OCR (tesseract.js, Apache-2.0)

export async function detectCodes(src: ImageBitmapSource): Promise<{ format: string; value: string }[]> {
  const Native = (globalThis as any).BarcodeDetector
  let Det = Native
  if (!Native) Det = (await import('barcode-detector/ponyfill')).BarcodeDetector
  const det = new Det({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code', 'data_matrix'] })
  const res = await det.detect(src)
  return res.map((r: any) => ({ format: r.format, value: r.rawValue }))
}

let ocrWorker: any = null
export async function ocr(image: Blob, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  if (!ocrWorker) {
    ocrWorker = await createWorker(['deu', 'eng'], 1, {
      logger: (m: any) => m.status === 'recognizing text' && onProgress?.(m.progress),
    })
  }
  const { data } = await ocrWorker.recognize(image)
  return data.text as string
}

const MATERIALS: [RegExp, string][] = [
  [/baumwolle|cotton|coton|algod[oó]n|cotone/i, 'Baumwolle'],
  [/polyester/i, 'Polyester'], [/elast(h)?an|spandex|elastane|lycra/i, 'Elasthan'],
  [/viskose|viscose|rayon/i, 'Viskose'], [/wolle|wool|laine|lana\b/i, 'Wolle'],
  [/leinen|linen|lin\b|lino/i, 'Leinen'], [/seide|silk|soie|seda/i, 'Seide'],
  [/polyamid|nylon|polyamide/i, 'Polyamid'], [/acryl|acrylic/i, 'Acryl'],
  [/kaschmir|cashmere|cachemire/i, 'Kaschmir'], [/modal/i, 'Modal'], [/lyocell|tencel/i, 'Lyocell'],
  [/leder|leather|cuir|piel/i, 'Leder'], [/mohair/i, 'Mohair'], [/alpaka|alpaca/i, 'Alpaka'],
]

const BRANDS = ['Zara', 'H&M', 'Mango', 'Massimo Dutti', 'Bershka', 'Pull&Bear', 'Stradivarius', 'COS', '& Other Stories', 'Arket',
  'Weekday', 'Monki', 'Uniqlo', 'Nike', 'Adidas', 'Puma', 'New Balance', 'Levi\'s', 'Tommy Hilfiger', 'Calvin Klein', 'Guess',
  'Only', 'Vero Moda', 'Esprit', 'S.Oliver', 'Tom Tailor', 'Primark', 'ASOS', 'About You', 'Edited', 'Lascana', 'Hollister',
  'Abercrombie', 'Ralph Lauren', 'Lacoste', 'Gant', 'Marc O\'Polo', 'Armedangels', 'Converse', 'Vans', 'Dr. Martens', 'Birkenstock',
  'Hugo Boss', 'Boss', 'Gucci', 'Prada', 'Michael Kors', 'Mavi', 'Pepe Jeans', 'G-Star', 'Jack & Jones', 'Reserved', 'C&A', 'Kiabi']

export interface LabelInfo { material?: string; size?: string; brand?: string; care: string[]; codes: string[] }

/** Pflege-/Produktetikett auslesen: Material in %, Größe, Marke, Pflegehinweise, Artikelnummern */
export function parseLabel(text: string): LabelInfo {
  const t = text.replace(/\s+/g, ' ')
  const parts: string[] = []
  const re = /(\d{1,3})\s?%\s?([A-Za-zÄÖÜäöüßéèóáíñ]+)/g
  let m: RegExpExecArray | null
  const seen = new Set<string>()
  while ((m = re.exec(t))) {
    const word = m[2]
    const hit = MATERIALS.find(([r]) => r.test(word))
    const name = hit ? hit[1] : null
    if (name && !seen.has(name) && +m[1] <= 100) { seen.add(name); parts.push(`${m[1]} % ${name}`) }
  }
  const sizeM = t.match(/\b(XXS|XS|S|M|L|XL|XXL|3XL)\b(?!\w)/) || t.match(/\b(?:Gr(?:öße|\.)?|Size|Talla|Taille)\s*:?\s*(\d{2,3}|[XSML]{1,3})\b/i)
    || t.match(/\bEUR?\s?(3[2-9]|4[0-8])\b/)
  const brand = BRANDS.find((b) => new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\&']/g, '\\$&')}\\b`, 'i').test(t))
  const care: string[] = []
  if (/30\s?°|30\s?º/.test(t)) care.push('Waschen bei 30 °C')
  if (/40\s?°|40\s?º/.test(t)) care.push('Waschen bei 40 °C')
  if (/hand\s?w(a|ä)sche|hand wash|lavar a mano/i.test(t)) care.push('Handwäsche')
  if (/nicht (im )?trockner|do not tumble/i.test(t)) care.push('Nicht in den Trockner')
  if (/nicht bleichen|do not bleach/i.test(t)) care.push('Nicht bleichen')
  if (/links (herum )?waschen|wash inside out/i.test(t)) care.push('Auf links waschen')
  const codes = Array.from(new Set((t.match(/\b\d{4}\/\d{3}\/\d{3}\b|\b\d{8,14}\b|\b[A-Z]{2}\d{4,}[A-Z0-9-]*\b/g) ?? [])))
  return { material: parts.join(', ') || undefined, size: sizeM?.[1]?.toUpperCase(), brand, care, codes }
}

/** GTIN-Prüfziffer (EAN-8/12/13/14) */
export function validGtin(code: string) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  const sum = digits.reverse().reduce((a, d, i) => a + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

/** Freie Produktdatenbanken mit CORS (Kleidung ist dort selten – ehrlich als Versuch) */
export async function lookupGtin(code: string): Promise<{ name?: string; brand?: string; image?: string } | null> {
  for (const host of ['world.openproductsfacts.org']) {
    try {
      const r = await fetch(`https://${host}/api/v2/product/${code}.json?fields=product_name,brands,image_front_url`)
      if (!r.ok) continue
      const j = await r.json()
      if (j.status === 1 && j.product) return { name: j.product.product_name, brand: j.product.brands, image: j.product.image_front_url }
    } catch { /* nächste Quelle */ }
  }
  return null
}
