/**
 * Analisis per bagian Laporan Harian: membaca angka yang sama dengan slide (KPI tahunan, monitoring pasokan,
 * rincian PLN/IPP/CO, tiap wilayah), membandingkan dengan laju waktu bulan berjalan dan data kemarin,
 * lalu menulis kesimpulan, hal yang perlu diperhatikan, dan rekomendasi.
 */
import { BULAN, aggregatePlants, regionOf, type Ship } from './monthly'
import { REGIONS } from './status'

export type StatusBag = 'baik' | 'waspada' | 'kritis' | 'info'
export type Perhatian = { nama: string; ket: string; tone: 'merah' | 'kuning' | 'hijau' | 'abu' }
export type Bagian = { id: string; judul: string; slide: number; status: StatusBag; headline: string; angka: { l: string; v: string; sub?: string; tone?: Perhatian['tone'] }[]; poin: string[]; perhatian: Perhatian[]; rekom: string[] }
export type HasilLaporan = { ringkasan: string[]; bagian: Bagian[]; tanggal: string; laju: number; adaKemarin: boolean; pos: { pBl: number; keb: number; bl: number; hariKe: number; hari: number; berjalan: boolean; bulanIdx: number }; wilayahTerlemah: { nama: string; p: number } | null }
export type Resmi = { konf: number; carry: number; bl: number; ds: number } | null

