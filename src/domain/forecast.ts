/**
 * Forecast pasokan per kapal & analisis keputusan:
 *  1. Perencanaan shipment — perkiraan tiba/tuntas tiap kapal (P50 & P80), kebutuhan kapal tambahan, kepadatan pelabuhan & PLTU.
 *  2. Penyebab keterlambatan — uraian hari terlambat per tahap dibanding normal, pareto penyebab, mitra/lokasi penyumbang.
 *  3. Keputusan bila shipment gagal — dampak ke PLTU dan opsi (alihkan, percepat, geser bulan, sumber pengganti) dengan rekomendasi.
 * Semua dihitung dari riwayat milestone 2026 (tanpa layanan AI luar).
 */
import { BULAN, STEPS, regionOf, stepDays, type Ship } from './monthly'
import { KUNCI, bersih, med } from './analis'
import { noteTags } from './sebab'

const H = 864e5
const p = (a: number[], q: number) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo) }
const batal = (s: Ship) => /batal|cancel/i.test(s.note ?? '')
/** Sudah diputuskan menjadi carry over (mis. "dicatatkan CO ke Jan 2027"). */
const sudahCO = (s: Ship) => /\bCO ke\b|carry ?over/i.test(`${s.tbbg} ${s.note ?? ''}`)
export const nmKapal = (s: Ship) => (s.tbbg.split(';')[0].trim() || (s.si ? 'SI ' + s.si : s.id)).slice(0, 46)
const vol = (s: Ship) => s.bl ?? s.jumlah ?? s.vol ?? 0
export const tgl = (t: number | null | undefined) => t == null ? '—' : new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const rb = (n: number) => Math.round(n).toLocaleString('id-ID') + ' MT'
/** Nama penyebab per tahap (bahasa lapangan). */
export const SEBAB_TAHAP = ['Kapal lambat tiba di pelabuhan muat', 'Antre sandar di pelabuhan muat', 'Persiapan muat lama', 'Muat lambat', 'Dokumen/izin berlayar lama', 'Pelayaran lebih lama', 'Antre sandar di PLTU', 'Persiapan bongkar lama', 'Bongkar lambat']
const MS_NAMA = ['SI terbit', 'Tiba di POL', 'Sandar muat', 'Mulai muat', 'Selesai muat', 'Berlayar', 'Tiba di PLTU', 'Sandar bongkar', 'Mulai bongkar', 'Selesai bongkar']
const TAHAP_NAMA = ['Menuju pelabuhan muat', 'Antre sandar muat', 'Persiapan muat', 'Proses muat', 'Menunggu berangkat (dokumen)', 'Berlayar ke PLTU', 'Antre sandar bongkar', 'Persiapan bongkar', 'Proses bongkar']

/** Jenis armada: kapal induk (MV) berbeda jauh durasinya dari tug & tongkang. */
export const tipe = (s: Ship) => /^\s*(MV|M\.V|MV\.)\b/i.test(s.tbbg) ? 'MV' : 'TB'
type Norm = { p50: (i: number, s: Ship) => number; p80: (i: number, s: Ship) => number; tahap: { p50: number; p80: number }[] }
export function buatNormal(ships: Ship[]): Norm {
  const per = new Map<string, number[]>(), glob: number[][] = STEPS.map(() => [])
  const add = (id: string, v: number) => { const a = per.get(id); a ? a.push(v) : per.set(id, [v]) }
  for (const s of ships) { if (batal(s)) continue; const t = tipe(s); stepDays(s.ms).forEach((v, i) => { if (v == null || v < 0 || v > 60) return; glob[i].push(v); add(i + '||' + t, v); const k = KUNCI(i, s); if (k) { add(i + '|' + k, v); add(i + '|' + k + '|' + t, v) } }) }
  const tahap = glob.map(a => ({ p50: a.length ? p(a, 0.5) : 1, p80: a.length ? p(a, 0.7) : 2 })) // skenario lambat = persentil 70
  // urutan acuan: lokasi + jenis kapal (MV/tongkang) → lokasi → jenis kapal → semua
  const ambil = (q: number) => (i: number, s: Ship) => { const k = KUNCI(i, s), t = tipe(s)
    for (const id of [k ? `${i}|${k}|${t}` : '', k ? `${i}|${k}` : '', `${i}||${t}`]) { const a = id ? per.get(id) : undefined; if (a && a.length >= 5) return p(a, q) }
    return q === 0.5 ? tahap[i].p50 : tahap[i].p80 }
  return { p50: ambil(0.5), p80: ambil(0.7), tahap }
}

