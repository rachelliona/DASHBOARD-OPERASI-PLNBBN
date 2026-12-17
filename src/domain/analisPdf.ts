import { jsPDF } from 'jspdf'
import type { HasilAnalis } from './analis'
const nf = (n: number) => Math.round(n).toLocaleString('id-ID')
/** Laporan analisis A4 potret untuk bahan rapat. */
export function pdfAnalis(h: HasilAnalis, wilayah: string, waktu: string, simpan = true) {
  const d = new jsPDF({ unit: 'mm', format: 'a4' }); const W = 210, M = 16, TW = W - 2 * M; let y = 18
  const ruang = (n: number) => { if (y + n > 282) { d.addPage(); y = 18 } }
  const tulis = (t: string, sz = 9.5, st: 'normal' | 'bold' = 'normal', c: [number, number, number] = [30, 41, 59], ind = 0) => { d.setFont('helvetica', st); d.setFontSize(sz); d.setTextColor(...c); const l = d.splitTextToSize(t, TW - ind); ruang(l.length * sz * 0.42 + 1); d.text(l, M + ind, y); y += l.length * sz * 0.42 + 1.2 }
  d.setFillColor(11, 37, 69); d.rect(0, 0, W, 12, 'F'); d.setTextColor(255, 255, 255); d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('PT PLN Batubara Niaga · Analis Virtual Pasokan', M, 8)
  tulis(`Analisis Pasokan Batubara — ${h.bulan} 2026${wilayah ? ` · ${wilayah}` : ''}`, 15, 'bold', [11, 37, 69]); tulis(`Dibuat ${waktu}. ${h.dasar}`, 8, 'normal', [100, 116, 139]); y += 2
  tulis('Ringkasan eksekutif', 11, 'bold', [11, 37, 69]); h.ringkasan.forEach(r => tulis('• ' + r, 9.5, 'normal', [30, 41, 59], 2)); y += 2
  const warna: Record<string, [number, number, number]> = { tinggi: [225, 29, 72], sedang: [217, 119, 6], rendah: [2, 132, 199] }
  h.temuan.filter(t => t.kat !== 'data').slice(0, 10).forEach((t, i) => {
    ruang(30); d.setDrawColor(...warna[t.sev]); d.setLineWidth(0.8); d.line(M, y - 3, M, y + 6)
    tulis(`${i + 1}. ${t.judul}`, 10.5, 'bold', [15, 23, 42], 3); tulis(`Prioritas ${t.sev} · ${t.angka}`, 8.5, 'bold', warna[t.sev], 3); tulis(t.ringkas, 9, 'normal', [30, 41, 59], 3)
    if (t.pola.length) { tulis('Pola:', 8.5, 'bold', [71, 85, 105], 3); t.pola.forEach(p => tulis('– ' + p, 8.5, 'normal', [51, 65, 85], 6)) }
    if (t.kasusTeks) { tulis('Kasus serupa:', 8.5, 'bold', [71, 85, 105], 3); tulis(t.kasusTeks, 8.5, 'normal', [51, 65, 85], 6) }
    tulis('Rekomendasi:', 8.5, 'bold', [21, 128, 61], 3); t.rekom.forEach((r, k) => tulis(`${k + 1}) ${r}`, 8.5, 'normal', [51, 65, 85], 6)); y += 3
  })
  if (h.prognosa.length) {
    ruang(20); tulis(h.berjalan ? 'Prognosa akhir bulan per PLTU (terendah)' : 'Realisasi per PLTU (terendah)', 11, 'bold', [11, 37, 69])
    const kol = [M, M + 62, M + 92, M + 122, M + 152]; d.setFontSize(8); d.setFont('helvetica', 'bold'); d.setTextColor(71, 85, 105); ['PLTU', 'Rencana (MT)', 'Realisasi (MT)', h.berjalan ? 'Proyeksi (MT)' : '—', '%'].forEach((x, i) => d.text(x, kol[i], y)); y += 4
    d.setFont('helvetica', 'normal'); d.setTextColor(30, 41, 59)
    h.prognosa.slice(0, 20).forEach(p => { ruang(5); [p.pltu.slice(0, 34), nf(p.rencana), nf(p.real), h.berjalan ? nf(p.proyeksi) : '', Math.round(p.pct * 100) + '%'].forEach((x, i) => d.text(x, kol[i], y)); y += 4.2 })
  }
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.setFontSize(7.5); d.setTextColor(148, 163, 184); d.text(`Dihitung otomatis dari data sheet monitoring pasokan — dugaan berbasis pola, bukan penyebab terkonfirmasi. Hal ${i}/${n}`, M, 291) }
  if (simpan) d.save(`Analisis-Pasokan-${h.bulan}-2026${wilayah ? '-' + wilayah.replace(/\s+/g, '') : ''}.pdf`)
  return d
}
