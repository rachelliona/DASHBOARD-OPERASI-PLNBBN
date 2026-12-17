/** Tambahan halaman Kualitas: reject resmi (sheet Terkena Reject), peringkat sumber tambang & rute, COA bongkar H+5, data umpire, dokumen. */
import { useMemo, useState } from 'react'
import { ExternalLink, FileText, Download } from 'lucide-react'
import { Card, Kpi } from '../components/ui'
import { useDetail } from '../components/Detail'
import type { QShip } from '../domain/kualitas'
import { cariStd, type Std } from '../domain/reject'
import { grupParam, isUrl, UMPIRE_SHEET, type DataUmpire, type RejectShip, type Umpire } from '../domain/umpire'
import { pdfNcr, pdfVerifikasi, ncrDefault } from '../kualitas/formulir'
import { unduhNcrExcel } from '../kualitas/ncrExcel'

const nf = (n: number | null | undefined, d = 0) => n == null || !isFinite(n) ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })
const fd = (t: number | null) => t == null ? '—' : new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' }).format(t)
const avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null
const sd = (a: number[]) => { const m = avg(a); return m == null || a.length < 2 ? null : Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) }
const noSi = (s: string) => String(parseInt(s, 10))
const Tautan = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-300 hover:underline" onClick={e => e.stopPropagation()}>{children}<ExternalLink size={11} /></a>

/** Cocokkan shipment kualitas dengan daftar reject resmi lewat nomor SI (+ nama kapal bila SI dipakai beberapa kapal). */
export function cocokReject(s: QShip, rej: RejectShip[]) {
  const tok = new Set([...(s.siTok ?? []), ...(s.si ? s.si.split(/[;&,\s]+/).filter(Boolean).map(noSi) : [])]); if (!tok.size) return null
  const kand = rej.filter(r => r.si.split(/[;&,\s]+/).some(x => tok.has(noSi(x)))); if (kand.length <= 1) return kand[0] ?? null
  const kap = (s.tbbg || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10); return kand.find(r => r.kapal.toLowerCase().replace(/[^a-z0-9]/g, '').includes(kap)) ?? kand[0]
}

export function detailReject(dt: ReturnType<typeof useDetail>, r: RejectShip) {
  dt.open({ variant: 'modal', wide: true, title: r.kapal || r.si, sub: `SI ${r.si} · ${r.pltu} · ${r.st} · ${r.bulan}`, color: '#ef4444',
    stats: [{ l: 'Parameter reject', v: r.params.join(', '), c: '#f87171' }, { l: 'Progres', v: r.progress || '—' }, { l: 'Update', v: r.tglUpdate || '—' }],
    table: { head: ['Sampel', 'Tgl COA', 'Parameter', 'Nilai', 'Standar', 'Surveyor', 'Status', 'COA muat', 'COA bongkar'], align: ['l', 'l', 'l', 'r', 'l', 'l', 'l', 'l', 'l'],
      rows: r.rows.map(x => [x.sampel, x.tglCoa, x.param, x.skor, x.standar, x.surveyor, x.status, isUrl(x.fileMuat) ? <Tautan href={x.fileMuat}>Buka</Tautan> : (x.fileMuat || '—'), isUrl(x.fileBongkar) ? <Tautan href={x.fileBongkar}>Buka</Tautan> : (x.fileBongkar || '—')]) },
    note: 'Sumber: sheet Terkena Reject (Monitoring Kualitas PLN BBN 2026).' })
}

