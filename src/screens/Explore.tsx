import { useMemo, useState } from 'react'
import { Bookmark, ClipboardPaste, Copy, Images, Info, Link2, Sparkles } from 'lucide-react'
import { useStore } from '../lib/store'
import { Field, ItemCard, go } from '../ui/kit'

const SHOPS = ['Zara', 'H&M', 'Mango', 'Massimo Dutti', 'COS', 'Zalando', 'About You', 'ASOS', 'Nike', 'Adidas']

export function bookmarklet(appUrl: string) {
  const code = `(()=>{let p={};for(const s of document.querySelectorAll('script[type="application/ld+json"]')){try{const j=JSON.parse(s.textContent);for(const x of [].concat(j['@graph']||j)){const t=[].concat(x['@type']);if(t.includes('Product')||t.includes('ProductGroup')){p=x;break}}}catch(e){}}const v=(p.hasVariant||[])[0]||{};const o=[].concat(p.offers||v.offers||[])[0]||{};const m=n=>(document.querySelector('meta[property="'+n+'"]')||{}).content;const im=[].concat(p.image||v.image||m('og:image')||[]).map(x=>x&&typeof x==='object'?x.url||x.contentUrl:x).filter(Boolean);let i=im.find(x=>/-e\\d\\b|_e\\d|flat|packshot/i.test(x))||im[0];const d={u:location.href.split('?')[0],n:p.name||m('og:title')||document.title,b:(p.brand&&(p.brand.name||p.brand))||m('og:site_name'),p:o.price||o.lowPrice||m('product:price:amount'),c:o.priceCurrency||'EUR',i:i,m:p.material,col:p.color||v.color,s:[...new Set((p.hasVariant||[]).map(x=>x.size).filter(Boolean))],d:(p.description||m('og:description')||'').slice(0,300)};const b=btoa(unescape(encodeURIComponent(JSON.stringify(d))));const c='ALMA:'+b;try{navigator.clipboard.writeText(c)}catch(e){}if(prompt('Für Lookbook kopiert. In der Lookbook-App vom Home-Bildschirm unter Entdecken einfügen.\\nOK öffnet Lookbook stattdessen hier in Safari.',c)!==null)location.href='${appUrl}#/neu?wunsch=1&import='+encodeURIComponent(b)})()`
  return 'javascript:' + code
}

export default function Explore() {
  const { items, say } = useStore()
  const [url, setUrl] = useState('')
  const wish = useMemo(() => items.filter((i) => !i.owned), [items])
  const appUrl = location.origin + location.pathname
  /** Link, Lesezeichen-Code („ALMA:…“) oder Lookbook-Adresse mit import= annehmen */
  const take = (raw: string) => {
    const v = raw.trim()
    if (!v) return
    const code = v.startsWith('ALMA:') ? v.slice(5).trim() : /[?&]import=([^&\s]+)/.exec(v)?.[1]
    if (code) { go('/neu?wunsch=1&import=' + (code.includes('%') ? code : encodeURIComponent(code))); return }
    go('/neu?modus=link&wunsch=1&url=' + encodeURIComponent(v))
  }
  async function paste() {
    try { const t = await navigator.clipboard.readText(); if (t) take(t); else say('Zwischenablage ist leer') }
    catch { say('Einfügen ging nicht – lange ins Feld tippen und „Einfügen“ wählen') }
  }
  const bm = bookmarklet(appUrl)
  return (
    <div className="stack" style={{ ['--gap' as any]: '26px' }}>
      <div className="stack" style={{ ['--gap' as any]: '6px' }}>
        <h1 className="h1">Entdecken</h1>
        <p className="muted">Teile aus Onlineshops übernehmen, mit deinem Schrank kombinieren und vor dem Kauf anprobieren.</p>
      </div>

      <section className="panel stack">
        <p className="h3">Produktlink einfügen</p>
        <Field label={`Link aus einem Shop (${SHOPS.slice(0, 4).join(', ')} …)`}>
          <input className="input" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" onKeyDown={(e) => e.key === 'Enter' && take(url)} />
        </Field>
        <div className="row wrap">
          <button className="btn" disabled={!url.trim()} onClick={() => take(url)}><Link2 size={17} />Übernehmen</button>
          <button className="btn ghost" onClick={paste}><ClipboardPaste size={17} />Einfügen</button>
          <button className="btn ghost" onClick={() => go('/neu?modus=link&wunsch=1')}><Images size={17} />Screenshot oder Foto</button>
        </div>
        <p className="note"><Info size={15} />Offene Shops werden über die freien Dienste Microlink und Jina gelesen (übertragen wird nur der Link). Zara, Zalando und H&M sperren das, dafür gibt es das Lesezeichen.</p>
      </section>

      <section className="panel stack">
        <div className="row"><Bookmark size={19} /><p className="h3">Lesezeichen „Zu Lookbook“ (für Zara & Co.)</p></div>
        <p className="small muted">Du bist in Safari auf einer Produktseite und tippst das Lesezeichen an. Es liest nur diese Seite und kopiert Bild, Preis, Material und Größen. Dann Lookbook öffnen und unter „Entdecken“ auf „Einfügen“ tippen.</p>
        <ol className="small" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
          <li>Code kopieren (Knopf unten).</li>
          <li>In Safari irgendeine Seite als Lesezeichen sichern und „Zu Lookbook“ nennen.</li>
          <li>Lesezeichen bearbeiten, die Adresse löschen und den Code einfügen.</li>
          <li>Auf einer Zara-Produktseite: Adressleiste antippen, „Zu Lookbook“ wählen.</li>
          <li>Lookbook öffnen, hier oben auf „Einfügen“ tippen – fertig. (Am Computer öffnet „OK“ Lookbook direkt.)</li>
        </ol>
        <div className="row wrap">
          <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(bm); say('Code kopiert') } catch { say('Kopieren ging nicht – lange auf das Feld unten tippen') } }}><Copy size={17} />Code kopieren</button>
          <a className="btn ghost" ref={(el) => { el?.setAttribute('href', bm) /* React 19 blockt javascript:-Links im href-Prop */ }} onClick={(e) => { e.preventDefault(); say('Am Computer: diesen Knopf in die Lesezeichenleiste ziehen') }}>Zu Lookbook</a>
        </div>
        <textarea className="textarea tiny" readOnly value={bm} rows={3} aria-label="Lesezeichen-Code" onFocus={(e) => e.target.select()} />
      </section>

      <section>
        <div className="section-head">
          <h2 className="h2">Wunschteile</h2>
          {wish.length > 0 && <button className="link" onClick={() => go('/stylist?wunsch=1')}><Sparkles size={14} style={{ verticalAlign: -2 }} /> Mit meinem Schrank kombinieren</button>}
        </div>
        {wish.length === 0
          ? <p className="muted small">Noch keine. Übernommene Shop-Teile erscheinen hier, deutlich getrennt von deinem Schrank.</p>
          : <div className="grid-items">{wish.map((i) => <ItemCard key={i.id} item={i} onClick={() => go('/schrank/' + i.id)} />)}</div>}
      </section>
    </div>
  )
}
