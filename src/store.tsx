import { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react'
import type { Rejected } from './domain/schema'
import { SOURCES } from './config/sources'
import { LOKASI_ROWS } from './config/lokasi'
import { snapBase } from './config/snapshots'
import { pilihJam } from './domain/snapshot'
import { parseCsv } from './domain/csv'
import { putSheet, cachedSheet } from './domain/sheetCache'
import { nowWib } from './domain/format'
import { BULAN, parseMonthly, aggregatePlants, toShipRows } from './domain/monthly'
import { useAuth } from './auth'
export type Row = Record<string, any>
export type DS = { rows: Row[]; rejected: Rejected[]; source: string; at: string; headers?: string[]; headerRow?: number; errorCells?: number }
export type Stat = { state: string; msg?: string; at?: string }
export type PM = ReturnType<typeof parseMonthly>
export type MD = PM & { at: string }
export type Snap = { v: number; date: string; at: string; dashCsv?: string; bulan: string; all: PM; months: Record<string, PM> }
type St = { kinds: Record<string, DS>; raw: Record<string, DS>; status: Record<string, Stat>; threshold: number; intervalSec: number; bulanAktif: string
  monthly: MD | null; all: MD | null; months: Record<string, MD>; asOf: string; setAsOf: (d: string, jam?: string) => Promise<void>; snapList: string[] | null; snapState: string; snapDashCsv?: string
  /** jam diminta & rekaman jam yang dipakai (Laporan Harian) */ asOfJam: string; snapJam: { pakai: string | null; at: string; catatan?: string } | null
  refreshNow: () => Promise<void>; refreshing: boolean; lastRefresh: number; fetchSheet: (name: string) => Promise<void>; setKind: (k: string, d: DS) => void; setRaw: (n: string, d: DS) => void; setStatus: (n: string, s: Stat) => void; setThreshold: (n: number) => void; setIntervalSec: (n: number) => void; clear: () => void }
const Ctx = createContext<St>(null as any)
export const useStore = () => useContext(Ctx)
export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [local, setK] = useState<Record<string, DS>>({}); const [raw, setR] = useState<Record<string, DS>>({}); const [status, setS] = useState<Record<string, Stat>>({})
  const [threshold, setT] = useState(() => Number(localStorage.getItem('pln-threshold')) || 70)
  const [intervalSec, setI] = useState(() => Number(localStorage.getItem('pln-interval')) || 60)
  const [asOf, setAsOfS] = useState(''); const [snap, setSnap] = useState<Snap | null>(null); const [snapList, setSnapList] = useState<string[] | null>(null); const [snapState, setSnapState] = useState(''); const [asOfJam, setAsOfJam] = useState(''); const [snapJam, setSnapJam] = useState<{ pakai: string | null; at: string; catatan?: string } | null>(null); const jamIdx = useRef<Record<string, string[]> | null>(null)
  const inflight = useRef(new Set<string>()); const busy = useRef(false); const textRef = useRef<Record<string, string>>({}); const rawRef = useRef<Record<string, DS>>({}); rawRef.current = raw; const asOfRef = useRef(''); asOfRef.current = asOf
  const liveBulan = BULAN[new Date(Date.now() + 7 * 36e5).getUTCMonth()]
  const monthsLive = useMemo(() => Object.fromEntries(BULAN.filter(b => raw[b]?.headers).map(b => [b, { ...parseMonthly({ headers: raw[b].headers!, rows: raw[b].rows }, b), at: raw[b].at }])) as Record<string, MD>, [raw])
  const dAll = raw['ALL Shipment']
  const allLive = useMemo<MD | null>(() => dAll?.headers ? { ...parseMonthly({ headers: dAll.headers, rows: dAll.rows }, 'Januari'), at: dAll.at } : null, [dAll])
  const snapMode = !!asOf
  const months = useMemo(() => snapMode ? Object.fromEntries(Object.entries(snap?.months ?? {}).map(([b, m]) => [b, { ...m, at: snap!.at }])) as Record<string, MD> : monthsLive, [snapMode, snap, monthsLive])
  const bulanAktif = snapMode && snap ? snap.bulan : liveBulan
  const monthly = months[bulanAktif] ?? null
  const all = snapMode ? (snap ? { ...snap.all, at: snap.at } : null) : allLive
  const kinds = useMemo(() => {
    const k: Record<string, DS> = { lokasi: { rows: LOKASI_ROWS, rejected: [], source: 'Master Data Pembangkit (konfigurasi)', at: '—' } }
    if (monthly && !monthly.missing.length) { const src = snapMode ? `Snapshot ${asOf}` : `Sheet ${bulanAktif} (otomatis)`; k.plant = { rows: aggregatePlants(monthly.ships), rejected: [], source: src, at: monthly.at }; k.shipment = { rows: toShipRows(monthly.ships), rejected: [], source: src, at: monthly.at } }
    return snapMode ? k : { ...k, ...local }
  }, [monthly, local, snapMode])
  const fetchSheet = async (name: string) => {
    const src = SOURCES.find(x => x.name === name); if (!src || inflight.current.has(name)) return
    inflight.current.add(name); if (!rawRef.current[name]) setS(p => ({ ...p, [name]: { ...p[name], state: 'Memuat Data…' } })); const c = new AbortController(); const t = setTimeout(() => c.abort(), 30000)
    /* tampil instan dari salinan tersimpan (IndexedDB) selagi versi terbaru diambil */
    if (!rawRef.current[name]) { try { const cc = await cachedSheet(name); if (cc && !rawRef.current[name]) { const p0 = parseCsv(cc.t); if (p0.headers.length) { textRef.current[name] = cc.t; const at0 = nowWib(cc.at); setR(prev => prev[name] ? prev : ({ ...prev, [name]: { rows: p0.rows, rejected: [], source: 'URL CSV', at: at0, headers: p0.headers, headerRow: p0.headerRow, errorCells: p0.errorCells } })) } } } catch { /* abaikan */ } }
    try { const r = await fetch(src.url, { signal: c.signal, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); const txt = await r.text(); putSheet(name, txt); if (textRef.current[name] === txt && rawRef.current[name]) { setS(prev => prev[name]?.state === 'Terhubung' ? prev : ({ ...prev, [name]: { state: 'Terhubung', at: nowWib() } })); return } const p = parseCsv(txt); if (!p.headers.length) throw new Error('Header tidak ditemukan'); const at = nowWib(); textRef.current[name] = txt
      setR(prev => ({ ...prev, [name]: { rows: p.rows, rejected: [], source: 'URL CSV', at, headers: p.headers, headerRow: p.headerRow, errorCells: p.errorCells } })); setS(prev => ({ ...prev, [name]: { state: 'Terhubung', at } }))
    } catch (e: any) { setS(prev => ({ ...prev, [name]: { ...prev[name], state: 'Gagal Diakses', msg: (e.name === 'AbortError' ? 'Waktu habis (30 dtk)' : e.message) + ' — kemungkinan diblokir CORS/jaringan' } })) } finally { clearTimeout(t); inflight.current.delete(name) } }
  const refreshAll = async () => { if (busy.current || asOfRef.current) return; busy.current = true; try { for (const [n, x] of Object.entries(rawRef.current)) if (x.source === 'URL CSV') await fetchSheet(n) } finally { busy.current = false } }
  const refreshRef = useRef(refreshAll); refreshRef.current = refreshAll
  const [refreshing, setRefreshing] = useState(false); const [lastRefresh, setLast] = useState(0)
  /** Muat ulang manual: ambil ulang semua sheet yang sudah termuat + beri tahu halaman yang memuat datanya sendiri. */
  const refreshNow = async () => { if (asOfRef.current || refreshing) return; setRefreshing(true); window.dispatchEvent(new Event('pln-refresh'))
    try { for (let i = 0; i < 32 && inflight.current.has(liveBulan); i++) await new Promise(r => setTimeout(r, 250)); await fetchSheet(liveBulan); await new Promise(r => setTimeout(r, 350)) }
    finally { setRefreshing(false); setLast(Date.now()); setTimeout(() => { refreshRef.current() }, 50) } /* sheet lain diperbarui di latar belakang, tanpa menahan tombol */ }
  const setAsOf = async (d: string, jam = '') => {
    setAsOfS(d); setAsOfJam(jam); setSnapJam(null); setSnap(null); if (!d) { setSnapState(''); return }
    setSnapState(jam ? 'Memuat data jam ' + jam.replace(':', '.') + '…' : 'Memuat Snapshot…')
    let base: Snap | null = null
    try { const r = await fetch(`${snapBase()}/${d}.json`, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); base = await r.json() } catch (e: any) { if (!jam) { setSnapState('Gagal memuat snapshot: ' + e.message); return } }
    if (jam) {
      let pakai: string | null = null, catatan = ''
      try {
        const jb = snapBase().replace(/\/data\/snapshots$/, '/jam/jam')
        if (!jamIdx.current) { const r = await fetch(jb + '/index.json', { cache: 'no-store' }); jamIdx.current = r.ok ? ((await r.json()).jam ?? {}) : {} }
        const daftar = jamIdx.current![d] ?? []; pakai = pilihJam(daftar, jam)
        if (!pakai && daftar.length) { pakai = daftar[0]; catatan = 'lebih-awal' } // belum ada rekaman sebelum jam itu: pakai rekaman paling pagi hari itu
        if (pakai) {
          const r = await fetch(`${jb}/${d}/${pakai.replace(':', '-')}.json.gz`, { cache: 'no-store' }); if (!r.ok || !r.body) throw new Error('HTTP ' + r.status)
          const lite = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
          const kosong = { ships: [], sub: [], skipped: [], missing: [] } as any
          base = { ...(base ?? { v: 1, date: d, bulan: lite.bulan, all: kosong, months: {} }), at: lite.at, bulan: lite.bulan, months: { ...(base?.months ?? {}), ...lite.months }, dashCsv: lite.dashCsv ?? base?.dashCsv } as Snap
        }
      } catch { pakai = null }
      if (!base) { // tidak ada rekaman sama sekali untuk tanggal itu: tetap tampilkan data langsung, jangan halaman kosong
        const hariIni = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10)
        setSnapJam({ pakai: null, at: '', catatan: d === hariIni ? 'langsung' : 'kosong' }); if (d === hariIni) { setAsOfS(''); setSnapState(''); return }
        setSnapState('Belum ada data tersimpan untuk ' + d); return }
      setSnapJam({ pakai, at: base.at, catatan })
    }
    if (!base) { setSnapState('Belum ada data tersimpan untuk ' + d); return }
    setSnap(base); setSnapState('')
  }
  useEffect(() => { if (user) fetchSheet(liveBulan) }, [user])
  useEffect(() => { if (!user) return; (async () => { try { const r = await fetch(snapBase() + '/index.json', { cache: 'no-store' }); if (!r.ok) throw new Error(); const j = await r.json(); setSnapList([...(j.dates ?? [])].sort()) } catch { setSnapList([]) } })() }, [user])
  useEffect(() => { const tick = () => { if (document.visibilityState === 'visible') refreshRef.current() }; const id = setInterval(tick, intervalSec * 1000); document.addEventListener('visibilitychange', tick); return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) } }, [intervalSec])
  return <Ctx.Provider value={{ refreshNow, refreshing, lastRefresh, fetchSheet, kinds, raw, status, threshold, intervalSec, bulanAktif, monthly, all, months, asOf, setAsOf, snapList, snapState, snapDashCsv: snapMode ? snap?.dashCsv : undefined, asOfJam, snapJam,
    setIntervalSec: (n: number) => { localStorage.setItem('pln-interval', String(n)); setI(n) },
    setKind: (k, x) => setK(p => ({ ...p, [k]: x })), setRaw: (n, x) => setR(p => ({ ...p, [n]: x })), setStatus: (n, s) => setS(p => ({ ...p, [n]: s })),
    setThreshold: n => { localStorage.setItem('pln-threshold', String(n)); setT(n) }, clear: () => { setK({}); setR({}); setS({}) } }}>{children}</Ctx.Provider>
}