/** Poin 2 & 4: jumlah shipment aman dan reject resmi per parameter (COA bongkar). */
export function KpiReject({ ships, um, onShips }: { ships: QShip[]; um: DataUmpire | null; onShips: (t: string, rows: QShip[]) => void }) {
  const dt = useDetail()
  const v = useMemo(() => {
    const rej = um?.rej ?? []; const dinilai = ships.filter(s => s.gcvU != null)
    const kena = new Set<QShip>(); dinilai.forEach(s => { if (cocokReject(s, rej)) kena.add(s) })
    const per: Record<string, RejectShip[]> = {}; rej.forEach(r => r.params.map(grupParam).filter((x, i, a) => a.indexOf(x) === i).forEach(g => (per[g] = per[g] ?? []).push(r)))
    return { rej, aman: dinilai.filter(s => !kena.has(s)), per, dinilai }
  }, [ships, um])
  const daftar = (t: string, l: RejectShip[]) => dt.open({ variant: 'drawer', wide: true, title: t, sub: `${l.length} shipment · sheet Terkena Reject`, color: '#ef4444',
    body: <div className="dlg-sec"><h4>Klik untuk rincian & file COA</h4><div className="space-y-1">{l.map(r => <button key={r.key} type="button" onClick={() => detailReject(dt, r)} className="w-full text-left rounded-lg border border-white/10 px-3 py-2 hover:bg-white/5"><div className="flex justify-between gap-2"><b className="text-[13px]">{r.kapal || r.si}</b><span className="st-bad">{r.params.join(', ')}</span></div><div className="text-[11px] opacity-70">SI {r.si} · {r.pltu} · {r.st} · {r.bulan} · {r.progress || '—'}</div></button>)}{!l.length && <p className="text-xs opacity-70">Tidak ada.</p>}</div></div> })
  const P: [string, string][] = [['GCV', 'GCV (GAR)'], ['TM', 'TM'], ['Ash', 'Ash'], ['TS', 'TS'], ['HGI', 'HGI'], ['IDT', 'IDT']]
  const lain: string[] = [] // reject ukuran/sizing tidak ditampilkan sebagai kartu
  return <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
    <Kpi label="Shipment aman" value={nf(v.aman.length)} note={`dari ${nf(v.dinilai.length)} ber-COA bongkar`} accent="#059669" onClick={() => onShips('Shipment aman (tidak ada di daftar reject)', v.aman)} />
    <Kpi label="Shipment reject 2026" value={um ? nf(v.rej.length) : '…'} note="sheet Terkena Reject" accent="#dc2626" onClick={() => daftar('Shipment reject 2026', v.rej)} />
    {P.map(([k, l]) => <Kpi key={k} label={'Reject ' + l} value={um ? nf(v.per[k]?.length ?? 0) : '…'} note="shipment" accent="#b91c1c" onClick={() => daftar('Reject ' + l, v.per[k] ?? [])} />)}
    {lain.map(k => <Kpi key={k} label={'Reject ' + k} value={nf(v.per[k].length)} note="shipment" accent="#9f1239" onClick={() => daftar('Reject ' + k, v.per[k])} />)}
  </div>
}

/** Poin 5: sumber tambang terbaik = rata-rata (GCV muat − typical kontrak) paling tinggi. */
export function RankSumber({ ships, std, onShips }: { ships: QShip[]; std: Std[]; onShips: (t: string, rows: QShip[]) => void }) {
  const r = useMemo(() => { const m = new Map<string, { a: QShip[]; d: number[]; tip: number[] }>()
    ships.forEach(s => { const t = cariStd(std, s.mitra)?.tip?.gcv; if (!s.sumber || s.gcvL == null || t == null) return; const x = m.get(s.sumber) ?? { a: [], d: [], tip: [] }; x.a.push(s); x.d.push(s.gcvL - t); x.tip.push(t); m.set(s.sumber, x) })
    return [...m].map(([k, x]) => ({ k, a: x.a, n: x.a.length, sel: avg(x.d)!, gl: avg(x.a.map(s => s.gcvL!))!, tip: avg(x.tip)!, ok: x.d.filter(d => d >= 0).length })).filter(x => x.n >= 2).sort((a, b) => b.sel - a.sel) }, [ships, std])
  const mx = Math.max(1, ...r.map(x => Math.abs(x.sel)))
  return <Card title="Peringkat Sumber Tambang — GCV muat vs typical" right={<span className="text-[11px] text-slate-400">rata-rata selisih GCV muat − typical kontrak · min. 2 shipment</span>}>
    {r.length ? <div className="overflow-x-auto"><table className="tbl-si w-full text-xs min-w-[640px]"><thead><tr><th>#</th><th>Sumber tambang</th><th>Shipment</th><th>GCV muat</th><th>Typical</th><th>Selisih</th><th>≥ typical</th></tr></thead><tbody>
      {r.map((x, i) => <tr key={x.k} className="cursor-pointer" onClick={() => onShips(`${x.k}: GCV muat vs typical`, x.a)}><td>{i + 1}</td><td><b>{x.k}</b></td><td>{x.n}</td><td>{nf(x.gl)}</td><td>{nf(x.tip)}</td>
        <td><div className="flex items-center gap-2"><b style={{ color: x.sel >= 0 ? '#34d399' : '#f87171' }}>{x.sel > 0 ? '+' : ''}{nf(x.sel)}</b><div className="h-1.5 w-24 rounded bg-white/10 relative"><div className="absolute h-1.5 rounded" style={{ left: x.sel >= 0 ? '50%' : `${50 - Math.abs(x.sel) / mx * 50}%`, width: `${Math.abs(x.sel) / mx * 50}%`, background: x.sel >= 0 ? '#34d399' : '#f87171' }} /></div></div></td>
        <td>{nf(x.ok / x.n * 100)}%</td></tr>)}</tbody></table></div> : <p className="text-xs text-slate-400">Belum ada data GCV muat yang punya typical kontrak.</p>}
    <p className="text-[11px] text-slate-400 mt-2">Typical kontrak dari sheet REJECTION per Mitra Real. Selisih positif = GCV muat di atas typical (lebih baik). Klik baris untuk daftar shipment.</p></Card>
}

