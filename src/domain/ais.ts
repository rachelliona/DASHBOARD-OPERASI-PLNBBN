/** Marine tracking (AIS): logika murni yang dipakai robot pengumpul (scripts/ais.ts) dan halaman Marine Tracking. */
import { LOKASI_ROWS } from '../config/lokasi'

export type AisPos = { lat: number; lon: number; sog: number | null; cog: number | null; hdg: number | null; nav: number | null; t: number }
export type AisStatic = { n: string; cs?: string; imo?: number; tp?: number; len?: number; dest?: string; eta?: string; t: number }
/** Satu kapal/armada yang dipantau (dari shipment monitoring atau SI). */
export type AisTarget = {
  key: string; armada: string; unit: string; jenis: string; si: string; pltu: string; stage: string | null; status: string; mitra: string; transport: string; jetty: string
  etaRakor: number | null; laycan: string; sumber: 'shipment' | 'si'
  mmsi: number | null; cocok: 'manual' | 'otomatis' | 'datalastic' | null; namaAis?: string; kandidat?: { mmsi: number; n: string; skor: number }[]
  pos?: AisPos | null; st?: AisStatic | null; jejak?: [number, number, number, number | null][] // [t, lat, lon, sog]
}
export type AisData = { at: number; mulai: number; durasi: number; pesan: number; kapalTerlihat: number; targets: AisTarget[]; catatan?: string; sumber?: string }

