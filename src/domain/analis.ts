/**
 * Analis Virtual Pasokan — membaca seluruh shipment 2026, mengenali pola (per tahap, pelabuhan, rute, PLTU, mitra),
 * membandingkan dengan kasus serupa di bulan-bulan sebelumnya, lalu menulis temuan + dampak + rekomendasi.
 * Murni perhitungan dari data sheet (tanpa layanan AI luar).
 */
import { BULAN, STEPS, stepDays, regionOf, type Ship } from './monthly'
import { noteTags } from './sebab'

export type Sev = 'tinggi' | 'sedang' | 'rendah'
export type Kat = 'tahap' | 'pasokan' | 'telat' | 'mitra' | 'data'
export type Bukti = { s: Ship; nilai: number | null; ket: string }
export type Kasus = { bulan: string; nilai: number; rasio: number; n: number; pulih: string | null }
export type Temuan = {
  id: string; kat: Kat; sev: Sev; skor: number; judul: string; angka: string; ringkas: string
  dampak: { mt: number; kapal: number; pltu: string[]; hari?: number }
  pola: string[]; kasus: Kasus[]; kasusTeks: string | null; rekom: string[]; bukti: Bukti[]
  tren?: { judul: string; labels: string[]; data: (number | null)[]; unit: string; normal?: number }
  wilayah: string[]
}
export type Prognosa = { pltu: string; wilayah: string; rencana: number; real: number; jalan: number; proyeksi: number; pct: number; kapalSisa: number; kapalTelatTiba: number }
export type HasilAnalis = { bulan: string; berjalan: boolean; ringkasan: string[]; temuan: Temuan[]; prognosa: Prognosa[]; total: { rencana: number; real: number; proyeksi: number }; dasar: string }

