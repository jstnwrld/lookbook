// Rechnet die Text-Embeddings der Erkennungs-Labels einmal vorab (am Mac),
// damit das Handy nur das Bildmodell (~61 MB, q4) laden muss.
import { AutoTokenizer, SiglipTextModel } from '@huggingface/transformers'
import { writeFileSync } from 'node:fs'
const id = 'Marqo/marqo-fashionSigLIP'
const groups = {
  category: {
    tshirt: 'a t-shirt', top: 'a tank top or camisole', hemd: 'a button-up shirt with collar', bluse: "a women's blouse",
    pullover: 'a knitted sweater', hoodie: 'a hoodie sweatshirt', jeans: 'a pair of jeans', stoffhose: 'tailored trousers',
    shorts: 'a pair of shorts', rock: 'a skirt', kleid: 'a dress', jacke: 'a jacket', mantel: 'a long coat',
    schuhe: 'a pair of heels, boots or leather shoes', sneaker: 'a pair of sneakers', tasche: 'a handbag',
    accessoire: 'an accessory like a belt, scarf, hat, sunglasses or jewelry', sport: 'athletic sportswear like leggings or a sports bra',
  },
  pattern: {
    uni: 'a plain solid color garment', streifen: 'a striped garment', karo: 'a plaid or checkered garment',
    blumen: 'a floral print garment', punkte: 'a polka dot garment', print: 'a garment with a graphic print or logo',
    denim: 'a denim garment', strick: 'a chunky knit garment', leo: 'a leopard or animal print garment',
  },
  style: {
    casual: 'casual everyday clothing', business: 'formal business office clothing', elegant: 'elegant evening clothing',
    streetwear: 'streetwear clothing', sportlich: 'sporty athletic clothing', minimal: 'minimalist clean clothing',
    oldmoney: 'classic preppy old money style clothing', luxury: 'luxury designer clothing', trendy: 'trendy fashionable clothing',
    boho: 'bohemian style clothing', romantisch: 'romantic feminine clothing',
  },
  material: {
    'Baumwolle': 'cotton fabric', 'Denim': 'denim fabric', 'Wolle / Strick': 'wool knit fabric', 'Leder': 'leather',
    'Seide / Satin': 'silky satin fabric', 'Leinen': 'linen fabric', 'Polyester': 'shiny synthetic polyester fabric',
    'Wildleder': 'suede', 'Fleece': 'fleece fabric',
  },
  fit: { eng: 'a tight slim fit garment', normal: 'a regular fit garment', weit: 'an oversized loose fit garment' },
  length: { kurz: 'a short cropped garment', mittel: 'a knee length garment', lang: 'a long maxi length garment' },
}
const tok = await AutoTokenizer.from_pretrained(id)
const tm = await SiglipTextModel.from_pretrained(id, { model_file_name: 'text_model', dtype: 'q8' })
const out = {}
for (const [g, map] of Object.entries(groups)) {
  const keys = Object.keys(map)
  const ti = tok(keys.map((k) => map[k]), { padding: 'max_length', truncation: true, max_length: 64 })
  const e = (await tm(ti)).text_embeds.tolist()
  out[g] = keys.map((k, i) => { const n = Math.hypot(...e[i]); return [k, e[i].map((x) => Math.round((x / n) * 1e4) / 1e4)] })
}
writeFileSync('src/lib/embeds.json', JSON.stringify(out))
console.log('ok', Object.keys(out).map((g) => g + ':' + out[g].length).join(' '))