export type Risiko = 'tinggi' | 'sedang' | 'rendah'
export type Prediksi = {
  s: Ship; tahapKini: number; lamaKini: number; normalKini: number
  tiba50: number | null; tiba80: number | null; tuntas50: number | null; tuntas80: number | null
  eta: number | null; telat50: number | null; telat80: number | null; risiko: Risiko; lewatBulan: boolean; alasan: string; macet: boolean; basi: boolean; posisi: string
}
/** Perkiraan per kapal yang belum tuntas bongkar. */
export function prediksiKapal(ships: Ship[], ref: number, n: Norm, akhirBulan: number): Prediksi[] {
  const out: Prediksi[] = []
  for (const s of ships) {
    if (batal(s) || s.ms[9] != null) continue
    let last = -1; s.ms.forEach((v, i) => { if (v != null) last = i })
    const mulai = last >= 0 ? s.ms[last] as number : null
    if (mulai == null && s.eta == null) continue
    // tahap yang sedang berjalan = last (dari milestone last menuju last+1)
    const tahap = last >= 0 ? last : -1
    const lama = mulai != null ? Math.max(0, (ref - mulai) / H) : 0
    const nk = tahap >= 0 && tahap < 9 ? n.p50(tahap, s) : 0
    const sisa = (q: 0.5 | 0.8, sampai: number) => { if (mulai == null) return null
      let t = Math.max(ref, mulai + (q === 0.5 ? n.p50(tahap, s) : n.p80(tahap, s)) * H) // tahap berjalan: minimal sampai normal, atau sekarang bila sudah lewat
      if (lama > (q === 0.5 ? n.p50(tahap, s) : n.p80(tahap, s))) t = ref + Math.min(lama, 10) * (q === 0.5 ? 0.25 : 0.5) * H // sudah lewat normal: sisa waktu diperkirakan proporsional
      for (let i = tahap + 1; i < sampai; i++) t += (q === 0.5 ? n.p50(i, s) : n.p80(i, s)) * H
      return t }
    let tiba50 = tahap >= 6 ? s.ms[6] as number : sisa(0.5, 6), tiba80 = tahap >= 6 ? s.ms[6] as number : sisa(0.8, 6)
    let tuntas50 = sisa(0.5, 9), tuntas80 = sisa(0.8, 9)
    if (mulai == null && s.eta != null) { tiba50 = s.eta + 1 * H; tiba80 = s.eta + 3 * H; tuntas50 = tiba50 + 3 * H; tuntas80 = tiba80 + 5 * H }
    const eta = s.eta ?? null
    const telat50 = eta != null && tiba50 != null ? (tiba50 - eta) / H : null, telat80 = eta != null && tiba80 != null ? (tiba80 - eta) / H : null
    const macet = tahap >= 0 && tahap < 9 && lama > Math.max(nk * 2.5, nk + 3)
    const risiko: Risiko = macet || (telat50 != null && telat50 > 2) || (tuntas50 != null && tuntas50 >= akhirBulan && (tuntas80 ?? 0) >= akhirBulan) ? 'tinggi' : (telat80 != null && telat80 > 2) || (tuntas80 != null && tuntas80 >= akhirBulan) ? 'sedang' : 'rendah'
    let alasan = ''
    const basi = tahap >= 0 && tahap < 9 && lama > nk * 6 + 6
    if (tahap >= 0 && tahap < 9) alasan = `${TAHAP_NAMA[tahap]} sudah ${f1(lama)} hari (normal ${f1(nk)} hari${KUNCI(tahap, s) ? ` di ${KUNCI(tahap, s)}` : ''})${basi ? ' — kemungkinan tanggal milestone belum diperbarui' : ''}`
    if (tahap < 0) alasan = 'Belum ada milestone; perkiraan dari ETA Rakor'
    out.push({ s, tahapKini: tahap, lamaKini: lama, normalKini: nk, tiba50, tiba80, tuntas50, tuntas80, eta, telat50, telat80, risiko, lewatBulan: tuntas50 != null && tuntas50 >= akhirBulan, alasan, macet, basi, posisi: tahap < 0 ? 'Belum mulai' : TAHAP_NAMA[Math.min(tahap, 8)] })
  }
  return out
}

