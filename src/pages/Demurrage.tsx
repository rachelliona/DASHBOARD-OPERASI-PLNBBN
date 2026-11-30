import { useEffect, useMemo, useState } from 'react'
import { Timer } from 'lucide-react'
import { Card, Kpi, PageHead } from '../components/ui'
import { useDetail } from '../components/Detail'
import { TabelCari } from '../components/TabelCari'
import { useStore } from '../store'
import { useAuth } from '../auth'
import { isAdmin } from '../config/nav'
import { cfgBaca, cfgSimpan } from '../si/store'
import { HasilDem, PARAM_AWAL, ParamDem, STATUS_DEM, StatusDem, hitungDem } from '../domain/demurrage'
import type { Ship } from '../domain/monthly'
import { AisData, kunciNama, koordPltu, jarakNm, lamaDiam, unitPelacak } from '../domain/ais'
import { aisBase } from './Marine'

const rp = (n: number) => n >= 1e9 ? 'Rp ' + (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M' : n >= 1e6 ? 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : 'Rp ' + Math.round(n).toLocaleString('id-ID')
const nf = (v: number | null | undefined, d = 1) => v == null || !isFinite(v) ? '—' : v.toLocaleString('id-ID', { maximumFractionDigits: d })
const tgl = (t: number | null | undefined) => t == null ? '—' : new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
type Row = { s: Ship; h: HasilDem }
const BATAS_HARI = 30 // kapal "berjalan" yang tiba lebih dari 30 hari lalu tanpa tanggal selesai = data belum lengkap

export default function Demurrage() {
  const dt = useDetail(); const { all, monthly, months } = useStore() as any; const { user } = useAuth(); const admin = isAdmin(user)
  const [p, setP] = useState<ParamDem>(PARAM_AWAL); const [draf, setDraf] = useState<ParamDem | null>(null); const [msg, setMsg] = useState('')
  const [pel, setPel] = useState<'bongkar' | 'muat'>('bongkar'); const [per, setPer] = useState<'30' | '90' | 'tahun'>('30'); const [ais, setAis] = useState<AisData | null>(null); const now = Date.now()
  useEffect(() => { void cfgBaca<ParamDem>('demurrage').then(c => { if (c) setP({ ...PARAM_AWAL, ...c, lajuBongkar: { ...PARAM_AWAL.lajuBongkar, ...c.lajuBongkar }, lajuMuat: { ...PARAM_AWAL.lajuMuat, ...c.lajuMuat }, tarif: { ...PARAM_AWAL.tarif, ...c.tarif } }) }) }, [])
  useEffect(() => { void fetch(aisBase() + '/data.json?t=' + Math.floor(Date.now() / 6e4)).then(r => r.ok ? r.json() : null).then(setAis).catch(() => undefined) }, [])
  const aisTiba = useMemo(() => { const m = new Map<string, number>(); for (const t of ais?.targets ?? []) { if (!t.pos) continue; const d = koordPltu(t.pltu); if (!d || jarakNm(t.pos, d) > 15) continue; const diam = lamaDiam(t); if (diam >= 1) m.set(t.key, t.pos.t - diam * 36e5) } return m }, [ais])
  // pakai sheet bulanan (kolom transportir & moda rapi); ALL Shipment hanya cadangan
  const ships: Ship[] = useMemo(() => { const bln = Object.values((months ?? {}) as Record<string, { ships: Ship[] }>).flatMap(m => m?.ships ?? []); const xs = (bln.length ? bln : (all?.ships ?? monthly?.ships ?? [])) as Ship[]; const seen = new Set<string>(); return xs.filter(s => !/truck/i.test(s.moda + ' ' + s.transport) && !seen.has(s.id) && seen.add(s.id)) }, [all, monthly, months])
  const rows: Row[] = useMemo(() => ships.map(s => { const u = unitPelacak(s.tbbg); return { s, h: hitungDem(s, p, now, pel, u ? aisTiba.get(kunciNama(u.nama)) : null) } })
    .filter(r => r.h.status !== 'belum' && r.h.izinHari > 0 && r.h.mulai != null && (r.h.selesai || (now - r.h.mulai < BATAS_HARI * 864e5 && (r.h.dariAis || (pel === 'bongkar' ? ['tiba', 'bongkar'] : ['loading', 'carryOver']).includes(r.s.stage ?? ''))))), [ships, p, pel, aisTiba])
  const dari = per === 'tahun' ? Date.UTC(new Date().getUTCFullYear(), 0, 1) : now - (+per) * 864e5
  const inPer = rows.filter(r => !r.h.selesai || (r.h.akhir ?? 0) >= dari)
  const jalan = inPer.filter(r => !r.h.selesai), lewat = jalan.filter(r => r.h.status === 'lewat'), risiko = jalan.filter(r => r.h.status === 'risiko'), selDem = inPer.filter(r => r.h.status === 'selesai-dem'), sel = inPer.filter(r => r.h.selesai)
  const biayaJalan = jalan.reduce((a, r) => a + r.h.perkiraanBiaya, 0), biayaSel = selDem.reduce((a, r) => a + r.h.biaya, 0)
  const tunggu = sel.map(r => r.h.tungguSandarJam).filter((x): x is number => x != null); const medTunggu = tunggu.length ? [...tunggu].sort((a, b) => a - b)[Math.floor(tunggu.length / 2)] : null

  const buka = (r: Row) => { const { s, h } = r; const [lbl, c] = STATUS_DEM[h.status]
    dt.open({ variant: 'drawer', wide: true, title: s.tbbg, sub: `${pel === 'bongkar' ? 'PLTU ' + s.plant : 'Muat ' + (s.jetty || '—')}${s.si ? ' · SI ' + s.si : ''} · ${s.transport || '—'}`, color: c,
      stats: [{ l: 'Status', v: lbl, c }, { l: 'Laytime diizinkan', v: nf(h.izinHari, 2) + ' hari' }, { l: 'Laytime terpakai', v: nf(h.pakaiHari, 2) + ' hari' }, { l: 'Terpakai', v: h.persen != null ? nf(h.persen, 0) + '%' : '—', c }, { l: 'Lewat laytime', v: nf(h.lebihHari, 2) + ' hari' }, { l: h.selesai ? 'Biaya demurrage' : 'Perkiraan biaya', v: rp(h.selesai ? h.biaya : h.perkiraanBiaya), c: (h.selesai ? h.biaya : h.perkiraanBiaya) ? '#f87171' : undefined }, { l: 'Tarif / hari', v: rp(h.tarif) }, { l: 'Volume', v: nf(h.vol, 0) + ' MT' }],
      bars: [{ title: 'Laytime (hari)', items: [{ l: 'Diizinkan', v: h.izinHari, c: '#22c55e' }, { l: 'Terpakai', v: h.pakaiHari ?? 0, c }, ...(!h.selesai ? [{ l: 'Perkiraan total', v: h.izinHari + h.perkiraanLebihHari, c: '#f59e0b' }] : [])], fmt: (n: number) => nf(n, 2) + ' hari' }],
      table: { head: ['Tahap', 'Waktu'], rows: (pel === 'bongkar' ? [['Tiba (TA PLTU)' + (h.dariAis ? ' — dari AIS' : ''), s.ms[6] ?? (h.dariAis ? (h.mulai! - p.turnJam * 36e5) : null)], ['Laytime mulai (+' + p.turnJam + ' jam)', h.mulai], ['Sandar', s.ms[7]], ['Mulai bongkar', s.ms[8]], ['Selesai bongkar', s.ms[9]]] : [['Tiba (TA POL)', s.ms[1]], ['Laytime mulai (+' + p.turnJam + ' jam)', h.mulai], ['Sandar', s.ms[2]], ['Mulai muat', s.ms[3]], ['Selesai muat', s.ms[4]]]).map(([a, b]) => [a as string, tgl(b as number | null)]) },
      note: `Laytime diizinkan = volume ${nf(h.vol, 0)} MT ÷ laju ${pel} ${nf((pel === 'bongkar' ? p.lajuBongkar : p.lajuMuat)[h.moda], 0)} MT/hari (${h.moda === 'mv' ? 'MV' : 'tongkang'}). Laytime dihitung dari tiba + ${p.turnJam} jam sampai selesai ${pel}. Angka ini perkiraan internal; acuan resmi tetap kontrak charter/SOF.` })
  }
  const pop = (title: string, xs: Row[], c: string) => dt.open({ variant: 'modal', wide: true, title, sub: `${xs.length} kapal`, color: c,
    table: xs.length ? { head: ['Kapal', pel === 'bongkar' ? 'PLTU' : 'Jetty', 'Transportir', 'Terpakai', 'Lewat (hari)', 'Biaya / perkiraan'], align: ['l', 'l', 'l', 'r', 'r', 'r'], rows: xs.map(r => [<button className="underline decoration-dotted text-left" onClick={() => buka(r)}>{r.s.tbbg}</button>, pel === 'bongkar' ? r.s.plant : r.s.jetty, r.s.transport || '—', r.h.persen != null ? nf(r.h.persen, 0) + '%' : '—', nf(Math.max(r.h.lebihHari, r.h.perkiraanLebihHari), 2), rp(r.h.selesai ? r.h.biaya : r.h.perkiraanBiaya)]) } : undefined, body: xs.length ? undefined : <p className="text-sm text-slate-400">Tidak ada kapal.</p> })
  const grupBiaya = (f: (r: Row) => string) => { const m = new Map<string, { b: number; n: number; xs: Row[] }>(); for (const r of inPer) { const v = r.h.selesai ? r.h.biaya : r.h.perkiraanBiaya; if (!v) continue; const k = f(r) || '—'; const o = m.get(k) ?? { b: 0, n: 0, xs: [] }; o.b += v; o.n++; o.xs.push(r); m.set(k, o) } return [...m].sort((a, b) => b[1].b - a[1].b).slice(0, 10) }
  const perPltu = grupBiaya(r => pel === 'bongkar' ? r.s.plant : r.s.jetty), perTr = grupBiaya(r => r.s.transport)
  const histo = [[0, 6], [6, 12], [12, 24], [24, 48], [48, 1e9]].map(([a, b]) => ({ l: b > 1e8 ? '> 48 jam' : `${a}–${b} jam`, xs: sel.filter(r => r.h.tungguSandarJam != null && r.h.tungguSandarJam >= a && r.h.tungguSandarJam < b) }))
  const tabel = useMemo(() => { const xs = [...inPer].sort((a, b) => (b.h.selesai ? b.h.biaya : b.h.perkiraanBiaya) - (a.h.selesai ? a.h.biaya : a.h.perkiraanBiaya)); return { xs, head: ['Kapal', 'SI', pel === 'bongkar' ? 'PLTU' : 'Jetty', 'Transportir', 'Status', 'Tiba', 'Selesai', 'Volume (MT)', 'Izin (hari)', 'Terpakai (hari)', '% terpakai', 'Lewat (hari)', 'Biaya / perkiraan'], align: ['l', 'l', 'l', 'l', 'l', 'l', 'l', 'r', 'r', 'r', 'r', 'r', 'r'] as ('l' | 'r')[],
    rows: xs.map(r => [<b className="whitespace-nowrap">{r.s.tbbg}</b>, r.s.si || '—', pel === 'bongkar' ? r.s.plant : r.s.jetty || '—', r.s.transport || '—', <span className="ais-chip" style={{ ['--c' as any]: STATUS_DEM[r.h.status][1] }}>{STATUS_DEM[r.h.status][0]}{r.h.dariAis ? ' · AIS' : ''}</span>, tgl(r.h.mulai != null ? r.h.mulai - p.turnJam * 36e5 : null), r.h.selesai ? tgl(r.h.akhir) : 'berjalan', nf(r.h.vol, 0), nf(r.h.izinHari, 2), nf(r.h.pakaiHari, 2), r.h.persen != null ? nf(r.h.persen, 0) + '%' : '—', nf(Math.max(r.h.lebihHari, r.h.perkiraanLebihHari), 2), rp(r.h.selesai ? r.h.biaya : r.h.perkiraanBiaya)]) } }, [inPer, pel])
  const Bar = ({ data, c, title }: { data: [string, { b: number; n: number; xs: Row[] }][]; c: string; title: string }) => { const mx = Math.max(1, ...data.map(d => d[1].b)); return data.length ? <div className="space-y-1.5">{data.map(([k, v]) => <button key={k} className="block w-full text-left" onClick={() => pop(`${title}: ${k}`, v.xs, c)}><div className="flex justify-between text-[11.5px] gap-2"><span className="truncate">{k}</span><b className="num whitespace-nowrap">{rp(v.b)} · {v.n} kapal</b></div><div className="h-2 rounded-full bg-white/10 overflow-hidden"><i className="block h-full rounded-full" style={{ width: v.b / mx * 100 + '%', background: c }} /></div></button>)}</div> : <p className="text-xs text-slate-400">Tidak ada biaya demurrage di periode ini.</p> }

  return <div className="space-y-4">
    <PageHead icon={Timer} color="#f59e0b" title="Pemantau Demurrage" sub={<>Laytime terpakai vs diizinkan per kapal, dari data milestone shipment (dan AIS bila kapal terdeteksi menunggu di PLTU) · biaya = hari lewat laytime × tarif · perkiraan internal, acuan resmi tetap kontrak/SOF</>}
      right={<div className="flex gap-1.5 flex-wrap">{([['bongkar', 'Pelabuhan bongkar (PLTU)'], ['muat', 'Pelabuhan muat']] as const).map(([k, l]) => <button key={k} className={'fchip' + (pel === k ? ' on' : '')} onClick={() => setPel(k)}>{l}</button>)}<span className="w-2" />{([['30', '30 hari'], ['90', '90 hari'], ['tahun', 'Tahun ini']] as const).map(([k, l]) => <button key={k} className={'fchip' + (per === k ? ' on' : '')} onClick={() => setPer(k)}>{l}</button>)}</div>} />
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      <Kpi label="Sedang di pelabuhan" value={String(jalan.length)} accent="#38bdf8" note="laytime berjalan" onClick={() => pop('Laytime sedang berjalan', jalan, '#38bdf8')} />
      <Kpi label="Lewat laytime" value={String(lewat.length)} accent="#f87171" note="sudah kena demurrage" onClick={() => pop('Lewat laytime (berjalan)', lewat, '#f87171')} />
      <Kpi label="Berisiko" value={String(risiko.length)} accent="#f59e0b" note={`≥ ${p.ambangRisiko}% atau diperkirakan lewat`} onClick={() => pop('Berisiko demurrage', risiko, '#f59e0b')} />
      <Kpi label="Perkiraan biaya berjalan" value={rp(biayaJalan)} accent="#f87171" note="kapal yang belum selesai" onClick={() => pop('Perkiraan biaya berjalan', jalan.filter(r => r.h.perkiraanBiaya), '#f87171')} />
      <Kpi label="Biaya selesai" value={rp(biayaSel)} accent="#e11d48" note={`${selDem.length} dari ${sel.length} kapal kena`} onClick={() => pop('Selesai · kena demurrage', selDem, '#e11d48')} />
      <Kpi label="Median tunggu sandar" value={medTunggu != null ? nf(medTunggu, 1) + ' jam' : '—'} accent="#a855f7" note="tiba → sandar" onClick={() => pop('Kapal selesai di periode ini', sel, '#a855f7')} />
    </div>
    <div className="grid md:grid-cols-3 gap-3">
      <Card title={`Biaya per ${pel === 'bongkar' ? 'PLTU' : 'jetty'} (top 10)`}><Bar data={perPltu} c="#f87171" title={pel === 'bongkar' ? 'PLTU' : 'Jetty'} /></Card>
      <Card title="Biaya per transportir (top 10)"><Bar data={perTr} c="#f59e0b" title="Transportir" /></Card>
      <Card title="Lama tunggu sandar (histogram)"><div className="grid grid-cols-5 gap-2 items-end h-44">{(() => { const mx = Math.max(1, ...histo.map(h => h.xs.length)); return histo.map((h, i) => <button key={h.l} className="flex flex-col items-center justify-end h-full gap-1" onClick={() => pop('Tunggu sandar ' + h.l, h.xs, '#a855f7')}><span className="text-[11px] font-bold num">{h.xs.length}</span><i className="w-full max-w-[44px] rounded-t-md block" style={{ height: Math.max(3, h.xs.length / mx * 100) + '%', background: ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444'][i] }} /><span className="text-[10px] opacity-70 text-center">{h.l}</span></button>) })()}</div></Card>
    </div>
    <Card title="Status laytime" right={<span className="text-[11px] text-slate-400">klik untuk daftar kapal</span>}><div className="flex h-4 rounded-full overflow-hidden bg-white/10">{(['lewat', 'risiko', 'aman', 'selesai-dem', 'selesai-aman'] as StatusDem[]).map(k => { const n = inPer.filter(r => r.h.status === k).length; return n ? <i key={k} className="cursor-pointer" style={{ flex: n, background: STATUS_DEM[k][1] }} title={`${STATUS_DEM[k][0]}: ${n}`} onClick={() => pop(STATUS_DEM[k][0], inPer.filter(r => r.h.status === k), STATUS_DEM[k][1])} /> : null })}</div>
      <div className="flex flex-wrap gap-3 mt-2 text-[11.5px]">{(['lewat', 'risiko', 'aman', 'selesai-dem', 'selesai-aman'] as StatusDem[]).map(k => <button key={k} onClick={() => pop(STATUS_DEM[k][0], inPer.filter(r => r.h.status === k), STATUS_DEM[k][1])}><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1" style={{ background: STATUS_DEM[k][1] }} />{STATUS_DEM[k][0]} <b className="num">{inPer.filter(r => r.h.status === k).length}</b></button>)}</div></Card>
    <Card title="Semua kapal" right={<span className="text-[11px] text-slate-400">cari, pilih kolom, klik judul untuk urutkan, klik baris untuk detail</span>}>
      <div className="overflow-x-auto"><TabelCari head={tabel.head} rows={tabel.rows} align={tabel.align} className="tbl-si tbl-grid w-full text-xs min-w-[1300px]" onRow={i => buka(tabel.xs[i])} /></div></Card>
    <Card title="Parameter perhitungan" right={admin ? <span className="text-[11px] text-slate-400">ubah sesuai kontrak charter · berlaku untuk semua pengguna</span> : undefined}>
      {(() => { const q = draf ?? p; const set = (f: (x: ParamDem) => ParamDem) => setDraf(f(structuredClone(q))); const inp = (v: number, on: (n: number) => void, w = 'w-28') => <input type="number" className={'!' + w} value={v} disabled={!admin} onChange={e => on(+e.target.value)} />
        return <div className="text-[12.5px] space-y-2">
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
            <label className="block"><span className="text-slate-400 block mb-1">Waktu bebas setelah tiba (jam)</span>{inp(q.turnJam, n => set(x => ({ ...x, turnJam: n })))}</label>
            <label className="block"><span className="text-slate-400 block mb-1">Laju bongkar MT/hari (tongkang · MV)</span><span className="flex gap-1">{inp(q.lajuBongkar.tongkang, n => set(x => ({ ...x, lajuBongkar: { ...x.lajuBongkar, tongkang: n } })))}{inp(q.lajuBongkar.mv, n => set(x => ({ ...x, lajuBongkar: { ...x.lajuBongkar, mv: n } })))}</span></label>
            <label className="block"><span className="text-slate-400 block mb-1">Laju muat MT/hari (tongkang · MV)</span><span className="flex gap-1">{inp(q.lajuMuat.tongkang, n => set(x => ({ ...x, lajuMuat: { ...x.lajuMuat, tongkang: n } })))}{inp(q.lajuMuat.mv, n => set(x => ({ ...x, lajuMuat: { ...x.lajuMuat, mv: n } })))}</span></label>
            <label className="block"><span className="text-slate-400 block mb-1">Tarif demurrage Rp/hari (tongkang · MV)</span><span className="flex gap-1">{inp(q.tarif.tongkang, n => set(x => ({ ...x, tarif: { ...x.tarif, tongkang: n } })), 'w-36')}{inp(q.tarif.mv, n => set(x => ({ ...x, tarif: { ...x.tarif, mv: n } })), 'w-36')}</span></label>
            <label className="block"><span className="text-slate-400 block mb-1">Ambang "berisiko" (% laytime)</span>{inp(q.ambangRisiko, n => set(x => ({ ...x, ambangRisiko: n })))}</label>
          </div>
          <div><span className="text-slate-400">Tarif khusus per transportir (Rp/hari): </span>{Object.entries(q.tarifTransport).map(([k, v]) => <span key={k} className="ak-chip mr-1">{k}: {rp(v)}{admin && <button onClick={() => set(x => { delete x.tarifTransport[k]; return x })}>×</button>}</span>)}{admin && <TambahTarif onAdd={(k, v) => set(x => ({ ...x, tarifTransport: { ...x.tarifTransport, [k]: v } }))} saran={[...new Set(ships.map(s => s.transport).filter(Boolean))]} />}</div>
          {admin && <div className="flex gap-2 items-center"><button className="fchip on" disabled={!draf} onClick={async () => { try { await cfgSimpan('demurrage', draf); setP(draf!); setDraf(null); setMsg('Tersimpan.') } catch (e: any) { setMsg(String(e?.message || e)) } }}>Simpan parameter</button>{draf && <button className="fchip" onClick={() => setDraf(null)}>Batal</button>}<button className="fchip" onClick={() => setDraf(structuredClone(PARAM_AWAL))}>Kembali ke bawaan</button>{msg && <span className="text-amber-300">{msg}</span>}</div>}
          <p className="text-[11px] text-slate-400">Bawaan adalah asumsi awal — isi sesuai kontrak charter. Sebagai acuan dari data shipment: laju bongkar murni (mulai → selesai bongkar) median ±6.800 MT/hari; lama tiba → selesai bongkar median ±3,3 hari.</p>
        </div> })()}
    </Card>
  </div>
}
function TambahTarif({ onAdd, saran }: { onAdd: (k: string, v: number) => void; saran: string[] }) {
  const [k, setK] = useState(''); const [v, setV] = useState('')
  return <span className="inline-flex gap-1 items-center"><input list="dl-tr" className="!w-48" placeholder="mitra transport" value={k} onChange={e => setK(e.target.value)} /><input type="number" className="!w-32" placeholder="Rp/hari" value={v} onChange={e => setV(e.target.value)} /><button className="fchip" onClick={() => { if (k.trim() && +v > 0) { onAdd(k.trim(), +v); setK(''); setV('') } }}>Tambah</button><datalist id="dl-tr">{saran.map(x => <option key={x} value={x} />)}</datalist></span>
}
