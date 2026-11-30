import { useEffect, useMemo, useState } from 'react'
import { History, RefreshCw } from 'lucide-react'
import { Card, Kpi, PageHead } from '../components/ui'
import { TabelCari } from '../components/TabelCari'
import { useDetail } from '../components/Detail'
import { Log, bacaRiwayat } from '../riwayat'

const LABEL: Record<string, string> = { 'si:ajukan': 'SI diajukan', 'si:terbitkan': 'SI diterbitkan', 'si:revisi': 'SI direvisi', 'si:koreksi': 'SI dikoreksi', 'si:kelola': 'SI dikelola (admin)', 'si:hapus': 'SI dihapus', 'si:hapusPengajuan': 'Pengajuan dihapus', 'si:blokir': 'Nomor diblok', 'si:blokirBanyak': 'Nomor cadangan dibuat', 'si:lepasBlok': 'Blok nomor dilepas', 'si:unggah': 'SI luar diunggah', 'si:simpan': 'SI disimpan',
  'kontrak:tambah': 'Kontrak ditambah', 'kontrak:ubah': 'Kontrak diubah', 'kontrak:hapus': 'Kontrak dihapus', 'kontrak:ganti-nama': 'Master kontrak diganti nama', 'kontrak:hapus-master': 'Master kontrak dihapus', 'kontrak:reset': 'Kontrak di-reset', 'kontrak:alias': 'Alias kontrak', 'kontrak:set': 'Kontrak diganti semua',
  'marine:pemetaan-mmsi': 'Pemetaan MMSI', 'pengaturan:akses': 'Hak akses diubah', 'pengaturan:mt': 'Armada MarineTraffic', 'pengaturan:demurrage': 'Parameter demurrage', 'sheet:slot': 'Nomor cadangan ditulis ke sheet' }
const grup = (a: string) => a.split(':')[0]
const GRUP: Record<string, [string, string]> = { si: ['SI', '#e6b457'], kontrak: ['Kontrak', '#38bdf8'], marine: ['Marine', '#22c55e'], pengaturan: ['Pengaturan', '#a855f7'], sheet: ['Spreadsheet', '#f59e0b'] }
const tgl = (t: string) => { const d = new Date(t); return isNaN(+d) ? t : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) }
function rinci(s: string) { try { const o = JSON.parse(s); if (o && typeof o === 'object' && !Array.isArray(o)) { const e = Object.entries(o); if (e.length && e.every(([, v]) => Array.isArray(v) && v.length === 2)) return e.map(([k, v]: any) => `${k}: ${String(v[0]).slice(0, 60) || '∅'} → ${String(v[1]).slice(0, 60) || '∅'}`).join('\n') } return JSON.stringify(o, null, 1).slice(0, 1500) } catch { return s } }

/** Riwayat perubahan (khusus yang punya hak "riwayat"). */
export default function Riwayat() {
  const dt = useDetail(); const [log, setLog] = useState<Log[] | null>(null); const [err, setErr] = useState(''); const [g, setG] = useState('semua'); const [load, setLoad] = useState(false)
  const muat = async () => { setLoad(true); setErr(''); try { setLog(await bacaRiwayat(2000)) } catch (e: any) { setErr(String(e?.message || e)) } finally { setLoad(false) } }
  useEffect(() => { void muat() }, [])
  const xs = useMemo(() => (log ?? []).filter(l => g === 'semua' || grup(l.aksi) === g), [log, g])
  const hari = (log ?? []).filter(l => Date.now() - Date.parse(l.t) < 864e5).length
  const orang = useMemo(() => { const m = new Map<string, number>(); (log ?? []).forEach(l => m.set(l.oleh, (m.get(l.oleh) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]) }, [log])
  const tab = useMemo(() => ({ head: ['Waktu', 'Oleh', 'Kategori', 'Aksi', 'Objek', 'Rincian'], rows: xs.map(l => [tgl(l.t), <b>{l.oleh}</b>, <span style={{ color: GRUP[grup(l.aksi)]?.[1] }}>{GRUP[grup(l.aksi)]?.[0] ?? grup(l.aksi)}</span>, LABEL[l.aksi] ?? l.aksi, l.objek, <span className="text-slate-400">{rinci(l.detail).split('\n')[0].slice(0, 80)}</span>]) }), [xs])
  return <div className="space-y-4">
    <PageHead icon={History} color="#a855f7" title="Riwayat Perubahan" sub={<>Siapa mengubah SI, kontrak, pemetaan MMSI, hak akses, dan pengaturan — dan kapan · tercatat di server SI (sheet LOG)</>} right={<button className="pbtn" onClick={() => void muat()} disabled={load}><RefreshCw size={13} className={load ? 'animate-spin' : ''} /> Muat ulang</button>} />
    {err && <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px]">{err}</div>}
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <Kpi label="Total catatan" value={String(log?.length ?? 0)} accent="#a855f7" note="2.000 terakhir" />
      <Kpi label="24 jam terakhir" value={String(hari)} accent="#22c55e" note="perubahan" />
      <Kpi label="Paling aktif" value={orang[0]?.[0] ?? '—'} accent="#e6b457" note={orang[0] ? orang[0][1] + ' perubahan' : ''} />
      <Kpi label="Perubahan SI" value={String((log ?? []).filter(l => grup(l.aksi) === 'si').length)} accent="#38bdf8" note="terbit, revisi, koreksi, hapus" />
    </div>
    <Card title="Daftar perubahan" right={<div className="flex gap-1.5 flex-wrap">{['semua', ...Object.keys(GRUP)].map(k => <button key={k} className={'fchip' + (g === k ? ' on' : '')} onClick={() => setG(k)}>{k === 'semua' ? 'Semua' : GRUP[k][0]}</button>)}</div>}>
      {log && !log.length && <p className="text-[12.5px] text-slate-400">Belum ada catatan. Perubahan mulai tercatat sejak fitur ini aktif.</p>}
      <div className="overflow-x-auto"><TabelCari head={tab.head} rows={tab.rows} className="tbl-si tbl-grid w-full text-xs min-w-[980px]" onRow={i => { const l = xs[i]; dt.open({ variant: 'modal', title: LABEL[l.aksi] ?? l.aksi, sub: `${tgl(l.t)} · ${l.oleh}`, color: GRUP[grup(l.aksi)]?.[1] ?? '#a855f7', body: <div className="text-[12.5px] space-y-2"><div><span className="text-slate-400">Objek: </span><b>{l.objek}</b></div><pre className="whitespace-pre-wrap text-[11.5px] bg-black/20 rounded-lg p-3 max-h-[50vh] overflow-auto">{rinci(l.detail) || '—'}</pre></div> }) }} /></div>
    </Card>
  </div>
}