// ───────────────────────── 1. Perencanaan shipment ─────────────────────────
export type Kepadatan = { lokasi: string; jenis: 'muat' | 'bongkar'; datang: number; kapasitas: number; kapal: Ship[] }
export type BatasMuat = { pltu: string; wilayah: string; kurang: number; kapalPerlu: number; batasSelesaiMuat: number | null; rute: string }
export type Perencanaan = {
  kebutuhan: number; selesai: number; pipa50: number; pipa80: number; proyeksi50: number; proyeksi80: number; kurang50: number
  kapalLewatBulan: Prediksi[]; mtLewatBulan: number; batas: BatasMuat[]; padat: Kepadatan[]; poin: string[]; rekom: string[]
}
export function analisisPerencanaan(ships: Ship[], pred: Prediksi[], n: Norm, ref: number, akhirBulan: number, kebutuhanResmi?: number, riwayat: Ship[] = ships): Perencanaan {
  const aktif = ships.filter(s => !batal(s))
  const kebutuhan = kebutuhanResmi ?? aktif.reduce((a, s) => a + (s.jumlah ?? 0), 0)
  const selesai = aktif.reduce((a, s) => a + (s.ms[9] != null && s.ms[9] < akhirBulan ? s.ds ?? s.bl ?? s.jumlah ?? 0 : 0), 0)
  const pipa50 = pred.filter(x => x.tuntas50 != null && x.tuntas50 < akhirBulan).reduce((a, x) => a + vol(x.s), 0)
  const pipa80 = pred.filter(x => x.tuntas80 != null && x.tuntas80 < akhirBulan).reduce((a, x) => a + vol(x.s), 0)
  const lewat = pred.filter(x => x.lewatBulan).sort((a, z) => vol(z.s) - vol(a.s))
  const mtLewat = lewat.reduce((a, x) => a + vol(x.s), 0)
  const proyeksi50 = selesai + pipa50, proyeksi80 = selesai + pipa80
  // per PLTU: kekurangan & batas selesai muat untuk kapal tambahan
  const per = new Map<string, Ship[]>(); for (const s of aktif) if (s.plant) per.set(s.plant, [...(per.get(s.plant) ?? []), s])
  const batas: BatasMuat[] = []
  for (const [pl, ls] of per) {
    const ren = ls.reduce((a, s) => a + (s.jumlah ?? 0), 0); if (!ren) continue
    const done = ls.reduce((a, s) => a + (s.ms[9] != null && s.ms[9] < akhirBulan ? s.ds ?? s.bl ?? s.jumlah ?? 0 : 0), 0)
    const jalan = pred.filter(x => x.s.plant === pl && !x.lewatBulan).reduce((a, x) => a + vol(x.s), 0)
    const kurang = ren - done - jalan; if (kurang < 10000) continue
    const rata = Math.max(5000, med(ls.map(s => s.jumlah ?? 0).filter(v => v > 0)) || 7500)
    const contoh = ls.find(s => bersih(s.jetty)) ?? ls[0]
    const lead = (n.p50(4, contoh) + n.p50(5, contoh) + n.p50(6, contoh) + n.p50(7, contoh) + n.p50(8, contoh)) * H
    const bts = akhirBulan - lead
    batas.push({ pltu: pl, wilayah: regionOf(pl) ?? 'Lainnya', kurang, kapalPerlu: Math.ceil(kurang / rata), batasSelesaiMuat: bts > ref ? bts : null, rute: bersih(contoh.jetty) ? `${bersih(contoh.jetty)} → ${pl}` : pl })
  }
  batas.sort((a, z) => z.kurang - a.kurang)
  // kepadatan 7 hari ke depan: kedatangan vs kapasitas historis (kapal/hari × 7)
  const padat: Kepadatan[] = []
  // kapasitas = jumlah kapal terbanyak per bulan yang pernah dilayani lokasi itu di 2026 ÷ 4,3 minggu
  const perBulan = new Map<string, Map<string, number>>()
  for (const s of riwayat) { if (batal(s)) continue; for (const [j, lok] of [['muat', bersih(s.jetty)], ['bongkar', s.plant]] as const) { if (!lok) continue; const t = s.ms[j === 'muat' ? 3 : 8] ?? s.ms[j === 'muat' ? 1 : 6]; if (t == null) continue; const key = j + '|' + lok, mm = String(new Date(t).getUTCMonth()); const m = perBulan.get(key) ?? new Map(); m.set(mm, (m.get(mm) ?? 0) + 1); perBulan.set(key, m) } }
  const kap = (jenis: 'muat' | 'bongkar', lok: string) => Math.max(0, ...(perBulan.get(jenis + '|' + lok)?.values() ?? [0])) / 4.3
  const datangMuat = new Map<string, Ship[]>(), datangBongkar = new Map<string, Ship[]>()
  for (const x of pred) {
    const j = bersih(x.s.jetty)
    if (j && x.tahapKini < 1) { const t = x.s.ms[1] ?? x.s.ms[0]; if (t == null || t < ref + 7 * H) datangMuat.set(j, [...(datangMuat.get(j) ?? []), x.s]) }
    if (x.tahapKini < 7 && x.tiba50 != null && x.tiba50 < ref + 7 * H) datangBongkar.set(x.s.plant, [...(datangBongkar.get(x.s.plant) ?? []), x.s])
  }
  for (const [l, k] of datangMuat) { const c = kap('muat', l); if (k.length >= 3 && k.length > Math.max(1, c) * 1.3) padat.push({ lokasi: l, jenis: 'muat', datang: k.length, kapasitas: c, kapal: k }) }
  for (const [l, k] of datangBongkar) { const c = kap('bongkar', l); if (k.length >= 3 && k.length > Math.max(1, c) * 1.3) padat.push({ lokasi: l, jenis: 'bongkar', datang: k.length, kapasitas: c, kapal: k }) }
  padat.sort((a, z) => z.datang / Math.max(1, z.kapasitas) - a.datang / Math.max(1, a.kapasitas))
  const kurang50 = Math.max(0, kebutuhan - proyeksi50)
  const poin = [
    `Perkiraan realisasi D/S akhir bulan: ${rb(proyeksi50)} bila kapal bergerak dengan kecepatan normal 2026, atau ${rb(proyeksi80)} bila lebih lambat dari biasanya dari kebutuhan ${rb(kebutuhan)} — ${Math.round(proyeksi50 / Math.max(1, kebutuhan) * 100)}% / ${Math.round(proyeksi80 / Math.max(1, kebutuhan) * 100)}%.`,
    `${lewat.length} kapal (${rb(mtLewat)}) diperkirakan baru tuntas bongkar setelah akhir bulan → menjadi carry over bulan berikutnya.`,
  ]
  if (batas.length) poin.push(`${batas.length} PLTU masih kekurangan setelah memperhitungkan kapal yang berjalan; total ±${rb(batas.reduce((a, b) => a + b.kurang, 0))} (≈${batas.reduce((a, b) => a + b.kapalPerlu, 0)} kapal tambahan).`)
  if (padat.length) poin.push(`Potensi kepadatan 7 hari ke depan: ${padat.slice(0, 3).map(k => `${k.lokasi} (${k.datang} kapal ${k.jenis === 'muat' ? 'akan muat' : 'akan bongkar'}, biasanya maks. ±${Math.max(1, Math.round(k.kapasitas))}/minggu)`).join('; ')}.`)
  const rekom: string[] = []
  const mendesak = batas.filter(b => b.batasSelesaiMuat != null).slice(0, 3)
  if (mendesak.length) rekom.push(`Kapal tambahan harus selesai muat paling lambat: ${mendesak.map(b => `${b.pltu} ${tgl(b.batasSelesaiMuat)}`).join(', ')} agar masih terhitung bulan ini.`)
  const telat = batas.filter(b => b.batasSelesaiMuat == null).slice(0, 3)
  if (telat.length) rekom.push(`Untuk ${telat.map(b => b.pltu).join(', ')} sudah tidak terkejar dengan kapal baru — fokus pada percepatan kapal yang sudah berjalan atau pengalihan.`)
  if (padat.length) rekom.push(`Atur ulang jadwal kedatangan di ${padat[0].lokasi} (beri jarak antar kapal) untuk mencegah antrean.`)
  if (lewat.length) rekom.push(`Siapkan rencana carry over ${rb(mtLewat)} ke bulan depan sejak sekarang, dimulai dari ${lewat.slice(0, 3).map(x => nmKapal(x.s)).join(', ')}.`)
  return { kebutuhan, selesai, pipa50, pipa80, proyeksi50, proyeksi80, kurang50, kapalLewatBulan: lewat, mtLewatBulan: mtLewat, batas, padat, poin, rekom }
}

