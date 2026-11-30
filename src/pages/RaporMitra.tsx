import { useEffect, useMemo, useState } from 'react'
import { Award, Download } from 'lucide-react'
import { Card, Kpi, PageHead } from '../components/ui'
import { useDetail } from '../components/Detail'
import { TabelCari } from '../components/TabelCari'
import { useStore } from '../store'
import { useSI, siActions } from '../si/store'
import { useKontrak } from '../kontrakStore'
import { useAuth } from '../auth'
import { isAdmin } from '../config/nav'
import { cfgBaca, cfgSimpan } from '../si/store'
import { cachedSheet, freshSheet } from '../domain/sheetCache'
import { parseKualitas } from '../domain/kualitas'
import { DATA_URL, SPEC_URL, STD_CADANGAN, nilai, parseStd } from '../domain/reject'
import { BB_DOC_URL, parseBbDocs, rekapBb } from '../domain/odsBatubara'
import { BOBOT_AWAL, Bobot, Komponen, RaporMitra as RM, hitungRapor } from '../domain/rapor'
import type { Ship } from '../domain/monthly'

const GR: Record<string, string> = { A: '#22c55e', B: '#38bdf8', C: '#f59e0b', D: '#f87171', '—': '#64748b' }
const KOMP: [Komponen, string, string][] = [['laycan', 'Ketepatan laycan', '#38bdf8'], ['kualitas', 'Kualitas', '#a855f7'], ['realisasi', 'Realisasi vs kontrak', '#22c55e'], ['hutang', 'Hutang BBN (info)', '#f59e0b']]
const rpM = (n: number) => 'Rp ' + (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M'
const nf = (v: number | null | undefined, d = 0) => v == null || !isFinite(v) ? '—' : v.toLocaleString('id-ID', { maximumFractionDigits: d })
const tgl = (t: number) => new Date(t).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', timeZone: 'Asia/Jakarta' })

function Radar({ x }: { x: RM }) {
  const v = KOMP.map(([k]) => (x[k].skor ?? 0) / 100); const c = 110, r = 80, pt = (i: number, f: number) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 4; return [c + r * f * Math.cos(a), c + r * f * Math.sin(a)] }
  return <svg viewBox="0 0 220 220" className="w-56 h-56 mx-auto">{[0.25, 0.5, 0.75, 1].map(f => <polygon key={f} points={KOMP.map((_, i) => pt(i, f).join(',')).join(' ')} fill="none" stroke="currentColor" strokeOpacity=".15" />)}
    <polygon points={v.map((f, i) => pt(i, f).join(',')).join(' ')} fill={GR[x.grade]} fillOpacity=".3" stroke={GR[x.grade]} strokeWidth="2" />
    {KOMP.map(([k, l], i) => { const [px, py] = pt(i, 1.22); return <text key={k} x={px} y={py} textAnchor="middle" dominantBaseline="middle" fontSize="9.5" fill="currentColor" opacity=".8">{l.split(' ')[0]} {x[k].skor ?? '—'}</text> })}</svg>
}

