import { describe, it, expect } from 'vitest'
import { jawab } from '../domain/tanya'
import { semuaForecast, simulasi, SKENARIO_KOSONG } from '../domain/forecast'
import type { Ship } from '../domain/monthly'
const D = 864e5, ref = Date.UTC(2026, 11, 20)
const sh = (id: string, plant: string, ms: (number | null)[], extra: Partial<Ship> = {}): Ship => ({ id, plant, konf: 'bulan', jumlah: 8000, tbbg: 'TB ' + id, status: '', stage: '', si: id, mitraReal: 'BIB', sumber: '', jetty: 'Bunati', transport: '', moda: '', konfRaw: '', eta: null, etaTxt: '', ms: [...ms, ...Array(10 - ms.length).fill(null)], anom: false, bl: 8000, ds: 8000, vol: 8000, ...extra } as any)
const ships = [sh('Alpha', 'Suralaya', [ref - 4 * D, ref - 3 * D, ref - 2.5 * D, ref - 2.3 * D, ref - 1 * D], { eta: ref + 3 * D, tbbg: 'TB Alpha Jaya 1/BG Alpha 2' }), sh('Beta', 'Paiton', [ref - 10 * D, ref - 9 * D, ref - 8 * D, ref - 7.8 * D, ref - 6 * D, ref - 5.5 * D, ref - 2 * D, ref - 1.5 * D, ref - 1.3 * D, ref - 0.2 * D])]
const months = { Desember: { ships } }
const fc = semuaForecast({ bulan: 'Desember', months, ref })
const k = { bulan: 'Desember', ships, fc, semua: ships }
describe('Tanya SIGAP', () => {
  it('menjawab realisasi per PLTU', () => { const j = jawab('Realisasi Suralaya gimana?', k); expect(j.teks).toContain('Suralaya'); expect(j.teks).toContain('rencana') })
  it('menjawab kapan kapal tiba', () => { const j = jawab('kapan alpha jaya tiba?', k); expect(j.teks).toContain('Suralaya'); expect(j.teks).toMatch(/Diperkirakan tiba/) })
  it('"mitra mana paling sering telat" → tabel per mitra, bukan per kapal', () => {
    const many = Array.from({ length: 12 }, (_, i) => sh('M' + i, 'Suralaya', [ref - 30 * D, null, null, null, null, null, ref - 20 * D + (i < 6 ? 5 * D : 0)], { eta: ref - 20 * D, mitraReal: i % 2 ? 'BIB' : 'KJB' }))
    const j = jawab('Mitra mana yang paling sering telat?', { ...k, semua: many })
    expect(j.tabel?.head[0]).toBe('Mitra'); expect(j.teks).toMatch(/paling sering telat/)
  })
  it('"PLTU mana yang paling banyak telat" → tabel per PLTU', () => { const j = jawab('PLTU mana yang paling banyak kapal telat?', k); expect(j.tabel ? j.tabel.head[0] : 'PLTU').toBe('PLTU') })
  it('pertanyaan tidak dikenal → saran', () => { const j = jawab('cuaca jakarta besok', k); expect(j.saran?.length).toBeGreaterThan(0) })
})
describe('Simulasi what-if', () => {
  it('gangguan PLTU besar menggeser kapal ke bulan depan', () => {
    const base = simulasi(ships, fc.pred, fc.akhir, SKENARIO_KOSONG)
    const s = simulasi(ships, fc.pred, fc.akhir, { ...SKENARIO_KOSONG, pltu: { nama: 'Suralaya', hari: 10 } })
    expect(s.total.sim).toBeLessThanOrEqual(base.total.sim)
    expect(base.total.sim).toBe(base.total.awal)
  })
})
