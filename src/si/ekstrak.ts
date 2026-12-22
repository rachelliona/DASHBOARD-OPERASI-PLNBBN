/** Ekstrak isian SI dari teks dokumen (Bill of Lading, pesan WA, surat, hasil OCR foto). Aturan + pencocokan ke data referensi SI. */
import type { SI } from './types'
import { kontrakTerbaru, pelabuhanBongkar } from './logic'
import { mirip } from '../domain/ais'
const rapiKoma = (x: string) => x.replace(/\s*,(\s*,)+/g, ',').replace(/\s+,/g, ',').replace(/,(?=\S)/g, ', ').replace(/[,\s]+$/, '').trim()

export type Ref = { pltu: string[][]; mitra: string[][]; transport: string[][]; jetty: string[][]; moda: string[]; tambangJetty?: Record<string, string[]>; mitraJetty?: Record<string, string[]> }
export type Temuan = { f: keyof SI; label: string; nilai: string; asal: string; yakin: 'tinggi' | 'sedang' | 'rendah' }
const BLN: Record<string, number> = { jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, agus: 8, agustus: 8, aug: 8, august: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, nop: 11, november: 11, nopember: 11, des: 12, desember: 12, dec: 12, december: 12 }
const norm = (s: string) => String(s ?? '').toLowerCase().replace(/\b(pt|cv|tbk|persero)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
const rapat = (s: string) => norm(s).replace(/\s+/g, '')
const iso = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''
/** Angka dengan format Indonesia atau Inggris: "7.353,292" / "7,353.292" / "7353" */
export function angka(s: string): number | null {
  let x = s.replace(/[^\d.,]/g, '').replace(/[.,]+$/, ''); if (!x) return null
  const adaT = x.includes('.'), adaK = x.includes(',')
  if (adaT && adaK) { const dec = x.lastIndexOf(',') > x.lastIndexOf('.') ? ',' : '.'; x = x.split(dec === ',' ? '.' : ',').join('').replace(dec, '.') }
  else if (adaT || adaK) { const c = adaT ? '.' : ','; const bag = x.split(c); x = bag.length > 2 || bag[bag.length - 1].length === 3 ? bag.join('') : bag.join('.') }
  const n = parseFloat(x); return isFinite(n) ? n : null
}
/** Rentang tanggal: "25-27 Nov 2026", "25 s/d 27/11", "25/11/2026", "2026-11-25", "25 November". */
export function rentang(s: string, tahunDef: number, blnDef?: number): [string, string] | null {
  const t = s.toLowerCase().replace(/\s+/g, ' ')
  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:\s*(?:-|–|s\/?d|sd|to|hingga|sampai)\s*(\d{4})-(\d{1,2})-(\d{1,2}))?/)
  if (m) { const a = iso(+m[1], +m[2], +m[3]); return a ? [a, m[4] ? iso(+m[4], +m[5], +m[6]) || a : a] : null }
  m = t.match(/(\d{1,2})\s*(?:\/(\d{1,2}))?\s*(?:-|–|s\/?d|sd|to|hingga|sampai|&)\s*(\d{1,2})(?:\s*[/\-.]?\s*(\d{1,2}|[a-z]{3,9}))?(?:\s*[/\-.]?\s*(\d{2,4}))?/)
  if (m && m[4] != null || m && blnDef) { const bb = m![4] ? (/\d/.test(m![4]) ? +m![4] : BLN[m![4]] ?? 0) : blnDef!; const ba = m![2] ? +m![2] : bb; const y = m![5] ? (+m![5] < 100 ? 2000 + +m![5] : +m![5]) : tahunDef; const a = iso(y, ba, +m![1]), b = iso(y, bb, +m![3]); if (a && b) return [a, b] }
  m = t.match(/(\d{1,2})\s*[/\-. ]\s*(\d{1,2}|[a-z]{3,9})\s*[/\-. ]?\s*(\d{4})?/)
  if (m) { const b = /\d/.test(m[2]) ? +m[2] : BLN[m[2]] ?? 0; const a = iso(m[3] ? +m[3] : tahunDef, b, +m[1]); if (a) return [a, a] }
  return null
}
/** Nilai setelah label (di baris yang sama atau baris berikutnya). */
function setelahLabel(baris: string[], re: RegExp): string {
  for (let i = 0; i < baris.length; i++) { const m = baris[i].match(re); if (!m) continue
    const sisa = baris[i].slice((m.index ?? 0) + m[0].length).replace(/^[\s:.\-–=|]+/, '').trim(); if (sisa.length >= 2 && !/^[\d/\-.A-Z]{4,}$/.test(sisa.replace(/\s/g, '')) || /[a-z]{3}/i.test(sisa) && !/\d+\/[A-Z\-]+\//.test(sisa)) return sisa
    for (let j = i + 1; j < Math.min(baris.length, i + 3); j++) if (baris[j].trim().length >= 2) return baris[j].trim() }
  return ''
}
function terbaik(nilai: string, daftar: string[], ambang = 0.6): { v: string; s: number } | null {
  const n = rapat(nilai); if (n.length < 3) return null; let best = '', sk = 0
  for (const d of daftar) { const k = rapat(d); if (!k) continue; let s = mirip(n, k); if (k.length >= 4 && (n.includes(k) || k.includes(n))) s = Math.max(s, 0.85); s += Math.min(k.length, 40) / 4000; if (s > sk) { sk = s; best = d } }
  return sk >= ambang ? { v: best, s: sk } : null
}
/** Nilai berisi dua kolom (mis. "MV. LUMOSO SAYANG TABONEO, INDONESIA"): cari potongan akhir yang paling cocok dengan daftar. */
function akhiran(nilai: string, daftar: string[], ambang = 0.6): { v: string; s: number; potong: string } | null {
  const w = nilai.replace(/,?\s*\b(indonesia|ri)\b\.?/gi, '').trim().split(/\s+/); let best: { v: string; s: number; potong: string } | null = null
  for (let i = 0; i < w.length; i++) { const pot = w.slice(i).join(' '); const r = terbaik(pot, daftar, ambang); if (r && (!best || r.s > best.s + 0.01)) best = { ...r, potong: w.slice(i).join(' ') } }
  return best
}
const yk = (s: number): Temuan['yakin'] => s >= 0.9 ? 'tinggi' : s >= 0.72 ? 'sedang' : 'rendah'

export function ekstrakSI(teks: string, ref: Ref | null, now = new Date()): { isi: Partial<SI>; temuan: Temuan[] } {
  const raw = String(teks ?? '').replace(/\r/g, ''); const baris = raw.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean); const satu = baris.join('\n')
  const isi: Partial<SI> = {}; const temuan: Temuan[] = []; const th = now.getFullYear()
  const tambah = (f: keyof SI, label: string, nilai: string, asal: string, s: number) => { (isi as any)[f] = nilai; temuan.push({ f, label, nilai, asal, yakin: yk(s) }) }
  // Kapal: TB ... / BG ...  atau MV ...
  const kap = satu.match(/\b(?:T\.?\s?B\.?|TB|TK|TUG(?:BOAT)?)[\s.:]+([A-Z0-9][A-Z0-9 .\-']{1,40}?)\s*(?:\/|&|\+|,|\bDAN\b|\bAND\b|\n)\s*(?:B\.?\s?G\.?|BG|BARGE|TONGKANG)[\s.:]+([A-Z0-9][A-Z0-9 .\-']{1,40}?)(?=\s*(?:\(|\n|,|;|$|\s{2}|\bVOY|\bFLAG|\bGT\b|\bDWT|\bPORT|\bQTY|\bTANGGAL|\bDATE))/i)
  if (kap) tambah('kapal', 'Nama kapal / tongkang', `TB ${kap[1].trim()} / BG ${kap[2].trim()}`, kap[0].slice(0, 80), 0.95)
  else { const mv = satu.match(/\b(?:M\.?\s?V\.?|MV|KM|K\.M\.)[\s.:]+([A-Z0-9][A-Z0-9 .\-']{2,40}?)(?=\s*(?:\(|\n|,|;|$|\bVOY|\bFLAG))/i) ?? null
    const lab = mv ? null : setelahLabel(baris, /\b(name of vessel|vessel name|ocean vessel|vessel|nama kapal|kapal|tug\s*\/\s*barge)\b/i)
    if (mv) tambah('kapal', 'Nama kapal', `MV ${mv[1].trim()}`, mv[0].slice(0, 80), 0.85); else if (lab) tambah('kapal', 'Nama kapal', lab.slice(0, 80), 'label kapal', 0.6) }
  // Volume (MT)
  const labVol = setelahLabel(baris, /\b(quantity|qty|net weight|nett weight|gross weight|jumlah barang|jumlah|volume|tonase|tonnage|b\/l quantity|bl qty)\b/i)
  let vol = labVol ? angka((labVol.match(/[\d.,]{3,}/) ?? [''])[0]) : null; let asalVol = 'label jumlah'
  if (vol == null || vol < 500 || vol > 250000) { const cands = [...satu.matchAll(/([\d][\d.,]{2,})\s*(?:MT|M\/T|MTS|METRIC\s*TONS?|TONS?|TON|TONNES?)\b/gi)].map(m => ({ n: angka(m[1]), m: m[0] })).filter(x => x.n != null && x.n >= 500 && x.n <= 250000); if (cands.length) { const c = cands.sort((a, b) => b.n! - a.n!)[0]; vol = c.n; asalVol = c.m } }
  if (vol != null && vol >= 500 && vol <= 250000) { tambah('volume', 'Volume (ton)', String(Math.round(vol * 1000) / 1000), asalVol, asalVol === 'label jumlah' ? 0.9 : 0.8); isi.volume = Math.round(vol * 1000) / 1000 }
  // Shipper / mitra
  const labShip = setelahLabel(baris, /\b(shipper|pengirim|seller|penjual|exporter)\b/i)
  const daftarMitra = [...new Set([...(ref?.mitra.map(x => x[0]) ?? []), ...Object.keys(ref?.tambangJetty ?? {})])]
  const mm = terbaik(labShip, daftarMitra) ?? (() => { for (const d of daftarMitra) if (rapat(d).length >= 6 && rapat(satu).includes(rapat(d))) return { v: d, s: 0.8 }; return null })()
  if (mm) { const kon = kontrakTerbaru(ref?.mitra, mm.v); tambah('mitra', 'Shipper / mitra batubara', mm.v, labShip || 'disebut di dokumen', mm.s); isi.tambang = mm.v; if (kon) isi.kontrak = kon }
  else if (labShip) tambah('mitra', 'Shipper / mitra batubara', labShip.slice(0, 60), 'label shipper (tidak cocok daftar)', 0.5)
  // Pelabuhan muat (jetty)
  const labPol = setelahLabel(baris, /\b(port of loading|loading port|pelabuhan muat|port of shipment|pol|tempat muat|muat di|loading at)\b/i)
  const jm = terbaik(labPol, ref?.jetty.map(x => x[0]) ?? [], 0.55) ?? akhiran(labPol, ref?.jetty.map(x => x[0]) ?? [], 0.6)
  if (jm) { const j = ref!.jetty.find(x => x[0] === jm.v)!; tambah('muat', 'Pelabuhan muat (jetty)', rapiKoma(j[1] ? `${j[0]}, ${j[1]}` : j[0]), labPol, jm.s) }
  else if (labPol) tambah('muat', 'Pelabuhan muat (jetty)', labPol.slice(0, 80), 'label pelabuhan muat', 0.5)
  else if (mm && ref?.tambangJetty?.[mm.v]?.[0]) { const n = ref.tambangJetty[mm.v][0]; const j = ref.jetty.find(x => x[0] === n); tambah('muat', 'Pelabuhan muat (jetty)', j?.[1] ? `${n}, ${j[1]}` : n, 'jetty biasa mitra ini', 0.6) }
  if (jm && 'potong' in jm && isi.kapal) { const pot = (jm as any).potong as string; const k = isi.kapal.replace(/,?\s*\b(indonesia)\b/i, '').trim(); if (k.toLowerCase().endsWith(pot.toLowerCase())) { isi.kapal = k.slice(0, k.length - pot.length).trim(); const t = temuan.find(x => x.f === 'kapal'); if (t) t.nilai = isi.kapal } }
  // PLTU tujuan
  const labPod = setelahLabel(baris, /\b(port of discharge|discharging port|discharge port|pelabuhan bongkar|place of delivery|destination|tujuan|pod)\b/i) || setelahLabel(baris, /\b(consignee|notify party)\b/i)
  const pltuDaftar = ref?.pltu ?? []
  const cariPl = (s: string) => { let best: { i: number; s: number } | null = null; for (let i = 0; i < pltuDaftar.length; i++) { const p = pltuDaftar[i]; for (const nm of [p[0].split(/[.,]/)[0], p[1]]) { const r = terbaik(s, [nm], 0.6); if (r && (!best || r.s > best.s)) best = { i, s: r.s } } } return best }
  let pb = labPod ? cariPl(labPod) : null; if (!pb) { const ms = [...satu.matchAll(/\bPLTU\s+([A-Z][A-Za-z0-9 .\-]{2,30})/g)]; for (const m of ms) { const r = cariPl(m[1]); if (r && (!pb || r.s > pb.s)) pb = r } }
  if (pb) { const p = pltuDaftar[pb.i]; tambah('pltu', 'PLTU tujuan', p[0], labPod || 'disebut di dokumen', pb.s); isi.bongkar = pelabuhanBongkar(p[0], p[2] ?? '', p[1] ?? ''); isi.consignee = (p[1] ?? '').replace(/ \/ /g, '\n'); isi.notify = p[2] ?? '' }
  // Transportir
  const labTr = setelahLabel(baris, /\b(carrier|shipowner|owner|transportir|pengangkut|agent|charterer)\b/i)
  const tdaftar = ref?.transport.map(x => x[0]) ?? []; let tm = terbaik(labTr, tdaftar)
  if (!tm) for (const d of tdaftar) if (rapat(d).length >= 6 && rapat(satu).includes(rapat(d))) { tm = { v: d, s: 0.8 }; break }
  if (!tm && /bahtera\s*adhiguna|\bBAG\b/i.test(satu)) tm = { v: tdaftar.find(x => /bahtera adhiguna/i.test(x)) ?? 'PT Pelayaran Bahtera Adhiguna', s: 0.75 }
  if (tm) { const k = ref?.transport.find(x => x[0] === tm!.v)?.[1]; tambah('transporter', 'Transporter', tm.v, labTr || 'disebut di dokumen', tm.s); if (k) isi.kontrakTransport = k }
  // Laycan & ETA
  const bulanIni = now.getMonth() + 1
  const lay = setelahLabel(baris, /\b(laycan|lay\s*can|laydays)\b/i); const rl = lay ? rentang(lay, th, bulanIni) : null
  if (rl) { isi.laycanMulai = rl[0]; isi.laycanSelesai = rl[1]; temuan.push({ f: 'laycanMulai', label: 'Laycan', nilai: rl[0] === rl[1] ? rl[0] : `${rl[0]} s/d ${rl[1]}`, asal: lay, yakin: 'tinggi' }) }
  const eta = setelahLabel(baris, /\b(eta|estimated time of arrival|perkiraan tiba)\b/i); const re = eta ? rentang(eta, th, bulanIni) : null
  if (re) { isi.etaMulai = re[0]; isi.etaSelesai = re[1]; temuan.push({ f: 'etaMulai', label: 'ETA pelabuhan bongkar', nilai: re[0] === re[1] ? re[0] : `${re[0]} s/d ${re[1]}`, asal: eta, yakin: 'sedang' }) }
  // Skema & moda
  const sk = satu.match(/\b(FOB|CIF|FREIGHT|CFR)\b/i); if (sk) tambah('skema', 'Skema', /cif|cfr/i.test(sk[1]) ? 'CIF' : /freight/i.test(sk[1]) ? 'Freight' : 'FOB', sk[0], 0.8)
  const md = satu.match(/\b(\d{3})\s*(?:ft|feet|kaki)\b/i); if (md) { const v = (ref?.moda ?? []).find(x => x.startsWith(md[1])) ?? `${md[1]} ft`; tambah('moda', 'Moda', v, md[0], 0.85) }
  return { isi, temuan }
}
