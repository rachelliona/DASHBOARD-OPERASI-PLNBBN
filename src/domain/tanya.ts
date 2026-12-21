/**
 * Tanya SIGAP — menjawab pertanyaan bahasa sehari-hari dari data dashboard (tanpa layanan AI luar).
 * Cara kerja: kenali niat (realisasi, telat, kapan tiba, antre, mitra, risiko, carry over, penyebab, tindakan)
 * dan entitas (PLTU, wilayah, mitra, kapal), lalu susun jawaban dari forecast & data bulan berjalan.
 */
import { regionOf, type Ship } from './monthly'
import { REGIONS } from './status'
import { nmKapal, tgl, type Prediksi } from './forecast'
import type { semuaForecast } from './forecast'

type FC = ReturnType<typeof semuaForecast>
export type Jawaban = { teks: string; poin?: string[]; tabel?: { head: string[]; rows: (string | number)[][] }; link?: { label: string; to: string }; saran?: string[] }
export type Konteks = { bulan: string; ships: Ship[]; fc: FC | null; semua: Ship[] }

const n0 = (n: number) => Math.round(n).toLocaleString('id-ID')
const pc = (n: number) => Math.round(n * 100) + '%'
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const batal = (s: Ship) => /batal|cancel/i.test(s.note ?? '')
export const CONTOH = ['Bagaimana realisasi bulan ini?', 'Kapal mana yang berisiko telat?', 'Kenapa banyak kapal terlambat?', 'Realisasi Suralaya gimana?', 'Mitra mana yang paling sering telat?', 'Apa yang harus dilakukan hari ini?', 'Kapal apa saja yang jadi carry over?', 'Di mana ada antrean?']

function cariEntitas(q: string, k: Konteks) {
  const nq = ' ' + norm(q) + ' '
  const plants = [...new Set(k.ships.map(s => s.plant).filter(Boolean))].sort((a, z) => z.length - a.length)
  const pltu = plants.find(p => { const np = norm(p); return np.length >= 4 && (nq.includes(' ' + np + ' ') || nq.includes(' ' + np)) }) ?? plants.find(p => { const w = norm(p).split(' ').filter(x => x.length >= 5); return w.length > 0 && w.every(x => nq.includes(x)) })
  const wilayah = REGIONS.find(r => nq.includes(' ' + norm(r) + ' ') || (r === 'JAMALI' && /jawa bali|jamali/.test(nq)))
  const mitras = [...new Set(k.semua.map(s => s.mitraReal).filter(Boolean))].sort((a, z) => z.length - a.length)
  const mitra = mitras.find(m => { const nm = norm(m); return nm.length >= 2 && nq.includes(' ' + nm + ' ') })
  const kapal = k.ships.find(s => { const n = norm(s.tbbg.split(';')[0]).replace(/^(mv|tb|bg|tk) /, ''); const kata = n.split(' ').filter(x => x.length >= 4); return kata.length > 0 && kata.slice(0, 2).every(x => nq.includes(x)) })
  return { pltu, wilayah, mitra, kapal }
}
const ada = (q: string, ...kata: string[]) => kata.some(k => q.includes(k))

