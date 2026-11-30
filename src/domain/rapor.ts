/** Rapor mitra gabungan: ketepatan laycan, kualitas (indikasi reject + penurunan GCV), realisasi vs kontrak, dan hutang BBN ke mitra (info). */
import type { Ship } from './monthly'
import type { SI } from '../si/types'
import type { QShip } from './kualitas'
import type { OdsMitra } from './ods'
import type { Kontrak } from '../config/kontrak'
import { mirip } from './ais'
const BLN: Record<string, number> = { januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5, juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11 }
/** "15 Desember 2025" / ISO -> epoch ms */
export const tglKontrak = (x: unknown) => { const t = String(x ?? '').trim(); const m = t.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/); if (m && BLN[m[2]] != null) return Date.UTC(+m[3], BLN[m[2]], +m[1]); const d = Date.parse(t); return isFinite(d) ? d : null }

export type Bobot = { laycan: number; kualitas: number; realisasi: number; hutang: number }
export const BOBOT_AWAL: Bobot = { laycan: 35, kualitas: 35, realisasi: 30, hutang: 0 }
export type Komponen = 'laycan' | 'kualitas' | 'realisasi' | 'hutang'
export type RaporMitra = {
  kode: string; nama: string; ship: number; volume: number
  laycan: { tepat: number; telat: number; skor: number | null; contoh: { si: string; kapal: string; tiba: number; batas: number; telatHari: number }[] }
  kualitas: { dinilai: number; reject: number; turunRata: number | null; skor: number | null }
  realisasi: { kontrak: number; target: number; real: number; persen: number | null; skor: number | null }
  hutang: { total: number; overdue: number; skor: number | null }
  skor: number | null; grade: 'A' | 'B' | 'C' | 'D' | '—'
}
const norm = (s: string) => String(s ?? '').toLowerCase().replace(/\b(pt|cv|tbk|persero)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, '')
const tglIso = (s: string) => { const t = Date.parse(s); return isFinite(t) ? t : null }
export const gradeDari = (s: number | null): RaporMitra['grade'] => s == null ? '—' : s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : 'D'