// ───────────────────────── 2. Penyebab keterlambatan ─────────────────────────
export type UraianTelat = { s: Ship; telat: number; aktual: boolean; porsi: { tahap: number; lebih: number }[]; utama: number; catatan: string[] }
export type Pareto = { tahap: number; nama: string; hari: number; kapal: number; pct: number; lokasi: string | null; mitra: string | null }
export type Penyebab = { uraian: UraianTelat[]; pareto: Pareto[]; totalHari: number; poin: string[]; rekom: string[]; perMitra: { mitra: string; kapal: number; rata: number }[] }
export function analisisPenyebab(ships: Ship[], pred: Prediksi[], n: Norm, ref: number): Penyebab {
  const ur: UraianTelat[] = []
  for (const s of ships) {
    if (batal(s) || s.eta == null) continue
    const tiba = s.ms[6]; const pr = pred.find(x => x.s.id === s.id)
    const telat = tiba != null ? (tiba - s.eta) / H : pr?.telat50 ?? null
    if (telat == null || telat <= 1) continue
    const d = stepDays(s.ms)
    if (pr && pr.tahapKini >= 0 && pr.tahapKini < 9) d[pr.tahapKini] = pr.lamaKini
    const porsi = d.map((v, i) => ({ tahap: i, lebih: v == null || i > 5 || v > 45 ? 0 : Math.min(15, Math.max(0, v - n.p50(i, s))) })).filter(x => x.lebih > 0.25).sort((a, z) => z.lebih - a.lebih)
    if (pr?.basi) continue
    if (!porsi.length && s.ms[0] != null && s.ms[0] > s.eta - 14 * H) porsi.push({ tahap: 0, lebih: telat })
    ur.push({ s, telat, aktual: tiba != null, porsi, utama: porsi[0]?.tahap ?? -1, catatan: noteTags(s.note ?? '') })
  }
  ur.sort((a, z) => z.telat - a.telat)
  const agg = new Map<number, { hari: number; kapal: Set<string>; lok: string[]; mit: string[] }>()
  for (const u of ur) for (const x of u.porsi) { const a = agg.get(x.tahap) ?? { hari: 0, kapal: new Set(), lok: [], mit: [] }; a.hari += x.lebih; a.kapal.add(u.s.id); const k = KUNCI(x.tahap, u.s); if (k) a.lok.push(k); if (u.s.mitraReal) a.mit.push(u.s.mitraReal); agg.set(x.tahap, a) }
  const totalHari = [...agg.values()].reduce((a, x) => a + x.hari, 0)
  const top = (a: string[]) => { const m = new Map<string, number>(); a.forEach(v => m.set(v, (m.get(v) ?? 0) + 1)); const t = [...m].sort((x, y) => y[1] - x[1])[0]; return t && t[1] >= 2 ? `${t[0]} (${t[1]})` : null }
  const pareto: Pareto[] = [...agg].map(([t, a]) => ({ tahap: t, nama: SEBAB_TAHAP[t], hari: a.hari, kapal: a.kapal.size, pct: totalHari ? a.hari / totalHari : 0, lokasi: top(a.lok), mitra: top(a.mit) })).sort((a, z) => z.hari - a.hari)
  const pm = new Map<string, number[]>(); for (const u of ur) if (u.s.mitraReal) pm.set(u.s.mitraReal, [...(pm.get(u.s.mitraReal) ?? []), u.telat])
  const perMitra = [...pm].map(([m, a]) => ({ mitra: m, kapal: a.length, rata: a.reduce((x, y) => x + y, 0) / a.length })).filter(x => x.kapal >= 2).sort((a, z) => z.kapal * z.rata - a.kapal * a.rata).slice(0, 6)
  const poin: string[] = []
  if (ur.length) poin.push(`${ur.length} kapal terlambat > 1 hari dari ETA Rakor (${ur.filter(u => u.aktual).length} sudah tiba, ${ur.filter(u => !u.aktual).length} masih diperkirakan); median keterlambatan ${f1(med(ur.map(u => u.telat)))} hari.`)
  const p80 = pareto.reduce((acc, x) => { if (acc.sum < 0.8) { acc.sum += x.pct; acc.list.push(x) } return acc }, { sum: 0, list: [] as Pareto[] }).list
  if (p80.length) poin.push(`${Math.round(p80.reduce((a, x) => a + x.pct, 0) * 100)}% hari keterlambatan berasal dari ${p80.length} penyebab: ${p80.map(x => `${x.nama.toLowerCase()} (${Math.round(x.pct * 100)}%)`).join(', ')}.`)
  const tg = new Map<string, number>(); ur.flatMap(u => u.catatan).forEach(t => tg.set(t, (tg.get(t) ?? 0) + 1)); const tgt = [...tg].sort((a, z) => z[1] - a[1])[0]
  if (tgt && tgt[1] >= 3) poin.push(`Catatan sheet yang paling sering muncul pada kapal terlambat: "${tgt[0]}" (${tgt[1]} kapal).`)
  if (perMitra[0]) poin.push(`Mitra dengan dampak keterlambatan terbesar: ${perMitra.slice(0, 3).map(m => `${m.mitra} (${m.kapal} kapal, rata-rata +${f1(m.rata)} hari)`).join('; ')}.`)
  const SARAN: Record<number, string> = { 0: 'Pastikan kesiapan armada mitra sebelum SI terbit; minta konfirmasi posisi kapal H-3 laycan.', 1: 'Atur slot sandar di pelabuhan muat bersama pengelola; hindari kapal tiba bersamaan.', 2: 'Pastikan stok dan dokumen muat siap sebelum kapal sandar.', 3: 'Minta komitmen loading rate dari mitra dan evaluasi alat muat.', 4: 'Percepat penerbitan B/L, COA, dan SPB; koordinasi surveyor & syahbandar.', 5: 'Perhitungkan cuaca/musim pada ETA Rakor; pantau AIS harian.', 6: 'Koordinasi jadwal sandar dengan PLTU; beri jarak kedatangan.', 7: 'Pastikan kesiapan PLTU (alat bongkar, stockpile) sebelum kapal sandar.', 8: 'Evaluasi produktivitas bongkar dan kondisi stockpile PLTU.' }
  const rekom = p80.slice(0, 3).map(x => `${x.nama}${x.lokasi ? ` (terbanyak di ${x.lokasi})` : ''}: ${SARAN[x.tahap]}`)
  if (pareto[0]?.tahap === 4) { const blm = ur.filter(u => !u.aktual && u.utama === 4).length; if (blm >= 3) poin.push(`Catatan: ${blm} kapal "menunggu berangkat" belum punya tanggal berlayar di sheet. Sebagian bisa jadi sudah berangkat tapi tanggalnya belum diisi — pastikan kolom tanggal berlayar diperbarui agar analisis tepat.`) }
  if (ur.length && pareto[0] && pareto[0].tahap === 0) rekom.push('Banyak keterlambatan sudah terjadi sebelum kapal tiba di pelabuhan muat — ETA Rakor kemungkinan terlalu optimistis; gunakan durasi riil sebagai dasar ETA.')
  return { uraian: ur, pareto, totalHari, poin, rekom, perMitra }
}

