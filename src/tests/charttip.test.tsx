import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChartTip } from '../components/chartTheme'
describe('ChartTip', () => {
  it('judul, warna, nilai terformat; seri transparan disembunyikan', () => {
    const html = renderToStaticMarkup(<ChartTip active label="Januari" formatter={(v: any, n: any) => [v.toLocaleString('id-ID') + ' MT', n]} payload={[{ name: 'Loading (B/L)', value: 332283, color: '#38bdf8' }, { name: 'Total', value: 1, fill: 'transparent' }]} />)
    expect(html).toContain('Januari'); expect(html).toContain('332.283 MT'); expect(html).toContain('#38bdf8'); expect(html).not.toContain('Total')
  })
  it('kosong saat tidak aktif', () => { expect(renderToStaticMarkup(<ChartTip active={false} payload={[]} />)).toBe('') })
})