export function jawab(q0: string, k: Konteks): Jawaban {
  const q = norm(q0); const e = cariEntitas(q0, k); const fc = k.fc
  const aktif = k.ships.filter(s => !batal(s))
  const saring = (s: Ship) => (!e.pltu || s.plant === e.pltu) && (!e.wilayah || regionOf(s.plant) === e.wilayah) && (!e.mitra || s.mitraReal === e.mitra)
  const label = e.pltu ?? e.wilayah ?? (e.mitra ? `mitra ${e.mitra}` : 'semua PLTU')
  const predS = (fc?.pred ?? []).filter(p => saring(p.s))
  if (!q) return { teks: 'Silakan ketik pertanyaan tentang pasokan, kapal, PLTU, atau mitra.', saran: CONTOH.slice(0, 4) }

  // ── subjek perbandingan: "mitra mana", "PLTU mana", "wilayah mana" → jawab per kelompok, bukan per kapal
  const tanyaMitra = ada(q, 'mitra', 'vendor', 'supplier', 'pemasok', 'transporter', 'shipper') && !e.mitra && !e.kapal
  const tanyaTelat = ada(q, 'telat', 'terlambat', 'lambat', 'molor', 'delay', 'buruk', 'jelek', 'terburuk')
  if (tanyaMitra || e.mitra && !ada(q, 'telat', 'terlambat', 'risiko', 'berisiko', 'kenapa', 'mengapa', 'kapal mana', 'antre', 'antri')) {
    const kin = new Map<string, { n: number; ok: number; mt: number; tel: number }>()
    for (const s of k.semua) { if (batal(s) || !s.mitraReal || s.eta == null || s.ms[6] == null) continue; const x = kin.get(s.mitraReal) ?? { n: 0, ok: 0, mt: 0, tel: 0 }; const d = (s.ms[6] - s.eta) / 864e5; x.n++; if (d <= 1) x.ok++; else x.tel += d; x.mt += s.ds ?? s.bl ?? 0; kin.set(s.mitraReal, x) }
    const kiniM = new Map<string, number>(); for (const p of fc?.pred ?? []) if (p.risiko !== 'rendah' && p.s.mitraReal) kiniM.set(p.s.mitraReal, (kiniM.get(p.s.mitraReal) ?? 0) + 1)
    const rows = [...kin].filter(([, x]) => x.n >= 5).map(([m, x]) => ({ m, r: x.ok / x.n, n: x.n, mt: x.mt, rata: x.n - x.ok ? x.tel / (x.n - x.ok) : 0, kini: kiniM.get(m) ?? 0 }))
    if (e.mitra) { const x = rows.find(r => r.m === e.mitra)
      return { teks: x ? `Mitra ${e.mitra}: ${pc(x.r)} kapal tiba tepat waktu sepanjang 2026 (${x.n} kapal, ${n0(x.mt)} MT)${x.r < 1 ? `; kalau telat rata-rata ${f1(x.rata)} hari` : ''}. Bulan ini ${x.kini} kapalnya berisiko telat.` : `Data ketepatan waktu mitra ${e.mitra} belum cukup.`, link: { label: 'Kinerja mitra', to: '/kinerja-mitra' } } }
    const buruk = tanyaTelat || ada(q, 'sering', 'paling banyak masalah')
    rows.sort((a, z) => buruk ? a.r - z.r || z.n - a.n : z.r - a.r || z.n - a.n)
    if (!rows.length) return { teks: 'Data ketepatan waktu mitra belum cukup (minimal 5 kapal per mitra).' }
    const r0 = rows[0]
    return { teks: buruk ? `Mitra yang paling sering telat sepanjang 2026 adalah ${r0.m}: hanya ${pc(r0.r)} kapalnya tiba tepat waktu (${r0.n} kapal), dan kalau telat rata-rata ${f1(r0.rata)} hari. Urutan lengkapnya (minimal 5 kapal):` : `Mitra paling tepat waktu sepanjang 2026 adalah ${r0.m} (${pc(r0.r)} dari ${r0.n} kapal tiba tepat waktu). Urutan lengkapnya (minimal 5 kapal):`,
      tabel: { head: ['Mitra', 'Tepat waktu', 'Rata-rata telat', 'Kapal 2026', 'Berisiko bulan ini'], rows: rows.slice(0, 8).map(x => [x.m, pc(x.r), x.r < 1 ? f1(x.rata) + ' hari' : '—', x.n, x.kini]) },
      poin: buruk ? ['Tepat waktu = tiba di PLTU paling lambat 1 hari setelah ETA Rakor.', 'Untuk penyebabnya, tanya: "kenapa kapal ' + r0.m + ' telat?"'] : undefined,
      link: { label: 'Kinerja mitra', to: '/kinerja-mitra' } }
  }
  if (tanyaTelat && ada(q, 'pltu mana', 'pltu apa', 'pltu yang', 'wilayah mana', 'wilayah apa', 'wilayah yang', 'daerah mana')) {
    const perW = ada(q, 'wilayah', 'daerah'); const g = new Map<string, { n: number; t: number; mt: number; tel: number }>()
    for (const p of predS) { const key = perW ? regionOf(p.s.plant) ?? 'Lainnya' : p.s.plant; const x = g.get(key) ?? { n: 0, t: 0, mt: 0, tel: 0 }; x.n++; if (p.risiko !== 'rendah') { x.t++; x.mt += p.s.bl ?? p.s.jumlah ?? 0; x.tel += Math.max(0, p.telat50 ?? 0) } g.set(key, x) }
    const rows = [...g].filter(([, x]) => x.t).sort((a, z) => z[1].t - a[1].t || z[1].mt - a[1].mt)
    if (!rows.length) return { teks: `Tidak ada ${perW ? 'wilayah' : 'PLTU'} dengan kapal berisiko telat bulan ini.` }
    return { teks: `${perW ? 'Wilayah' : 'PLTU'} dengan kapal berisiko telat terbanyak bulan ini: ${rows[0][0]} (${rows[0][1].t} dari ${rows[0][1].n} kapal, ${n0(rows[0][1].mt)} MT).`,
      tabel: { head: [perW ? 'Wilayah' : 'PLTU', 'Kapal berisiko', 'Dari total', 'Volume berisiko', 'Rata-rata telat'], rows: rows.slice(0, 8).map(([nm, x]) => [nm, x.t, x.n, n0(x.mt) + ' MT', f1(x.tel / x.t) + ' hari']) },
      link: { label: 'Perencanaan shipment', to: '/analis-operasi?tab=rencana' } }
  }
  // ── kapan kapal X tiba
  if (e.kapal && ada(q, 'kapan', 'tiba', 'sampai', 'eta', 'posisi', 'dimana', 'di mana', 'status')) {
    const p = fc?.pred.find(x => x.s.id === e.kapal!.id); const s = e.kapal
    if (!p) return { teks: `${nmKapal(s)} (${s.plant}) sudah tuntas bongkar${s.ms[9] ? ` pada ${tgl(s.ms[9])}` : ''}.` }
    return { teks: `${nmKapal(s)} tujuan ${s.plant} saat ini di tahap "${p.posisi.toLowerCase()}". Diperkirakan tiba ${tgl(p.tiba50)}${p.tiba80 && p.tiba50 && p.tiba80 - p.tiba50 > 864e5 ? ` (paling lambat ${tgl(p.tiba80)})` : ''} dan tuntas bongkar ${tgl(p.tuntas50)}.`,
      poin: [`ETA Rakor: ${tgl(p.eta)}${p.telat50 != null && p.telat50 > 1 ? ` — diperkirakan terlambat ${f1(p.telat50)} hari` : ''}`, `Risiko: ${p.risiko}`, p.alasan], link: { label: 'Lihat di Perencanaan shipment', to: '/analis-operasi?tab=rencana' } }
  }
  // ── penyebab / kenapa telat
  if (ada(q, 'kenapa', 'mengapa', 'penyebab', 'sebab', 'alasan')) {
    const sb = fc?.sebab; if (!sb || !sb.pareto.length) return { teks: 'Tidak ada keterlambatan berarti yang bisa diurai bulan ini.' }
    const ur = sb.uraian.filter(u => saring(u.s))
    return { teks: `Penyebab keterlambatan terbesar ${label === 'semua PLTU' ? 'bulan ini' : 'untuk ' + label}: ${sb.pareto[0].nama.toLowerCase()} (${pc(sb.pareto[0].pct)} dari total hari terlambat).`,
      poin: [...sb.pareto.slice(0, 4).map(x => `${x.nama}: ${pc(x.pct)} · ${x.kapal} kapal${x.lokasi ? ` · terbanyak di ${x.lokasi}` : ''}`), ...(sb.rekom.slice(0, 2).map(r => 'Saran: ' + r))],
      tabel: ur.length ? { head: ['Kapal', 'PLTU', 'Terlambat', 'Penyebab utama'], rows: ur.slice(0, 8).map(u => [nmKapal(u.s), u.s.plant, `+${f1(u.telat)} hr`, u.porsi[0] ? ['Lambat tiba di POL', 'Antre sandar muat', 'Persiapan muat', 'Muat lambat', 'Dokumen/izin berlayar', 'Pelayaran lama', 'Antre PLTU', 'Persiapan bongkar', 'Bongkar lambat'][u.porsi[0].tahap] : 'ETA terlalu optimistis']) } : undefined,
      link: { label: 'Analisis penyebab lengkap', to: '/analis-operasi?tab=sebab' } }
  }
  // ── telat / berisiko
  if (ada(q, 'telat', 'terlambat', 'lambat', 'risiko', 'berisiko', 'molor', 'delay')) {
    const list = predS.filter(p => p.risiko !== 'rendah').sort((a, z) => (z.telat50 ?? 0) - (a.telat50 ?? 0))
    const tinggi = list.filter(p => p.risiko === 'tinggi')
    return { teks: list.length ? `${tinggi.length} kapal berisiko tinggi dan ${list.length - tinggi.length} berisiko sedang terlambat untuk ${label}. Total ${n0(list.reduce((a, p) => a + (p.s.bl ?? p.s.jumlah ?? 0), 0))} MT.` : `Tidak ada kapal berisiko telat untuk ${label}.`,
      tabel: list.length ? { head: ['Kapal', 'PLTU', 'Posisi', 'Perkiraan tiba', 'Risiko'], rows: list.slice(0, 10).map(p => [nmKapal(p.s), p.s.plant, p.posisi, `${tgl(p.tiba50)}${p.telat50 != null && p.telat50 > 1 ? ` (+${f1(p.telat50)}h)` : ''}`, p.risiko]) } : undefined,
      link: { label: 'Semua perkiraan per kapal', to: '/analis-operasi?tab=rencana' } }
  }
  // ── antrean
  if (ada(q, 'antre', 'antri', 'antrian', 'antrean', 'padat', 'kepadatan', 'numpuk')) {
    const sekarang = aktif.filter(s => saring(s) && s.ms[6] != null && s.ms[7] == null)
    const g = new Map<string, Ship[]>(); sekarang.forEach(s => g.set(s.plant, [...(g.get(s.plant) ?? []), s]))
    const padat = (fc?.rencana.padat ?? []).filter(x => !e.pltu || x.lokasi === e.pltu)
    return { teks: sekarang.length ? `Saat ini ${sekarang.length} kapal sudah tiba tapi belum sandar bongkar di ${g.size} PLTU.` : 'Saat ini tidak ada kapal yang menunggu sandar bongkar.',
      poin: [...[...g].sort((a, z) => z[1].length - a[1].length).slice(0, 5).map(([p, l]) => `${p}: ${l.length} kapal menunggu (terlama ${Math.round(Math.max(...l.map(s => (Date.now() - (s.ms[6] as number)) / 864e5)))} hari)`), ...padat.slice(0, 3).map(x => `Perkiraan 7 hari ke depan: ${x.lokasi} kedatangan ${x.datang} kapal (${x.jenis}), biasanya maks. ±${Math.max(1, Math.round(x.kapasitas))}/minggu`)] }
  }
  if (ada(q, 'carry', 'bulan depan', 'lewat bulan', 'januari', 'co ')) {
    const l = (fc?.rencana.kapalLewatBulan ?? []).filter(p => saring(p.s))
    return { teks: `${l.length} kapal (${n0(l.reduce((a, p) => a + (p.s.bl ?? p.s.jumlah ?? 0), 0))} MT) untuk ${label} diperkirakan baru tuntas bongkar setelah akhir bulan, sehingga menjadi carry over.`,
      tabel: l.length ? { head: ['Kapal', 'PLTU', 'Posisi', 'Perkiraan tuntas'], rows: l.slice(0, 10).map(p => [nmKapal(p.s), p.s.plant, p.posisi, tgl(p.tuntas50)]) } : undefined }
  }
  // ── gagal / keputusan
  if (ada(q, 'gagal', 'keputusan', 'opsi', 'alihkan', 'pengalihan', 'ganti kapal')) {
    const g = (fc?.gagal ?? []).filter(x => saring(x.p.s))
    return { teks: g.length ? `${g.length} kapal berisiko gagal memenuhi bulan ini untuk ${label}.` : `Tidak ada kapal berisiko gagal untuk ${label}.`, poin: g.slice(0, 5).map(x => `${nmKapal(x.p.s)} → ${x.dampak.pltu} (${n0(x.dampak.mt)} MT): ${x.rekomendasi?.judul ?? '—'}`), link: { label: 'Analisis keputusan lengkap', to: '/analis-operasi?tab=gagal' } }
  }
  // ── tindakan / rekomendasi
  if (ada(q, 'harus', 'tindakan', 'rekomendasi', 'saran', 'prioritas', 'urus', 'lakukan', 'action')) {
    const r = fc?.rencana
    return { teks: 'Prioritas yang disarankan berdasarkan data saat ini:', poin: [...(r?.rekom ?? []), ...(fc?.sebab.rekom.slice(0, 2) ?? [])].slice(0, 6), link: { label: 'Buka Analis Operasi', to: '/analis-operasi' } }
  }
  // ── realisasi / capaian (default bila ada PLTU/wilayah atau kata kunci)
  if (ada(q, 'realisasi', 'capaian', 'progress', 'progres', 'pemenuhan', 'target', 'gimana', 'bagaimana', 'kondisi', 'status', 'pasokan', 'loading', 'unloading', 'proyeksi') || e.pltu || e.wilayah) {
    const ls = aktif.filter(saring); const ren = ls.reduce((a, s) => a + (s.jumlah ?? 0), 0)
    const bl = ls.reduce((a, s) => a + (s.bl ?? 0), 0), ds = ls.reduce((a, s) => a + (s.ms[9] != null ? s.ds ?? s.bl ?? 0 : 0), 0)
    const proy = ds + predS.filter(p => !p.lewatBulan).reduce((a, p) => a + (p.s.bl ?? p.s.jumlah ?? 0), 0)
    const tg = predS.filter(p => p.risiko === 'tinggi').length
    if (!ren) return { teks: `Belum ada rencana pasokan ${label} di bulan ${k.bulan}.` }
    return { teks: `${label === 'semua PLTU' ? `Pasokan ${k.bulan}` : label}: rencana ${n0(ren)} MT, sudah termuat ${n0(bl)} MT (${pc(bl / ren)}) dan terbongkar ${n0(ds)} MT (${pc(ds / ren)}). Perkiraan akhir bulan ${pc(proy / ren)}.`,
      poin: [`${predS.length} kapal masih berjalan, ${tg} di antaranya berisiko tinggi terlambat.`, ...(e.pltu ? predS.slice(0, 4).map(p => `${nmKapal(p.s)} — ${p.posisi.toLowerCase()}, perkiraan tiba ${tgl(p.tiba50)}`) : [])],
      link: e.pltu ? { label: `Detail ${e.pltu}`, to: `/pltu/${encodeURIComponent(e.pltu)}` } : { label: 'Ringkasan', to: '/' } }
  }
  return { teks: 'Maaf, aku belum menangkap maksud pertanyaannya. Coba tanyakan tentang realisasi, kapal telat, penyebab, antrean, mitra, carry over, atau tindakan hari ini — bisa sebut nama PLTU, wilayah, mitra, atau kapal.', saran: CONTOH }
}
export type { Prediksi }
