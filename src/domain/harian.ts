/**
 * Sorotan harian untuk manajemen & tim operasi: apa yang berubah sejak kemarin (per kapal)
 * dan daftar tindakan hari ini yang diurutkan dari dampak terbesar.
 */
import { regionOf, type Ship } from './monthly'
import type { HasilAnalis } from './analis'

const H = 864e5
const batal = (s: Ship) => /batal|cancel/i.test(s.note ?? '')
export const namaKapal = (s: Ship) => (s.tbbg.split(';')[0].trim() || (s.si ? 'SI ' + s.si : s.id)).slice(0, 46)
const vol = (s: Ship) => s.bl ?? s.jumlah ?? s.vol ?? 0
const rb = (n: number) => Math.round(n).toLocaleString('id-ID') + ' MT'

export type Peristiwa = { k: 'si' | 'muat' | 'berangkat' | 'tiba' | 'bongkar'; label: string; kapal: { s: Ship; ket: string }[]; mt: number }
export type Tindakan = { pr: 1 | 2 | 3; judul: string; ket: string; aksi: string; mt: number; wilayah: string; kapal?: Ship[] }

/** Peristiwa sejak kemarin: SI baru, selesai muat, berangkat, tiba di PLTU, selesai bongkar. */
export function perubahan(hari: Ship[], kemarin: Ship[] | null): Peristiwa[] | null {
  if (!kemarin) return null
  const lalu = new Map(kemarin.map(s => [s.id, s]))
  const ev: Record<Peristiwa['k'], { s: Ship; ket: string }[]> = { si: [], muat: [], berangkat: [], tiba: [], bongkar: [] }
  for (const s of hari) {
    if (batal(s)) continue
    const k = lalu.get(s.id)
    const baru = (i: number) => s.ms[i] != null && (!k || k.ms[i] == null)
    if (!k) ev.si.push({ s, ket: `${s.plant} · ${rb(s.jumlah ?? 0)}` })
    if (baru(4)) ev.muat.push({ s, ket: `${s.plant} · B/L ${rb(s.bl ?? s.jumlah ?? 0)}` })
    if (baru(5)) ev.berangkat.push({ s, ket: `→ ${s.plant}${s.eta ? ` · ETA ${new Date(s.eta).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })}` : ''}` })
    if (baru(6)) ev.tiba.push({ s, ket: `di ${s.plant}` })
    if (baru(9)) ev.bongkar.push({ s, ket: `${s.plant} · D/S ${rb(s.ds ?? s.bl ?? 0)}` })
  }
  const lab: Record<Peristiwa['k'], string> = { si: 'Shipment baru', muat: 'Selesai muat', berangkat: 'Berangkat', tiba: 'Tiba di PLTU', bongkar: 'Selesai bongkar' }
  return (Object.keys(ev) as Peristiwa['k'][]).map(k => ({ k, label: lab[k], kapal: ev[k], mt: ev[k].reduce((a, x) => a + (k === 'bongkar' ? x.s.ds ?? x.s.bl ?? 0 : vol(x.s)), 0) }))
}

