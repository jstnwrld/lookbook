// Speichern, das auch in der Home-Bildschirm-App auf dem iPhone funktioniert:
// dort ist ein <a download> oft wirkungslos, das Teilen-Menü bietet „Bild sichern“ bzw. „In Dateien sichern“.
export async function saveFile(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const touch = matchMedia('(pointer: coarse)').matches
  if (touch && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = u; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(u), 4000)
}
