import { ringkasPltu, singkat } from './singkatan'
import { SI, ALASAN } from './types'
import { fmtNomor, pelabuhanBongkar, rentangId, tglId } from './logic'
const BASE = import.meta.env.BASE_URL
export function barisSurat(s: SI): [string, string][] {
  const fr = s.skema === 'Freight'; const r: [string, string][] = []
  r.push(['Shipper', [s.mitra, 'PT PLN Batubara Niaga'].filter(Boolean).join(' QQ ')])
  if (!fr) { r.push(['Kontrak PJBB', s.kontrak || '-']); r.push(['Metode Pasokan', s.skema]) }
  r.push(['Charterer', 'PT PLN Batubara Niaga'], ['Consignee', s.consignee || s.pltu || '-'], ['Notify Address', s.notify || '-'], ['Komoditi', 'Steam Coal'], ['Sumber Tambang', s.tambang || '-'])
  if (s.bib) r.push(['Tropical Draft', s.tropical != null ? `${s.tropical} Ton` : '-'])
  r.push(['Jumlah Barang', s.volume != null ? `${s.volume} Ton${s.bib ? ' ±10%' : ''} atau sesuai draught` : '-'])
  r.push(['Nama Kapal/Tongkang', s.kapal ? `${s.kapal} or subs${s.moda ? ` (${/ft|vessel/i.test(s.moda) ? s.moda : s.moda})` : ''}` : '-'])
  r.push(['Pelabuhan Muat', s.muat || '-'], ['Laycan', rentangId(s.laycanMulai, s.laycanSelesai) || s.laycanTeks || '-'])
  r.push([fr ? 'ETA PLTU' : 'ETA Pelabuhan Bongkar', rentangId(s.etaMulai, s.etaSelesai) || s.etaTeks || '-'], [fr ? 'PLTU Bongkar' : 'Pelabuhan Bongkar', s.bongkar || pelabuhanBongkar(s.pltu, s.notify, s.consignee) || '-'])
  return r
}
async function img(u: string) { try { const b = await (await fetch(u)).blob(); return await new Promise<string>(ok => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(b) }) } catch { return '' } }
export function namaFile(s: SI) { return `${s.revisiKe ? 'Revisi ' : ''}SI ${s.nomor == null ? 'draft' : String(s.nomor).padStart(4, '0')} ${singkat(s.tambang || s.mitra) || 'XXX'} - ${ringkasPltu(s.pltu || s.bongkar)}.pdf` } // contoh: SI 3116 BSL - PLTU Indramayu.pdf
/** Tata letak mengikuti contoh SI asli (PDF dari Word): koordinat dalam px pada 90 dpi, A4 = 744 x 1052 px. */
const PX = 210 / 744
export async function buatPdf(s: SI, draft = false, paraf: 'ada' | 'kosong' = (() => { try { return localStorage.getItem('pln-si-paraf') === 'kosong' ? 'kosong' : 'ada' } catch { return 'ada' } })()): Promise<{ blob: Blob; nama: string }> {
  const { jsPDF } = await import('jspdf'); const d = new jsPDF({ unit: 'mm', format: 'a4' }); const m = (px: number) => px * PX
  for (const hal of [1, 2]) { // lembar 1: dengan paraf, lembar 2: tanpa paraf (seperti SI asli)
    if (hal === 2) d.addPage()
  const kop = await img(BASE + 'si/kop.png'); if (kop) { try { d.addImage(kop, 'PNG', m(6), m(35), m(672.9), m(90.1)) } catch { /* tanpa kop */ } }
  d.setFont('helvetica', 'normal'); d.setFontSize(10.5); d.setTextColor(0)
  const T = (t: string, x: number, y: number, o?: any) => d.text(t, m(x), m(y + 5), o)
  const wrap = (t: string, w: number) => d.splitTextToSize(t, m(w)) as string[]
  const nomor = s.nomor == null ? `……….SI/EPI.03.01/DIR/${s.tahun}` : fmtNomor(s.nomor, s.tahun); const rev = s.revisiKe > 0; const lay = rentangId(s.laycanMulai, s.laycanSelesai) || s.laycanTeks
  const perihal = rev ? ['Revisi Shipping Instruction', s.sebelumnyaNomor != null ? fmtNomor(s.sebelumnyaNomor, s.tahun) : '', `Revisi ke-${s.revisiKe}${s.alasan ? ` (${ALASAN[s.alasan]})` : ''}`, `Laycan ${lay}\ndi ${s.muat}`].filter(Boolean) : ['Shipping Instruction', `Laycan ${lay}\ndi ${s.muat}`]
  T('Nomor', 75, 152); T(':', 145, 152); T(nomor, 160, 152); T('Lampiran', 75, 169); T(':', 145, 169); T('-', 160, 169); T('Perihal', 75, 185); T(':', 145, 185)
  let y = 185; perihal.forEach((t, i) => { d.setFont('helvetica', i === 0 ? 'italic' : 'normal'); t.split('\n').flatMap(x => wrap(x, 255)).forEach((ln, j) => { if (j === 0) { T('•', 165, y) } T(ln, 187, y); y += 15.5 }) }); d.setFont('helvetica', 'normal'); const yPer = y
  T(tglId(s.tanggal || ''), 453, 152); T('Kepada :', 453, 185); const kep = [...new Set([s.mitra, s.transporter].filter(Boolean))]; let ky = 200; kep.forEach((k, i) => { wrap(k, 220).forEach((ln, j) => { T(j ? ln : `${i + 1}.  ${ln}`, j ? 470 : 453, ky); ky += 15.5 }) })
  y = Math.max(yPer, ky) + 33; { const ls = wrap('Mohon agar dapat dilakukan proses pengapalan batubara dengan informasi sebagai berikut:', 487); ls.forEach((ln, k) => { const ws = ln.split(' '); if (k === ls.length - 1 || ws.length < 2) { d.text(ln, m(165), m(y + 5 + k * 16)); return } const tw = ws.reduce((a, w) => a + d.getTextWidth(w), 0), gap = (m(487) - tw) / (ws.length - 1); let x = m(165); ws.forEach(w => { d.text(w, x, m(y + 5 + k * 16)); x += d.getTextWidth(w) + gap }) }) } y += 16 * 2 + 17
  const rowsS = barisSurat(s); const dx = 0
  rowsS.forEach(([k, v]) => { const ln = wrap(v, 313); T(k, 183, y); T(':', 362, y)
    if (ln.length === 1 && (k === 'Komoditi' || /draught|or subs/.test(v))) { // huruf miring seperti contoh: Steam Coal, draught, or subs
      let x = 378; v.split(/(draught|or subs)/).filter(Boolean).forEach(seg => { d.setFont('helvetica', k === 'Komoditi' || seg === 'draught' || seg === 'or subs' ? 'italic' : 'normal'); T(seg.trim(), x + (/^\s/.test(seg) ? 5 : 0), y); const sp = 5; x += d.getTextWidth(seg.trim()) / PX + (/\s$/.test(seg) ? sp : 0); if (/^\s/.test(seg)) x += sp }); d.setFont('helvetica', 'normal')
    } else ln.forEach((t, i) => T(t, 378, y + i * 15.6))
    y += Math.max(1, ln.length) * 15.6 })
  if (rev && s.perubahan.length) { y += 6; d.setFont('helvetica', 'bold'); d.setFontSize(9.5); T('Perubahan dari SI sebelumnya:', 183, y); d.setFont('helvetica', 'normal'); y += 14; s.perubahan.slice(0, 8).forEach(u => { wrap(`- ${u.label}: ${u.dari}  menjadi  ${u.ke}`, 480).forEach(ln => { T(ln, 190, y); y += 13.5 }) }); d.setFontSize(10.5) }
  y += 14; T('Demikian disampaikan atas perhatiannya diucapkan terimakasih.', 165, y)
  const ys = Math.max(y + 49, 642); T('PLT DIREKTUR NIAGA &', 608, ys, { align: 'center' }); T('OPERASI', 608, ys + 21, { align: 'center' })
  const yn = ys + 107; d.setFont('times', 'normal'); d.setFontSize(9.5); T('Tembusan :', 167, yn - 6); T('1.', 170, yn + 8); T('Direktur Utama PT PLN Batubara Niaga', 193, yn + 8)
  d.setFont('helvetica', 'normal'); d.setFontSize(10.5); T('RAHMAT DIAN AMIR', 608, yn, { align: 'center' }); d.setFont('times', 'normal'); d.setFontSize(9.5); if (hal === 1) T('Paraf : ………………..', 548, yn + 41)
  if (paraf === 'ada' && hal === 1) { const pi = await img(BASE + 'si/paraf.png'); if (pi) { try { d.addImage(pi, 'PNG', m(584), m(yn + 20), m(60), m(48)) } catch { /* tanpa paraf */ } } }
  if (draft) { // cap DRAFT transparan miring 45° di atas dokumen
    const D = d as any; d.saveGraphicsState(); D.setGState(new D.GState({ opacity: 0.13 })); d.setTextColor(200, 40, 40); d.setFont('helvetica', 'bold'); d.setFontSize(120)
    const w = d.getTextWidth('DRAFT'), h = 0.716 * 120 * 25.4 / 72, c = Math.SQRT1_2 // pusatkan teks miring tepat di tengah halaman (A4 210x297)
    d.text('DRAFT', 105 - c * w / 2 + c * h / 2, 148.5 + c * w / 2 + c * h / 2, { angle: 45 }); d.restoreGraphicsState()
  }
  }
  return { blob: d.output('blob'), nama: namaFile(s) }
}
export async function unduhPdf(s: SI, draft = false) { const { blob, nama } = await buatPdf(s, draft); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