/** Tindakan hari ini, diurutkan dari prioritas lalu volume terdampak. */
export function tindakanHariIni(hari: Ship[], ref: number, va: HasilAnalis | null): Tindakan[] {
  const out: Tindakan[] = []
  const aktif = hari.filter(s => !batal(s) && s.ms[9] == null)
  const umur = (t: number | null) => t == null ? 0 : (ref - t) / H
  // antre di PLTU
  const antre = aktif.filter(s => s.ms[6] != null && s.ms[8] == null && umur(s.ms[6]) > 3)
  for (const [p, ls] of grup(antre, s => s.plant)) { const maks = Math.max(...ls.map(s => umur(s.ms[6]))); out.push({ pr: maks > 6 || ls.length >= 3 ? 1 : 2, judul: `${ls.length} kapal antre bongkar di ${p}`, ket: `terlama ${Math.round(maks)} hari sejak tiba · ${rb(ls.reduce((a, s) => a + vol(s), 0))}`, aksi: `Koordinasi percepatan sandar/bongkar dengan ${p}.`, mt: ls.reduce((a, s) => a + vol(s), 0), wilayah: regionOf(p) ?? 'Lainnya', kapal: ls }) }
  // lewat ETA, belum tiba
  const lewat = aktif.filter(s => s.eta != null && s.ms[6] == null && umur(s.eta) > 2)
  if (lewat.length) { const g = grup(lewat, s => s.mitraReal || 'mitra tidak tercatat'); const top = [...g].sort((a, z) => z[1].length - a[1].length)[0]
    out.push({ pr: lewat.length >= 5 ? 1 : 2, judul: `${lewat.length} kapal melewati ETA Rakor tapi belum tiba`, ket: `${rb(lewat.reduce((a, s) => a + vol(s), 0))}${top && top[1].length >= 2 ? ` · terbanyak mitra ${top[0]} (${top[1].length})` : ''}`, aksi: 'Minta posisi & ETA terbaru dari mitra/transporter; perbarui di sheet.', mt: lewat.reduce((a, s) => a + vol(s), 0), wilayah: 'Semua', kapal: lewat }) }
  // selesai muat, belum berlayar
  const tahan = aktif.filter(s => s.ms[4] != null && s.ms[5] == null && umur(s.ms[4]) > 2)
  if (tahan.length) out.push({ pr: 2, judul: `${tahan.length} kapal selesai muat tapi belum berangkat > 2 hari`, ket: rb(tahan.reduce((a, s) => a + vol(s), 0)), aksi: 'Cek dokumen keberangkatan (B/L, COA, SPB) dan izin berlayar.', mt: tahan.reduce((a, s) => a + vol(s), 0), wilayah: 'Semua', kapal: tahan })
  // muat lama
  const muatLama = aktif.filter(s => s.ms[3] != null && s.ms[4] == null && umur(s.ms[3]) > 4)
  if (muatLama.length) out.push({ pr: 3, judul: `${muatLama.length} kapal masih muat lebih dari 4 hari`, ket: [...new Set(muatLama.map(s => s.jetty).filter(Boolean))].slice(0, 3).join(', ') || '—', aksi: 'Cek produktivitas muat dengan mitra dan pengelola pelabuhan muat.', mt: muatLama.reduce((a, s) => a + vol(s), 0), wilayah: 'Semua', kapal: muatLama })
  // PLTU proyeksi rendah
  if (va?.berjalan) for (const p of va.prognosa.filter(p => p.pct < 0.8 && p.rencana - p.proyeksi >= 15000).slice(0, 4))
    out.push({ pr: p.pct < 0.6 ? 1 : 2, judul: `${p.pltu} diproyeksi hanya ${Math.round(p.pct * 100)}% di akhir bulan`, ket: `kurang ±${rb(p.rencana - p.proyeksi)} · ${p.kapalTelatTiba} kapal diperkirakan lewat akhir bulan`, aksi: 'Prioritaskan kapal tujuan PLTU ini atau siapkan pengalihan dari PLTU lain.', mt: p.rencana - p.proyeksi, wilayah: p.wilayah })
  // hambatan utama dari Analis Virtual
  for (const t of (va?.temuan ?? []).filter(t => t.kat === 'tahap' && t.sev === 'tinggi').slice(0, 2))
    out.push({ pr: 2, judul: t.judul, ket: t.angka, aksi: t.rekom[0] ?? '', mt: t.dampak.mt, wilayah: t.wilayah.length === 1 ? t.wilayah[0] : 'Semua', kapal: t.bukti.map(b => b.s) })
  return out.sort((a, z) => a.pr - z.pr || z.mt - a.mt)
}
function grup<T>(a: T[], f: (x: T) => string) { const m = new Map<string, T[]>(); for (const x of a) m.set(f(x), [...(m.get(f(x)) ?? []), x]); return m }