const H = 864e5
export const med = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const mt = (n: number) => Math.round(n).toLocaleString('id-ID') + ' MT'
const pct = (n: number) => Math.round(n * 100) + '%'
const volOf = (s: Ship) => s.ds ?? s.bl ?? s.jumlah ?? s.vol ?? 0
const kapalOf = (s: Ship) => (s.tbbg.split(';')[0].trim() || (s.si ? 'SI ' + s.si : s.id)).slice(0, 48)
export const bersih = (v: string) => v.replace(/['"`]+/g, '').replace(/\s+/g, ' ').trim()
/** Tahap 0–4 di pelabuhan muat, 5 pelayaran (rute), 6–8 di PLTU. */
export const KUNCI = (i: number, s: Ship) => i <= 4 ? bersih(s.jetty) || null : i === 5 ? (bersih(s.jetty) ? `${bersih(s.jetty)} → ${s.plant}` : null) : s.plant || null
const TEMPAT = (i: number) => i <= 4 ? 'pelabuhan muat' : i === 5 ? 'rute' : 'PLTU'
/** Batas bawah selisih (hari) agar dianggap masalah nyata, per tahap. */
const MIN_EXTRA = [1, 0.75, 0.3, 0.5, 0.3, 1, 0.75, 0.3, 0.5]

/** Durasi tiap tahap; tahap yang sedang berjalan dihitung sampai tanggal acuan (ditandai jalan=true). */
function durasi(s: Ship, ref: number): { d: (number | null)[]; jalan: number } {
  const d = stepDays(s.ms); let last = -1; s.ms.forEach((v, i) => { if (v != null) last = i })
  let jalan = -1
  if (last >= 0 && last < 9 && s.ms[last] != null && ref > (s.ms[last] as number) && !/batal|cancel/i.test(s.note ?? '')) { jalan = last; d[last] = (ref - (s.ms[last] as number)) / H }
  return { d, jalan }
}
const pesanTahap: Record<number, (k: string, m: string | null) => string[]> = {
  0: (k, m) => [`Pastikan armada${m ? ` mitra ${m}` : ''} sudah siap sebelum SI diterbitkan, agar tidak menunggu lama sampai tiba di ${k}.`],
  1: k => [`Atur jadwal kedatangan kapal (slot sandar) bersama pengelola ${k}, hindari banyak kapal tiba bersamaan.`, `Pertimbangkan pelabuhan muat alternatif untuk kapal berikutnya bila antrean belum turun.`],
  2: k => [`Pastikan stok batubara dan dokumen muat di ${k} siap sebelum kapal sandar.`],
  3: (k, m) => [`Evaluasi produktivitas alat muat di ${k}${m ? ` bersama mitra ${m}` : ''}; minta rencana percepatan (target ton/jam).`],
  4: () => [`Percepat penerbitan dokumen keberangkatan (B/L, COA, SPB) setelah selesai muat.`],
  5: () => [`Pantau posisi kapal di Marine Tracking dan cuaca rute; perbarui ETA ke PLTU lebih awal.`],
  6: k => [`Koordinasikan jadwal sandar bongkar dengan ${k}; beri jarak kedatangan antar kapal.`, `Bila antrean berlanjut, pertimbangkan pengalihan sebagian kapal ke PLTU lain di wilayah yang sama.`],
  7: k => [`Pastikan kesiapan ${k} (alat bongkar, conveyor, ruang stockpile) sebelum kapal sandar.`],
  8: k => [`Evaluasi produktivitas bongkar di ${k}; cek kendala alat atau stockpile penuh.`],
}

type Grup = { list: { s: Ship; v: number; jalan: boolean }[] }
function kelompok(ships: Ship[], ref: number) {
  const g = new Map<string, Grup>() // key: tahap|kunci
  for (const s of ships) { const { d, jalan } = durasi(s, ref); d.forEach((v, i) => { if (v == null || v > 120) return; const k = KUNCI(i, s); if (!k) return; const id = i + '|' + k; const x = g.get(id) ?? { list: [] }; x.list.push({ s, v, jalan: i === jalan }); g.set(id, x) }) }
  return g
}
function normalTahap(ships: Ship[]) {
  const per = new Map<string, number[]>(), glob: number[][] = STEPS.map(() => [])
  for (const s of ships) stepDays(s.ms).forEach((v, i) => { if (v == null || v > 120) return; glob[i].push(v); const k = KUNCI(i, s); if (!k) return; const id = i + '|' + k; per.set(id, [...(per.get(id) ?? []), v]) })
  return { per, glob: glob.map(a => med(a)) }
}

export type AnalisIn = { bulan: string; months: Record<string, { ships: Ship[] } | undefined>; ref: number; wilayah?: string }
export function analisisPasokan({ bulan, months, ref, wilayah }: AnalisIn): HasilAnalis {
  const bi = BULAN.indexOf(bulan)
  const cur = (months[bulan]?.ships ?? []).filter(s => !/batal|cancel/i.test(s.note ?? '') && (!wilayah || regionOf(s.plant) === wilayah))
  const lalu = BULAN.slice(0, bi).flatMap(b => months[b]?.ships ?? [])
  const akhir = Date.UTC(2026, bi + 1, 1), awal = Date.UTC(2026, bi, 1)
  const berjalan = ref >= awal && ref < akhir
  const acuan = berjalan ? ref : akhir - 1
  const norm = normalTahap(lalu.length >= 30 ? lalu : [...lalu, ...cur])
  const normal = (i: number, k: string) => { const a = norm.per.get(i + '|' + k); return a && a.length >= 5 ? med(a) : norm.glob[i] }
  const temuan: Temuan[] = []

  // ── 1. Hambatan per tahap & tempat ──
  const g = kelompok(cur, acuan)
  const basi = new Map<string, { s: Ship; v: number; tahap: number }>() // tahap 'berjalan' tak wajar lama = milestone kemungkinan belum diperbarui
  for (const [id, x] of g) {
    const [si, k] = [+id.split('|')[0], id.slice(id.indexOf('|') + 1)]
    if (si === 0 || x.list.length < 3) continue // SI → TA POL: SI memang terbit jauh sebelum laycan, bukan hambatan
    const n0 = normal(si, k); if (!(n0 >= 0)) continue
    for (const y of x.list) if (y.jalan && y.v > n0 * 6 + 5) basi.set(y.s.id, { s: y.s, v: y.v, tahap: si })
    x.list = x.list.filter(y => !(y.jalan && y.v > n0 * 6 + 5)); if (x.list.length < 3) continue
    const m = med(x.list.map(y => y.v)); if (!isFinite(m)) continue
    const extra = m - n0, rasio = n0 > 0.05 ? m / n0 : m / 0.05
    if (extra < MIN_EXTRA[si] || rasio < (si === 5 ? 1.3 : 1.5)) continue
    const kena = x.list.filter(y => y.v > Math.max(n0 * 1.25, n0 + MIN_EXTRA[si] / 2))
    if (kena.length < 3) continue
    const mtKena = kena.reduce((a, y) => a + volOf(y.s), 0), hariLebih = kena.reduce((a, y) => a + (y.v - n0), 0)
    const pltu = [...new Set(kena.map(y => y.s.plant))]
    const pola: string[] = []
    const cm = top(kena.map(y => y.s.mitraReal).filter(Boolean)); if (cm && cm.n >= 2 && cm.n / kena.length >= 0.5) pola.push(`${cm.n} dari ${kena.length} kapal dikerjakan mitra ${cm.v} (${pct(cm.n / kena.length)}).`)
    if (si <= 4) { const cp = top(kena.map(y => y.s.plant)); if (cp && cp.n >= 2 && cp.n / kena.length >= 0.5) pola.push(`Sebagian besar menuju ${cp.v} (${cp.n} kapal).`) }
    else { const cj = top(kena.map(y => bersih(y.s.jetty)).filter(Boolean)); if (si !== 5 && cj && cj.n >= 2 && cj.n / kena.length >= 0.5) pola.push(`Sebagian besar dimuat di ${cj.v} (${cj.n} kapal).`) }
    const nj = kena.filter(y => y.jalan).length; if (nj) pola.push(`${nj} kapal masih tertahan di tahap ini per tanggal acuan.`)
    const tg = top(kena.flatMap(y => noteTags(y.s.note ?? ''))); if (tg && tg.n >= 2) pola.push(`Catatan sheet paling sering: "${tg.v}" (${tg.n} kapal).`)
    const ks = kasusSerupa(months, bi, si, k, n0)
    const kronis = ks.filter(c => c.rasio >= 1.5).length
    const rekom = [...pesanTahap[si](k, cm && cm.n / kena.length >= 0.5 ? cm.v : null)]
    if (tg?.v === 'Cuaca') rekom.unshift('Penyebab dominan cuaca: geser jadwal muat/berlayar mengikuti prakiraan BMKG dan tambah buffer ETA.')
    if (kronis >= 2) rekom.push(`Masalah ini berulang (${kronis + 1} bulan di 2026): bawa ke rapat koordinasi untuk solusi permanen, bukan per kapal.`)
    const skor = hariLebih * Math.max(1, mtKena / 10000) * (si >= 6 ? 1.2 : 1)
    temuan.push({
      id: 'tahap-' + id, kat: 'tahap', sev: 'rendah', skor,
      judul: `${STEPS[si]} di ${k} lebih lama dari biasanya`,
      angka: `${f1(m)} hari vs normal ${f1(n0)}`,
      ringkas: `Median tahap "${STEPS[si]}" di ${TEMPAT(si)} ${k} bulan ini ${f1(m)} hari, ${f1(rasio)}× dari normalnya (${f1(n0)} hari). ${kena.length} kapal terdampak dengan total ±${f1(hariLebih)} hari tambahan, membawa ${mt(mtKena)} untuk ${pltu.length} PLTU.`,
      dampak: { mt: mtKena, kapal: kena.length, pltu, hari: hariLebih }, pola, kasus: ks,
      kasusTeks: teksKasus(ks, bulan),
      rekom, bukti: kena.sort((a, b) => b.v - a.v).map(y => ({ s: y.s, nilai: y.v, ket: `${f1(y.v)} hari${y.jalan ? ' (masih berjalan)' : ''}` })),
      tren: trenTahap(months, bi, si, k, n0), wilayah: [...new Set(pltu.map(p => regionOf(p) ?? 'Lainnya'))],
    })
  }

  // ── 2. Prognosa pasokan per PLTU ──
  const prog: Prognosa[] = []
  const perPltu = new Map<string, Ship[]>(); for (const s of cur) if (s.plant) perPltu.set(s.plant, [...(perPltu.get(s.plant) ?? []), s])
  for (const [p, ls] of perPltu) {
    const rencana = ls.reduce((a, s) => a + (s.jumlah ?? 0), 0); if (!rencana) continue
    let real = 0, jalan = 0, sisa = 0, telatTiba = 0
    for (const s of ls) {
      if (s.ms[9] != null && s.ms[9] < akhir) { real += s.ds ?? s.bl ?? s.jumlah ?? 0; continue }
      sisa++
      let last = -1; s.ms.forEach((v, i) => { if (v != null) last = i })
      let t = last >= 0 ? s.ms[last] as number : (s.eta ?? null)
      if (t == null) { telatTiba++; continue }
      if (last >= 0) for (let i = last; i < 9; i++) t += (normal(i, KUNCI(i, s) ?? '') || 0) * H
      if (berjalan && t < ref) t = ref + (9 - Math.max(last, 0)) * 0.25 * H
      if (t < akhir) jalan += s.bl ?? s.jumlah ?? 0; else telatTiba++
    }
    const proyeksi = berjalan ? real + jalan : real
    prog.push({ pltu: p, wilayah: regionOf(p) ?? 'Lainnya', rencana, real, jalan: berjalan ? jalan : 0, proyeksi, pct: proyeksi / rencana, kapalSisa: sisa, kapalTelatTiba: telatTiba })
  }
  prog.sort((a, b) => a.pct - b.pct)
  const total = { rencana: sum(prog, 'rencana'), real: sum(prog, 'real'), proyeksi: sum(prog, 'proyeksi') }
  const kurangList = prog.filter(p => p.pct < 0.9 && p.rencana - p.proyeksi >= 15000).sort((a, b) => (b.rencana - b.proyeksi) - (a.rencana - a.proyeksi))
  if (kurangList.length > 3) {
    const sisaK = kurangList.slice(3), tot = sisaK.reduce((a, p) => a + p.rencana - p.proyeksi, 0)
    temuan.push({ id: 'pasokan-lain', kat: 'pasokan', sev: 'rendah', skor: tot / 4000, judul: `${sisaK.length} PLTU lain ${berjalan ? 'diproyeksi' : 'terealisasi'} di bawah 90% rencana`, angka: `kurang ±${mt(tot)}`,
      ringkas: `Selain tiga PLTU di atas, ${sisaK.map(p => `${p.pltu} (${pct(p.pct)})`).join(', ')} juga ${berjalan ? 'diproyeksi' : 'tercatat'} di bawah 90% dari rencana.`,
      dampak: { mt: tot, kapal: sisaK.reduce((a, p) => a + p.kapalSisa, 0), pltu: sisaK.map(p => p.pltu) }, pola: [], kasus: [], kasusTeks: null,
      rekom: ['Lihat tabel Prognosa per PLTU di bawah untuk urutan prioritas.'], bukti: sisaK.flatMap(p => (perPltu.get(p.pltu) ?? []).filter(s => s.ms[9] == null).map(s => ({ s, nilai: null, ket: tahapTerakhir(s) }))), wilayah: [...new Set(sisaK.map(p => p.wilayah))] })
  }
  for (const p of kurangList.slice(0, 3)) {
    const kurang = p.rencana - p.proyeksi
    const surplus = ['PLTU IPP', 'Lainnya'].includes(p.wilayah) ? undefined : prog.filter(q => q.wilayah === p.wilayah && q.pltu !== p.pltu && q.pct > 1.1).sort((a, b) => b.pct - a.pct)[0]
    const ls = perPltu.get(p.pltu)!
    const belumMuat = ls.filter(s => s.ms[9] == null && s.ms.slice(1, 4).every(v => v == null)).length
    const pola = [`Sudah terealisasi ${mt(p.real)}${berjalan ? `, ditambah ±${mt(p.jalan)} dari kapal yang diperkirakan tuntas bongkar sebelum akhir bulan` : ''}.`]
    if (p.kapalTelatTiba) pola.push(`${p.kapalTelatTiba} kapal diperkirakan baru tuntas bongkar setelah akhir bulan.`)
    if (belumMuat) pola.push(`${belumMuat} kapal bahkan belum mulai proses di pelabuhan muat.`)
    const rekom = [berjalan ? `Prioritaskan percepatan ${p.kapalTelatTiba || 'kapal'} kapal tujuan ${p.pltu} (muat & berlayar lebih dulu).` : `Evaluasi penyebab realisasi ${p.pltu} di bawah rencana untuk perencanaan bulan berikutnya.`]
    if (surplus) rekom.push(`${surplus.pltu} (wilayah sama) diproyeksi ${pct(surplus.pct)} dari rencana: pertimbangkan pengalihan sebagian kapal ke ${p.pltu}.`)
    rekom.push('Konfirmasi kebutuhan & stok PLTU agar prioritas pengalihan tepat.')
    temuan.push({
      id: 'pasokan-' + p.pltu, kat: 'pasokan', sev: 'rendah', skor: (kurang / 1000) * (1 - p.pct) * 6,
      judul: berjalan ? `Pasokan ${p.pltu} diproyeksi kurang dari rencana` : `Realisasi ${p.pltu} di bawah rencana`,
      angka: `${pct(p.pct)} dari rencana`,
      ringkas: `${berjalan ? 'Proyeksi akhir bulan' : 'Realisasi'} ${p.pltu} ${mt(p.proyeksi)} dari rencana ${mt(p.rencana)} (${pct(p.pct)}). Kurang ±${mt(kurang)}.`,
      dampak: { mt: kurang, kapal: p.kapalSisa, pltu: [p.pltu] }, pola, kasus: [], kasusTeks: riwayatPltu(months, bi, p.pltu),
      rekom, bukti: ls.filter(s => s.ms[9] == null).map(s => ({ s, nilai: null, ket: tahapTerakhir(s) })), wilayah: [p.wilayah],
    })
  }

  // ── 3. Keterlambatan terhadap ETA Rakor ──
  const telat = cur.map(s => { const tiba = s.ms[6] ?? (acuan > (s.eta ?? Infinity) ? acuan : null); return { s, d: s.eta != null && tiba != null ? (tiba - s.eta) / H : null } }).filter(x => x.d != null && x.d > 1) as { s: Ship; d: number }[]
  const adaEta = cur.filter(s => s.eta != null).length
  if (telat.length >= 3 && adaEta) {
    const rate = telat.length / adaEta
    const penyumbang = new Map<number, number>()
    for (const { s } of telat) { const { d } = durasi(s, acuan); let best = -1, bx = 0; d.forEach((v, i) => { if (v == null) return; const k = KUNCI(i, s); const x = v - (k ? normal(i, k) : norm.glob[i]); if (x > bx) { bx = x; best = i } }); if (best >= 0) penyumbang.set(best, (penyumbang.get(best) ?? 0) + 1) }
    const utama = [...penyumbang].sort((a, b) => b[1] - a[1])[0]
    const rateLalu = rateTelat(months[BULAN[bi - 1]]?.ships ?? [], acuan)
    const pola: string[] = []
    if (utama) pola.push(`Tahap penyumbang terbesar: ${STEPS[utama[0]]} (${utama[1]} dari ${telat.length} kapal, ${pct(utama[1] / telat.length)}).`)
    const cm = top(telat.map(x => x.s.mitraReal).filter(Boolean)); if (cm && cm.n >= 3) pola.push(`Mitra dengan keterlambatan terbanyak: ${cm.v} (${cm.n} kapal).`)
    const cp = top(telat.map(x => x.s.plant)); if (cp && cp.n >= 3) pola.push(`PLTU paling terdampak: ${cp.v} (${cp.n} kapal).`)
    if (rateLalu != null) pola.push(`Bulan lalu ${pct(rateLalu)} kapal terlambat — ${rate > rateLalu + 0.05 ? 'memburuk' : rate < rateLalu - 0.05 ? 'membaik' : 'relatif sama'}.`)
    const tren = { judul: 'Persentase kapal terlambat > 1 hari dari ETA Rakor', labels: BULAN.slice(0, bi + 1).map(b => b.slice(0, 3)), data: BULAN.slice(0, bi + 1).map(b => { const r = rateTelat(months[b]?.ships ?? [], b === bulan ? acuan : Date.UTC(2026, BULAN.indexOf(b) + 1, 1)); return r == null ? null : Math.round(r * 100) }), unit: '%' }
    temuan.push({
      id: 'telat', kat: 'telat', sev: 'rendah', skor: telat.length * med(telat.map(x => x.d)) * (rate > 0.4 ? 2 : 1),
      judul: `${pct(rate)} kapal tiba lebih lambat dari ETA Rakor`,
      angka: `${telat.length} kapal · median +${f1(med(telat.map(x => x.d)))} hari`,
      ringkas: `${telat.length} dari ${adaEta} kapal ber-ETA tiba di PLTU lebih dari 1 hari setelah ETA Rakor, dengan median keterlambatan ${f1(med(telat.map(x => x.d)))} hari${utama ? `. Penyebab paling banyak berasal dari tahap ${STEPS[utama[0]]}` : ''}.`,
      dampak: { mt: telat.reduce((a, x) => a + volOf(x.s), 0), kapal: telat.length, pltu: [...new Set(telat.map(x => x.s.plant))] }, pola, kasus: [], kasusTeks: null,
      rekom: [utama ? `Fokuskan perbaikan pada tahap ${STEPS[utama[0]]} — lihat temuan tahap terkait di atas.` : 'Telusuri tahap penyebab per kapal.', 'Gunakan ETA hasil Simulasi ETA (berbasis durasi riil) saat Rakor agar target lebih realistis.'],
      bukti: telat.sort((a, b) => b.d - a.d).map(x => ({ s: x.s, nilai: x.d, ket: `+${f1(x.d)} hari` })), tren, wilayah: [...new Set(telat.map(x => regionOf(x.s.plant) ?? 'Lainnya'))],
    })
  }

  // ── 4. Kinerja mitra dibanding riwayatnya sendiri ──
  const perMitra = new Map<string, Ship[]>(); for (const s of cur) if (s.mitraReal) perMitra.set(s.mitraReal, [...(perMitra.get(s.mitraReal) ?? []), s])
  for (const [m, ls] of perMitra) {
    if (ls.length < 4) continue
    const rNow = rateTelat(ls, acuan), rHist = rateTelat(lalu.filter(s => s.mitraReal === m), Date.UTC(2026, bi, 1))
    if (rNow == null || rHist == null || rNow < 0.4 || rNow - rHist < 0.25) continue
    const muat = med(ls.flatMap(s => { const v = stepDays(s.ms)[3]; return v == null ? [] : [v] })), muatH = med(lalu.filter(s => s.mitraReal === m).flatMap(s => { const v = stepDays(s.ms)[3]; return v == null ? [] : [v] }))
    const pola = [`Rata-rata ${pct(rHist)} kapal terlambat sebelum bulan ini; sekarang ${pct(rNow)}.`]
    if (isFinite(muat) && isFinite(muatH) && muat > muatH * 1.3) pola.push(`Durasi muat naik dari ${f1(muatH)} ke ${f1(muat)} hari.`)
    temuan.push({
      id: 'mitra-' + m, kat: 'mitra', sev: 'rendah', skor: ls.length * (rNow - rHist) * 8,
      judul: `Kinerja ketepatan waktu mitra ${m} menurun`, angka: `${pct(rNow)} terlambat (biasanya ${pct(rHist)})`,
      ringkas: `${pct(rNow)} kapal mitra ${m} bulan ini terlambat dari ETA, naik dari rata-rata ${pct(rHist)} di bulan-bulan sebelumnya.`,
      dampak: { mt: ls.reduce((a, s) => a + volOf(s), 0), kapal: ls.length, pltu: [...new Set(ls.map(s => s.plant))] }, pola, kasus: [], kasusTeks: null,
      rekom: [`Minta klarifikasi & rencana pemulihan tertulis dari mitra ${m}.`, 'Masukkan ke evaluasi kinerja mitra (Rapor Mitra) bulan ini.'],
      bukti: ls.map(s => ({ s, nilai: null, ket: tahapTerakhir(s) })), wilayah: [...new Set(ls.map(s => regionOf(s.plant) ?? 'Lainnya'))],
    })
  }

  // ── 5. Kualitas data ──
  const tanpaJetty = cur.filter(s => !bersih(s.jetty)).length, lompat = cur.filter(s => { const i = s.ms.findIndex(v => v != null); return i >= 0 && s.ms.slice(i).some((v, k) => v == null && s.ms.slice(i + k + 1).some(w => w != null)) }).length
  if (cur.length >= 10 && (tanpaJetty / cur.length > 0.2 || lompat / cur.length > 0.15 || basi.size >= 3)) {
    const pola: string[] = []; if (basi.size) pola.push(`${basi.size} kapal tanggal milestone berikutnya belum diisi padahal sudah jauh melewati durasi normal (dikeluarkan dari perhitungan agar tidak menyesatkan).`); if (tanpaJetty) pola.push(`${tanpaJetty} shipment tanpa nama pelabuhan muat (${pct(tanpaJetty / cur.length)}).`); if (lompat) pola.push(`${lompat} shipment punya tanggal tahap yang terlewat (tahap sesudahnya terisi).`)
    temuan.push({ id: 'data', kat: 'data', sev: 'rendah', skor: 1, judul: 'Kelengkapan data memengaruhi ketajaman analisis', angka: `${tanpaJetty + lompat + basi.size} catatan`, ringkas: 'Sebagian shipment belum lengkap atau belum diperbarui datanya, sehingga pola per pelabuhan dan tahap bisa tidak terbaca.', dampak: { mt: 0, kapal: tanpaJetty + lompat, pltu: [] }, pola, kasus: [], kasusTeks: null, rekom: ['Perbarui tanggal milestone kapal yang tertera di daftar bukti.', 'Lengkapi kolom pelabuhan muat di sheet bulanan.'], bukti: [...[...basi.values()].map(b => ({ s: b.s, nilai: b.v, ket: `${STEPS[b.tahap]} sudah ${f1(b.v)} hari — cek tanggal` })), ...cur.filter(s => !bersih(s.jetty)).map(s => ({ s, nilai: null, ket: 'pelabuhan muat kosong' }))], wilayah: [] })
  }

  // ── urutkan & beri tingkat prioritas ──
  temuan.sort((a, b) => b.skor - a.skor)
  // prioritas berdasar peringkat dampak: 3 teratas tinggi, 5 berikutnya sedang (yang skornya tak terlalu kecil)
  const skMax = Math.max(1, ...temuan.map(t => t.skor)); let rk = 0
  temuan.forEach(t => { if (t.kat === 'data') { t.sev = 'rendah'; return } rk++; t.sev = rk <= 3 && t.skor >= skMax * 0.2 ? 'tinggi' : rk <= 8 && t.skor >= skMax * 0.05 ? 'sedang' : 'rendah' })

  // ── ringkasan eksekutif ──
  const ring: string[] = []
  if (total.rencana) ring.push(berjalan ? `Realisasi ${bulan} saat ini ${mt(total.real)}; diproyeksi ${mt(total.proyeksi)} di akhir bulan (${pct(total.proyeksi / total.rencana)} dari rencana ${mt(total.rencana)}).` : `Realisasi ${bulan} ${mt(total.real)} (${pct(total.real / total.rencana)} dari rencana ${mt(total.rencana)}).`)
  const t1 = temuan.find(t => t.kat !== 'data'); if (t1) ring.push(`Masalah terbesar: ${/^[A-Z]{2}/.test(t1.judul) ? t1.judul : t1.judul.charAt(0).toLowerCase() + t1.judul.slice(1)} — ${t1.dampak.kapal} kapal${t1.dampak.mt ? `, ${mt(t1.dampak.mt)}` : ''} terdampak.`)
  const tinggi = temuan.filter(t => t.sev === 'tinggi').length, ulang = temuan.filter(t => t.kasus.filter(c => c.rasio >= 1.5).length >= 2).length
  ring.push(temuan.length ? `${temuan.length} temuan: ${tinggi} prioritas tinggi${ulang ? `, ${ulang} di antaranya masalah berulang dari bulan sebelumnya` : ''}.` : 'Tidak ada pola masalah berarti bulan ini — operasi berjalan sesuai pola normal.')
  return { bulan, berjalan, ringkasan: ring, temuan, prognosa: prog, total, dasar: `${cur.length} shipment ${bulan} dibandingkan dengan pola normal dari ${lalu.length} shipment Januari–${BULAN[Math.max(0, bi - 1)]} 2026.` }
}

function top(a: string[]) { const m = new Map<string, number>(); for (const v of a) m.set(v, (m.get(v) ?? 0) + 1); const t = [...m].sort((x, y) => y[1] - x[1])[0]; return t ? { v: t[0], n: t[1] } : null }
const sum = <T,>(a: T[], k: keyof T) => a.reduce((s, x) => s + (x[k] as unknown as number), 0)
function tahapTerakhir(s: Ship) { const nm = ['SI terbit', 'Tiba di POL', 'Sandar muat', 'Mulai muat', 'Selesai muat', 'Berlayar', 'Tiba di PLTU', 'Sandar bongkar', 'Mulai bongkar', 'Selesai bongkar']; let l = -1; s.ms.forEach((v, i) => { if (v != null) l = i }); return l < 0 ? 'Belum ada milestone' : nm[l] }
function rateTelat(ships: Ship[], acuan: number) { const a = ships.filter(s => s.eta != null && !/batal|cancel/i.test(s.note ?? '')); if (a.length < 3) return null; return a.filter(s => { const t = s.ms[6] ?? (acuan > (s.eta as number) ? acuan : null); return t != null && (t - (s.eta as number)) / H > 1 }).length / a.length }
function kasusSerupa(months: AnalisIn['months'], bi: number, si: number, k: string, n0: number): Kasus[] {
  const out: Kasus[] = []
  for (let b = 0; b < bi; b++) {
    const v = (months[BULAN[b]]?.ships ?? []).flatMap(s => KUNCI(si, s) === k ? [stepDays(s.ms)[si]].filter((x): x is number => x != null && x <= 120) : [])
    if (v.length < 2) continue; const m = med(v); const r = n0 > 0.05 ? m / n0 : m / 0.05
    if (r >= 1.5 && m - n0 >= MIN_EXTRA[si]) {
      const nx = (months[BULAN[b + 1]]?.ships ?? []).flatMap(s => KUNCI(si, s) === k ? [stepDays(s.ms)[si]].filter((x): x is number => x != null && x <= 120) : [])
      const mn = nx.length >= 2 ? med(nx) : NaN
      out.push({ bulan: BULAN[b], nilai: m, rasio: r, n: v.length, pulih: b + 1 >= bi ? null : isFinite(mn) ? (mn <= n0 * 1.25 ? `pulih di ${BULAN[b + 1]} (turun ke ${f1(mn)} hari)` : `masih tinggi di ${BULAN[b + 1]} (${f1(mn)} hari)`) : null })
    }
  }
  return out
}
function teksKasus(ks: Kasus[], bulan: string) {
  if (!ks.length) return `Belum pernah terjadi sebelumnya di 2026 — pola baru bulan ${bulan}.`
  const a = ks[ks.length - 1], pulih = ks.filter(k => k.pulih?.startsWith('pulih'))
  let t = `Pernah terjadi ${ks.length}× sebelumnya. Terakhir ${a.bulan}: ${f1(a.nilai)} hari (${f1(a.rasio)}× normal, ${a.n} kapal)${a.pulih ? `, ${a.pulih}` : ''}.`
  if (pulih.length && ks.length > 1) t += ` Dari ${ks.length} kejadian, ${pulih.length} pulih dalam 1 bulan.`
  return t
}
function trenTahap(months: AnalisIn['months'], bi: number, si: number, k: string, n0: number) {
  const labels = BULAN.slice(0, bi + 1).map(b => b.slice(0, 3))
  const data = BULAN.slice(0, bi + 1).map(b => { const v = (months[b]?.ships ?? []).flatMap(s => KUNCI(si, s) === k ? [stepDays(s.ms)[si]].filter((x): x is number => x != null && x <= 120) : []); return v.length ? Math.round(med(v) * 10) / 10 : null })
  return { judul: `Median ${STEPS[si]} di ${k} per bulan (hari)`, labels, data, unit: 'hari', normal: Math.round(n0 * 10) / 10 }
}
function riwayatPltu(months: AnalisIn['months'], bi: number, p: string) {
  const kurang: string[] = []
  for (let b = 0; b < bi; b++) { const ls = (months[BULAN[b]]?.ships ?? []).filter(s => s.plant === p); const ren = ls.reduce((a, s) => a + (s.jumlah ?? 0), 0); if (ren < 10000) continue; const re = ls.reduce((a, s) => a + (s.ms[9] != null ? s.ds ?? s.bl ?? s.jumlah ?? 0 : 0), 0); if (re / ren < 0.9) kurang.push(`${BULAN[b]} (${pct(re / ren)})`) }
  return kurang.length ? `Realisasi ${p} juga di bawah 90% pada: ${kurang.slice(-4).join(', ')}${kurang.length >= 3 ? ' — pola berulang, perlu ditinjau rencana alokasinya.' : '.'}` : `Bulan-bulan sebelumnya realisasi ${p} umumnya sesuai rencana — kondisi ini tidak biasa.`
}
