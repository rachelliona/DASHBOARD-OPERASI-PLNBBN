/** NCR versi Excel: isi template FML/WMM-20 (public/kualitas/Template-NCR.xlsx) per parameter. Banyak NCR = satu .zip berisi beberapa .xlsx. */
import JSZip from 'jszip'
import type { NcrIsi } from './formulir'
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Ganti isi sel teks (inlineStr) di XML sheet. Sel yang tidak ada dibiarkan. */
export function isiSel(xml: string, sel: Record<string, string>) {
  for (const [r, v] of Object.entries(sel)) {
    const re = new RegExp(`<c r="${r}"([^>]*?)(/>|>[\\s\\S]*?</c>)`)
    xml = xml.replace(re, (_m, at: string) => `<c r="${r}"${at.replace(/\s*t="[^"]*"/, '')} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`)
  }
  return xml
}
export const selNcr = (n: NcrIsi): Record<string, string> => ({
  B6: `Nominasi : ${n.nominasi}`, C6: `Loading Port : ${n.port || '—'}`, D6: `Tgl Pengawasan : ${n.tglPengawasan}`, E6: `Nomor SI : ${n.si}`,
  A7: `Penjelasan Ketidaksesuaian : data kualitas bongkar batubara parameter ${n.param} tidak sesuai dengan kontrak dengan skor ${n.skor} (nilai kontrak adalah ${n.standar})`,
  B8: `: terkena penalti ${n.penalti} apabila tidak dilakukan umpire test\n: ${n.keterjadian}`,
  A8: `Dampak Utama yang terjadi Tingkat Keterjadian\nPenanganan yang dilakukan di Pelabuhan Bongkar : ${n.penanganan}`,
  A9: `Level Risiko : ${n.risiko}`, A13: `Deskripsi rekomendasi : ${n.rekomendasi}`,
})
const nama = (n: NcrIsi) => `NCR_${n.si}_${n.param}`.replace(/[^\w.-]+/g, '_')
async function satu(tpl: ArrayBuffer, n: NcrIsi) {
  const z = await JSZip.loadAsync(tpl); const p = 'xl/worksheets/sheet1.xml'
  z.file(p, isiSel(await z.file(p)!.async('string'), selNcr(n)))
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
const simpan = (b: Blob, f: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
export async function unduhNcrExcel(list: NcrIsi[], namaZip = 'NCR') {
  if (!list.length) return
  const tpl = await (await fetch(import.meta.env.BASE_URL + 'kualitas/Template-NCR.xlsx')).arrayBuffer()
  if (list.length === 1) return simpan(await satu(tpl, list[0]), nama(list[0]) + '.xlsx')
  const out = new JSZip(); const dipakai = new Map<string, number>()
  for (const n of list) { let f = nama(n); const k = dipakai.get(f) ?? 0; dipakai.set(f, k + 1); if (k) f += '_' + (k + 1); out.file(f + '.xlsx', await satu(tpl, n)) }
  simpan(await out.generateAsync({ type: 'blob' }), namaZip.replace(/[^\w.-]+/g, '_') + '.zip')
}
