import { CloudOff, Inbox } from 'lucide-react'
import { ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store'
import { useAuth } from '../auth'
import { isAdmin } from '../config/nav'
import { fmtNum, parseIdNumber } from '../domain/format'
export const Card = ({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) => (
  <section className="gcard">{(title || right) && <div className="gcard-h flex justify-between items-center mb-3 gap-2"><h2 className="gcard-t">{title}</h2>{right}</div>}{children}</section>)
export const PageHead = ({ title, sub, right, month }: { icon?: any; title: string; sub?: ReactNode; right?: ReactNode; color?: string; month?: string | false }) => {
  const { bulanAktif } = useStore(); const m = month === false ? null : month ?? `${bulanAktif} 2026`
  return <header className="rhead"><div className="min-w-0"><h1 className="rhead-t">{title}</h1>{m && <p className="rhead-m">{m}</p>}{sub && <p className="rhead-s">{sub}</p>}</div>{right && <div className="phead-r">{right}</div>}</header>
}
export const Empty = ({ text = 'Data Belum Tersedia', hint }: { text?: string; hint?: string }) => {
  const { status, bulanAktif, asOf, snapState } = useStore(); const { user } = useAuth(); const adm = isAdmin(user); const s = asOf ? snapState : status[bulanAktif]?.state; const dflt = text === 'Data Belum Tersedia'
  const loading = dflt && (asOf ? s.startsWith('Memuat') : (!s || s.startsWith('Memuat'))); const failed = dflt && (asOf ? s.startsWith('Gagal') : s === 'Gagal Diakses')
  if (loading) return <div role="status"><p className="sr-only">Memuat Data…</p><Skeleton /></div>
  return <Card><div className="empty-st"><span className="empty-ic">{failed ? <CloudOff size={22} /> : <Inbox size={22} />}</span><p className="empty-t">{failed ? 'Gagal mengambil data' : text}</p>
    {!loading && <p className="empty-h">{hint ?? (adm ? 'Muat ulang halaman atau impor CSV di' : 'Muat ulang halaman.')}{adm && <> <Link className="text-[#e6b457] underline" to="/sumber-data">Sumber Data dan Kualitas Data</Link>.</>}</p>}</div></Card>
}
/** Angka KPI berhitung naik saat tampil; teks non-angka ditampilkan apa adanya. */
function Anim({ v }: { v: string }) {
  const m = v.match(/^(-?[\d.]+)(?:,(\d+))?(%?)$/); const target = m ? parseIdNumber(m[1] + (m[2] ? ',' + m[2] : '')) : null; const [cur, setCur] = useState<number | null>(null)
  useEffect(() => { if (target == null) return; let raf = 0; const t0 = performance.now(); const tick = (t: number) => { const k = Math.min(1, (t - t0) / 750); setCur(target * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(tick) }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf) }, [target])
  if (!m || target == null || cur == null) return <>{v}</>
  return <>{fmtNum(cur, m[2]?.length ?? 0)}{m[3]}</>
}
export const Kpi = ({ label, value, unit, note, tip, accent, onClick }: { label: string; value: string; unit?: string; note?: string; tip?: string; accent?: string; onClick?: () => void }) => (
  <div title={tip} className={'kpi' + (onClick ? ' kpi-click' : '')} {...(onClick ? { role: 'button', tabIndex: 0, onClick, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } } } : {})} style={{ ['--ac' as any]: accent ?? '#2a2f3a' }}><div className="kpi-l">{label}</div>
    <div className="kpi-v num"><Anim v={value} /> <span className="text-[11px] font-normal text-slate-400">{unit}</span></div>{note && <div className="text-[11px] text-slate-400 mt-1">{note}</div>}{onClick && <div className="kpi-more">Lihat detail ›</div>}</div>)
/** Pil filter wilayah: teks netral + titik warna wilayah, supaya tidak bertabrakan dengan warna tahapan. */
export const RegionChip = ({ label, color, on, onClick }: { label: string; color?: string; on: boolean; onClick: () => void }) => (
  <button onClick={onClick} aria-pressed={on} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs" style={{ borderColor: on ? 'var(--text)' : 'rgba(var(--ink),.22)', background: on ? 'var(--text)' : 'rgba(var(--ink),.03)', color: on ? 'var(--s1)' : 'var(--text)', fontWeight: on ? 600 : 400 }}>
    {color && <i style={{ width: 8, height: 8, borderRadius: 99, background: color, boxShadow: on ? '0 0 0 1.5px var(--s1)' : 'none' }} />}{label}</button>)
export const Skeleton = ({ rows = 3 }: { rows?: number }) => <div className="space-y-3" aria-busy="true" aria-label="Memuat data"><div className="grid grid-cols-2 md:grid-cols-4 gap-2">{[0, 1, 2, 3].map(i => <div key={i} className="skel h-[78px] rounded-2xl" />)}</div>{Array.from({ length: rows }, (_, i) => <div key={i} className="skel h-24 rounded-2xl" />)}</div>
export const Btn = (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} className={'btn rounded-lg font-medium disabled:opacity-40 px-3 py-1 text-xs ' + (p.className ?? '')} />
export const Bar = ({ pct, color }: { pct: number | null; color: string }) => <div className="h-2 rounded-full bg-white/10 overflow-hidden"><div style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%`, background: `linear-gradient(90deg, ${color}66, ${color})`, boxShadow: `0 0 10px ${color}77`, animation: 'grow .9s cubic-bezier(.2,.8,.2,1) both' }} className="h-full rounded-full" /></div>

/** Kotak gagal memuat: ikon + pesan + saran, rata tengah. */
export const ErrBox = ({ msg, onRetry }: { msg: string; onRetry?: () => void }) => <Card><div className="empty-st"><span className="empty-ic err"><CloudOff size={22} /></span><p className="empty-t">Data belum bisa dimuat</p><p className="empty-h">{msg}</p>{onRetry && <button className="pbtn mt-3" onClick={onRetry}>Coba lagi</button>}</div></Card>
