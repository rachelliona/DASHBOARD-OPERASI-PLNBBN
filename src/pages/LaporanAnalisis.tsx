import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, Copy, Lightbulb, ListChecks, Sparkles, TrendingUp } from 'lucide-react'
import { useStore } from '../store'
import { snapBase } from '../config/snapshots'
import { analisisLaporan, teksWa, type Bagian, type Perhatian } from '../domain/analisLaporan'
import type { Ship } from '../domain/monthly'
import { useDashSheet } from './useDashSheet'

const SC: Record<string, string> = { baik: '#34d399', waspada: '#fbbf24', kritis: '#fb7185', info: '#94a3b8' }
const TL: Record<string, string> = { baik: 'Sesuai jalur', waspada: 'Perlu perhatian', kritis: 'Kritis', info: 'Info' }
const TC: Record<Perhatian['tone'], string> = { merah: '#fb7185', kuning: '#fbbf24', hijau: '#34d399', abu: '#94a3b8' }
const hariIniWib = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10)
const kemarinDari = (d: string) => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10)
const cacheK = new Map<string, Ship[] | null>()

/** Sub-halaman Analisis di Laporan Harian: satu kartu analisis untuk tiap bagian laporan (sama urutannya dengan slide). */
export default function LaporanAnalisis({ b, rows }: { b: string; rows: any[] }) {
  const { months, asOf, bulanAktif } = useStore(); const { sheet } = useDashSheet()
  const tgl = asOf || hariIniWib(), tKem = kemarinDari(tgl)
  const [kem, setKem] = useState<Ship[] | null | undefined>(cacheK.get(tKem + b))
  const [salin, setSalin] = useState(false); const [fokus, setFokus] = useState('')
  useEffect(() => { const k = tKem + b; if (cacheK.has(k)) { setKem(cacheK.get(k)); return } let alive = true; setKem(undefined)
    fetch(`${snapBase()}/${tKem}.json`).then(r => r.ok ? r.json() : null).then(j => { const s = j?.months?.[b]?.ships ?? null; cacheK.set(k, s); if (alive) setKem(s) }).catch(() => { cacheK.set(k, null); if (alive) setKem(null) })
    return () => { alive = false } }, [tKem, b])
  const ships = (months[b]?.ships ?? []) as Ship[]
  const resmi = b === bulanAktif && sheet?.month && sheet.month.bulan === b.toLowerCase() ? { konf: sheet.month.konf, carry: sheet.month.carry, bl: sheet.month.bl, ds: sheet.month.ds } : null
  const h = useMemo(() => ships.length ? analisisLaporan({ bulan: b, rows, ships, months: months as any, tanggal: Date.parse(tgl + 'T12:00:00Z'), resmi, kemarin: kem ?? null }) : null, [b, rows, ships, months, tgl, resmi?.bl, resmi?.konf, kem])
  if (!h) return <div className="gcard"><p className="text-xs">Data shipment bulan ini belum tersedia untuk dianalisis.</p></div>
  const sal = async () => { try { await navigator.clipboard.writeText(teksWa(h, b)); setSalin(true); setTimeout(() => setSalin(false), 2200) } catch { /* abaikan */ } }
  const jml = (s: string) => h.bagian.filter(x => x.status === s).length
  const tampil = fokus ? h.bagian.filter(x => x.status === fokus) : h.bagian
  return <div className="la">
    <section className="va-exec">
      <div className="va-exec-h"><Sparkles size={16} /> Ringkasan analisis · data per {h.tanggal}</div>
      <div className="va-exec-t">{h.ringkasan.map((r, i) => <p key={i}>{r}</p>)}</div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        {(['kritis', 'waspada', 'baik'] as const).map(s => <button key={s} className={'fchip' + (fokus === s ? ' on' : '')} style={{ ['--c' as any]: SC[s] }} onClick={() => setFokus(fokus === s ? '' : s)}>{TL[s]} <b>{jml(s)}</b></button>)}
        <span className="text-[11px] text-slate-400">{kem === undefined ? 'Memuat data kemarin…' : h.adaKemarin ? 'Dibandingkan dengan data kemarin' : 'Data kemarin tidak tersedia — perbandingan harian dilewati'}</span>
        <span className="flex-1" /><button className="pbtn" onClick={sal} title="Salin analisis singkat, siap tempel ke WhatsApp">{salin ? <Check size={14} /> : <Copy size={14} />}{salin ? 'Tersalin' : 'Salin analisis (WhatsApp)'}</button>
      </div></section>
    <div className="la-grid">{tampil.map(x => <Kartu key={x.id} x={x} />)}</div>
    <p className="text-[10px] text-slate-500 mt-3">Cara baca: "laju waktu" = persentase hari yang sudah lewat di bulan ini; bagian dinilai <b>sesuai jalur</b> bila persentase loading tidak lebih dari 5 poin di bawah laju waktu. Angka bulan berjalan mengikuti sheet DASHBOARD bila tersedia; rincian per PLTU dari sheet bulanan. Dihitung otomatis di perangkat Anda.</p>
  </div>
}

function Kartu({ x }: { x: Bagian }) {
  const c = SC[x.status]
  return <article className="la-card" style={{ ['--c' as any]: c }}>
    <header className="la-h"><span className="la-sl">Slide {x.slide}</span><h3>{x.judul}</h3><span className="la-st">{x.status === 'baik' ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}{TL[x.status]}</span></header>
    <p className="la-head">{x.headline}</p>
    <div className="la-kpi">{x.angka.map(a => <div key={a.l}><span>{a.l}</span><b style={a.tone ? { color: TC[a.tone] } : undefined}>{a.v}</b>{a.sub && <i>{a.sub}</i>}</div>)}</div>
    <div className="la-sec"><h4><TrendingUp size={12} /> Analisis</h4><ul>{x.poin.map(p => <li key={p}>{p}</li>)}</ul></div>
    {x.perhatian.length > 0 && <div className="la-sec"><h4><ListChecks size={12} /> Perlu diperhatikan</h4><ul className="la-att">{x.perhatian.map(p => <li key={p.nama + p.ket}><i style={{ background: TC[p.tone] }} /><b>{p.nama}</b><span>{p.ket}</span></li>)}</ul></div>}
    <div className="la-sec la-rek"><h4><Lightbulb size={12} /> Rekomendasi</h4><ol>{x.rekom.map(r => <li key={r}>{r}</li>)}</ol></div>
  </article>
}