/** Poin 6: rute (sumber tambang → PLTU) paling stabil = rata-rata susut GCV kecil dan simpangan kecil. */
export function RankRute({ ships, onShips }: { ships: QShip[]; onShips: (t: string, rows: QShip[]) => void }) {
  const [urut, setUrut] = useState<'stabil' | 'susut'>('stabil')
  const r = useMemo(() => { const m = new Map<string, QShip[]>(); ships.forEach(s => { if (s.sumber && s.turun != null) { const k = s.sumber + ' → ' + s.plant; m.set(k, [...(m.get(k) ?? []), s]) } })
    return [...m].map(([k, a]) => { const d = a.map(s => s.turun!); const mu = avg(d)!, s = sd(d) ?? 0; return { k, a, n: a.length, mu, s, skor: Math.max(0, mu) + s } }).filter(x => x.n >= 2)
      .sort((a, b) => urut === 'stabil' ? a.skor - b.skor : a.mu - b.mu) }, [ships, urut])
  return <Card title="Peringkat Rute — GCV paling stabil" right={<select className="inp text-xs" value={urut} onChange={e => setUrut(e.target.value as any)}><option value="stabil">Paling stabil (susut + simpangan)</option><option value="susut">Susut GCV terkecil</option></select>}>
    {r.length ? <div className="overflow-x-auto"><table className="tbl-si w-full text-xs min-w-[640px]"><thead><tr><th>#</th><th>Rute</th><th>Shipment</th><th>Rata-rata susut (kcal/kg)</th><th>Simpangan (±)</th><th>Terburuk</th></tr></thead><tbody>
      {r.slice(0, 40).map((x, i) => <tr key={x.k} className="cursor-pointer" onClick={() => onShips(`Rute ${x.k}`, x.a)}><td>{i + 1}</td><td><b>{x.k}</b></td><td>{x.n}</td><td style={{ color: x.mu > 100 ? '#f87171' : x.mu > 50 ? '#fbbf24' : '#34d399' }}><b>{nf(x.mu)}</b></td><td>{nf(x.s)}</td><td>{nf(Math.max(...x.a.map(s => s.turun!)))}</td></tr>)}</tbody></table></div> : <p className="text-xs text-slate-400">Belum ada rute dengan ≥ 2 shipment ber-COA muat & bongkar.</p>}
    <p className="text-[11px] text-slate-400 mt-2">Susut = GCV muat − GCV bongkar. Stabil = susut rata-rata kecil dan tidak banyak naik-turun antar shipment. Min. 2 shipment per rute.</p></Card>
}