export default function RaporMitra() {
  const dt = useDetail(); const { months, all } = useStore() as any; const si = useSI().rows; const { rows: kontrak } = useKontrak(); const { user } = useAuth(); const admin = isAdmin(user)
  const [q, setQ] = useState<{ s: any; reject: boolean }[]>([]); const [ods, setOds] = useState<any[]>([]); const [bobot, setBobot] = useState<Bobot>(BOBOT_AWAL); const [msg, setMsg] = useState(''); const [muat, setMuat] = useState(true)
  useEffect(() => { if (!si.length) void siActions.tarik().catch(() => undefined) }, [])
  useEffect(() => { void cfgBaca<Bobot>('rapor').then(b => { if (b) setBobot({ ...BOBOT_AWAL, ...b }) }) }, [])
  useEffect(() => { (async () => {
    try { const [a, s] = await Promise.all([cachedSheet('KUALITAS').then(c => c ?? freshSheet('KUALITAS', DATA_URL, 600000)), cachedSheet('SPEC-KUALITAS').then(c => c ?? freshSheet('SPEC-KUALITAS', SPEC_URL, 600000)).catch(() => null)])
      const std = s ? parseStd(s.t) : []; const sp = std.length >= 5 ? std : STD_CADANGAN; setQ(parseKualitas(a.t).map(x => ({ s: x, reject: !!nilai(x, sp)?.reject })).filter(x => x.s.gcvU != null)) } catch { /* kualitas tidak wajib */ }
    try { const d = await cachedSheet('ODSBB-DOC').then(c => c ?? freshSheet('ODSBB-DOC', BB_DOC_URL, 600000)); setOds(rekapBb(parseBbDocs(d.t))) } catch { /* hutang tidak wajib */ }
    setMuat(false) })() }, [])
  const ships: Ship[] = useMemo(() => { const bln = Object.values((months ?? {}) as Record<string, { ships: Ship[] }>).flatMap(m => m?.ships ?? []); const xs = (bln.length ? bln : all?.ships ?? []) as Ship[]; const seen = new Set<string>(); return xs.filter(s => !seen.has(s.id) && seen.add(s.id)) }, [months, all])
  const rap = useMemo(() => hitungRapor({ ships, si, kualitas: q, ods, kontrak, bobot, now: Date.now() }), [ships, si, q, ods, kontrak, bobot])
  const dinilai = rap.filter(x => x.skor != null); const rata = dinilai.length ? Math.round(dinilai.reduce((a, x) => a + x.skor!, 0) / dinilai.length) : null
  const buka = (x: RM) => dt.open({ variant: 'drawer', wide: true, title: `${x.nama} (${x.kode})`, sub: `${x.ship} shipment · ${nf(x.volume)} MT · grade ${x.grade}`, color: GR[x.grade],
    stats: [{ l: 'Skor total', v: x.skor != null ? String(x.skor) : '—', c: GR[x.grade] }, ...KOMP.map(([k, l, c]) => ({ l, v: x[k].skor != null ? String(x[k].skor) : '—', c }))],
    body: <div className="grid md:grid-cols-[240px_1fr] gap-4 items-start text-[12.5px]"><Radar x={x} /><div className="space-y-2">
      <div><b style={{ color: '#38bdf8' }}>Ketepatan laycan:</b> {x.laycan.tepat} tepat · {x.laycan.telat} telat (tiba di pelabuhan muat lewat 1 hari dari laycan SI).</div>
      <div><b style={{ color: '#a855f7' }}>Kualitas:</b> {x.kualitas.dinilai} shipment ber-CoA · {x.kualitas.reject} melewati batas spesifikasi (indikasi reject) · rata-rata penurunan GCV {nf(x.kualitas.turunRata)} kcal/kg.</div>
      <div><b style={{ color: '#22c55e' }}>Realisasi vs kontrak:</b> {nf(x.realisasi.real)} MT dari target berjalan {nf(x.realisasi.target)} MT ({nf(x.realisasi.persen)}%) · kontrak aktif {nf(x.realisasi.kontrak)} MT/tahun.</div>
      <div><b style={{ color: '#f59e0b' }}>Hutang BBN ke mitra:</b> {x.hutang.total ? `${rpM(x.hutang.total)} · overdue ${rpM(x.hutang.overdue)}` : 'tidak ada'} (informasi, bobot {bobot.hutang}%).</div></div></div>,
    table: x.laycan.contoh.length ? { head: ['SI', 'Kapal', 'Batas laycan', 'Tiba POL', 'Telat (hari)'], align: ['l', 'l', 'l', 'l', 'r'], rows: x.laycan.contoh.map(c => [c.si, c.kapal.slice(0, 40), tgl(c.batas), tgl(c.tiba), nf(c.telatHari, 1)]) } : undefined,
    note: 'Skor total = rata-rata berbobot komponen yang punya data (minimal 2 komponen dan 3 shipment). Grade: A ≥ 85, B ≥ 70, C ≥ 55, D < 55. Indikasi reject memakai batas spesifikasi per mitra (bukan status reject resmi).' })
  const pop = (title: string, xs: RM[], c: string) => dt.open({ variant: 'modal', wide: true, title, sub: `${xs.length} mitra`, color: c, table: xs.length ? { head: ['Mitra', 'Grade', 'Skor', 'Laycan', 'Kualitas', 'Realisasi', 'Shipment'], align: ['l', 'l', 'r', 'r', 'r', 'r', 'r'], rows: xs.map(x => [<button className="underline decoration-dotted text-left" onClick={() => buka(x)}>{x.nama}</button>, <span style={{ color: GR[x.grade] }}>{x.grade}</span>, nf(x.skor), nf(x.laycan.skor), nf(x.kualitas.skor), nf(x.realisasi.skor), x.ship]) } : undefined })
  const tabel = useMemo(() => ({ head: ['#', 'Mitra', 'Kode', 'Grade', 'Skor', 'Laycan', 'Kualitas', 'Realisasi', 'Hutang (info)', 'Shipment', 'Volume (MT)', 'Indikasi reject', 'Telat laycan'], align: ['r', 'l', 'l', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'] as ('l' | 'r')[],
    rows: rap.map((x, i) => [i + 1, <b>{x.nama}</b>, x.kode, <span className="ais-chip" style={{ ['--c' as any]: GR[x.grade] }}>{x.grade}</span>, <b>{nf(x.skor)}</b>, nf(x.laycan.skor), nf(x.kualitas.skor), nf(x.realisasi.skor), nf(x.hutang.skor), x.ship, nf(x.volume), x.kualitas.dinilai ? `${x.kualitas.reject}/${x.kualitas.dinilai}` : '—', x.laycan.tepat + x.laycan.telat ? `${x.laycan.telat}/${x.laycan.tepat + x.laycan.telat}` : '—']) }), [rap])
  const unduh = () => { const h = ['Mitra', 'Kode', 'Grade', 'Skor', 'Laycan', 'Kualitas', 'Realisasi', 'Hutang', 'Shipment', 'Volume MT', 'Reject', 'CoA dinilai', 'Laycan tepat', 'Laycan telat']; const csv = [h, ...rap.map(x => [x.nama, x.kode, x.grade, x.skor ?? '', x.laycan.skor ?? '', x.kualitas.skor ?? '', x.realisasi.skor ?? '', x.hutang.skor ?? '', x.ship, Math.round(x.volume), x.kualitas.reject, x.kualitas.dinilai, x.laycan.tepat, x.laycan.telat])].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = `rapor-mitra-${new Date().toISOString().slice(0, 10)}.csv`; a.click() }
  const top = dinilai.slice(0, 10), bawah = [...dinilai].reverse().slice(0, 10)
  const BarL = ({ xs }: { xs: RM[] }) => <div className="space-y-1.5">{xs.map(x => <button key={x.kode} className="block w-full text-left" onClick={() => buka(x)}><div className="flex justify-between text-[11.5px] gap-2"><span className="truncate">{x.nama}</span><b className="num" style={{ color: GR[x.grade] }}>{x.skor} · {x.grade}</b></div><div className="flex h-2 rounded-full overflow-hidden bg-white/10">{KOMP.filter(([k]) => bobot[k] > 0 && x[k].skor != null).map(([k, , c]) => <i key={k} style={{ flex: (x[k].skor ?? 0) * bobot[k], background: c }} title={`${k}: ${x[k].skor}`} />)}</div></button>)}{!xs.length && <p className="text-xs text-slate-400">Belum ada mitra yang cukup data.</p>}</div>
  return <div className="space-y-4">
    <PageHead icon={Award} color="#22c55e" title="Rapor Mitra" sub={<>Skor gabungan per mitra tambang: ketepatan laycan, kualitas, realisasi vs kontrak (+ hutang BBN sebagai info) · bahan evaluasi & Vendor Gathering{muat ? ' · memuat data kualitas & hutang…' : ''}</>} right={<button className="pbtn" onClick={unduh}><Download size={13} /> Unduh CSV</button>} />
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      <Kpi label="Mitra dinilai" value={String(dinilai.length)} accent="#22c55e" note={`dari ${rap.length} mitra`} onClick={() => pop('Mitra dinilai', dinilai, '#22c55e')} />
      <Kpi label="Rata-rata skor" value={rata != null ? String(rata) : '—'} accent="#38bdf8" note="semua mitra dinilai" onClick={() => pop('Semua mitra', rap, '#38bdf8')} />
      {(['A', 'B', 'C', 'D'] as const).map(g => <Kpi key={g} label={`Grade ${g}`} value={String(rap.filter(x => x.grade === g).length)} accent={GR[g]} note={g === 'A' ? '≥ 85' : g === 'B' ? '70–84' : g === 'C' ? '55–69' : '< 55 · perlu perhatian'} onClick={() => pop('Grade ' + g, rap.filter(x => x.grade === g), GR[g])} />)}
    </div>
    <div className="grid md:grid-cols-2 gap-3"><Card title="10 terbaik"><BarL xs={top} /></Card><Card title="10 terendah"><BarL xs={bawah} /></Card></div>
    <Card title="Peringkat semua mitra" right={<span className="text-[11px] text-slate-400">cari, pilih kolom, klik judul untuk urutkan, klik baris untuk rapor lengkap</span>}>
      <div className="overflow-x-auto"><TabelCari head={tabel.head} rows={tabel.rows} align={tabel.align} className="tbl-si tbl-grid w-full text-xs min-w-[1200px]" onRow={i => buka(rap[i])} /></div></Card>
    <Card title="Bobot penilaian" right={<span className="text-[11px] text-slate-400">{admin ? 'geser lalu simpan · berlaku untuk semua pengguna' : 'hanya admin yang bisa menyimpan'}</span>}>
      <div className="grid md:grid-cols-4 gap-4 text-[12.5px]">{KOMP.map(([k, l, c]) => <label key={k} className="block"><span className="flex justify-between"><span style={{ color: c }}>{l}</span><b>{bobot[k]}%</b></span><input type="range" min={0} max={60} step={5} value={bobot[k]} onChange={e => setBobot(b => ({ ...b, [k]: +e.target.value }))} className="w-full" /></label>)}</div>
      <div className="flex gap-2 items-center mt-2">{admin && <button className="fchip on" onClick={async () => { try { await cfgSimpan('rapor', bobot); setMsg('Tersimpan.') } catch (e: any) { setMsg(String(e?.message || e)) } }}>Simpan bobot</button>}<button className="fchip" onClick={() => setBobot(BOBOT_AWAL)}>Bawaan</button>{msg && <span className="text-amber-300 text-[11.5px]">{msg}</span>}</div>
      <p className="text-[11px] text-slate-400 mt-2">Laycan: tiba pelabuhan muat ≤ 1 hari setelah laycan SI. Kualitas: 60% bebas indikasi reject + 40% penurunan GCV. Realisasi: B/L tahun ini ÷ (volume kontrak aktif × porsi tahun berjalan). Hutang = kewajiban BBN ke mitra (bukan kinerja mitra), jadi bawaannya 0%.</p></Card>
  </div>
}
