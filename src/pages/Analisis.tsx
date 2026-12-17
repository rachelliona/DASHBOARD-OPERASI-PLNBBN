import { useMemo, useState } from 'react'
import { Brain, Download, History, LineChart, Search, Sparkles } from 'lucide-react'
import { useDetail } from '../components/Detail'
import { analisisPasokan, type Kat, type Temuan } from '../domain/analis'
import { pdfAnalis } from '../domain/analisPdf'
import type { Ship } from '../domain/monthly'
import { Clock, Anchor, Ship as ShipIc, ChevronDown, Lightbulb } from 'lucide-react'
import { Card, Empty, PageHead } from '../components/ui'
import { useBulan, useCmp } from './useBulan'
import { useStore } from '../store'
import { SEV_COLOR, buildInsights, todayRef, Insight } from '../domain/insight'
import { fmtNum } from '../domain/format'
import { REGIONS } from '../domain/status'
import { regionOf } from '../domain/monthly'
type G = 'telat' | 'muat' | 'antre'
const GR: { k: G; t: string; s: string; icon: any; c: string }[] = [
  { k: 'telat', t: 'Keterlambatan shipment', s: 'Lewat ETA Rakor atau pelayaran tertahan', icon: Clock, c: '#fb7185' },
  { k: 'muat', t: 'Lama pemuatan', s: 'Sandar, mulai muat, dan selesai muat lebih lama dari biasanya', icon: ShipIc, c: '#f59e0b' },
  { k: 'antre', t: 'Tiba & bongkar', s: 'Tiba tapi belum bongkar, atau bongkar lebih lama dari biasanya', icon: Anchor, c: '#a78bfa' }]
const f1 = (n: number) => fmtNum(Math.round(n * 10) / 10, 1)
function PerKapal({ b, md, bulanIdx }: { b: string; md: ReturnType<typeof useBulan>['md']; bulanIdx: number }) {
  const { asOf, all } = useStore(); const [g, setG] = useState<G>('telat'); const [reg, setReg] = useState(''); const [lim, setLim] = useState(10); const [open, setOpen] = useState<string | null>(null)
  const { cmp, ui: cmpUi } = useCmp(); const ref = asOf ? Date.parse(asOf) : todayRef()
  const out = useMemo(() => md ? buildInsights({ ships: md.ships, ref, bulanIdx, base: all?.ships, cmp }) : null, [md, ref, bulanIdx, all, cmp])
  if (!md || !out) return <Empty />
  const kapal = new Map(md.ships.map(s => [s.id, s.tbbg.split(';')[0].trim() || (s.si ? 'SI ' + s.si : '')]))
  const inReg = (i: Insight) => !reg || (i.pltu && regionOf(i.pltu) === reg)
  const by = (k: G) => out.list.filter(i => i.grp === k && inReg(i))
  const vis = by(g); const cur = GR.find(x => x.k === g)!
  const info = (k: G) => { const l = by(k); const mx = Math.max(0, ...l.filter(i => !i.id.startsWith('q-')).map(i => i.hari ?? 0)); return { n: l.length, tinggi: l.filter(i => i.sev === 'tinggi').length, mx } }
  const chip = (i: Insight) => i.id.startsWith('q-') ? `${i.hari} kapal` : i.hari != null ? (i.id.startsWith('eta-') ? '+' : '') + f1(i.hari) + ' hari' : ''
  return <>
    <div className="flex flex-wrap items-center gap-2 mb-3 text-xs no-print">{cmpUi}<select aria-label="Wilayah" value={reg} onChange={e => { setReg(e.target.value); setLim(10) }}><option value="">Semua wilayah</option>{REGIONS.map(r => <option key={r}>{r}</option>)}</select></div>
    <div className="an-tabs">{GR.map(x => { const i = info(x.k); const Ic = x.icon; return <button key={x.k} className={'an-tab' + (g === x.k ? ' on' : '')} style={{ ['--c' as any]: x.c }} onClick={() => { setG(x.k); setLim(10); setOpen(null) }}>
      <Ic size={18} /><span className="an-n">{i.n}</span><span className="an-l">{x.t}</span><span className="an-s">{i.n === 0 ? 'Tidak ada' : `${i.tinggi} prioritas tinggi${i.mx ? ` · terlama ${f1(i.mx)} hari` : ''}`}</span></button> })}</div>
    <Card title={cur.t} right={<span className="text-[11px] opacity-60">{cur.s}</span>}>
      {vis.length === 0 ? <p className="text-xs text-emerald-300">Tidak ada temuan pada kategori ini.</p> : <div className="an-list">{vis.slice(0, lim).map(i => { const o = open === i.id
        return <div key={i.id} className={'an-row' + (o ? ' on' : '')} style={{ ['--c' as any]: SEV_COLOR[i.sev] }}>
          <button className="an-head" onClick={() => setOpen(o ? null : i.id)} aria-expanded={o}>
            <span className="an-main"><b>{i.pltu ?? '—'}</b>{kapal.get(i.ship ?? '') ? <span className="an-v"> · {kapal.get(i.ship ?? '')}</span> : null}<span className="an-j">{i.judul}</span></span>
            {chip(i) && <span className="an-chip">{chip(i)}</span>}<ChevronDown size={15} className="an-chev" /></button>
          {o && <div className="an-body"><p>{i.detail}</p><p className="an-sol"><Lightbulb size={13} /><span><b>Tindak lanjut:</b> {i.solusi}</span></p></div>}</div> })}</div>}
      {vis.length > lim && <button className="btn rounded-lg px-3 py-1 text-xs mt-3" onClick={() => setLim(lim + 20)}>Tampilkan lebih banyak ({vis.length - lim})</button>}
      <p className="text-[10px] text-slate-500 mt-3">Dugaan dari tanggal milestone dan catatan sheet, bukan penyebab terkonfirmasi. "Terlalu lama" = melewati P75 durasi tahap itu pada seluruh shipment; toleransi ETA 1 hari.</p></Card>
  </>
}