/** Poin 9: sudah H+5 dari complete unloading tapi GCV bongkar belum terisi. */
export function TabelH5({ ships, today, onShip }: { ships: QShip[]; today: number; onShip: (s: QShip) => void }) {
  const r = useMemo(() => ships.filter(s => s.selesaiBongkar != null && s.gcvU == null && (today - s.selesaiBongkar) / 864e5 >= 5).sort((a, b) => a.selesaiBongkar! - b.selesaiBongkar!), [ships, today])
  return <Card title={`COA bongkar belum ada — sudah H+5 complete unloading (${r.length})`} right={<span className="text-[11px] text-slate-400">berdasar GCV bongkar kosong</span>}>
    {r.length ? <div className="overflow-x-auto max-h-[420px]"><table className="tbl-si w-full text-xs min-w-[760px]"><thead><tr><th>SI</th><th>Nominasi TB/BG</th><th>PLTU</th><th>Mitra</th><th>Sumber tambang</th><th>Complete unloading</th><th>H+</th></tr></thead><tbody>
      {r.map((s, i) => { const h = Math.floor((today - s.selesaiBongkar!) / 864e5); return <tr key={i} className="cursor-pointer" onClick={() => onShip(s)}><td>{s.si || '—'}</td><td>{s.tbbg || '—'}</td><td>{s.plant}</td><td>{s.mitra}</td><td>{s.sumber || '—'}</td><td>{fd(s.selesaiBongkar)}</td><td><b style={{ color: h > 14 ? '#f87171' : '#fbbf24' }}>H+{h}</b></td></tr> })}</tbody></table></div> : <p className="text-xs text-emerald-300">Semua shipment yang sudah H+5 complete unloading sudah ada GCV bongkar.</p>}</Card>
}

export function detailUmpire(dt: ReturnType<typeof useDetail>, u: Umpire) {
  const isi = u.kol.filter(([h]) => !u.file.some(([f]) => f === h))
  dt.open({ variant: 'modal', wide: true, title: u.tbbg || u.si, sub: `SI ${u.si || '—'} · ${u.pltu} · ${u.sumber || u.mitra}`, color: u.selesai ? '#34d399' : '#fbbf24',
    stats: [{ l: 'Status', v: u.ket || '—', c: u.selesai ? '#34d399' : '#fbbf24' }, { l: 'Diajukan oleh', v: u.pengaju || '—' }, { l: 'Parameter umpire', v: u.param || '—' }],
    body: <div className="dlg-sec"><h4>File umpire</h4>{u.file.length ? <div className="flex flex-wrap gap-2">{u.file.map(([h, v]) => isUrl(v) ? <a key={h} href={v} target="_blank" rel="noreferrer" className="pbtn"><Download size={13} /> {h}</a> : <span key={h} className="badge">{h}: {v}</span>)}</div> : <p className="text-xs opacity-70">Belum ada file.</p>}</div>,
    table: { head: ['Kolom', 'Isi'], align: ['l', 'l'], rows: isi.map(([h, v]) => [h, isUrl(v) ? <Tautan href={v}>Buka</Tautan> : v]) } })
}

