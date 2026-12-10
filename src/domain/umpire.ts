/** Spreadsheet Monitoring Kualitas (umpire): tab MONITORING UMPIRE dan Terkena Reject (versi terbit). */
import Papa from 'papaparse'
import { cachedSheet, freshSheet } from './sheetCache'
const PUB = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQlKw121RNfHKR9UWBNkTRVdoc9Xsjq1kIY0gvV2EfAd_AYSRMAtE_-7BP-5L15ndc6wMYkNr0gClV_/pub?output=csv'
export const UMPIRE_URL = `${PUB}&gid=2045746269`
export const REJECT_URL = `${PUB}&gid=1541655303`
export const UMPIRE_SHEET = 'https://docs.google.com/spreadsheets/d/1b7E0G60qSIFMUAcs_orvog4Y1Q2so-WQKOGfDVhhkZ4/edit?gid=2045746269#gid=2045746269'
const hn = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim()
const rows = (t: string) => Papa.parse<string[]>(t, { skipEmptyLines: false }).data as string[][]
export const isUrl = (s: string) => /^https?:\/\//i.test(s.trim())

export type Umpire = { no: string; si: string; bulan: string; ket: string; pengaju: string; pltu: string; mitra: string; tbbg: string; skema: string; sumber: string; param: string; selesai: boolean
  /** semua kolom: [judul, nilai] */ kol: [string, string][]; file: [string, string][] }
/** Tab MONITORING UMPIRE: satu baris per nominasi. Baris kosong (hanya No/bulan) dibuang. Kolom berlabel ganda (Tanggal COA dll.) diberi akhiran. */
export function parseUmpire(text: string): Umpire[] {
  const all = rows(text); const hi = all.findIndex(r => /^no$/i.test(hn(r[0])) && /no si/i.test(hn(r[1]))); if (hi < 0) return []
  const top = all[hi - 1] ?? [], seen: Record<string, number> = {}
  let grp = ''; const H = all[hi].map((c, i) => { if (hn(top[i])) grp = hn(top[i]); let h = hn(c) || `Kolom ${i + 1}`; if (/^(gcv|tm|ash|ts|hgi|idt)$/i.test(h) && /hasil umpire/i.test(grp)) h = `${h} (umpire)`; seen[h] = (seen[h] ?? 0) + 1; return seen[h] > 1 ? `${h} (${seen[h]})` : h })
  const iFile = H.findIndex(h => /^surat pengajuan$/i.test(h)); const out: Umpire[] = []
  for (const r of all.slice(hi + 1)) {
    const v = (re: RegExp) => { const i = H.findIndex(h => re.test(h)); return i >= 0 ? hn(r[i]) : '' }
    const pltu = v(/^pltu$/i), si = v(/^no si$/i), tb = v(/^tb\/bg$/i); if (!pltu && !tb && !si) continue
    const kol = H.map((h, i) => [h, hn(r[i])] as [string, string]).filter(([, x]) => x && x !== '#N/A')
    const file = iFile >= 0 ? H.slice(iFile).map((h, j) => [h, hn(r[iFile + j])] as [string, string]).filter(([, x]) => x && x !== '#N/A') : []
    const ket = v(/^keterangan$/i)
    out.push({ no: v(/^no$/i), si, bulan: v(/^bulan konfirmasi$/i), ket, pengaju: v(/pihak yang mengajukan/i), pltu, mitra: v(/^mitra real$/i), tbbg: tb.replace(/\s*;.*$/, '').replace(/\s*\/\s*/g, ' / '), skema: v(/^skema$/i), sumber: v(/^sumber tambang$/i), param: v(/^parameter umpire$/i), selesai: /done|selesai/i.test(ket), kol, file })
  }
  return out
}

