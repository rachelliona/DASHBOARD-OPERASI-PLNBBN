/** Gaya grafik bersama (Recharts): tooltip kartu rapi, sumbu, grid, legenda. */
const fmtDef = (v: any) => typeof v === 'number' ? v.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : String(v ?? '—')
/** Tooltip kartu: judul + baris (titik warna · nama · nilai rata kanan). Memakai formatter/labelFormatter dari <Tooltip>. */
export function ChartTip(p: any) {
  const { active, payload, label, formatter, labelFormatter } = p
  if (!active || !payload?.length) return null
  const rows = payload.filter((x: any) => x && x.value != null && x.type !== 'none' && x.color !== 'transparent' && x.fill !== 'transparent')
  if (!rows.length) return null
  const judul = labelFormatter ? labelFormatter(label, payload) : (label ?? rows[0]?.payload?.name ?? rows[0]?.name)
  return <div className="ctip" role="tooltip">
    {judul != null && judul !== '' && <div className="ctip-h">{judul}</div>}
    {rows.map((x: any, i: number) => { const f = formatter ? formatter(x.value, x.name, x, i, payload) : [fmtDef(x.value), x.name]; const [v, n] = Array.isArray(f) ? f : [f, x.name]
      const c = x.color || x.fill || x.payload?.fill || x.stroke || '#e6b457'
      return <div key={i} className="ctip-r"><i style={{ background: typeof c === 'string' && c.startsWith('url(') ? (x.payload?.fill ?? '#e6b457') : c }} /><span>{n}</span><b>{v}</b></div> })}
  </div>
}
export const TIP = { content: <ChartTip />, cursor: { fill: 'rgba(230,180,87,.08)', stroke: 'rgba(230,180,87,.35)', strokeWidth: 1 }, wrapperStyle: { outline: 'none', zIndex: 20 }, animationDuration: 120 } as any
export const AXIS = { stroke: '#7f8aa0', tick: { fill: '#9aa3b2', fontSize: 11 }, fontSize: 11, tickLine: false, axisLine: false } as const
export const GRID = { stroke: 'rgba(128,140,160,.16)', strokeDasharray: '3 4' } as const
export const LEG = { iconType: 'circle' as const, iconSize: 8, wrapperStyle: { fontSize: 11.5, paddingTop: 6, color: 'var(--text)' } }