/** Pengetahuan lapangan bisnis batubara: pola masalah → penyebab umum → cara tim biasa mengatasi. */
export const PLAYBOOK: Record<string, { sebab: string; atasi: string; risiko: string }> = {
  antre: { sebab: 'unloader/conveyor PLTU terbatas, stockpile hampir penuh, atau kapal datang berdekatan', atasi: 'atur jarak kedatangan, minta PLTU memprioritaskan kapal dengan laycan terdekat, dan pastikan stockpile ada ruang', risiko: 'berpotensi kena demurrage dan menahan realisasi D/S bulan ini' },
  eta: { sebab: 'antrean di pelabuhan muat, cuaca, atau kesiapan kapal/tongkang', atasi: 'minta posisi AIS dan ETA terbaru dari transporter, siapkan kapal pengganti bila molor jauh', risiko: 'jadwal bongkar PLTU bergeser dan stok PLTU bisa menipis' },
  dokumen: { sebab: 'dokumen keberangkatan (B/L, COA, SPB) atau izin berlayar belum terbit', atasi: 'kejar penerbitan dokumen ke shipper dan surveyor', risiko: 'kapal sudah termuat tapi tidak bergerak — volume tertahan' },
  muat: { sebab: 'hujan, produktivitas alat muat, atau stok di stockpile tambang kurang', atasi: 'cek rencana loading rate dengan mitra dan pastikan stok cukup sebelum kapal sandar', risiko: 'laycan kapal berikutnya ikut mundur' },
  proyeksi: { sebab: 'kapal masih banyak di tahap awal atau laycan jatuh di akhir bulan', atasi: 'majukan laycan yang bisa dimajukan, prioritaskan kapal tujuan PLTU ini, atau alihkan dari PLTU yang sudah lebih', risiko: 'target bulanan PLTU tidak tercapai' },
}
/** Konteks musiman yang lazim di pasokan batubara Indonesia. */
export function konteksMusim(bulanIdx: number, hari: number): string[] {
  const k: string[] = []
  if ([11, 0, 1].includes(bulanIdx)) k.push('Sedang musim barat — gelombang di Laut Jawa dan Selat Makassar biasanya tinggi; wajar memberi buffer ETA 1–3 hari dan memantau peringatan BMKG.')
  if ([10, 11, 0, 1, 2].includes(bulanIdx)) k.push('Musim hujan di Kalimantan sering memperlambat hauling dan muat — pantau loading rate harian.')
  if (bulanIdx === 11 && hari >= 15) k.push('Menjelang Natal dan Tahun Baru: layanan pelabuhan, surveyor, dan penerbitan dokumen bisa melambat — ajukan dokumen lebih awal.')
  if (bulanIdx === 11) k.push('Akhir tahun = tutup buku realisasi 2026: setiap kapal yang tuntas bongkar sebelum 31 Desember menambah capaian tahunan.')
  return k
}

