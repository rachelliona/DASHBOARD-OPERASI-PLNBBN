import { describe, it, expect } from 'vitest'
import { semuaForecast, registerRisiko } from '../domain/forecast'
import type { Ship } from '../domain/monthly'
const D = 864e5
const sh = (id: string, bln: number, ms: (number | null)[], extra: Partial<Ship> = {}): Ship => ({ id, plant: 'Suralaya', konf: 'bulan', jumlah: 8000, tbbg: 'TB ' + id, status: '', stage: '', si: id, mitraReal: 'BIB', sumber: '', jetty: 'Bunati', transport: '', moda: '', konfRaw: '', eta: null, etaTxt: '', ms: [...ms, ...Array(10 - ms.length).fill(null)], anom: false, bl: 8000, ds: 8000, vol: 8000, ...extra } as any)
const penuh = (id: string, bln: number, dok = 0.5) => { const a = Date.UTC(2026, bln, 5); const st = [2, 1, 0.3, 1.5, dok, 3, 1, 0.3, 1.5]; const ms = [a]; st.forEach(d => ms.push(ms[ms.length - 1] + d * D)); return sh(id, bln, ms, { eta: ms[6] }) }
describe('Forecast per kapal', () => {
  const months: Record<string, { ships: Ship[] }> = {}
  ;['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November'].forEach((b, i) => { months[b] = { ships: Array.from({ length: 6 }, (_, k) => penuh(b + k, i)) } })
  const ref = Date.UTC(2026, 11, 20)
  const tertahan = sh('X', 11, [ref - 12 * D, ref - 10 * D, ref - 9 * D, ref - 8.7 * D, ref - 7 * D], { eta: ref - 3 * D, jumlah: 50000, bl: 50000, tbbg: 'MV Tertahan' })
  const lancar = sh('Y', 11, [ref - 2 * D, ref - 0.5 * D], { eta: ref + 8 * D })
  months.Desember = { ships: [tertahan, lancar] }
  const r = semuaForecast({ bulan: 'Desember', months, ref })
  it('kapal tertahan dokumen → risiko tinggi & penyebab dokumen', () => {
    const p = r.pred.find(x => x.s.id === 'X')!
    expect(p.risiko).toBe('tinggi'); expect(p.posisi).toContain('dokumen')
    expect(r.sebab.pareto[0].nama).toContain('Dokumen')
  })
  it('kapal lancar → perkiraan tiba sekitar normal & risiko rendah', () => {
    const p = r.pred.find(x => x.s.id === 'Y')!
    expect(p.risiko).toBe('rendah'); expect(p.tiba50).toBeGreaterThan(ref); expect(p.tiba50!).toBeLessThan(ref + 10 * D)
  })
  it('kasus gagal punya opsi & rekomendasi', () => {
    expect(r.gagal.length).toBeGreaterThan(0); expect(r.gagal[0].rekomendasi).toBeTruthy(); expect(r.gagal[0].opsi.length).toBeGreaterThan(0)
  })
  it('register risiko: kapal berisiko punya antisipasi, penanggulangan, PIC; kapal lancar tidak masuk', () => {
    const reg = registerRisiko(r)
    const x = reg.find(z => z.id === 'X')!
    expect(x).toBeTruthy(); expect(x.antisipasi.length).toBeGreaterThan(10); expect(x.tanggulangi.length).toBeGreaterThan(10); expect(x.pic).toBeTruthy()
    expect(x.kategori).toContain('Berisiko gagal')
    expect(reg.find(z => z.id === 'Y')).toBeUndefined()
  })
})
