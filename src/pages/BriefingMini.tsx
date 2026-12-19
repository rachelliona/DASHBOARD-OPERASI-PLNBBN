import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Sparkles } from 'lucide-react'
import { useStore } from '../store'
import { analisisPasokan } from '../domain/analis'
import { analisisLaporan } from '../domain/analisLaporan'
import { briefing, tindakanHariIni } from '../domain/harian'
import { useDashSheet } from './useDashSheet'

const PRC = { 1: '#fb7185', 2: '#fbbf24', 3: '#38bdf8' } as const
/** Kartu briefing singkat di Ringkasan — pintu masuk ke halaman Analis Operasi. */
export default function BriefingMini() {
  const { monthly, months, kinds, bulanAktif, asOf } = useStore(); const { sheet } = useDashSheet()
  const ships = monthly?.ships ?? []
  const ref = asOf ? Date.parse(asOf + 'T12:00:00Z') : Date.now()
  const x = useMemo(() => {
    if (!ships.length || !kinds.plant?.rows) return null
    const m = { ...months, [bulanAktif]: monthly } as any
    const resmi = sheet?.month && sheet.month.bulan === bulanAktif.toLowerCase() ? { konf: sheet.month.konf, carry: sheet.month.carry, bl: sheet.month.bl, ds: sheet.month.ds } : null
    const h = analisisLaporan({ bulan: bulanAktif, rows: kinds.plant.rows, ships, months: m, tanggal: ref, resmi, kemarin: null })
    const va = analisisPasokan({ bulan: bulanAktif, months: m, ref }); const tin = tindakanHariIni(ships, ref, va)
    const br = briefing({ bulan: bulanAktif, bulanIdx: h.pos.bulanIdx, hariKe: h.pos.hariKe, hari: h.pos.hari, berjalan: h.pos.berjalan, pBl: h.pos.pBl, laju: h.laju, kebutuhan: h.pos.keb, bl: h.pos.bl, ev: null, tindakan: tin, va, wilayahTerlemah: h.wilayahTerlemah, jam: new Date(Date.now() + 7 * 36e5).getUTCHours() })
    return { br, tin }
  }, [ships, kinds.plant, months, monthly, bulanAktif, ref, sheet?.month?.bl])
  if (!x) return null
  return <section className="bm">
    <div className="bm-l"><div className="va-exec-h"><Sparkles size={15} /> Briefing dari Analis Operasi</div><p className="la-salam">{x.br.salam}</p><p>{x.br.paragraf[0]}</p>{x.br.paragraf[1] && <p className="opacity-85">{x.br.paragraf[1]}</p>}</div>
    <div className="bm-r"><div className="va-exec-h" style={{ color: '#fda4af' }}>Tindakan hari ini</div>
      <ol>{x.tin.slice(0, 3).map((t, i) => <li key={i} style={{ ['--c' as any]: PRC[t.pr] }}><b>{t.judul}</b><span>→ {t.aksi}</span></li>)}</ol>
      <Link to="/analis-operasi" className="bm-go">Buka Analis Operasi{x.tin.length > 3 ? ` · ${x.tin.length - 3} tindakan lain` : ''} <ArrowRight size={14} /></Link></div>
  </section>
}
