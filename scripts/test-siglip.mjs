import { AutoTokenizer, SiglipTextModel, SiglipVisionModel, AutoProcessor, RawImage } from '@huggingface/transformers'
const id = 'Marqo/marqo-fashionSigLIP'
const labels = ['a t-shirt','a dress','a pair of jeans','a skirt','a pair of sneakers','a handbag','a knitted sweater','a coat','a striped garment','a plain solid color garment']
const tok = await AutoTokenizer.from_pretrained(id)
const tm = await SiglipTextModel.from_pretrained(id, { model_file_name: 'text_model', dtype: 'q8' })
const ti = tok(labels, { padding: 'max_length', truncation: true, max_length: 64 })
const tout = await tm(ti)
console.log(Object.keys(tout), tout.text_embeds.dims)
const proc = await AutoProcessor.from_pretrained(id)
const vm = await SiglipVisionModel.from_pretrained(id, { model_file_name: 'vision_model', dtype: process.argv[3]||'q8' })
const img = await RawImage.read(process.argv[2])
const vout = await vm(await proc(img))
console.log(Object.keys(vout), vout.image_embeds.dims)
const norm = (a)=>{const n=Math.hypot(...a);return a.map(x=>x/n)}
const T = tout.text_embeds.tolist().map(norm), V = norm(vout.image_embeds.tolist()[0])
const s = T.map((t,i)=>[labels[i], t.reduce((acc,x,j)=>acc+x*V[j],0)]).sort((a,b)=>b[1]-a[1])
console.log(s.slice(0,4))
