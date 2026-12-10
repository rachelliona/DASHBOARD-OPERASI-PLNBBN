/** Formulir kualitas siap unduh (PDF): Non Conformity Report (FML/WMM-20) & Verifikasi Umpire Test (FML/WMM-21), mengikuti format kertas PLN BBN. */
import { jsPDF } from 'jspdf'
import type { RejectShip, Umpire } from '../domain/umpire'
import type { Std } from '../domain/reject'
const B = import.meta.env.BASE_URL
let logo: string | null = null
async function muatLogo() { if (logo) return logo; try { const b = await fetch(B + 'kualitas/logo-form.png').then(r => r.blob()); logo = await new Promise<string>(ok => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(b) }) } catch { logo = '' } return logo }
const PELAPOR = { susun: 'Rendi Katopo', bagian: 'Staff Pengendalian Operasi & QC', periksa: 'Catur Aji Nugroho' }
function kop(doc: jsPDF, x: number, y: number, w: number, judul: string, noDok: string, lg: string) {
  const rw = 62, kw = w - rw; doc.setLineWidth(0.25); doc.rect(x, y, w, 20); doc.line(x + kw, y, x + kw, y + 20); doc.line(x, y + 10, x + kw, y + 10)
  if (lg) doc.addImage(lg, 'PNG', x + 2, y + 1.5, 23, 7); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(judul, x + kw / 2, y + 16, { align: 'center' })
  const rows: [string, string][] = [['No. Dok.', noDok], ['Tanggal', '25 Agustus 2025'], ['Berlaku Sejak', '25 Agustus 2025'], ['Edisi/Revisi', '01/00']]
  doc.setFontSize(7.5); rows.forEach(([a, b], i) => { const yy = y + i * 5; if (i) doc.line(x + kw, yy, x + w, yy); doc.setFont('helvetica', 'normal'); doc.text(a, x + kw + 2, yy + 3.6); doc.text(b, x + kw + 26, yy + 3.6) }); doc.line(x + kw + 24, y, x + kw + 24, y + 20)
}
const tulis = (doc: jsPDF, t: string, x: number, y: number, w: number, lh = 4) => { const l = doc.splitTextToSize(t, w); doc.text(l, x, y); return l.length * lh }

export type NcrIsi = { si: string; nominasi: string; port: string; param: string; skor: string; standar: string; penalti: string; keterjadian: string; penanganan: string; risiko: string; rekomendasi: string; tglPengawasan: string }
export const REKOM: Record<string, string> = {
  GCV: 'memastikan proses blending dan pengambilan sampel sesuai prosedur, melindungi muatan dari air hujan, serta menjaga kebersihan area stockpile agar nilai kalor tidak turun selama pengiriman',
  TM: 'melakukan proteksi dari air hujan, menjaga drainase area stockpile dan palka tetap baik, serta menutup muatan selama pelayaran agar kadar air tidak naik',
  Ash: 'menjaga kebersihan area stockpile agar tidak ada kontaminan asing mengotori muatan batubara',
  TS: 'melakukan pemisahan dan blending batubara berkadar sulfur tinggi sebelum pemuatan, serta memastikan pengambilan sampel mewakili seluruh muatan',
  HGI: 'memisahkan batubara yang memiliki nilai HGI rendah di kapal pada saat pembongkaran agar tidak tercampur, melakukan labeling & tracking tiap batch unloading agar mudah dikelola di stockpile, hindari langsung mencampur seluruh batubara tanpa identifikasi sumber',
  IDT: 'melakukan identifikasi sumber batubara dengan ash fusion temperature rendah dan pemisahan/blending sebelum pemuatan',
  Ukuran: 'memastikan proses crushing dan screening di loading port sesuai spesifikasi ukuran, serta menghindari penumpukan fines saat pemuatan',
}
export const ncrDefault = (r: RejectShip, port: string, grup: (p: string) => string): NcrIsi[] => r.rows.filter((x, i, a) => a.findIndex(y => y.param === x.param) === i).map(x => ({ si: r.si, nominasi: r.kapal, port, param: x.param, skor: x.skor, standar: x.standar, penalti: '5%', keterjadian: 'rendah', penanganan: 'melakukan inventarisasi sampel', risiko: 'Rendah', rekomendasi: REKOM[grup(x.param)] ?? REKOM.Ash, tglPengawasan: '' }))