export type RejectRow = { si: string; pltu: string; st: string; kapal: string; bulan: string; sampel: string; tglCoa: string; param: string; skor: string; standar: string; surveyor: string; status: string; progress: string; fileMuat: string; fileBongkar: string; tglUpdate: string }
export type RejectShip = { key: string; si: string; pltu: string; st: string; kapal: string; bulan: string; params: string[]; rows: RejectRow[]; progress: string; tglUpdate: string }
/** Tab Terkena Reject: satu baris per parameter/sampel; dikelompokkan per shipment (No SI + kapal). */
export function parseReject(text: string): RejectShip[] {
  const all = rows(text); const hi = all.findIndex(r => /^no$/i.test(hn(r[0])) && /^si$/i.test(hn(r[1]))); if (hi < 0) return []
  const H = all[hi].map(c => hn(c).toLowerCase()); const ix = (k: string) => H.indexOf(k)
  const m = new Map<string, RejectShip>()
  for (const r of all.slice(hi + 1)) {
    const g = (k: string) => { const i = ix(k); return i >= 0 ? hn(r[i]) : '' }
    const si = g('si'), kapal = g('kapal'); if (!si && !kapal) continue
    const row: RejectRow = { si, pltu: g('pltu'), st: g('st'), kapal, bulan: g('bulan'), sampel: g('sampel'), tglCoa: g('tgl coa'), param: g('rejected by'), skor: g('score'), standar: g('standar'), surveyor: g('surveyor bongkar'), status: g('status report'), progress: g('progress'), fileMuat: g('file coa muat'), fileBongkar: g('file coa bongkar'), tglUpdate: g('tgl update') }
    const key = (si + '|' + kapal.split('/')[0]).toLowerCase().replace(/[^a-z0-9|]/g, '')
    const x = m.get(key) ?? { key, si, pltu: row.pltu, st: row.st, kapal, bulan: row.bulan, params: [], rows: [], progress: '', tglUpdate: '' }
    x.rows.push(row); if (row.param && !x.params.includes(row.param)) x.params.push(row.param); if (row.progress) x.progress = row.progress; if (row.tglUpdate) x.tglUpdate = row.tglUpdate; m.set(key, x)
  }
  return [...m.values()]
}
/** Kelompok parameter untuk hitungan (GCV, TM, Ash, TS, HGI, Ukuran, lainnya). */
export const grupParam = (p: string) => /gcv|gar|cv/i.test(p) ? 'GCV' : /^tm|moist/i.test(p) ? 'TM' : /ash|abu/i.test(p) ? 'Ash' : /^ts|sulf/i.test(p) ? 'TS' : /hgi/i.test(p) ? 'HGI' : /idt|ash fusion|deformation/i.test(p) ? 'IDT' : /size|mm|ukuran/i.test(p) ? 'Ukuran' : p || 'Lainnya'

export type DataUmpire = { ump: Umpire[]; rej: RejectShip[]; at: number; stale: boolean }
const cache: { u: string; r: string; v: { ump: Umpire[]; rej: RejectShip[] } } = { u: '', r: '', v: { ump: [], rej: [] } }
const olah = (u: string, r: string) => { if (cache.u !== u || cache.r !== r) { cache.u = u; cache.r = r; cache.v = { ump: parseUmpire(u), rej: parseReject(r) } } return cache.v }
/** Tampil dulu dari salinan tersimpan, lalu ambil terbaru (otomatis ikut bila sheet diperbarui). */
export async function muatUmpire(set: (d: DataUmpire) => void, setErr: (e: string) => void, paksa = false) {
  const [cu, cr] = await Promise.all([cachedSheet('UMPIRE'), cachedSheet('REJECT-RESMI')])
  if (cu && cr && !paksa) set({ ...olah(cu.t, cr.t), at: Math.min(cu.at, cr.at), stale: true })
  try { const [fu, fr] = await Promise.all([freshSheet('UMPIRE', UMPIRE_URL, paksa ? 0 : 120000), freshSheet('REJECT-RESMI', REJECT_URL, paksa ? 0 : 120000)]); set({ ...olah(fu.t, fr.t), at: Math.min(fu.at, fr.at), stale: false }) }
  catch (e: any) { if (!cu || !cr) setErr(e.message) }
}