// ───────────────────────── 3. Keputusan bila shipment gagal ─────────────────────────
export type Opsi = { jenis: 'alihkan' | 'percepat' | 'geser' | 'pengganti'; judul: string; detail: string; layak: boolean; skor: number }
export type KasusGagal = { p: Prediksi; dampak: { pltu: string; mt: number; pctPltu: number; cukupTanpa: number }; opsi: Opsi[]; rekomendasi: Opsi | null; alasanRisiko: string }
export function analisisGagal(ships: Ship[], pred: Prediksi[], ref: number, akhirBulan: number, semua: Ship[]): KasusGagal[] {
  const aktif = ships.filter(s => !batal(s))
  const renPl = new Map<string, number>(), donePl = new Map<string, number>()
  for (const s of aktif) { renPl.set(s.plant, (renPl.get(s.plant) ?? 0) + (s.jumlah ?? 0)); if (s.ms[9] != null) donePl.set(s.plant, (donePl.get(s.plant) ?? 0) + (s.ds ?? s.bl ?? 0)) }
  const proyPl = new Map<string, number>(); for (const x of pred) if (!x.lewatBulan) proyPl.set(x.s.plant, (proyPl.get(x.s.plant) ?? 0) + vol(x.s))
  const pctPl = (pl: string) => ((donePl.get(pl) ?? 0) + (proyPl.get(pl) ?? 0)) / Math.max(1, renPl.get(pl) ?? 0)
  // kinerja mitra 2026: % tepat waktu
  const kin = new Map<string, { n: number; ok: number }>()
  for (const s of semua) { if (batal(s) || !s.mitraReal || s.eta == null || s.ms[6] == null) continue; const k = kin.get(s.mitraReal) ?? { n: 0, ok: 0 }; k.n++; if ((s.ms[6] - s.eta) / H <= 1) k.ok++; kin.set(s.mitraReal, k) }
  const dipakai = new Set<string>()
  const kandidat = pred.filter(x => x.risiko === 'tinggi' && !x.basi && !sudahCO(x.s) && x.tahapKini < 6 && (x.macet || x.lewatBulan || (x.telat50 ?? 0) > 3)).sort((a, z) => vol(z.s) - vol(a.s)).slice(0, 12)
  return kandidat.map(x => {
    const pl = x.s.plant, w = regionOf(pl) ?? 'Lainnya', mt = vol(x.s), ren = renPl.get(pl) ?? 0
    const cukupTanpa = ren ? ((donePl.get(pl) ?? 0) + (proyPl.get(pl) ?? 0) - (x.lewatBulan ? 0 : mt)) / ren : 0
    if (!isFinite(cukupTanpa)) return null as unknown as KasusGagal
    const opsi: Opsi[] = []
    // A. alihkan kapal lain di wilayah sama dari PLTU yang surplus
    const donor = pred.filter(y => y.s.id !== x.s.id && !dipakai.has(y.s.id) && !sudahCO(y.s) && y.s.plant !== pl && (regionOf(y.s.plant) ?? '') === w && w !== 'PLTU IPP' && w !== 'Lainnya' && pctPl(y.s.plant) > 1.1 && y.risiko !== 'tinggi' && (y.tiba50 ?? Infinity) < akhirBulan - 4 * H && y.tahapKini < 6)
      .sort((a, z) => (a.tiba50 ?? 0) - (z.tiba50 ?? 0))[0]
    if (donor) { dipakai.add(donor.s.id); const tutup = Math.min(1, vol(donor.s) / Math.max(1, mt)); opsi.push({ jenis: 'alihkan', judul: `Alihkan ${nmKapal(donor.s)} (${rb(vol(donor.s))}) dari ${donor.s.plant}`, detail: `${donor.s.plant} diproyeksi ${Math.round(pctPl(donor.s.plant) * 100)}% dari rencana (surplus). Kapal ini diperkirakan tiba ${tgl(donor.tiba50)} — masih sempat dibongkar bulan ini dan menutup ${Math.round(tutup * 100)}% volume kapal yang gagal. Perlu persetujuan kedua PLTU & penyesuaian dokumen (consignee).`, layak: true, skor: 2 + tutup * 1.5 }) }
    else opsi.push({ jenis: 'alihkan', judul: 'Alihkan kapal dari PLTU lain', detail: w === 'PLTU IPP' || w === 'Lainnya' ? 'PLTU IPP/lainnya umumnya terikat kontrak sendiri — pengalihan perlu kesepakatan khusus.' : `Tidak ada kapal di wilayah ${w} dari PLTU yang surplus dan sempat tiba bulan ini.`, layak: false, skor: 0 })
    // B. percepat kapal lain tujuan PLTU yang sama yang masih awal
    const awal = pred.filter(y => y.s.plant === pl && y.s.id !== x.s.id && !sudahCO(y.s) && vol(y.s) > 0 && y.lewatBulan && y.tuntas50 != null && y.tuntas50 - akhirBulan < 5 * H).sort((a, z) => (a.tuntas50 ?? 0) - (z.tuntas50 ?? 0))[0]
    if (awal) { const geser = Math.ceil(((awal.tuntas50 ?? 0) - akhirBulan) / H) + 1; opsi.push({ jenis: 'percepat', judul: `Percepat ${nmKapal(awal.s)} (${rb(vol(awal.s))}) tujuan ${pl}`, detail: `Posisi: ${awal.posisi.toLowerCase()}; perkiraan tuntas ${tgl(awal.tuntas50)} — cukup dipercepat ±${geser} hari (prioritas muat/sandar/bongkar) agar masuk realisasi bulan ini dan menutup ${Math.round(Math.min(1, vol(awal.s) / Math.max(1, mt)) * 100)}% volume kapal yang gagal.`, layak: geser <= 3, skor: geser <= 3 ? 2.6 : 1 }) }
    // B2. kapal ini sendiri hanya lewat sedikit dari akhir bulan → percepat dirinya
    if (x.lewatBulan && x.tuntas50 != null && !x.macet) { const kurangHari = Math.ceil((x.tuntas50 - akhirBulan) / H) + 1; if (kurangHari <= 4) opsi.push({ jenis: 'percepat', judul: `Percepat kapal ini ±${kurangHari} hari`, detail: `Perkiraan tuntas ${tgl(x.tuntas50)} — hanya lewat sedikit dari akhir bulan. Minta prioritas ${x.tahapKini < 4 ? 'muat dan keberangkatan' : x.tahapKini < 6 ? 'sandar di PLTU' : 'bongkar'} agar seluruh ${rb(mt)} masuk bulan ini.`, layak: true, skor: 3.8 }) }
    // C. geser ke bulan depan
    const pctTanpa = Math.round(cukupTanpa * 100)
    opsi.push({ jenis: 'geser', judul: 'Jadikan carry over bulan depan', detail: `Tanpa kapal ini ${pl} diperkirakan ${pctTanpa}% dari rencana bulan ini. ${pctTanpa >= 90 ? 'Masih dalam batas aman.' : 'Perlu konfirmasi stok PLTU — risiko kekurangan pasokan.'}`, layak: pctTanpa >= 90, skor: pctTanpa >= 90 ? 3.6 : 0.5 })
    // D. sumber/mitra pengganti dengan rekam jejak terbaik di wilayah
    const mitraW = [...kin].filter(([m]) => m !== x.s.mitraReal && semua.some(s => s.mitraReal === m && (regionOf(s.plant) ?? '') === w)).map(([m, k]) => ({ m, r: k.ok / k.n, n: k.n })).filter(k => k.n >= 4).sort((a, z) => z.r - a.r)[0]
    if (mitraW && w !== 'Lainnya' && w !== 'PLTU IPP') opsi.push({ jenis: 'pengganti', judul: `Minta tambahan dari ${mitraW.m}`, detail: `Rekam jejak 2026: ${Math.round(mitraW.r * 100)}% kapal tiba tepat waktu (${mitraW.n} kapal ke wilayah ${w}). Cocok sebagai pengganti bila waktu masih cukup untuk SI baru.`, layak: akhirBulan - ref > 12 * H, skor: akhirBulan - ref > 12 * H ? 2 : 0.8 })
    opsi.sort((a, z) => z.skor - a.skor)
    const rek = opsi.find(o => o.layak) ?? { jenis: 'geser' as const, judul: 'Eskalasi ke manajemen', detail: `Tidak ada opsi yang aman. Konfirmasi stok ${pl} hari ini, lalu putuskan: terima kekurangan bulan ini (carry over) atau pengadaan tambahan/spot untuk bulan depan.`, layak: true, skor: 0 }
    const alasanRisiko = x.macet ? `Tertahan — ${x.alasan}.` : x.lewatBulan ? `Diperkirakan tuntas bongkar ${tgl(x.tuntas50)} (lewat akhir bulan).` : `Diperkirakan tiba ${tgl(x.tiba50)}, ${f1(x.telat50 ?? 0)} hari setelah ETA Rakor.`
    return { p: x, dampak: { pltu: pl, mt, pctPltu: ren ? mt / ren : 0, cukupTanpa }, opsi, rekomendasi: rek, alasanRisiko }
  }).filter(Boolean)
}