/** NCR: satu halaman per parameter yang tidak sesuai. */
export async function pdfNcr(list: NcrIsi[]) {
  const lg = await muatLogo(); const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' }); const W = doc.internal.pageSize.getWidth(), x = 12, w = W - 24
  list.forEach((n, i) => {
    if (i) doc.addPage(); let y = 12; kop(doc, x, y, w, 'FORMULIR NON CONFORMITY REPORT', 'FML/WMM-20', lg); y += 20
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.rect(x, y, w, 7); doc.text('IDENTIFIKASI', x + w / 2, y + 4.8, { align: 'center' }); y += 7
    const c = [0, 0.26, 0.56, 0.76, 1].map(f => x + f * w); doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
    const h1 = 14; doc.rect(x, y, w, h1); c.slice(1, 4).forEach(cx => doc.line(cx, y, cx, y + h1))
    const sel = [`Penanggung Jawab : Asisten Manager Pengendalian Operasi & QC`, `Nominasi : ${n.nominasi}`, `Loading Port : ${n.port || '—'}`, `Tgl Pengawasan : ${n.tglPengawasan}`]
    sel.forEach((t, k) => tulis(doc, t, c[k] + 2, y + 4, c[k + 1] - c[k] - 4, 3.6)); doc.text(`Nomor SI : ${n.si}`, c[3] + 2 + (c[4] - c[3]) / 2, y + 4); doc.line(c[3] + (c[4] - c[3]) / 2, y, c[3] + (c[4] - c[3]) / 2, y + h1); y += h1
    const kal = `Penjelasan Ketidaksesuaian : data kualitas bongkar batubara parameter ${n.param} tidak sesuai dengan kontrak dengan skor ${n.skor} (nilai kontrak adalah ${n.standar})`
    const h2 = 12; doc.rect(x, y, w, h2); tulis(doc, kal, x + 2, y + 5, w - 4); y += h2
    const h3 = 18; doc.rect(x, y, w, h3); doc.text(['Dampak Utama yang terjadi', 'Tingkat Keterjadian', 'Penanganan yang dilakukan di Pelabuhan Bongkar'], x + 2, y + 5, { lineHeightFactor: 1.5 })
    doc.text([`: terkena penalti ${n.penalti} apabila tidak dilakukan umpire test`, `: ${n.keterjadian}`, `: ${n.penanganan}`], x + 80, y + 5, { lineHeightFactor: 1.5 }); y += h3
    const h4 = 9; doc.rect(x, y, w, h4); doc.text('Level Risiko :', x + 2, y + 5.8); let rx = x + 26
    for (const l of ['Rendah', 'Moderat', 'Tinggi', 'Ekstrem']) { const tw = doc.getTextWidth(l); doc.text(l, rx, y + 5.8); if (l.toLowerCase() === n.risiko.toLowerCase()) doc.ellipse(rx + tw / 2, y + 4.8, tw / 2 + 2.2, 3); rx += tw + 9 } y += h4
    const h5 = 14; doc.rect(x, y, w, h5); doc.text(['Nama Pelapor', 'Bagian'], x + 2, y + 5, { lineHeightFactor: 1.6 }); doc.text([`: ${PELAPOR.susun}`, `: ${PELAPOR.bagian}`], x + 40, y + 5, { lineHeightFactor: 1.6 }); y += h5
    doc.setFont('helvetica', 'bold'); doc.rect(x, y, w, 8); doc.text('REKOMENDASI', x + 2, y + 5.2); doc.setFont('helvetica', 'normal'); doc.text(': Corrective/Preventive Action and Disposition', x + 40, y + 5.2); y += 8
    const h6 = 22; doc.rect(x, y, w, h6); tulis(doc, 'Deskripsi rekomendasi : ' + n.rekomendasi, x + 2, y + 5, w - 4); y += h6
    const h7 = 28; doc.rect(x, y, w, h7); doc.line(x + w / 2, y, x + w / 2, y + h7); doc.text('Disusun Oleh', x + w / 4, y + 5, { align: 'center' }); doc.text('Diperiksa Oleh', x + 3 * w / 4, y + 5, { align: 'center' })
    doc.setFont('helvetica', 'bold'); doc.text(PELAPOR.susun, x + w / 4, y + 24, { align: 'center' }); doc.text(PELAPOR.periksa, x + 3 * w / 4, y + 24, { align: 'center' }); doc.setFont('helvetica', 'normal'); y += h7
    doc.rect(x, y, w, 7); doc.text('Distribusi : Divisi Operasi dan Sekretaris ISO', x + 2, y + 4.8)
  })
  return doc
}

