// Speichern, das auch in der Home-Bildschirm-App auf dem iPhone funktioniert:
// dort ist ein <a download> oft wirkungslos, das Teilen-Menü bietet „Bild sichern“ bzw. „In Dateien sichern“.
// Safari öffnet das Teilen-Menü nur direkt nach einem Tipp. Ging der durch Warten verloren,
// erscheint ein Knopf „Tippen zum Speichern“, der das Menü mit einem frischen Tipp öffnet.
export async function saveFile(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const touch = matchMedia('(pointer: coarse)').matches
  if (touch && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return } catch (e) {
      const n = (e as Error).name
      if (n === 'AbortError') return
      if (n === 'NotAllowedError') { askTap(() => { nav.share({ files: [file] }).catch(() => download(blob, name)) }); return }
    }
  }
  download(blob, name)
}

function download(blob: Blob, name: string) {
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = u; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 4000)
}

function askTap(run: () => void) {
  document.getElementById('alma-tap-save')?.remove()
  const b = document.createElement('button')
  b.id = 'alma-tap-save'; b.className = 'btn tap-save'; b.textContent = 'Fertig – tippen zum Speichern'
  b.onclick = () => { b.remove(); run() }
  document.body.appendChild(b)
  setTimeout(() => b.remove(), 15000)
}

/** Canvas sofort (ohne Warten) in eine PNG-Datei wandeln, damit der Tipp für das Teilen-Menü gültig bleibt */
export function canvasBlob(c: HTMLCanvasElement): Blob {
  const [head, data] = c.toDataURL('image/png').split(',')
  const bin = atob(data); const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: head.match(/:(.*?);/)?.[1] ?? 'image/png' })
}