export function hitungRapor(o: { ships: Ship[]; si: SI[]; kualitas: { s: QShip; reject: boolean }[]; ods: OdsMitra[]; kontrak: Kontrak[]; bobot: Bobot; now: number; minShip?: number }): RaporMitra[] {
  const { ships, si, kualitas, ods, kontrak, bobot, now } = o; const minShip = o.minShip ?? 3
  const thn = new Date(now + 7 * 36e5).getUTCFullYear(), awalThn = Date.UTC(thn, 0, 1), fraksi = Math.min(1, Math.max(0.02, (now - awalThn) / (365 * 864e5)))
  // peta nama lengkap -> kode dari data shipment (kolom Sumber Tambang -> Mitra Real.)
  const namaKode = new Map<string, string>(), namaTampil = new Map<string, Map<string, number>>()
  for (const s of ships) { const k = s.mitraReal?.trim().toUpperCase(); if (!k) continue; if (s.sumber) { namaKode.set(norm(s.sumber), k); const m = namaTampil.get(k) ?? new Map(); m.set(s.sumber, (m.get(s.sumber) ?? 0) + 1); namaTampil.set(k, m) } }
  const siBy = new Map<string, SI>(); for (const r of si) if (r.nomor != null && r.tahun === thn) siBy.set(String(r.nomor), r)
  const out = new Map<string, RaporMitra>()
  const get = (k: string) => { let x = out.get(k); if (!x) { const nm = [...(namaTampil.get(k) ?? new Map()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? k; out.set(k, x = { kode: k, nama: nm, ship: 0, volume: 0, laycan: { tepat: 0, telat: 0, skor: null, contoh: [] }, kualitas: { dinilai: 0, reject: 0, turunRata: null, skor: null }, realisasi: { kontrak: 0, target: 0, real: 0, persen: null, skor: null }, hutang: { total: 0, overdue: 0, skor: null }, skor: null, grade: '—' }) } return x }
  for (const s of ships) { const k = s.mitraReal?.trim().toUpperCase(); if (!k) continue; const x = get(k); x.ship++
    const v = s.bl ?? s.ds ?? 0; const tMuat = s.ms[4] ?? s.ms[3] ?? null; if (v && tMuat != null && tMuat >= awalThn) x.realisasi.real += v; x.volume += v
    const no = String(s.si ?? '').split(/[;,/\s]+/).find(n => siBy.has(n)); const r = no ? siBy.get(no) : undefined; const tiba = s.ms[1] ?? s.ms[2] ?? null
    const batas = r ? tglIso(r.laycanSelesai || r.laycanMulai) : null
    if (r && tiba != null && batas != null) { const lewat = (tiba - (batas + 864e5)) / 864e5; if (lewat > 0) { x.laycan.telat++; x.laycan.contoh.push({ si: no!, kapal: s.tbbg, tiba, batas, telatHari: lewat }) } else x.laycan.tepat++ }
  }
  for (const { s, reject } of kualitas) { const k = s.mitra?.trim().toUpperCase(); if (!k || !out.has(k) && !namaKode.has(norm(s.mitra))) continue; const x = get(out.has(k) ? k : namaKode.get(norm(s.mitra))!); x.kualitas.dinilai++; if (reject) x.kualitas.reject++ }
  const turun = new Map<string, number[]>(); for (const { s } of kualitas) { if (s.turun == null) continue; const k = s.mitra?.trim().toUpperCase(); if (out.has(k)) turun.set(k, [...(turun.get(k) ?? []), s.turun]) }
  // kontrak yang periodenya mencakup tahun ini; nama tambang dicocokkan (toleran salah ketik) ke kode Mitra Real.
  const kodeDariNama = (nm: string) => { const n = norm(nm); if (namaKode.has(n)) return namaKode.get(n)!; let best = '', sk = 0; for (const [k, v] of namaKode) { const x = mirip(n, k); if (x > sk) { sk = x; best = v } } return sk >= 0.8 ? best : null }
  const mulaiK = new Map<string, number>()
  for (const kt of kontrak as (Kontrak & { mulai?: string; akhir?: string })[]) { if (!(kt.vol > 0)) continue; const a = tglKontrak(kt.mulai), b = tglKontrak(kt.akhir); if (b != null ? b < awalThn : !kt.status) continue
    const k = kodeDariNama(kt.tambang); if (!k) continue; const x = get(k); x.realisasi.kontrak += kt.vol
    const porsi = a != null && b != null && b > a ? Math.min(1, Math.max(0, (now - a) / (b - a))) : fraksi; x.realisasi.target += kt.vol * porsi
    mulaiK.set(k, Math.min(mulaiK.get(k) ?? Infinity, a ?? awalThn)) }
  if (mulaiK.size) for (const x of out.values()) { const m0 = mulaiK.get(x.kode); if (m0 == null) continue; x.realisasi.real = 0; for (const s of ships) { if (s.mitraReal?.trim().toUpperCase() !== x.kode) continue; const t = s.ms[4] ?? s.ms[3] ?? null; const v = s.bl ?? s.ds ?? 0; if (v && t != null && t >= m0) x.realisasi.real += v } }
  for (const m of ods) { const x = out.get(m.m.toUpperCase()); if (x) { x.hutang.total += m.t; x.hutang.overdue += m.o1 + m.o2 } }
  const W = bobot
  for (const x of out.values()) {
    const L = x.laycan.tepat + x.laycan.telat; x.laycan.skor = L >= 2 ? Math.round(x.laycan.tepat / L * 100) : null; x.laycan.contoh.sort((a, b) => b.telatHari - a.telatHari); x.laycan.contoh = x.laycan.contoh.slice(0, 20)
    const tr = turun.get(x.kode); x.kualitas.turunRata = tr?.length ? tr.reduce((a, b) => a + b, 0) / tr.length : null
    if (x.kualitas.dinilai >= 2) { const sRej = (1 - x.kualitas.reject / x.kualitas.dinilai) * 100; const t = x.kualitas.turunRata; const sGcv = t == null ? sRej : t <= 50 ? 100 : t <= 100 ? 90 : t <= 150 ? 80 : t <= 250 ? 65 : 45; x.kualitas.skor = Math.round(sRej * 0.6 + sGcv * 0.4) }
    if (x.realisasi.target > 0) { x.realisasi.persen = x.realisasi.real / x.realisasi.target * 100; x.realisasi.skor = Math.round(Math.min(100, x.realisasi.persen)) }
    if (x.hutang.total > 0) x.hutang.skor = Math.round(100 - x.hutang.overdue / x.hutang.total * 100)
    const parts: [number | null, number][] = [[x.laycan.skor, W.laycan], [x.kualitas.skor, W.kualitas], [x.realisasi.skor, W.realisasi], [x.hutang.skor, W.hutang]]
    const ada = parts.filter(([s, w]) => s != null && w > 0); const tw = ada.reduce((a, [, w]) => a + w, 0)
    x.skor = x.ship >= minShip && tw > 0 && ada.length >= 2 ? Math.round(ada.reduce((a, [s, w]) => a + s! * w, 0) / tw) : null; x.grade = gradeDari(x.skor)
  }
  return [...out.values()].sort((a, b) => (b.skor ?? -1) - (a.skor ?? -1) || b.ship - a.ship)
}
