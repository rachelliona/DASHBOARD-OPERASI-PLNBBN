// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { isiSel, selNcr } from '../kualitas/ncrExcel'
describe('NCR Excel', () => {
  it('mengisi sel template tanpa merusak XML', async () => {
    const z = await JSZip.loadAsync(readFileSync('public/kualitas/Template-NCR.xlsx'))
    const xml = await z.file('xl/worksheets/sheet1.xml')!.async('string')
    const out = isiSel(xml, selNcr({ si: '123/SI', nominasi: 'TB A & BG B', port: 'Taboneo', param: 'GAR (ARB)', skor: '3.900', standar: '4.000', penalti: '5%', keterjadian: 'rendah', penanganan: 'inventarisasi', risiko: 'Rendah', rekomendasi: 'jaga <stockpile>', tglPengawasan: '' }))
    expect(out).toContain('Nomor SI : 123/SI'); expect(out).toContain('TB A &amp; BG B'); expect(out).toContain('jaga &lt;stockpile&gt;')
    expect(out.match(/<c r="E6"/g)?.length).toBe(1)
    expect(new DOMParser().parseFromString(out, 'application/xml').getElementsByTagName('parsererror').length).toBe(0)
  })
})
