import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Settings, ShieldCheck, History, Database, SlidersHorizontal, Timer, Award, Anchor, FileText, RefreshCw, ExternalLink } from 'lucide-react'
import { Card, PageHead } from '../components/ui'
import { useSI } from '../si/store'

export const VERSI_DASHBOARD = 'v181'
const ITEM: [string, string, string, typeof Settings, string][] = [
  ['/hak-akses', 'Hak Akses', 'Siapa boleh membuka menu & fitur (admin, kualitas, buat SI, koreksi besar, Buka sheet ODS, dll).', ShieldCheck, '#22c55e'],
  ['/riwayat', 'Riwayat Perubahan', 'Siapa mengubah SI, kontrak, pemetaan, hak akses, dan kapan.', History, '#a855f7'],
  ['/pengaturan', 'Pengaturan data', 'Sumber sheet, interval muat ulang, dan pengaturan tampilan data.', SlidersHorizontal, '#38bdf8'],
  ['/sumber-data', 'Sumber Data & Kualitas Data', 'Cek sheet sumber, impor CSV, kualitas data.', Database, '#e6b457'],
  ['/demurrage', 'Parameter Demurrage', 'Laju bongkar/muat, waktu bebas, tarif per hari & per transportir (bagian bawah halaman).', Timer, '#f59e0b'],
  ['/rapor-mitra', 'Bobot Rapor Mitra', 'Bobot laycan, kualitas, realisasi, hutang (bagian bawah halaman).', Award, '#22c55e'],
  ['/marine', 'Marine Tracking', 'Pemetaan MMSI, armada MarineTraffic, status robot AIS (bagian bawah halaman).', Anchor, '#38bdf8'],
  ['/si', 'Shipping Instruction · Nomor & celah', 'Blok nomor, nomor cadangan ke sheet, kosongkan baris sheet, server SI.', FileText, '#e6b457'],
]

/** Pusat pengaturan (khusus admin): satu pintu ke semua setelan dashboard. */
export default function Setelan() {
  const { remote } = useSI(); const [msg, setMsg] = useState('')
  const segarkan = async () => { setMsg('Membersihkan cache…'); try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); const regs = await navigator.serviceWorker?.getRegistrations?.() ?? []; await Promise.all(regs.map(r => r.update().catch(() => undefined))) } catch { /* abaikan */ } location.reload() }
  return <div className="space-y-4">
    <PageHead icon={Settings} color="#e6b457" title="Setelan" sub={<>Pusat pengaturan dashboard · khusus admin · versi {VERSI_DASHBOARD}</>} right={<button className="pbtn" onClick={segarkan}><RefreshCw size={13} /> Muat versi terbaru</button>} />
    {msg && <p className="text-[12px] text-amber-300">{msg}</p>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">{ITEM.map(([to, t, d, Ic, c]) => <Link key={to} to={to} className="set-card" style={{ ['--c' as any]: c }}><Ic size={22} style={{ color: c }} /><b className="block mt-2 text-[14px]">{t}</b><span className="text-[11.5px] text-slate-400">{d}</span></Link>)}</div>
    <Card title="Info sistem"><div className="text-[12.5px] grid md:grid-cols-2 gap-x-6 gap-y-1">
      {[['Versi dashboard', VERSI_DASHBOARD], ['Server SI (Apps Script)', remote ? 'tersambung' : 'belum tersambung'], ['Robot AIS', 'GitHub Actions · tiap ±30 menit']].map(([a, b]) => <div key={a} className="flex justify-between border-b border-white/5 py-1"><span className="text-slate-400">{a}</span><b>{b}</b></div>)}
      <div className="flex gap-2 pt-2 flex-wrap"><a className="pbtn ghost" href="https://github.com/rachelliona/DASHBOARD-OPERASI-PLNBBN/actions" target="_blank" rel="noreferrer"><ExternalLink size={13} /> GitHub Actions</a><a className="pbtn ghost" href="https://github.com/rachelliona/DASHBOARD-OPERASI-PLNBBN/settings/secrets/actions" target="_blank" rel="noreferrer"><ExternalLink size={13} /> Secrets (API key)</a></div>
    </div><p className="text-[11px] text-slate-400 mt-2">Kalau menu baru belum muncul setelah pembaruan, klik "Muat versi terbaru" (membersihkan cache aplikasi di perangkat ini).</p></Card>
  </div>
}
