import { describe, it, expect } from 'vitest'
import { hitungDem, PARAM_AWAL, jenisModa } from '../domain/demurrage'
const H = 36e5, D = 864e5, T0 = Date.UTC(2026, 10, 20)
const kapal = (ms: Record<number, number>, o: any = {}) => ({ id: 'x', plant: 'Indramayu', tbbg: 'TB A / BG B', moda: 'Tongkang', transport: 'BAG', bl: 7200, ds: null, vol: 7200, ms: Array.from({ length: 10 }, (_, i) => ms[i] ?? null), ...o }) as any
describe('Demurrage', () => {
  it('selesai tanpa demurrage', () => { const r = hitungDem(kapal({ 6: T0, 7: T0 + 10 * H, 8: T0 + 12 * H, 9: T0 + 30 * H }), PARAM_AWAL, T0 + 5 * D); expect(r.izinHari).toBeCloseTo(1.44); expect(r.status).toBe('selesai-aman'); expect(r.biaya).toBe(0); expect(r.tungguSandarJam).toBe(10) })
  it('selesai kena demurrage 2 hari', () => { const r = hitungDem(kapal({ 6: T0, 9: T0 + 6 * H + 3.44 * D }), PARAM_AWAL, T0 + 9 * D); expect(r.lebihHari).toBeCloseTo(2); expect(r.biaya).toBeCloseTo(80_000_000); expect(r.status).toBe('selesai-dem') })
  it('masih berjalan: berisiko / lewat + perkiraan', () => {
    const now = T0 + 6 * H + 1.3 * D; const r = hitungDem(kapal({ 6: T0 }), PARAM_AWAL, now); expect(r.status).toBe('risiko'); expect(r.perkiraanLebihHari).toBeCloseTo(1.3)
    const r2 = hitungDem(kapal({ 6: T0 }), PARAM_AWAL, T0 + 3 * D); expect(r2.status).toBe('lewat')
  })
  it('belum tiba; AIS bisa jadi waktu tiba', () => { expect(hitungDem(kapal({}), PARAM_AWAL, T0).status).toBe('belum'); const r = hitungDem(kapal({}), PARAM_AWAL, T0 + D, 'bongkar', T0); expect(r.dariAis).toBe(true); expect(r.status).not.toBe('belum') })
  it('moda MV + tarif per transportir', () => { expect(jenisModa({ moda: '', tbbg: 'MV Sea Lion' })).toBe('mv'); const r = hitungDem(kapal({ 6: T0, 9: T0 + 6 * H + 2.44 * D }), { ...PARAM_AWAL, tarifTransport: { BAG: 10 } }, T0); expect(r.biaya).toBeCloseTo(10) })
})