/** Poin 7: data umpire 2026, klik untuk rincian + file. */
export function TabUmpire({ um, err, ships = [], std = [] }: { um: DataUmpire | null; err: string; ships?: QShip[]; std?: Std[] }) {
  const dt = useDetail(); const [f, setF] = useState<'semua' | 'selesai' | 'proses'>('semua'); const [busy, setBusy] = useState('')
  const port = (r: RejectShip) => { const s = ships.find(x => cocokReject(x, [r])); return s?.jetty || '' }
  const ncr = async (l: RejectShip[], nama: string) => { setBusy('ncr'); try { (await pdfNcr(l.flatMap(r => ncrDefault(r, port(r), grupParam)))).save(nama) } finally { setBusy('') } }
  const ncrX = async (l: RejectShip[], nama: string) => { setBusy('ncrx'); try { await unduhNcrExcel(l.flatMap(r => ncrDefault(r, port(r), grupParam)), nama) } finally { setBusy('') } }
  const stdU = (u: Umpire) => { const kode = u.kol.find(([h]) => /^mitra real$/i.test(h))?.[1] ?? u.mitra; return cariStd(std, kode) }
  const ver = async (l: Umpire[], nama: string) => { setBusy('ver'); try { (await pdfVerifikasi(l.map(u => ({ u, std: stdU(u) })))).save(nama) } finally { setBusy('') } }
  if (!um) return <Card><p className="text-xs text-slate-400">{err ? 'Gagal memuat sheet umpire: ' + err : 'Memuat data umpire…'}</p></Card>
  const u = um.ump, sel = u.filter(x => x.selesai), pro = u.filter(x => !x.selesai); const by = (k: RegExp) => u.filter(x => k.test(x.pengaju)).length
  const tampil = f === 'selesai' ? sel : f === 'proses' ? pro : u
  return <>
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
      <Kpi label="Total umpire 2026" value={nf(u.length)} accent="#facc15" onClick={() => setF('semua')} /><Kpi label="Umpire selesai" value={nf(sel.length)} accent="#22c55e" onClick={() => setF('selesai')} /><Kpi label="Proses umpire" value={nf(pro.length)} accent="#f59e0b" onClick={() => setF('proses')} />
      <Kpi label="Diajukan PLN BBN" value={nf(by(/bbn|pln batubara|epi/i))} accent="#38bdf8" /><Kpi label="Diajukan PLTU" value={nf(by(/pltu/i))} accent="#a855f7" /><Kpi label="Diajukan mitra" value={nf(by(/mitra/i))} accent="#94a3b8" /></div>
    <Card title={`Daftar umpire 2026 (${tampil.length})`} right={<div className="flex gap-2 flex-wrap"><a className="pbtn" href={TPL + 'Template-Verifikasi-Umpire.xlsx'} download><Download size={13} /> Template Excel</a><button className="pbtn" disabled={!!busy || !tampil.length} onClick={() => ver(tampil, `Form-Verifikasi-Umpire-${f}-2026.pdf`)}><Download size={13} /> {busy === 'ver' ? 'Menyiapkan…' : `Form Verifikasi Umpire (${tampil.length})`}</button><a className="pbtn" href={UMPIRE_SHEET} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Buka sheet</a></div>}>
      <div className="overflow-x-auto"><table className="tbl-si w-full text-xs min-w-[980px]"><thead><tr><th>No</th><th>SI</th><th>Bulan</th><th>Status</th><th>Pengaju</th><th>PLTU</th><th>Mitra</th><th>Nominasi TB/BG</th><th>Sumber tambang</th><th>Parameter</th><th>File</th><th>Form</th></tr></thead><tbody>
        {tampil.map((x, i) => <tr key={i} className="cursor-pointer" onClick={() => detailUmpire(dt, x)}><td>{x.no}</td><td>{x.si || '—'}</td><td>{x.bulan}</td><td><span className={x.selesai ? 'st-ok' : 'st-na'}>{x.ket || '—'}</span></td><td>{x.pengaju || '—'}</td><td>{x.pltu}</td><td>{x.mitra}</td><td>{x.tbbg}</td><td>{x.sumber}</td><td>{x.param || '—'}</td>
          <td>{x.file.some(([, v]) => isUrl(v)) ? <Tautan href={x.file.find(([, v]) => isUrl(v))![1]}>File</Tautan> : <span className="text-slate-500">{x.file.filter(([, v]) => /ada/i.test(v)).length}/{x.file.length}</span>}</td><td><button className="pbtn !py-0.5 !px-2" onClick={e => { e.stopPropagation(); ver([x], `Verifikasi-Umpire-SI-${x.si || x.no}.pdf`) }}><Download size={12} /> PDF</button></td></tr>)}</tbody></table></div>
      <p className="text-[11px] text-slate-400 mt-2">Sumber: tab MONITORING UMPIRE · ikut otomatis kalau sheet diperbarui. Klik baris untuk rincian & unduh file.</p></Card>
    <Card title={`Shipment reject 2026 — resmi (${um.rej.length})`} right={<div className="flex gap-2 flex-wrap"><a className="pbtn" href={TPL + 'Template-NCR.xlsx'} download><Download size={13} /> Template Excel</a><button className="pbtn" disabled={!!busy || !um.rej.length} onClick={() => ncr(um.rej, 'NCR-Reject-2026.pdf')}><Download size={13} /> {busy === 'ncr' ? 'Menyiapkan…' : `Semua NCR PDF (${um.rej.length})`}</button><button className="pbtn" disabled={!!busy || !um.rej.length} onClick={() => ncrX(um.rej, 'NCR-Reject-2026')} title="Satu file Excel per parameter, dibungkus .zip"><Download size={13} /> {busy === 'ncrx' ? 'Menyiapkan…' : `Semua NCR Excel (${um.rej.length})`}</button></div>}><div className="overflow-x-auto"><table className="tbl-si w-full text-xs min-w-[760px]"><thead><tr><th>SI</th><th>PLTU</th><th>ST</th><th>Kapal</th><th>Bulan</th><th>Parameter</th><th>Progres</th><th>NCR</th></tr></thead><tbody>
      {um.rej.map(r => <tr key={r.key} className="cursor-pointer" onClick={() => detailReject(dt, r)}><td>{r.si}</td><td>{r.pltu}</td><td>{r.st}</td><td>{r.kapal}</td><td>{r.bulan}</td><td><span className="st-bad">{r.params.join(', ')}</span></td><td>{r.progress || '—'}</td><td><button className="pbtn !py-0.5 !px-2" onClick={e => { e.stopPropagation(); ncr([r], `NCR-SI-${r.si}.pdf`) }} title="Unduh NCR terisi (PDF)"><Download size={12} /> PDF</button> <button className="pbtn !py-0.5 !px-2" disabled={!!busy} onClick={e => { e.stopPropagation(); ncrX([r], `NCR-SI-${r.si}`) }} title="Unduh NCR terisi (Excel, bisa diedit)"><Download size={12} /> Excel</button></td></tr>)}</tbody></table></div></Card>
  </>
}

