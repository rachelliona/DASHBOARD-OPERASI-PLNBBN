import { describe, it, expect } from 'vitest'
import { analisisLaporan, teksWa } from '../domain/analisLaporan'
import type { Ship } from '../domain/monthly'
const sh = (id: string, plant: string, bl: number | null, stage: string, konf = 'bulan'): Ship => ({ id, plant, konf, jumlah: 10000, tbbg: 'TB ' + id, status: '', stage, si: id, mitraReal: 'BIB', sumber: 'BIB', jetty: 'Bunati', transport: '', moda: '', konfRaw: '', eta: null, etaTxt: '', ms: [Date.UTC(2026, 11, 1), null, null, null, null, null, null, null, null, null], anom: false, bl, ds: null, vol: 10000 } as any)
describe('Analisis Laporan Harian', () => {
  it('menilai posisi terhadap laju waktu dan menulis bagian per slide', () => {
    const ships = [sh('a', 'Suralaya', 10000, 'sailing'), sh('b', 'Suralaya', null, 'terjadwal'), sh('c', 'Paiton', null, 'terjadwal'), sh('d', 'Paiton', null, 'terjadwal')]
    const rows = [{ pltu: 'Suralaya', wilayah: 'JAMALI', target: 20000, carryOver: 0, bl: 10000, ds: 0, sailing: 10000, terjadwal: 10000 }, { pltu: 'Paiton', wilayah: 'JAMALI', target: 20000, carryOver: 0, bl: 0, ds: 0, terjadwal: 20000 }]
    const h = analisisLaporan({ bulan: 'Desember', rows, ships, months: { Desember: { ships } }, tanggal: Date.UTC(2026, 11, 20), resmi: null, kemarin: null })
    const mon = h.bagian.find(b => b.id === 'monitor')!
    expect(mon.headline).toContain('25%'); expect(mon.status).toBe('kritis')
    const jm = h.bagian.find(b => b.id === 'reg-JAMALI')!
    expect(jm.perhatian.map(p => p.nama)).toContain('Paiton')
    expect(teksWa(h, 'Desember')).toContain('JAMALI')
  })
})