const H = 864e5
const mt = (n: number) => Math.round(n).toLocaleString('id-ID') + ' MT'
const rb = (n: number) => (Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' jt' : Math.round(n / 1000).toLocaleString('id-ID') + ' rb') + ' MT'
const pc = (n: number) => Math.round(n * 100) + '%'
const pc1 = (n: number) => (n * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%'
const sgn = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + mt(Math.abs(n))
const sum = (a: any[], k: string) => a.reduce((s, x) => s + (x[k] ?? 0), 0)
const keb = (r: any) => (r.target ?? 0) + (r.carryOver ?? 0)
const batal = (s: Ship) => /batal|cancel/i.test(s.note ?? '')
const kapalNm = (s: Ship) => (s.tbbg.split(';')[0].trim() || (s.si ? 'SI ' + s.si : s.id)).slice(0, 40)

export type LapIn = { bulan: string; rows: any[]; ships: Ship[]; months: Record<string, { ships: Ship[]; missing?: string[] } | undefined>; tanggal: number; resmi: Resmi; kemarin: Ship[] | null }

export function analisisLaporan({ bulan, rows, ships, months, tanggal, resmi, kemarin }: LapIn): HasilLaporan {
  const bi = BULAN.indexOf(bulan), awal = Date.UTC(2026, bi, 1), akhir = Date.UTC(2026, bi + 1, 1), hari = Math.round((akhir - awal) / H)
  const berjalan = tanggal >= awal && tanggal < akhir
  const hariKe = berjalan ? Math.floor((tanggal - awal) / H) + 1 : hari
  const laju = hariKe / hari, sisaHari = Math.max(0, hari - hariKe)
  const aktif = ships.filter(s => !batal(s))
  const bagian: Bagian[] = []
  const tglTxt = new Date(tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

  // ── Slide 1 · KPI Tahunan ──
  {
    const ser = BULAN.slice(0, bi + 1).map(b => { const s = (months[b]?.ships ?? []).filter(x => !batal(x)); const ren = s.reduce((a, x) => a + (x.konf === 'bulan' ? x.jumlah ?? 0 : 0), 0); const re = s.reduce((a, x) => a + (x.ds ?? 0), 0); return { b, ren, re, ok: !!months[b] && !(months[b]?.missing?.length) } }).filter(x => x.ok && x.ren > 0)
    const penuh = ser.filter(x => x.b !== bulan || !berjalan)
    if (ser.length) {
      const basisY = penuh.length ? penuh : ser, ytdRen = sum(basisY, 'ren'), ytdRe = sum(basisY, 're'), p = ytdRe / ytdRen, sampai = basisY[basisY.length - 1].b
      const best = [...penuh].sort((a, z) => z.re / z.ren - a.re / a.ren)[0], worst = [...penuh].sort((a, z) => a.re / a.ren - z.re / z.ren)[0]
      const l3 = penuh.slice(-3), tren = l3.length === 3 ? l3[2].re / l3[2].ren - l3[0].re / l3[0].ren : 0
      const rata = penuh.length ? sum(penuh, 're') / penuh.length : 0
      const poin = [`Realisasi (D/S) Januari–${sampai}: ${rb(ytdRe)} dari rencana ${rb(ytdRen)} (${pc(p)})${sampai !== bulan ? `; ${bulan} masih berjalan dan dibahas di bagian berikutnya` : ''}.`]
      if (best && worst && best !== worst) poin.push(`Bulan terbaik ${best.b} (${pc(best.re / best.ren)}), terendah ${worst.b} (${pc(worst.re / worst.ren)}).`)
      if (l3.length === 3) poin.push(`Tren 3 bulan terakhir (${l3.map(x => x.b.slice(0, 3)).join('–')}): ${Math.abs(tren) < 0.03 ? 'stabil' : tren > 0 ? `membaik ${pc(tren)} poin` : `menurun ${pc(-tren)} poin`}.`)
      if (rata) poin.push(`Rata-rata realisasi per bulan ${rb(rata)}${berjalan ? `; ${bulan} sejauh ini ${rb(ser[ser.length - 1].re)}` : ''}.`)
      const perhatian: Perhatian[] = penuh.filter(x => x.re / x.ren < 0.85).slice(-4).map(x => ({ nama: x.b, ket: `${pc(x.re / x.ren)} dari rencana (kurang ${rb(x.ren - x.re)})`, tone: x.re / x.ren < 0.7 ? 'merah' : 'kuning' }))
      const rekom = p < 0.95 ? [`Defisit tahunan ±${rb(ytdRen - ytdRe)}; jadikan bulan-bulan di bawah 85% bahan evaluasi alokasi & kinerja mitra.`] : ['Capaian tahunan terjaga; pertahankan pola bulan-bulan terbaik sebagai acuan.']
      if (tren < -0.05) rekom.push('Tren 3 bulan menurun — perlu tindakan sebelum menjadi pola akhir tahun.')
      bagian.push({ id: 'kpi', judul: 'KPI Tahunan', slide: 1, status: p >= 0.95 ? 'baik' : p >= 0.85 ? 'waspada' : 'kritis', headline: `Realisasi Januari–${sampai} ${pc(p)} dari rencana${tren < -0.05 ? ', dengan tren 3 bulan terakhir menurun' : tren > 0.05 ? ', tren 3 bulan terakhir membaik' : ''}.`,
        angka: [{ l: 'Realisasi YTD', v: rb(ytdRe) }, { l: 'Rencana YTD', v: rb(ytdRen) }, { l: 'Capaian', v: pc(p), tone: p >= 0.95 ? 'hijau' : p >= 0.85 ? 'kuning' : 'merah' }], poin, perhatian, rekom })
    }
  }

  // ── Slide 2 · Monitoring Pasokan bulan ini ──
  const T = resmi ?? { konf: sum(rows, 'target'), carry: sum(rows, 'carryOver'), bl: sum(rows, 'bl'), ds: sum(rows, 'ds') }
  const kebT = T.konf + T.carry, pBl = kebT ? T.bl / kebT : 0, pDs = kebT ? T.ds / kebT : 0
  const tahap = ['terjadwal', 'loading', 'sailing', 'tiba', 'bongkar'].map(k => ({ k, v: sum(rows, k), n: aktif.filter(s => s.stage === k).length }))
  const nm: Record<string, string> = { terjadwal: 'terjadwal muat', loading: 'proses muat', sailing: 'berlayar', tiba: 'tiba/antri', bongkar: 'proses bongkar' }
  const dk = kemarin ? delta(aggregatePlants(aktif), aggregatePlants(kemarin.filter(s => !batal(s)))) : null
  if (dk && kemarin) { const lalu = new Map(kemarin.map(s => [s.id, s] as const)); const idx = (s: Ship) => { let r = -1; s.ms.forEach((v, i) => { if (v != null) r = i }); return r }; dk.pindah = aktif.filter(s => { const k = lalu.get(s.id); return !!k && idx(s) > idx(k) }).length }
  {
    const gap = pBl - laju, perluHari = sisaHari ? (kebT - T.bl) / sisaHari : 0, lajuNow = hariKe ? T.bl / hariKe : 0
    const poin = [`Kebutuhan ${rb(kebT)} (konfirmasi ${rb(T.konf)} + carry over ${rb(T.carry)}). Complete loading ${rb(T.bl)} (${pc(pBl)}), complete unloading ${rb(T.ds)} (${pc(pDs)}).`]
    if (berjalan) poin.push(`Waktu bulan berjalan ${pc(laju)} (hari ke-${hariKe} dari ${hari}); loading ${gap >= 0 ? `unggul ${Math.round(gap * 100)} poin` : `tertinggal ${Math.round(-gap * 100)} poin`} dari laju waktu.`)
    if (berjalan && sisaHari && T.bl < kebT) poin.push(`Untuk tuntas, perlu rata-rata ${mt(perluHari)}/hari di ${sisaHari} hari tersisa — laju sejauh ini ${mt(lajuNow)}/hari (${perluHari > lajuNow * 1.15 ? `perlu ${(perluHari / lajuNow).toLocaleString('id-ID', { maximumFractionDigits: 1 })}× laju sekarang` : 'masih terkejar'}).`)
    const pipa = tahap.filter(x => x.v > 0); if (pipa.length) poin.push(`Dalam proses: ${pipa.map(x => `${nm[x.k]} ${rb(x.v)} (${x.n} kapal)`).join(', ')}.`)
    if (dk) poin.push(`Dibanding kemarin: loading ${sgn(dk.bl)}, unloading ${sgn(dk.ds)}${dk.pindah ? `, ${dk.pindah} kapal naik tahap` : ''}.`) // eslint-disable-line
    const antriV = tahap.find(x => x.k === 'tiba')!, perhatian: Perhatian[] = []
    if (antriV.v > 0.15 * Math.max(1, tahap.reduce((a, x) => a + x.v, 0))) perhatian.push({ nama: 'Antrean di PLTU', ket: `${rb(antriV.v)} (${antriV.n} kapal) sudah tiba tapi belum bongkar`, tone: 'kuning' })
    if (dk && dk.bl <= 0 && berjalan) perhatian.push({ nama: 'Loading kemarin', ket: 'Tidak ada tambahan complete loading sejak kemarin', tone: 'kuning' })
    if (T.carry > 0) { const coDone = aktif.filter(s => s.konf === 'carry').reduce((a, s) => a + (s.bl ?? 0), 0), coP = coDone / T.carry; if (berjalan && coP < Math.min(1, laju * 1.5)) perhatian.push({ nama: 'Carry over', ket: `baru ${pc(coP)} termuat — carry over seharusnya selesai lebih dulu`, tone: coP < 0.5 ? 'merah' : 'kuning' }) }
    const rekom: string[] = []
    if (berjalan && gap < -0.1) rekom.push(`Kejar ±${mt(perluHari - lajuNow)}/hari tambahan: prioritaskan kapal terjadwal dengan muatan terbesar dan pelabuhan muat paling lancar.`)
    if (antriV.n >= 3) rekom.push(`Percepat bongkar ${antriV.n} kapal yang antre agar complete unloading tidak tertahan di akhir bulan.`)
    if (!rekom.length) rekom.push('Laju pasokan sesuai waktu — jaga ritme muat dan pantau kapal yang berlayar.')
    const st: StatusBag = !berjalan ? (pBl >= 0.95 ? 'baik' : pBl >= 0.85 ? 'waspada' : 'kritis') : gap >= -0.05 ? 'baik' : gap >= -0.15 ? 'waspada' : 'kritis'
    bagian.push({ id: 'monitor', judul: 'Monitoring Pasokan', slide: 2, status: st,
      headline: berjalan ? `Loading ${pc(pBl)} di hari ke-${hariKe} (${pc(laju)} waktu berjalan) — ${gap >= -0.05 ? 'sesuai jalur' : `tertinggal ${Math.round(-gap * 100)} poin`}.` : `${bulan} ditutup dengan loading ${pc(pBl)} dan unloading ${pc(pDs)} dari kebutuhan.`,
      angka: [{ l: 'Kebutuhan', v: rb(kebT) }, { l: 'Loading (B/L)', v: pc(pBl), sub: rb(T.bl), tone: tone(st) }, { l: 'Unloading (D/S)', v: pc(pDs), sub: rb(T.ds) }, ...(berjalan ? [{ l: 'Waktu berjalan', v: pc(laju), sub: `hari ${hariKe}/${hari}` }] : []), ...(dk ? [{ l: 'Δ loading kemarin', v: sgn(dk.bl), tone: (dk.bl > 0 ? 'hijau' : 'kuning') as Perhatian['tone'] }] : [])],
      poin, perhatian, rekom })
  }

  // ── Slide 3 · Rincian PLN / IPP / Carry Over ──
  {
    const isIpp = (s: Ship) => regionOf(s.plant) === 'PLTU IPP'
    const blk = (xs: Ship[], kf: string) => { const f = xs.filter(s => s.konf === kf); const k = f.reduce((a, s) => a + (s.jumlah ?? 0), 0), ld = f.reduce((a, s) => a + (s.bl ?? 0), 0), u = f.reduce((a, s) => a + (s.ds ?? 0), 0); return { k, ld, u, n: f.length } }
    const seg = [{ lab: 'PLTU PLN', ...blk(aktif.filter(s => !isIpp(s)), 'bulan') }, { lab: 'PLTU IPP', ...blk(aktif.filter(isIpp), 'bulan') }, { lab: 'Carry Over', ...blk(aktif, 'carry') }].filter(x => x.k > 0)
    if (seg.length) {
      const srt = [...seg].sort((a, z) => a.ld / a.k - z.ld / z.k), lemah = srt[0], kuat = srt[srt.length - 1]
      const poin = seg.map(x => `${x.lab}: konfirmasi ${rb(x.k)}, loading ${rb(x.ld)} (${pc(x.ld / x.k)}), unloading ${rb(x.u)} (${pc(x.u / x.k)}) · ${x.n} shipment.`)
      if (seg.length > 1) poin.push(`Segmen paling tertinggal: ${lemah.lab} (${pc(lemah.ld / lemah.k)}), paling maju: ${kuat.lab} (${pc(kuat.ld / kuat.k)}).`)
      const perhatian: Perhatian[] = seg.filter(x => x.ld / x.k < laju - 0.1).map(x => ({ nama: x.lab, ket: `loading ${pc(x.ld / x.k)} vs waktu ${pc(laju)} — kurang ${rb(x.k * laju - x.ld)} dari laju`, tone: x.ld / x.k < laju - 0.25 ? 'merah' : 'kuning' }))
      const gapUL = seg.filter(x => (!berjalan || laju > 0.8) && x.ld > 0 && (x.ld - x.u) / x.ld > 0.35); for (const x of gapUL) perhatian.push({ nama: `${x.lab} (muat vs bongkar)`, ket: `${rb(x.ld - x.u)} sudah dimuat tapi belum dibongkar`, tone: 'abu' })
      const rekom = perhatian.length ? [`Fokuskan percepatan pada ${lemah.lab}${lemah.lab === 'Carry Over' ? ' — sisa bulan lalu harus tuntas lebih dulu' : ''}.`] : ['Ketiga segmen bergerak seimbang terhadap laju waktu.']
      bagian.push({ id: 'rincian', judul: 'Rincian PLN · IPP · Carry Over', slide: 3, status: perhatian.some(p => p.tone === 'merah') ? 'kritis' : perhatian.some(p => p.tone === 'kuning') ? 'waspada' : 'baik',
        headline: seg.length > 1 ? `${lemah.lab} paling tertinggal (${pc(lemah.ld / lemah.k)} termuat), ${kuat.lab} paling maju (${pc(kuat.ld / kuat.k)}).` : `${seg[0].lab} ${pc(seg[0].ld / seg[0].k)} termuat.`,
        angka: seg.map(x => ({ l: x.lab, v: pc(x.ld / x.k), sub: `${rb(x.ld)} / ${rb(x.k)}`, tone: (x.ld / x.k >= laju - 0.05 ? 'hijau' : x.ld / x.k >= laju - 0.2 ? 'kuning' : 'merah') as Perhatian['tone'] })), poin, perhatian, rekom })
    }
  }

  // ── Slide 4+ · per wilayah ──
  REGIONS.filter(r => r !== 'Lainnya').forEach((reg, ri) => {
    const rr = rows.filter(r => r.wilayah === reg && keb(r) > 0); if (!rr.length) return
    const kb = sum(rr, 'target') + sum(rr, 'carryOver'), bl = sum(rr, 'bl'), dsv = sum(rr, 'ds'), p = bl / kb
    const pl = rr.map(r => ({ r, p: (r.bl ?? 0) / keb(r) })).sort((a, z) => a.p - z.p)
    const diam = pl.filter(x => (x.r.bl ?? 0) === 0 && ['loading', 'sailing', 'tiba', 'bongkar'].every(k => !(x.r[k] > 0)))
    const sReg = aktif.filter(s => regionOf(s.plant) === reg)
    const antri = sReg.filter(s => s.stage === 'tiba').map(s => ({ s, d: s.ms[6] != null ? (tanggal - (s.ms[6] as number)) / H : null })).filter(x => x.d != null && x.d > 2).sort((a, z) => (z.d as number) - (a.d as number))
    const sumberV = new Map<string, number>(); for (const s of sReg) if (['loading', 'sailing', 'tiba', 'bongkar', 'terjadwal'].includes(s.stage ?? '')) { const k = (s.sumber || s.mitraReal || '').trim(); if (k) sumberV.set(k, (sumberV.get(k) ?? 0) + (s.vol ?? s.jumlah ?? 0)) }
    const totS = [...sumberV.values()].reduce((a, v) => a + v, 0), topS = [...sumberV].sort((a, z) => z[1] - a[1])[0]
    const dReg = dk?.perReg.get(reg)
    const poin = [`Kebutuhan ${rb(kb)} untuk ${rr.length} PLTU; loading ${rb(bl)} (${pc(p)}), unloading ${rb(dsv)} (${pc(dsv / kb)}).`]
    const top3 = pl.slice(0, 3).filter(x => x.p < Math.max(0.5, laju - 0.15)); if (top3.length) poin.push(`Pemenuhan terendah: ${top3.map(x => `${x.r.pltu} ${pc(x.p)}`).join(', ')}.`)
    const baik = pl.filter(x => x.p >= 1).length; if (baik) poin.push(`${baik} PLTU sudah ≥100% termuat.`)
    if (topS && totS > 0) poin.push(`Pasokan aktif terbesar dari ${topS[0]} (${pc(topS[1] / totS)} volume dalam proses)${topS[1] / totS > 0.6 ? ' — ketergantungan tinggi pada satu sumber.' : '.'}`)
    if (dReg) poin.push(`Dibanding kemarin: loading ${sgn(dReg.bl)}, unloading ${sgn(dReg.ds)}.`)
    const perhatian: Perhatian[] = []
    diam.slice(0, 4).forEach(x => perhatian.push({ nama: x.r.pltu, ket: `belum ada muatan berjalan (kebutuhan ${rb(keb(x.r))})`, tone: berjalan && laju > 0.3 ? 'merah' : 'kuning' }))
    pl.filter(x => !diam.includes(x) && x.p < laju - 0.25).slice(0, 4).forEach(x => perhatian.push({ nama: x.r.pltu, ket: `${pc(x.p)} termuat, kurang ${rb(keb(x.r) - (x.r.bl ?? 0))}`, tone: 'kuning' }))
    antri.slice(0, 3).forEach(x => perhatian.push({ nama: `${kapalNm(x.s)} → ${x.s.plant}`, ket: `antre ${Math.round(x.d as number)} hari sejak tiba`, tone: (x.d as number) > 5 ? 'merah' : 'kuning' }))
    const rekom: string[] = []
    if (diam.length) rekom.push(`Pastikan jadwal muat untuk ${diam.slice(0, 3).map(x => x.r.pltu).join(', ')}${diam.length > 3 ? ` dan ${diam.length - 3} lainnya` : ''}.`)
    if (antri.length) rekom.push(`Koordinasi percepatan bongkar dengan ${[...new Set(antri.map(x => x.s.plant))].slice(0, 3).join(', ')}.`)
    if (topS && totS > 0 && topS[1] / totS > 0.6) rekom.push(`Siapkan sumber cadangan selain ${topS[0]} untuk mengurangi risiko gangguan pasokan.`)
    const surplus = pl.filter(x => x.p > 1.15).map(x => x.r.pltu); const kurang = pl.filter(x => x.p < laju - 0.25).map(x => x.r.pltu)
    if (surplus.length && kurang.length) rekom.push(`Pertimbangkan pengalihan dari PLTU yang sudah lebih (${surplus.slice(0, 2).join(', ')}) ke yang kurang (${kurang.slice(0, 2).join(', ')}).`)
    if (!rekom.length) rekom.push('Pasokan wilayah ini berjalan sesuai laju; lanjutkan pemantauan rutin.')
    const gap = p - laju, st: StatusBag = berjalan ? (gap >= -0.05 && !perhatian.some(x => x.tone === 'merah') ? 'baik' : gap >= -0.2 ? 'waspada' : 'kritis') : p >= 0.95 ? 'baik' : p >= 0.85 ? 'waspada' : 'kritis'
    bagian.push({ id: 'reg-' + reg, judul: reg, slide: 4 + ri, status: st,
      headline: `${reg} ${pc(p)} termuat${berjalan ? ` (laju waktu ${pc(laju)})` : ''}${diam.length ? ` — ${diam.length} PLTU belum ada muatan berjalan` : top3.length ? ` — terendah ${top3[0].r.pltu} ${pc(top3[0].p)}` : ''}.`,
      angka: [{ l: 'Loading', v: pc(p), sub: rb(bl), tone: tone(st) }, { l: 'Unloading', v: pc(dsv / kb), sub: rb(dsv) }, { l: 'PLTU', v: String(rr.length), sub: `${diam.length} belum bergerak` }, ...(dReg ? [{ l: 'Δ loading kemarin', v: sgn(dReg.bl), tone: (dReg.bl > 0 ? 'hijau' : 'abu') as Perhatian['tone'] }] : [])],
      poin, perhatian, rekom })
  })

  const kritis = bagian.filter(b => b.status === 'kritis'), mon = bagian.find(b => b.id === 'monitor')
  const regs = bagian.filter(b => b.id.startsWith('reg-'))
  const ring: string[] = []
  if (mon) ring.push(mon.headline)
  if (regs.length) { const urut = [...regs].sort((a, z) => (parseFloat(a.angka[0].v) || 0) - (parseFloat(z.angka[0].v) || 0)); ring.push(`Wilayah paling tertinggal: ${urut[0].judul} (${urut[0].angka[0].v}); paling maju: ${urut[urut.length - 1].judul} (${urut[urut.length - 1].angka[0].v}).`) }
  ring.push(kritis.length ? `${kritis.length} bagian berstatus kritis: ${kritis.map(b => b.judul).join(', ')}.` : 'Tidak ada bagian berstatus kritis.')
  const wl = rows.length ? [...new Set(rows.map(r => r.wilayah))].filter(w => w && w !== 'Lainnya').map(w => { const rr = rows.filter(r => r.wilayah === w); const k = sum(rr, 'target') + sum(rr, 'carryOver'); return { nama: w as string, p: k ? sum(rr, 'bl') / k : 1, k } }).filter(x => x.k > 0).sort((a, z) => a.p - z.p)[0] ?? null : null
  return { ringkasan: ring, bagian, tanggal: tglTxt, laju, adaKemarin: !!kemarin, pos: { pBl, keb: kebT, bl: T.bl, hariKe, hari, berjalan, bulanIdx: bi }, wilayahTerlemah: wl ? { nama: wl.nama, p: wl.p } : null }
}

function tone(s: StatusBag): Perhatian['tone'] { return s === 'baik' ? 'hijau' : s === 'waspada' ? 'kuning' : s === 'kritis' ? 'merah' : 'abu' }
function delta(now: any[], prev: any[]) {
  const perReg = new Map<string, { bl: number; ds: number }>()
  const by = (a: any[]) => { const m = new Map<string, { bl: number; ds: number }>(); for (const r of a) { const k = r.wilayah ?? 'Lainnya'; const x = m.get(k) ?? { bl: 0, ds: 0 }; x.bl += r.bl ?? 0; x.ds += r.ds ?? 0; m.set(k, x) } return m }
  const a = by(now), b = by(prev); for (const [k, v] of a) { const p = b.get(k) ?? { bl: 0, ds: 0 }; perReg.set(k, { bl: v.bl - p.bl, ds: v.ds - p.ds }) }
  const tot = (x: any[], k: string) => x.reduce((s, r) => s + (r[k] ?? 0), 0)
  return { bl: tot(now, 'bl') - tot(prev, 'bl'), ds: tot(now, 'ds') - tot(prev, 'ds'), perReg, pindah: 0 }
}
/** Teks siap tempel WhatsApp. */
export function teksWa(h: HasilLaporan, bulan: string) {
  const ik = { baik: '🟢', waspada: '🟡', kritis: '🔴', info: '⚪' }
  const L = [`*ANALISIS LAPORAN HARIAN — ${bulan.toUpperCase()} 2026*`, `Data per ${h.tanggal}`, '', ...h.ringkasan.map(r => '• ' + r), '']
  for (const b of h.bagian) { L.push(`${ik[b.status]} *${b.judul}* — ${b.headline}`); b.perhatian.slice(0, 3).forEach(p => L.push(`   ⚠ ${p.nama}: ${p.ket}`)); if (b.rekom[0]) L.push(`   → ${b.rekom[0]}`) }
  return L.join('\n')
}
export { pc1 }