/** Awalan jenis kapal di nama armada. */
const PREFIX = /^(?:T\.?\s*B\.?|T\/B|TB|TK|TUG|M\.?\s*V\.?|M\/V|MV|K\.?\s*M\.?|KM|B\.?\s*G\.?|B\/G|BG|BARGE|SPOB|LCT|MT|M\.?T\.?)[\s.:-]+/i
export const jenisDari = (u: string) => { const s = u.trim().toUpperCase(); if (/^(T\.?\s*B|T\/B|TB|TK|TUG)\b/.test(s)) return 'TB'; if (/^(B\.?\s*G|B\/G|BG|BARGE)\b/.test(s)) return 'BG'; if (/^(M\.?\s*V|M\/V|MV)\b/.test(s)) return 'MV'; if (/^(K\.?\s*M|KM)\b/.test(s)) return 'KM'; if (/^(SPOB|LCT|MT)\b/.test(s)) return s.split(/\W/)[0]; return '' }
/** Kunci nama untuk dicocokkan: tanpa awalan, angka tanpa nol depan, hanya huruf+angka. "TB. Hasnur 09" -> "HASNUR9" */
const ROMAWI = /^(X{0,3})(IX|IV|V?I{0,3})$/
const romawi = (r: string) => { const v: Record<string, number> = { I: 1, V: 5, X: 10 }; let n = 0; for (let i = 0; i < r.length; i++) { const a = v[r[i]], b = v[r[i + 1]] ?? 0; n += a < b ? -a : a } return n }
export function kunciNama(n: string): string {
  let s = String(n ?? '').toUpperCase().replace(/\(.*?\)/g, ' ').replace(/[.,]/g, ' ').trim()
  for (let i = 0; i < 2; i++) s = s.replace(PREFIX, '')
  let t = s.split(/[^A-Z0-9]+/).filter(Boolean)
  // tahun pembuatan di belakang dibuang HANYA bila sudah ada nomor lambung sebelumnya ("AH 98 2022", "NUSA VII 2022"); "SRIKANDI BARUNA 2003" tetap
  if (t.length > 2 && /^(19|20)\d{2}$/.test(t[t.length - 1]) && t.slice(0, -1).some((x, i) => i > 0 && (/\d/.test(x) || ROMAWI.test(x)))) t = t.slice(0, -1)
  if (t.length > 1 && ROMAWI.test(t[t.length - 1]) && t[t.length - 1]) t[t.length - 1] = String(romawi(t[t.length - 1])) // "SAMUDERA XXX" -> 30
  return t.map(x => x.replace(/^0+(\d)/, '$1')).join('')
}
/** "TB A 1 / BG B 2; TB C" -> unit armada. Unit pertama yang bisa memancarkan AIS (TB/MV/KM) dipakai untuk pelacakan. */
export function unitArmada(tbbg: string): { nama: string; jenis: string }[] {
  return String(tbbg ?? '').split(/\s*(?:\/(?!\s*[BG]\b)|;|&|\+|,|\bdan\b)\s*/i).map(x => x.trim()).filter(x => x.length > 2).map(x => ({ nama: x.replace(/\s+/g, ' '), jenis: jenisDari(x) }))
}
export function unitPelacak(tbbg: string): { nama: string; jenis: string } | null {
  const u = unitArmada(tbbg); return u.find(x => x.jenis === 'TB' || x.jenis === 'MV' || x.jenis === 'KM') ?? u.find(x => x.jenis !== 'BG') ?? u[0] ?? null
}
/** Kemiripan 0..1 (Dice bigram) untuk kandidat nama. */
export function mirip(a: string, b: string): number {
  if (!a || !b) return 0; if (a === b) return 1
  const bg = (s: string) => { const m = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) ?? 0) + 1) } return m }
  const A = bg(a), B = bg(b); let x = 0; for (const [k, v] of A) x += Math.min(v, B.get(k) ?? 0)
  const n = Math.max(1, a.length - 1 + b.length - 1); let s = 2 * x / n
  const da = a.replace(/\D/g, ''), db = b.replace(/\D/g, ''); if (da && db && da !== db) s *= 0.55 // nomor lambung beda = kapal beda
  return Math.min(1, s)
}
/** Registri nama AIS -> MMSI. Cocok otomatis hanya bila kunci sama persis dan unik. */
export function cocokkan(nama: string, reg: Record<string, AisStatic>, manual?: number | null) {
  if (manual) return { mmsi: manual, cocok: 'manual' as const, namaAis: reg[manual]?.n, kandidat: [] }
  const k = kunciNama(nama); if (!k) return { mmsi: null, cocok: null, kandidat: [] }
  const sama = Object.entries(reg).filter(([, s]) => kunciNama(s.n) === k)
  if (sama.length === 1) return { mmsi: +sama[0][0], cocok: 'otomatis' as const, namaAis: sama[0][1].n, kandidat: [] }
  const kand = Object.entries(reg).map(([m, s]) => ({ mmsi: +m, n: s.n, skor: +mirip(k, kunciNama(s.n)).toFixed(2) })).filter(x => x.skor >= 0.6).sort((a, b) => b.skor - a.skor).slice(0, 5)
  // otomatis juga bila satu kandidat sangat mirip (≥ 0,9), nomor lambung sama, dan jauh di atas kandidat kedua
  const dig = (x: string) => x.replace(/\D/g, ''); if (!sama.length && kand[0] && kand[0].skor >= 0.9 && dig(kunciNama(kand[0].n)) === dig(k) && (!kand[1] || kand[1].skor <= kand[0].skor - 0.1)) return { mmsi: kand[0].mmsi, cocok: 'otomatis' as const, namaAis: kand[0].n, kandidat: [] }
  return { mmsi: null, cocok: null, kandidat: sama.length > 1 ? sama.map(([m, s]) => ({ mmsi: +m, n: s.n, skor: 1 })).slice(0, 5) : kand }
}