export type Briefing = { salam: string; paragraf: string[]; penutup: string }
/** Briefing pagi dengan bahasa manusia, seperti analis senior menjelaskan ke atasan dan tim. */
export function briefing(o: { bulan: string; bulanIdx: number; hariKe: number; hari: number; berjalan: boolean; pBl: number; laju: number; kebutuhan: number; bl: number; ev: Peristiwa[] | null; tindakan: Tindakan[]; va: HasilAnalis | null; wilayahTerlemah?: { nama: string; p: number } | null; jam: number }): Briefing {
  const salam = o.jam < 11 ? 'Selamat pagi' : o.jam < 15 ? 'Selamat siang' : o.jam < 18 ? 'Selamat sore' : 'Selamat malam'
  const P: string[] = []
  const gap = o.pBl - o.laju
  if (o.berjalan) {
    const nada = gap >= -0.03 ? 'Posisi kita aman' : gap >= -0.12 ? 'Posisi kita sedikit tertinggal' : 'Posisi kita cukup tertinggal'
    let t = `${nada}: hari ini hari ke-${o.hariKe} dari ${o.hari}, complete loading sudah ${Math.round(o.pBl * 100)}% dari kebutuhan ${rb(o.kebutuhan)}`
    t += gap >= -0.03 ? ', sejalan dengan waktu yang sudah berjalan.' : `, sementara waktu sudah berjalan ${Math.round(o.laju * 100)}%. Selisihnya sekitar ${rb((o.laju - o.pBl) * o.kebutuhan)}.`
    const sisa = o.hari - o.hariKe; if (sisa > 0 && o.bl < o.kebutuhan) t += ` Supaya tuntas, ${sisa} hari ke depan perlu rata-rata ${rb((o.kebutuhan - o.bl) / sisa)} per hari.`
    P.push(t)
  } else P.push(`${o.bulan} sudah selesai dengan complete loading ${Math.round(o.pBl * 100)}% dari kebutuhan ${rb(o.kebutuhan)}.`)
  if (o.va?.berjalan && o.va.total.rencana) { const pr = o.va.total.proyeksi / o.va.total.rencana; P.push(`Kalau kapal-kapal berjalan dengan kecepatan normal seperti bulan-bulan sebelumnya, realisasi D/S akhir bulan diperkirakan ${Math.round(pr * 100)}% dari rencana${pr < 0.9 ? ' — artinya perlu ada langkah percepatan, bukan cukup menunggu.' : '.'}`) }
  if (o.ev) {
    const g = (k: Peristiwa['k']) => o.ev!.find(e => e.k === k)!
    const bits = [g('muat').kapal.length && `${g('muat').kapal.length} kapal selesai muat (${rb(g('muat').mt)})`, g('berangkat').kapal.length && `${g('berangkat').kapal.length} berangkat`, g('tiba').kapal.length && `${g('tiba').kapal.length} tiba di PLTU`, g('bongkar').kapal.length && `${g('bongkar').kapal.length} selesai bongkar (${rb(g('bongkar').mt)})`].filter(Boolean)
    P.push(bits.length ? `Sejak kemarin: ${bits.join(', ')}.` : 'Sejak kemarin belum ada pergerakan milestone yang tercatat di sheet — mungkin data belum diperbarui, atau memang kapal masih di tahap yang sama.')
  }
  const t1 = o.tindakan.filter(t => t.pr === 1)
  if (t1.length) { const a = t1[0], key = a.judul.includes('antre') ? 'antre' : a.judul.includes('ETA') ? 'eta' : a.judul.includes('diproyeksi') ? 'proyeksi' : null
    let t = `Yang paling perlu diurus hari ini: ${a.judul.charAt(0).toLowerCase() + a.judul.slice(1)} (${a.ket}).`
    if (key) t += ` Biasanya ini karena ${PLAYBOOK[key].sebab}; ${PLAYBOOK[key].risiko}. Langkah yang biasa berhasil: ${PLAYBOOK[key].atasi}.`
    if (t1.length > 1) t += ` Ada ${t1.length - 1} hal prioritas lain di daftar tindakan.`
    P.push(t) }
  if (o.wilayahTerlemah && o.wilayahTerlemah.p < o.laju - 0.1) P.push(`Dari sisi wilayah, ${o.wilayahTerlemah.nama} paling perlu perhatian (${Math.round(o.wilayahTerlemah.p * 100)}% termuat).`)
  const musim = konteksMusim(o.bulanIdx, o.hariKe); if (musim.length) P.push(musim[0])
  return { salam: `${salam}, Tim.`, paragraf: P, penutup: o.tindakan.length ? 'Rincian tindakan dan kapalnya ada di bawah — semua angka bisa ditelusuri ke data sheet.' : 'Tidak ada hal mendesak; lanjutkan pemantauan rutin.' }
}
