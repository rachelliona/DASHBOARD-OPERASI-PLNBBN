import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Anchor, Check, CheckCircle2, ChevronDown, Copy, FileText, Lightbulb, ListChecks, PackageCheck, Ship as ShipIc, Sparkles, TrendingUp, Truck } from 'lucide-react'
import { analisisPasokan } from '../domain/analis'
import { briefing, konteksMusim, namaKapal, perubahan, tindakanHariIni, type Peristiwa, type Tindakan } from '../domain/harian'
import { useDetail } from '../components/Detail'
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
export default function LaporanAnalisis({ b, rows, mode = 'hari' }: { b: string; rows: any[]; mode?: 'hari' | 'bagian' }) {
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
  const ref = Date.parse(tgl + 'T12:00:00Z') + (asOf ? 0 : (Date.now() + 7 * 36e5) % 864e5 - 12 * 36e5)
  const va = useMemo(() => ships.length ? analisisPasokan({ bulan: b, months: months as any, ref }) : null, [b, ships, months, ref])
  const ev = useMemo(() => kem ? perubahan(ships, kem) : null, [ships, kem])
  const tin = useMemo(() => tindakanHariIni(ships, ref, va), [ships, ref, va])
  const brief = useMemo(() => h ? briefing({ bulan: b, bulanIdx: h.pos.bulanIdx, hariKe: h.pos.hariKe, hari: h.pos.hari, berjalan: h.pos.berjalan, pBl: h.pos.pBl, laju: h.laju, kebutuhan: h.pos.keb, bl: h.pos.bl, ev, tindakan: tin, va, wilayahTerlemah: h.wilayahTerlemah, jam: new Date(Date.now() + 7 * 36e5).getUTCHours() }) : null, [h, ev, tin, va, b])
  const [semuaT, setSemuaT] = useState(false); const det = useDetail()
  if (!h || !brief) return <div className="gcard"><p className="text-xs">Data shipment bulan ini belum tersedia untuk dianalisis.</p></div>
  const kapalList = (judul: string, ls: { s: Ship; ket: string }[]) => det.open({ variant: 'drawer', wide: true, title: judul, sub: `${ls.length} kapal`, table: { head: ['Kapal', 'PLTU', 'Mitra', 'Keterangan'], rows: ls.map(x => [namaKapal(x.s), x.s.plant, x.s.mitraReal || '—', x.ket]) } })
  const teksBrief = [brief.salam, ...brief.paragraf, brief.penutup].join('\n\n')
  const sal = async () => { try { await navigator.clipboard.writeText(teksBrief + '\n\n' + (tin.length ? '*Tindakan hari ini:*\n' + tin.slice(0, 6).map((t, i) => `${i + 1}. ${t.judul} — ${t.aksi}`).join('\n') + '\n\n' : '') + teksWa(h, b)); setSalin(true); setTimeout(() => setSalin(false), 2200) } catch { /* abaikan */ } }
  const jml = (s: string) => h.bagian.filter(x => x.status === s).length
  const tampil = fokus ? h.bagian.filter(x => x.status === fokus) : h.bagian
  return <div className="la">
    <section className="va-exec">
      <div className="va-exec-h"><Sparkles size={16} /> Ringkasan analisis · data per {h.tanggal} · diperbarui otomatis setiap data sheet berubah</div>
      <div className="va-exec-t">{h.ringkasan.map((r, i) => <p key={i}>{r}</p>)}</div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        {mode === 'bagian' && (['kritis', 'waspada', 'baik'] as const).map(s => <button key={s} className={'fchip' + (fokus === s ? ' on' : '')} style={{ ['--c' as any]: SC[s] }} onClick={() => setFokus(fokus === s ? '' : s)}>{TL[s]} <b>{jml(s)}</b></button>)}
        <span className="text-[11px] text-slate-400">{kem === undefined ? 'Memuat data kemarin…' : h.adaKemarin ? 'Dibandingkan dengan data kemarin' : 'Data kemarin tidak tersedia — perbandingan harian dilewati'}</span>
        <span className="flex-1" /><button className="pbtn" onClick={sal} title="Salin analisis singkat, siap tempel ke WhatsApp">{salin ? <Check size={14} /> : <Copy size={14} />}{salin ? 'Tersalin' : 'Salin analisis (WhatsApp)'}</button>
      </div></section>
    {mode === 'hari' && <><div className="la-top">
      <section className="la-brief"><div className="va-exec-h"><Sparkles size={15} /> Briefing hari ini</div><p className="la-salam">{brief.salam}</p>{brief.paragraf.map((p, i) => <p key={i}>{p}</p>)}<p className="opacity-70">{brief.penutup}</p></section>
      <section className="la-tin"><div className="va-exec-h" style={{ color: '#fda4af' }}><ListChecks size={15} /> Tindakan hari ini ({tin.length})</div>
        {tin.length === 0 ? <p className="text-xs text-emerald-300">Tidak ada hal mendesak.</p> : <ol>{(semuaT ? tin : tin.slice(0, 6)).map((t, i) => <TinItem key={i} t={t} buka={() => t.kapal && kapalList(t.judul, t.kapal.map(s => ({ s, ket: s.stage ?? '' })))} />)}</ol>}
        {tin.length > 6 && <button className="va-link" onClick={() => setSemuaT(!semuaT)}><ChevronDown size={12} /> {semuaT ? 'Ringkas' : `${tin.length - 6} tindakan lain`}</button>}</section>
    </div>
    {ev && <section className="la-ev">{ev.map(e => <button key={e.k} className="la-evb" disabled={!e.kapal.length} onClick={() => kapalList(`${e.label} sejak kemarin`, e.kapal)}><span className="la-evi">{IK[e.k]}</span><span><b>{e.kapal.length}</b> {e.label.toLowerCase()}</span>{e.mt > 0 && <i>{Math.round(e.mt).toLocaleString('id-ID')} MT</i>}</button>)}</section>}
    {konteksMusim(h.pos.bulanIdx, h.pos.hariKe).length > 1 && <div className="la-musim">{konteksMusim(h.pos.bulanIdx, h.pos.hariKe).slice(1).map(k => <span key={k}>🌦 {k}</span>)}</div>}
    </>}
    {mode === 'bagian' && <div className="la-grid">{tampil.map(x => <Kartu key={x.id} x={x} />)}</div>}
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

const IK: Record<Peristiwa['k'], JSX.Element> = { si: <FileText size={15} />, muat: <PackageCheck size={15} />, berangkat: <ShipIc size={15} />, tiba: <Anchor size={15} />, bongkar: <Truck size={15} /> }
const PRC = { 1: '#fb7185', 2: '#fbbf24', 3: '#38bdf8' }
function TinItem({ t, buka }: { t: Tindakan; buka: () => void }) {
  return <li className="la-ti" style={{ ['--c' as any]: PRC[t.pr] }}><div><b>{t.judul}</b><span className="la-tk">{t.ket}{t.wilayah !== 'Semua' ? ` · ${t.wilayah}` : ''}</span><span className="la-ta">→ {t.aksi}</span></div>{t.kapal && t.kapal.length > 0 && <button className="va-link" onClick={buka}>{t.kapal.length} kapal</button>}</li>
}