const KAT_L: Record<Kat, string> = { tahap: 'Hambatan tahap', pasokan: 'Risiko pasokan', telat: 'Ketepatan ETA', mitra: 'Kinerja mitra', data: 'Kualitas data' }
const SEVC: Record<string, string> = { tinggi: '#fb7185', sedang: '#fbbf24', rendah: '#38bdf8' }
const mtf = (n: number) => fmtNum(Math.round(n)) + ' MT'
export default function Analisis() {
  const { months, monthly, bulanAktif, asOf } = useStore(); const { b, bar, md, bulanIdx } = useBulan()
  const [tab, setTab] = useState<'va' | 'kapal'>('va'); const [reg, setReg] = useState(''); const [lebih, setLebih] = useState(false); const [buka, setBuka] = useState<Set<string>>(new Set()); const [pAll, setPAll] = useState(false)
  const det = useDetail(); const ref = asOf ? Date.parse(asOf) : todayRef()
  const hasil = useMemo(() => { if (!md) return null; const m: Record<string, { ships: Ship[] }> = { ...months }; if (monthly) m[bulanAktif] = monthly; m[b] = md; return analisisPasokan({ bulan: b, months: m, ref, wilayah: reg || undefined }) }, [md, months, monthly, bulanAktif, b, ref, reg])
  const lihatKapal = (t: Temuan) => det.open({ variant: 'drawer', wide: true, title: t.judul, sub: `${t.bukti.length} kapal · ${KAT_L[t.kat]}`, color: SEVC[t.sev],
    table: { head: ['Kapal', 'PLTU', 'Mitra', 'Pelabuhan muat', 'Keterangan'], rows: t.bukti.slice(0, 200).map(x => [kapalTxt(x.s), x.s.plant, x.s.mitraReal || '—', x.s.jetty || '—', x.ket]) } })
  const lihatTren = (t: Temuan) => t.tren && det.open({ variant: 'drawer', title: t.tren.judul, color: SEVC[t.sev], trend: { title: t.tren.judul, labels: t.tren.labels, data: t.tren.data, unit: t.tren.unit, color: SEVC[t.sev], ref: t.tren.normal != null ? [{ v: t.tren.normal, l: `normal ${fmtNum(t.tren.normal, 1)}` }] : undefined }, note: t.kasusTeks ?? undefined })
  const toggle = (id: string) => setBuka(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const head = <PageHead icon={Brain} color="#a78bfa" title="Analisis" month={`${b} 2026`} sub="Analis Virtual Pasokan: membaca pola seluruh shipment 2026, membandingkan dengan kasus sebelumnya, lalu menyimpulkan dampak dan rekomendasi." right={tab === 'va' && hasil ? <button className="pbtn" onClick={() => pdfAnalis(hasil, reg, new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' }) + ' WIB')}><Download size={14} /> Unduh analisis (PDF)</button> : undefined} />
  const tabs = <div className="flex flex-wrap items-center gap-2 mb-3 no-print"><div className="seg">{([['va', 'Analis Virtual'], ['kapal', 'Per kapal']] as const).map(([k, l]) => <button key={k} className={'seg-b' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{k === 'va' ? <Sparkles size={13} /> : <ShipIc size={13} />} {l}</button>)}</div>
    {tab === 'va' && <select aria-label="Wilayah" value={reg} onChange={e => setReg(e.target.value)}><option value="">Semua wilayah</option>{REGIONS.map(r => <option key={r}>{r}</option>)}</select>}</div>
  if (tab === 'kapal') return <>{head}{bar}{tabs}<PerKapal b={b} md={md} bulanIdx={bulanIdx} /></>
  if (!md || !hasil) return <>{head}{bar}<Empty /></>
  const utama = hasil.temuan.filter(t => t.kat !== 'data'), dat = hasil.temuan.find(t => t.kat === 'data')
  const tampil = lebih ? utama : utama.slice(0, 6), tinggi = utama.filter(t => t.sev === 'tinggi')
  const kapalKena = new Set(utama.filter(t => t.sev !== 'rendah').flatMap(t => t.bukti.map(x => x.s.id))).size
  const pr = hasil.total.rencana ? (hasil.berjalan ? hasil.total.proyeksi : hasil.total.real) / hasil.total.rencana : null
  return <>{head}{bar}{tabs}
    <section className="va-exec">
      <div className="va-exec-h"><Sparkles size={16} /> Ringkasan eksekutif</div>
      <div className="va-exec-t">{hasil.ringkasan.map((r, i) => <p key={i}>{r}</p>)}</div>
      <div className="va-kpi">
        <div><span>Temuan prioritas tinggi</span><b style={{ color: SEVC.tinggi }}>{tinggi.length}</b></div>
        <div><span>Total temuan</span><b>{utama.length}</b></div>
        <div><span>Kapal terdampak (tinggi & sedang)</span><b>{kapalKena}</b></div>
        {pr != null && <div><span>{hasil.berjalan ? 'Proyeksi akhir bulan' : 'Realisasi vs rencana'}</span><b style={{ color: pr >= 0.95 ? '#34d399' : pr >= 0.85 ? '#fbbf24' : '#fb7185' }}>{Math.round(pr * 100)}%</b></div>}
      </div></section>
    {utama.length === 0 ? <Card><p className="text-sm text-emerald-300">Tidak ada pola masalah berarti di {b}. Operasi berjalan sesuai pola normal 2026.</p></Card> :
    <div className="va-list">{tampil.map((t, i) => { const o = i < 3 || buka.has(t.id)
      return <article key={t.id} className={'va-card' + (o ? ' on' : '')} style={{ ['--c' as any]: SEVC[t.sev] }}>
        <button className="va-head" onClick={() => toggle(t.id)} aria-expanded={o} disabled={i < 3}>
          <span className="va-no">{i + 1}</span>
          <span className="va-tt"><span className="va-meta"><i className="va-sev">{t.sev}</i>{KAT_L[t.kat]}{t.wilayah.length === 1 ? ` · ${t.wilayah[0]}` : ''}</span><b>{t.judul}</b></span>
          <span className="va-angka">{t.angka}</span>{i >= 3 && <ChevronDown size={15} className="an-chev" />}</button>
        {o && <div className="va-body">
          <p className="va-ring">{t.ringkas}</p>
          <div className="va-grid">
            {t.pola.length > 0 && <div><h4><Search size={13} /> Pola yang terbaca</h4><ul>{t.pola.map(p => <li key={p}>{p}</li>)}</ul></div>}
            {t.kasusTeks && <div><h4><History size={13} /> Kasus serupa</h4><p>{t.kasusTeks}</p>{t.tren && <button className="va-link" onClick={() => lihatTren(t)}><LineChart size={12} /> Lihat tren per bulan</button>}</div>}
            <div className="va-rek"><h4><Lightbulb size={13} /> Rekomendasi</h4><ol>{t.rekom.map(r => <li key={r}>{r}</li>)}</ol></div>
          </div>
          <div className="va-foot"><span>{t.dampak.kapal} kapal{t.dampak.mt ? ` · ${mtf(t.dampak.mt)}` : ''}{t.dampak.hari ? ` · ±${fmtNum(Math.round(t.dampak.hari))} hari tambahan` : ''}{t.dampak.pltu.length ? ` · ${t.dampak.pltu.length} PLTU` : ''}</span>{t.bukti.length > 0 && <button className="va-link" onClick={() => lihatKapal(t)}><ShipIc size={12} /> Lihat {t.bukti.length} kapal (bukti)</button>}</div>
        </div>}</article> })}
      {utama.length > 6 && <button className="pbtn self-start" onClick={() => setLebih(!lebih)}>{lebih ? 'Tampilkan 6 teratas saja' : `Tampilkan ${utama.length - 6} temuan lain`}</button>}</div>}
    {hasil.prognosa.length > 0 && <Card title={hasil.berjalan ? 'Prognosa akhir bulan per PLTU' : 'Realisasi per PLTU'} right={<span className="text-[11px] opacity-60">{hasil.berjalan ? 'Realisasi + kapal yang diperkirakan tuntas bongkar sebelum akhir bulan' : 'Diurutkan dari pencapaian terendah'}</span>}>
      <div className="overflow-x-auto"><table className="dt va-prog"><thead><tr><th className="text-left">PLTU</th><th className="text-left">Wilayah</th><th>Rencana</th><th>Realisasi</th>{hasil.berjalan && <th>Dalam proses</th>}{hasil.berjalan && <th>Proyeksi</th>}<th className="text-left" style={{ minWidth: 160 }}>Capaian</th></tr></thead>
        <tbody>{(pAll ? hasil.prognosa : hasil.prognosa.slice(0, 12)).map(p => { const c = p.pct >= 0.95 ? '#34d399' : p.pct >= 0.85 ? '#fbbf24' : '#fb7185'
          return <tr key={p.pltu}><td className="text-left font-semibold">{p.pltu}</td><td className="text-left opacity-70">{p.wilayah}</td><td>{fmtNum(Math.round(p.rencana))}</td><td>{fmtNum(Math.round(p.real))}</td>{hasil.berjalan && <td>{fmtNum(Math.round(p.jalan))}</td>}{hasil.berjalan && <td className="font-semibold">{fmtNum(Math.round(p.proyeksi))}</td>}
            <td className="text-left"><div className="va-bar"><i style={{ width: Math.min(100, p.pct * 100) + '%', background: c }} /></div><span style={{ color: c }} className="text-[11px] font-bold">{Math.round(p.pct * 100)}%</span></td></tr> })}</tbody></table></div>
      {hasil.prognosa.length > 12 && <button className="btn rounded-lg px-3 py-1 text-xs mt-2" onClick={() => setPAll(!pAll)}>{pAll ? 'Ringkas' : `Tampilkan semua (${hasil.prognosa.length})`}</button>}</Card>}
    {dat && <div className="va-data"><b>{dat.judul}.</b> {dat.pola.join(' ')} {dat.bukti.length > 0 && <button className="va-link" onClick={() => lihatKapal(dat)}>Lihat daftar</button>}</div>}
    <p className="text-[10px] text-slate-500 mt-3">Cara kerja: {hasil.dasar} "Normal" = median durasi tahap di lokasi yang sama sepanjang 2026; temuan muncul bila bulan ini ≥1,5× normal dan minimal 3 kapal. Kasus serupa = bulan lain dengan pola yang sama di lokasi yang sama. Dihitung otomatis di perangkat Anda, tanpa layanan AI luar — setiap kesimpulan dapat ditelusuri ke daftar kapal buktinya.</p>
  </>
}
const kapalTxt = (s: Ship) => (s.tbbg.split(';')[0].trim() || (s.si ? 'SI ' + s.si : s.id)).slice(0, 44)