export function semuaForecast(o: { bulan: string; months: Record<string, { ships: Ship[] } | undefined>; ref: number; kebutuhan?: number }) {
  const bi = BULAN.indexOf(o.bulan), akhir = Date.UTC(2026, bi + 1, 1)
  const ships = (o.months[o.bulan]?.ships ?? []) as Ship[]
  const riwayat = BULAN.slice(0, bi + 1).flatMap(b => o.months[b]?.ships ?? [])
  const n = buatNormal(riwayat)
  const pred = prediksiKapal(ships, o.ref, n, akhir)
  return { pred, rencana: analisisPerencanaan(ships, pred, n, o.ref, akhir, o.kebutuhan, riwayat), sebab: analisisPenyebab(ships, pred, n, o.ref), gagal: analisisGagal(ships, pred, o.ref, akhir, riwayat), akhir }
}

// ───────────────────────── 4. Simulasi what-if (digital twin sederhana) ─────────────────────────
export type Skenario = { pelabuhan: { nama: string; hari: number } | null; pltu: { nama: string; hari: number } | null; cuaca: number; alih: { id: string; ke: string }[]; batal: string[]; tambahan: { pltu: string; mt: number; tuntas: number }[] }
export const SKENARIO_KOSONG: Skenario = { pelabuhan: null, pltu: null, cuaca: 0, alih: [], batal: [], tambahan: [] }
export type HasilSim = { baris: { pltu: string; wilayah: string; rencana: number; awal: number; sim: number }[]; total: { rencana: number; awal: number; sim: number }; geser: { s: Ship; dari: number | null; ke: number | null }[]; masuk: { s: Ship; dari: number | null; ke: number | null }[] }
export function simulasi(ships: Ship[], pred: Prediksi[], akhirBulan: number, sk: Skenario): HasilSim {
  const aktif = ships.filter(s => !batal(s))
  const ren = new Map<string, number>(), done = new Map<string, number>()
  for (const s of aktif) { ren.set(s.plant, (ren.get(s.plant) ?? 0) + (s.jumlah ?? 0)); if (s.ms[9] != null && s.ms[9] < akhirBulan) done.set(s.plant, (done.get(s.plant) ?? 0) + (s.ds ?? s.bl ?? s.jumlah ?? 0)) }
  const awal = new Map<string, number>(), sim = new Map<string, number>(); const geser: HasilSim['geser'] = [], masuk: HasilSim['masuk'] = []
  for (const p of pred) {
    const v = vol(p.s); if (p.tuntas50 != null && p.tuntas50 < akhirBulan) awal.set(p.s.plant, (awal.get(p.s.plant) ?? 0) + v)
    if (sk.batal.includes(p.s.id)) { if (p.tuntas50 != null && p.tuntas50 < akhirBulan) geser.push({ s: p.s, dari: p.tuntas50, ke: null }); continue }
    let t = p.tuntas50; if (t == null) continue
    let pl = p.s.plant
    if (sk.pelabuhan && sk.pelabuhan.hari && p.tahapKini < 4 && bersih(p.s.jetty) === sk.pelabuhan.nama) t += sk.pelabuhan.hari * H
    const al = sk.alih.find(a => a.id === p.s.id); if (al) { pl = al.ke; t += 1 * H }
    if (sk.pltu && sk.pltu.hari && p.tahapKini < 8 && pl === sk.pltu.nama) t += sk.pltu.hari * H
    if (sk.cuaca && p.tahapKini < 6) t += sk.cuaca * H
    if (t < akhirBulan) sim.set(pl, (sim.get(pl) ?? 0) + v)
    const sebelum = (p.tuntas50 ?? Infinity) < akhirBulan, sesudah = t < akhirBulan
    if (v > 0 && sebelum && !sesudah) geser.push({ s: p.s, dari: p.tuntas50, ke: t }); if (v > 0 && !sebelum && sesudah) masuk.push({ s: p.s, dari: p.tuntas50, ke: t })
  }
  for (const x of sk.tambahan) if (x.tuntas < akhirBulan) sim.set(x.pltu, (sim.get(x.pltu) ?? 0) + x.mt)
  const pl = new Set([...ren.keys(), ...sim.keys()])
  const baris = [...pl].filter(Boolean).map(p => ({ pltu: p, wilayah: regionOf(p) ?? 'Lainnya', rencana: ren.get(p) ?? 0, awal: (done.get(p) ?? 0) + (awal.get(p) ?? 0), sim: (done.get(p) ?? 0) + (sim.get(p) ?? 0) }))
  const tot = (k: 'rencana' | 'awal' | 'sim') => baris.reduce((a, b) => a + b[k], 0)
  return { baris, total: { rencana: tot('rencana'), awal: tot('awal'), sim: tot('sim') }, geser, masuk }
}

