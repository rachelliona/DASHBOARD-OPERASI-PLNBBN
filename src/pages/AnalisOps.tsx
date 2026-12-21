import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Brain, FlaskConical, ShieldAlert, CalendarCheck2, CalendarClock, CircleSlash, GitBranch, LayoutGrid, Microscope } from 'lucide-react'
import { RingkasTiga, TabGagal, TabPenyebab, TabPerencanaan, TabRisiko, TabSimulasi } from './AnalisForecast'
import { useStore } from '../store'
import { Empty, PageHead } from '../components/ui'
import DateSelector from '../components/DateSelector'
import { aggregatePlants } from '../domain/monthly'
import { useBulan } from './useBulan'
import LaporanAnalisis from './LaporanAnalisis'
import { AnalisVirtual } from './Analisis'

const TABS = [['hari', 'Hari ini', CalendarCheck2, 'Briefing & tindakan hari ini'], ['risiko', 'Risiko & penanganan', ShieldAlert, 'Daftar kerja antisipasi & tindak lanjut'], ['rencana', 'Perencanaan shipment', CalendarClock, 'Perkiraan tiba, carry over, kapal tambahan'], ['sebab', 'Penyebab terlambat', GitBranch, 'Kenapa kapal telat, per tahap & mitra'], ['gagal', 'Jika shipment gagal', CircleSlash, 'Dampak & opsi keputusan'], ['simulasi', 'Simulasi what-if', FlaskConical, 'Coba skenario, lihat dampaknya'], ['pola', 'Pola & masalah', Microscope, 'Hambatan berulang & kasus serupa'], ['bagian', 'Per bagian laporan', LayoutGrid, 'KPI, monitoring, tiap wilayah']] as const
type Tab = typeof TABS[number][0]

/** Analis Operasi: asisten analisis untuk manajemen & tim operasi — satu tempat untuk briefing, tindakan, pola masalah, dan analisis per bagian. */
export default function AnalisOps() {
  const { kinds, bulanAktif } = useStore(); const { b, bar, md } = useBulan()
  const [sp, setSp] = useSearchParams(); const tab = (TABS.some(t => t[0] === sp.get('tab')) ? sp.get('tab') : 'hari') as Tab
  const setTab = (t: Tab) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }) }
  const rows = useMemo(() => b === bulanAktif ? kinds.plant?.rows ?? (md ? aggregatePlants(md.ships) : []) : md ? aggregatePlants(md.ships) : [], [b, bulanAktif, kinds.plant, md])
  const [, paksa] = useState(0)
  return <>
    <PageHead icon={Brain} color="#a78bfa" title="Analis Operasi" month={`${b} 2026`} sub="Asisten analisis pasokan batubara: membaca data sheet setiap saat, menjelaskan kondisi dengan bahasa sehari-hari, dan menyarankan langkah berdasarkan pola masalah yang biasa terjadi di operasi batubara." />
    <div className="flex flex-wrap items-center gap-2 mb-3 no-print"><span className="text-[11px] text-slate-400">Tanggal data:</span><DateSelector /></div>
    {bar}
    <div className="ao-tabs no-print" role="tablist">{TABS.map(([k, l, Ic, d]) => <button key={k} role="tab" aria-selected={tab === k} className={'ao-tab' + (tab === k ? ' on' : '')} onClick={() => { setTab(k); paksa(x => x + 1) }}><Ic size={16} /><span><b>{l}</b><i>{d}</i></span></button>)}</div>
    {!md ? <Empty /> : tab === 'pola' ? <AnalisVirtual b={b} md={md} /> : tab === 'rencana' ? <TabPerencanaan b={b} /> : tab === 'sebab' ? <TabPenyebab b={b} /> : tab === 'risiko' ? <TabRisiko b={b} /> : tab === 'gagal' ? <TabGagal b={b} /> : tab === 'simulasi' ? <TabSimulasi b={b} /> : <>{tab === 'hari' && <RingkasTiga b={b} buka={setTab} />}<LaporanAnalisis b={b} rows={rows} mode={tab === 'bagian' ? 'bagian' : 'hari'} /></>}
  </>
}
