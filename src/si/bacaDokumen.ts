/** Ubah file (foto/scan, PDF, teks) jadi teks polos. OCR jalan di browser (tesseract.js, bahasa Indonesia + Inggris). */
export type Progres = (pesan: string, persen?: number) => void
async function ocr(src: Blob | HTMLCanvasElement, lapor: Progres): Promise<string> {
  const T = await import('tesseract.js')
  const w = await T.createWorker(['ind', 'eng'], 1, { logger: (m: any) => { if (m.status === 'recognizing text') lapor('Membaca tulisan (OCR)…', Math.round(m.progress * 100)); else lapor('Menyiapkan OCR: ' + m.status) } })
  try { const r = await w.recognize(src as any, {}, { text: true }); return r.data.text } finally { await w.terminate() }
}
async function pdfKeTeks(buf: ArrayBuffer, lapor: Progres): Promise<string> {
  const pdfjs = await import('pdfjs-dist'); if (!pdfjs.GlobalWorkerOptions.workerPort) { const W = (await import('pdfjs-dist/build/pdf.worker.min.mjs?worker')).default; pdfjs.GlobalWorkerOptions.workerPort = new W() }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise; const n = Math.min(doc.numPages, 3); let out = ''
  for (let i = 1; i <= n; i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); const baris = new Map<number, { x: number; s: string }[]>()
    for (const it of tc.items as any[]) { if (!it.str?.trim()) continue; const y = Math.round(it.transform[5] / 3) * 3; const a = baris.get(y) ?? []; a.push({ x: it.transform[4], s: it.str }); baris.set(y, a) }
    const teks = [...baris.entries()].sort((a, b) => b[0] - a[0]).map(([, a]) => a.sort((p, q) => p.x - q.x).map(z => z.s).join(' ')).join('\n')
    if (teks.replace(/\s/g, '').length > 40) { out += teks + '\n'; continue }
    lapor(`PDF hasil scan, halaman ${i}: OCR…`); const vp = pg.getViewport({ scale: 2.5 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height
    await pg.render({ canvasContext: c.getContext('2d')!, viewport: vp } as any).promise; out += await ocr(c, lapor) + '\n' }
  return out
}
export async function bacaDokumen(f: File, lapor: Progres): Promise<string> {
  const nm = f.name.toLowerCase()
  if (f.type === 'application/pdf' || nm.endsWith('.pdf')) { lapor('Membaca PDF…'); return pdfKeTeks(await f.arrayBuffer(), lapor) }
  if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif|heic)$/.test(nm)) { lapor('Menyiapkan OCR…'); return ocr(f, lapor) }
  if (nm.endsWith('.docx')) { lapor('Membaca Word…'); const { default: JSZip } = await import('jszip'); const z = await JSZip.loadAsync(await f.arrayBuffer()); const x = await z.file('word/document.xml')?.async('string') ?? ''; return x.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') }
  return f.text()
}