/** Poin 8 (sebagian): dokumen NCR & form KPI — menunggu format dari user. */
const TPL = import.meta.env.BASE_URL + 'kualitas/'
/** Lembar kerja formulir: template kosong (Excel, bisa diedit) + formulir terisi otomatis (PDF) di tab Umpire and Rejection. */
export const KartuDokumen = () => <Card title="Formulir & lembar kerja"><div className="grid md:grid-cols-3 gap-3">
  <div className="rounded-xl border border-white/10 p-3"><b className="text-[13px]">Non Conformity Report (FML/WMM-20)</b><p className="text-[11px] text-slate-400 mt-1 mb-2">Template kosong untuk diisi, atau unduh yang sudah terisi per shipment reject (PDF atau Excel).</p>
    <div className="flex flex-wrap gap-2"><a className="pbtn" href={TPL + 'Template-NCR.xlsx'} download><Download size={13} /> Template Excel</a><a className="pbtn" href="#/kualitas/umpire"><FileText size={13} /> NCR terisi (PDF/Excel)</a></div></div>
  <div className="rounded-xl border border-white/10 p-3"><b className="text-[13px]">Verifikasi Umpire Test (FML/WMM-21)</b><p className="text-[11px] text-slate-400 mt-1 mb-2">Template kosong untuk diisi, atau unduh yang sudah terisi per umpire.</p>
    <div className="flex flex-wrap gap-2"><a className="pbtn" href={TPL + 'Template-Verifikasi-Umpire.xlsx'} download><Download size={13} /> Template Excel</a><a className="pbtn" href="#/kualitas/umpire"><FileText size={13} /> Form terisi (PDF)</a></div></div>
  <div className="rounded-xl border border-white/10 p-3 opacity-70"><b className="text-[13px]">Form KPI bulanan</b><p className="text-[11px] text-slate-400 mt-1">Menunggu format.</p></div></div></Card>

/** Cek data standar REJECTION: batas reject yang tidak masuk akal dibanding typical (mis. batas GAR di atas typical). */
export function cekStd(std: Std[]) { const out: string[] = []
  for (const d of std) { const t = d.tip; if (!t) continue
    if (d.gcv != null && t.gcv != null && d.gcv > t.gcv) out.push(`${d.nama}: batas reject GCV ${d.gcv} lebih tinggi dari typical ${t.gcv}`)
    for (const [k, l] of [['tm', 'TM'], ['ash', 'Ash'], ['ts', 'TS']] as const) { const b = d[k], ty = t[k]; if (b != null && ty != null && b < ty) out.push(`${d.nama}: batas reject ${l} ${b} lebih rendah dari typical ${ty}`) } }
  return out }
export const CekStd = ({ std }: { std: Std[] }) => { const x = cekStd(std); if (!x.length) return null
  return <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-[12px]"><b className="text-amber-300">Cek data standar reject ({x.length})</b><p className="opacity-75 mt-0.5 mb-1">Angka di sheet REJECTION ini kemungkinan salah input. Shipment mitra ini bisa salah dinilai reject/aman.</p><ul className="list-disc pl-5 space-y-0.5">{x.map(t => <li key={t}>{t}</li>)}</ul></div> }