// ───────────────────────── 5. Register risiko: antisipasi & penanggulangan per kapal ─────────────────────────
/** Playbook per tahap: [antisipasi (sebelum terjadi), penanggulangan (bila sudah terjadi), PIC]. */
export const PLAYBOOK_TAHAP: [string, string, string][] = [
  ['Konfirmasi posisi & kesiapan kapal ke mitra H-3 laycan.', 'Minta kapal pengganti atau geser laycan; kabari PLTU tujuan.', 'Mitra / Pengendalian Operasi'],
  ['Pesan slot sandar ke pengelola pelabuhan; atur jarak kedatangan kapal.', 'Alihkan ke pelabuhan muat alternatif bila antrean > 3 hari.', 'Mitra / Pengelola pelabuhan'],
  ['Pastikan stok di stockpile & dokumen muat siap sebelum kapal sandar.', 'Eskalasi ke mitra; minta jadwal mulai muat pasti.', 'Mitra'],
  ['Minta komitmen loading rate harian dari mitra.', 'Minta tambahan alat/shift muat; eskalasi bila di bawah komitmen.', 'Mitra'],
  ['Siapkan draft B/L, COA, dan SPB sebelum muat selesai.', 'Kejar surveyor & syahbandar; eskalasi ke mitra/shipper.', 'Mitra / Surveyor'],
  ['Beri buffer ETA sesuai musim; pantau cuaca BMKG & AIS harian.', 'Perbarui ETA ke PLTU; siapkan opsi pengalihan bila molor jauh.', 'Transporter / Pengendalian Operasi'],
  ['Koordinasi slot sandar dengan PLTU sebelum kapal tiba.', 'Minta prioritas bongkar atau alihkan kapal ke PLTU lain di wilayah sama.', 'PLTU / Pengendalian Operasi'],
  ['Pastikan alat bongkar & ruang stockpile PLTU siap.', 'Eskalasi ke PLTU; jadwalkan ulang kapal berikutnya.', 'PLTU'],
  ['Pantau produktivitas bongkar harian.', 'Minta tambahan alat/shift bongkar; cek kondisi conveyor.', 'PLTU'],
]
export type BarisRisiko = { id: string; s: Ship; risiko: Risiko; kategori: string[]; masalah: string; penyebab: string; antisipasi: string; tanggulangi: string; pic: string; dampak: string; tiba: number | null; tuntas: number | null; mt: number }
export function registerRisiko(fc: { pred: Prediksi[]; sebab: Penyebab; gagal: KasusGagal[] }): BarisRisiko[] {
  const ur = new Map(fc.sebab.uraian.map(u => [u.s.id, u])); const gg = new Map(fc.gagal.map(g => [g.p.s.id, g]))
  const out: BarisRisiko[] = []
  for (const p of fc.pred) {
    if (p.risiko === 'rendah' || sudahCO(p.s)) continue
    const u = ur.get(p.s.id), g = gg.get(p.s.id)
    const t = u && u.utama >= 0 ? u.utama : p.tahapKini >= 0 && p.tahapKini < 9 && p.lamaKini > p.normalKini ? p.tahapKini : Math.max(0, Math.min(8, p.tahapKini))
    const kat: string[] = []
    if ((p.telat50 ?? 0) > 1) kat.push('Terlambat'); if (p.lewatBulan) kat.push('Carry over'); if (g) kat.push('Berisiko gagal'); if (p.basi) kat.push('Data perlu diperbarui'); if (!kat.length) kat.push('Perlu dipantau')
    const pb = PLAYBOOK_TAHAP[t]
    const masalah = p.basi ? `Tanggal milestone belum diperbarui (${p.posisi.toLowerCase()} ${f1(p.lamaKini)} hari)` : g ? g.alasanRisiko.replace(/\.$/, '') : (p.telat50 ?? 0) > 1 ? `Diperkirakan tiba ${tgl(p.tiba50)}, +${f1(p.telat50!)} hari dari ETA Rakor` : p.lewatBulan ? `Diperkirakan tuntas ${tgl(p.tuntas50)} (lewat akhir bulan)` : `${p.posisi} lebih lama dari normal`
    out.push({ id: p.s.id, s: p.s, risiko: p.risiko, kategori: kat, masalah,
      penyebab: p.basi ? 'Data sheet belum diperbarui' : u?.porsi.length ? u.porsi.slice(0, 2).map(x => `${SEBAB_TAHAP[x.tahap]} (+${f1(x.lebih)} hr)`).join('; ') : `${SEBAB_TAHAP[t]}${p.tahapKini === t && p.lamaKini > p.normalKini ? ` (${f1(p.lamaKini)} hr vs normal ${f1(p.normalKini)})` : ''}`,
      antisipasi: p.basi ? 'Minta PIC memperbarui tanggal milestone di sheet hari ini.' : [pb[0], g ? 'Siapkan kapal cadangan/donor sejak sekarang dan cek stok PLTU tujuan.' : '', p.lewatBulan ? 'Ajukan prioritas sandar di PLTU agar volume masuk bulan ini.' : '', (p.telat50 ?? 0) > 1 ? 'Kabari PLTU tujuan soal perkiraan tiba baru.' : ''].filter(Boolean).join(' '),
      tanggulangi: g?.rekomendasi ? `${g.rekomendasi.judul}. ${g.rekomendasi.detail}` : pb[1],
      pic: p.basi ? 'Admin sheet / Pengendalian Operasi' : pb[2],
      dampak: g ? `${n0d(g.dampak.mt)} MT · ${g.dampak.pltu} tanpa kapal ini ${Math.round(g.dampak.cukupTanpa * 100)}%` : `${n0d(vol(p.s))} MT ke ${p.s.plant}`,
      tiba: p.tiba50, tuntas: p.tuntas50, mt: vol(p.s) })
  }
  const rk = { tinggi: 0, sedang: 1, rendah: 2 }
  return out.sort((a, z) => rk[a.risiko] - rk[z.risiko] || (z.kategori.includes('Berisiko gagal') ? 1 : 0) - (a.kategori.includes('Berisiko gagal') ? 1 : 0) || z.mt - a.mt)
}
const n0d = (n: number) => Math.round(n).toLocaleString('id-ID')