const R_NM = 3440.065
/** Jarak lingkaran besar dalam mil laut. */
export function jarakNm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)))
}
const nkey = (s: string) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const LOK = new Map(LOKASI_ROWS.map(l => [nkey(l.nama), l]))
export function koordPltu(nama: string): { lat: number; lon: number; nama: string } | null {
  const k = nkey(nama.replace(/^pltu\s*/i, '')); const l = LOK.get(k) ?? [...LOK.entries()].find(([x]) => x && (k.startsWith(x) || x.startsWith(k)))?.[1]
  return l ? { lat: l.lat, lon: l.lon, nama: l.nama } : null
}
/** Status gerak dari laporan AIS. nav: 0 berlayar mesin, 1 lego jangkar, 5 tambat. */
export type Gerak = 'berlayar' | 'pelan' | 'jangkar' | 'sandar' | 'diam' | 'basi' | 'hilang'
export const GERAK_LABEL: Record<Gerak, string> = { berlayar: 'Berlayar', pelan: 'Manuver / pelan', jangkar: 'Lego jangkar', sandar: 'Sandar / tambat', diam: 'Diam', basi: 'Data lama', hilang: 'Belum terdeteksi' }
export const GERAK_WARNA: Record<Gerak, string> = { berlayar: '#22c55e', pelan: '#38bdf8', jangkar: '#f59e0b', sandar: '#a855f7', diam: '#94a3b8', basi: '#64748b', hilang: '#475569' }
export function gerakDari(p: AisPos | null | undefined, now: number, basiJam = 12): Gerak {
  if (!p) return 'hilang'; if (now - p.t > basiJam * 36e5) return 'basi'
  if (p.nav === 5) return 'sandar'; if (p.nav === 1) return 'jangkar'
  const v = p.sog ?? 0; if (v >= 3) return 'berlayar'; if (v >= 0.6) return 'pelan'; return 'diam'
}
/** Perkiraan tiba di PLTU dari jarak dan kecepatan (rata-rata jejak 6 jam bila ada, minimal 3 knot). */
export function perkiraanTiba(t: AisTarget, now: number) {
  const d = koordPltu(t.pltu); if (!t.pos || !d) return { jarak: null as number | null, tiba: null as number | null, kec: null as number | null, sampai: false }
  const jarak = jarakNm(t.pos, d); if (jarak < 3) return { jarak, tiba: t.pos.t, kec: t.pos.sog, sampai: true }
  const j = (t.jejak ?? []).filter(x => x[0] >= t.pos!.t - 6 * 36e5 && x[3] != null && x[3]! > 0.5)
  const kec = j.length >= 2 ? j.reduce((a, x) => a + (x[3] ?? 0), 0) / j.length : t.pos.sog ?? 0
  if (kec < 3) return { jarak, tiba: null, kec, sampai: false }
  return { jarak, tiba: Math.max(now, t.pos.t) + jarak / kec * 36e5, kec, sampai: false }
}
/** Lama diam (sog<0.6) terakhir dalam jam, dari jejak. */
export function lamaDiam(t: AisTarget): number {
  const j = t.jejak ?? []; if (!j.length) return 0; let i = j.length - 1; if ((j[i][3] ?? 0) >= 0.6) return 0
  while (i > 0 && (j[i - 1][3] ?? 0) < 0.6) i--; return (j[j.length - 1][0] - j[i][0]) / 36e5
}
/** Gabung jejak lama + titik baru, rapikan (min 20 menit antar titik), simpan maks N hari. */
export function gabungJejak(lama: AisTarget['jejak'] = [], baru: AisPos[], hari = 7): NonNullable<AisTarget['jejak']> {
  const semua = [...(lama ?? []), ...baru.map(p => [p.t, +p.lat.toFixed(5), +p.lon.toFixed(5), p.sog] as [number, number, number, number | null])].sort((a, b) => a[0] - b[0])
  const batas = (semua[semua.length - 1]?.[0] ?? 0) - hari * 864e5; const out: NonNullable<AisTarget['jejak']> = []
  for (const x of semua) { if (x[0] < batas) continue; const p = out[out.length - 1]; if (p && x[0] - p[0] < 20 * 6e4) { out[out.length - 1] = x; continue } out.push(x) }
  return out
}
/** Validasi titik AIS (lintang/bujur 91/181 = tidak tersedia). */
export const posValid = (lat: number, lon: number) => isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0) && lat !== 91 && lon !== 181
export const linkMT = (mmsi: number) => `https://www.marinetraffic.com/en/ais/details/ships/mmsi:${mmsi}`
export const linkVF = (mmsi: number) => `https://www.vesselfinder.com/vessels/details/${mmsi}`
export const AIS_TIPE = (tp?: number) => tp == null ? '—' : tp === 52 ? 'Tug' : tp === 31 || tp === 32 ? 'Towing' : tp >= 70 && tp < 80 ? 'Cargo' : tp >= 80 && tp < 90 ? 'Tanker' : tp >= 60 && tp < 70 ? 'Passenger' : tp === 30 ? 'Fishing' : 'Lainnya (' + tp + ')'
