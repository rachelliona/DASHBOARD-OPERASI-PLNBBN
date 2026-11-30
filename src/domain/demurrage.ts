/** Pemantau demurrage: laytime terpakai vs laytime yang diizinkan, per kapal, di pelabuhan bongkar (PLTU) dan muat. */
import type { Ship } from './monthly'

export type ParamDem = {
  turnJam: number // waktu bebas setelah tiba/NOR sebelum laytime dihitung (jam)
  lajuBongkar: { tongkang: number; mv: number } // MT per hari
  lajuMuat: { tongkang: number; mv: number }
  tarif: { tongkang: number; mv: number } // Rp per hari
  tarifTransport: Record<string, number> // override per mitra transport (Rp/hari)
  ambangRisiko: number // persen laytime terpakai untuk status "berisiko"
}
export const PARAM_AWAL: ParamDem = { turnJam: 6, lajuBongkar: { tongkang: 5000, mv: 8000 }, lajuMuat: { tongkang: 8000, mv: 10000 }, tarif: { tongkang: 40_000_000, mv: 250_000_000 }, tarifTransport: {}, ambangRisiko: 80 }
export const jenisModa = (s: Pick<Ship, 'moda' | 'tbbg'>): 'tongkang' | 'mv' => /\b(mv|m\/v|vessel|kapal curah|ship)\b/i.test(s.moda) || /^\s*(mv|m\.v|m\/v)\b/i.test(s.tbbg) ? 'mv' : 'tongkang'

export type StatusDem = 'lewat' | 'risiko' | 'aman' | 'selesai-dem' | 'selesai-aman' | 'belum'
export type HasilDem = {
  pelabuhan: 'bongkar' | 'muat'; moda: 'tongkang' | 'mv'; vol: number; mulai: number | null; akhir: number | null; selesai: boolean; dariAis: boolean
  izinHari: number; pakaiHari: number | null; persen: number | null; lebihHari: number; perkiraanLebihHari: number; tarif: number; biaya: number; perkiraanBiaya: number
  tungguSandarJam: number | null; status: StatusDem
}
/**
 * Indeks milestone (Ship.ms): 1 TA POL, 2 sandar muat, 3 mulai muat, 4 selesai muat, 5 berlayar, 6 TA PLTU, 7 sandar bongkar, 8 mulai bongkar, 9 selesai bongkar.
 * Laytime mulai = tiba + waktu bebas; selesai = selesai bongkar/muat (atau sekarang bila masih berjalan).
 */
export function hitungDem(s: Ship, p: ParamDem, now: number, pelabuhan: 'bongkar' | 'muat' = 'bongkar', aisTibaMs?: number | null): HasilDem {
  const moda = jenisModa(s); const vol = s.bl ?? s.ds ?? s.vol ?? 0
  const [iT, iS, iM, iE] = pelabuhan === 'bongkar' ? [6, 7, 8, 9] : [1, 2, 3, 4]
  const laju = (pelabuhan === 'bongkar' ? p.lajuBongkar : p.lajuMuat)[moda]
  const tarif = p.tarifTransport[s.transport?.trim()] ?? p.tarif[moda]
  const izinHari = vol > 0 && laju > 0 ? vol / laju : 0
  let tiba = s.ms[iT] ?? null; let dariAis = false
  if (tiba == null && pelabuhan === 'bongkar' && aisTibaMs && s.ms[iE] == null) { tiba = aisTibaMs; dariAis = true }
  const akhirAsli = s.ms[iE] ?? null; const selesai = akhirAsli != null
  const base = { pelabuhan, moda, vol, dariAis, izinHari, tarif, tungguSandarJam: tiba != null && s.ms[iS] != null ? Math.max(0, (s.ms[iS]! - tiba) / 36e5) : null }
  if (tiba == null) return { ...base, mulai: null, akhir: null, selesai: false, pakaiHari: null, persen: null, lebihHari: 0, perkiraanLebihHari: 0, biaya: 0, perkiraanBiaya: 0, status: 'belum' }
  const mulai = tiba + p.turnJam * 36e5; const akhir = akhirAsli ?? now
  const pakaiHari = Math.max(0, (akhir - mulai) / 864e5)
  const lebihHari = izinHari ? Math.max(0, pakaiHari - izinHari) : 0
  // perkiraan akhir bila masih berjalan: kalau bongkar sudah mulai, sisa = izin dihitung dari mulai bongkar; kalau belum, dari sekarang
  const mulaiKerja = s.ms[iM] ?? null
  const perkiraanAkhir = selesai ? akhir : Math.max(now, (mulaiKerja ?? now) + izinHari * 864e5)
  const perkiraanLebihHari = izinHari ? Math.max(0, (perkiraanAkhir - mulai) / 864e5 - izinHari) : 0
  const persen = izinHari ? pakaiHari / izinHari * 100 : null
  const status: StatusDem = selesai ? (lebihHari > 0 ? 'selesai-dem' : 'selesai-aman') : lebihHari > 0 ? 'lewat' : (persen ?? 0) >= p.ambangRisiko || perkiraanLebihHari > 0 ? 'risiko' : 'aman'
  return { ...base, mulai, akhir, selesai, pakaiHari, persen, lebihHari, perkiraanLebihHari, biaya: lebihHari * tarif, perkiraanBiaya: Math.max(lebihHari, perkiraanLebihHari) * tarif, status }
}
export const STATUS_DEM: Record<StatusDem, [string, string]> = { lewat: ['Lewat laytime (berjalan)', '#f87171'], risiko: ['Berisiko', '#f59e0b'], aman: ['Aman (berjalan)', '#22c55e'], 'selesai-dem': ['Selesai · kena demurrage', '#e11d48'], 'selesai-aman': ['Selesai · aman', '#64748b'], belum: ['Belum tiba', '#475569'] }