/** Verifikasi Umpire Test: satu halaman per baris umpire. */
export async function pdfVerifikasi(list: { u: Umpire; std: Std | null }[]) {
  const lg = await muatLogo(); const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape' }); const W = doc.internal.pageSize.getWidth(), x = 14, w = W - 28
  list.forEach(({ u, std }, i) => {
    if (i) doc.addPage(); const k = (re: RegExp) => u.kol.find(([h]) => re.test(h))?.[1] ?? ''; let y = 12; kop(doc, x, y, w, 'FORMULIR VERIFIKASI UMPIRE TEST', 'FML/WMM-21', lg); y += 20
    doc.rect(x, y, w, 40); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('VERIFIKASI UMPIRE TEST', x + w / 2, y + 6, { align: 'center' }); doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
    const pihak = /pltu/i.test(u.pengaju) ? 'PLTU' : 'PLN BBN'
    const kiri: [string, string][] = [['Pengajuan', `Umpire ${pihak} – PLTU ${u.pltu}`], ['PLTU', u.pltu], ['Vessel', u.tbbg], ['No. SI', u.si || k(/^nomor si$/i)], ['Tonase DS', k(/^d\/s$/i) ? k(/^d\/s$/i) + ' MT' : ''], ['COA Bongkar', k(/no\. coa unloading/i)]]
    kiri.forEach(([a, b], j) => { doc.text(a, x + 2, y + 13 + j * 4.6); doc.text(': ' + b, x + 24, y + 13 + j * 4.6) })
    doc.text('Order Verifikasi', x + w - 70, y + 13); doc.text(':', x + w - 42, y + 13); doc.text('Paraf', x + w - 70, y + 17.6); doc.rect(x + w - 42, y + 15, 40, 12); doc.text('COA diterima', x + w - 70, y + 36); doc.text(': ' + k(/^tanggal coa \(2\)$/i), x + w - 42, y + 36)
    y += 40; doc.setFont('helvetica', 'bold'); doc.rect(x, y, w, 5); doc.text(`Nama Mitra : ${u.sumber || u.mitra}`, x + w / 2, y + 3.6, { align: 'center' }); y += 5
    const cw = [14, 44, 28, 30, 28, 24, 32, 0]; cw[7] = w - cw.slice(0, 7).reduce((a, b) => a + b, 0); const cx = cw.map((_, j) => x + cw.slice(0, j).reduce((a, b) => a + b, 0))
    const head = ['No', 'Parameter Umpire', 'Batas Denda Penolakan', 'Batas Toleransi Reproducibility', 'COA Loading/Lab PLTU', 'COA Unloading', 'Hasil Nilai Reproducibility', 'Umpire']
    doc.setFillColor(220, 232, 245); doc.rect(x, y, w, 11, 'FD'); head.forEach((h, j) => { doc.setFontSize(7); const l = doc.splitTextToSize(h, cw[j] - 2); doc.text(l, cx[j] + cw[j] / 2, y + 6.2 - (l.length - 1) * 1.6, { align: 'center' }); if (j) doc.line(cx[j], y, cx[j], y + 11) }); y += 11
    doc.setFont('helvetica', 'normal'); const L = (re: RegExp) => k(re), U = (p: string) => k(new RegExp('^' + p + ' \\(umpire\\)$', 'i'))
    const hgi = std?.hgiLo != null || std?.hgiHi != null ? [std?.hgiLo != null ? '< ' + std.hgiLo : '', std?.hgiHi != null ? '> ' + std.hgiHi : ''].filter(Boolean).join(' atau ') : ''
    const f = (v: number | null | undefined, p: string) => v == null ? '' : p + ' ' + String(v).replace('.', ',')
    const grup: [string, [string, string, string, string, string, string][]][] = [
      ['1', [['Nilai Kalor (Db)', '', '91', '', '', ''], ['Nilai Kalor (Ar)', f(std?.gcv, '<'), '', L(/^gcv \(load\)$/i), L(/^gcv \(unload\)$/i), U('gcv')], ['Nilai Kalor (Adb)', '', '', '', '', ''], ['MIAS (Adb)', '', '', '', '', '']]],
      ['2', [['Total Moisture (Ar)', f(std?.tm, '>'), '0,7', L(/^tm \(load\)$/i), L(/^tm \(unload\)$/i), U('tm')]]],
      ['3', [['Total Sulfur (Db)', '', '0,11', '', '', ''], ['Total Sulfur (Ar)', f(std?.ts, '>'), '', L(/^ts \(load\)$/i), L(/^ts \(unload\)$/i), U('ts')]]],
      ['4', [['Ash Content (Db)', '', '0,47', '', '', ''], ['Ash Content (Ar)', f(std?.ash, '>'), '', L(/^ash \(load\)$/i), L(/^ash \(unload\)$/i), U('ash')], ['Ash Content (Adb)', '', '', '', '', '']]],
      ['5', [['Handgrove Grindability Index', hgi, '', L(/^hgi \(load\)$/i), L(/^hgi \(unload\)$/i), U('hgi')]]],
      ['6', [['Ash Fusion Temperature', std?.idt != null ? String(std.idt) : '', '', L(/^idt \(load\)$/i), L(/^idt \(unload\)$/i), U('idt')]]]]
    doc.setFontSize(7.5)
    for (const [no, rows] of grup) { const y0 = y; for (const r of rows) { doc.rect(cx[1], y, w - cw[0], 4.6); r.forEach((v, j) => { const col = [1, 2, 3, 4, 5, 7][j]; if (v) doc.text(v, j === 0 ? cx[1] + 1.5 : cx[col] + cw[col] / 2, y + 3.3, { align: j === 0 ? 'left' : 'center' }) }); [2, 3, 4, 5, 6, 7].forEach(j => doc.line(cx[j], y, cx[j], y + 4.6)); y += 4.6 }
      doc.rect(x, y0, cw[0], y - y0); doc.text(no, x + cw[0] / 2, y0 + (y - y0) / 2 + 1.2, { align: 'center' }) }
    doc.rect(x, y, w, 9); doc.text('note : ' + (u.param ? 'Pengajuan untuk parameter ' + u.param : ''), x + 2, y + 4); y += 9
    doc.rect(x, y, w, 28); doc.line(x + w / 2, y, x + w / 2, y + 28); doc.text('Disusun Oleh', x + w / 4, y + 5, { align: 'center' }); doc.text('Diperiksa Oleh', x + 3 * w / 4, y + 5, { align: 'center' }); doc.text(PELAPOR.susun, x + w / 4, y + 23, { align: 'center' }); doc.text(PELAPOR.periksa, x + 3 * w / 4, y + 23, { align: 'center' })
  })
  return doc
}
