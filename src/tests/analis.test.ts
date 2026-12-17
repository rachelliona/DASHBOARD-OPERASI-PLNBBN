import { describe, it, expect } from 'vitest'
import { analisisPasokan } from '../domain/analis'
import type { Ship } from '../domain/monthly'
const D = 864e5, t0 = Date.UTC(2026, 10, 1)
const kapal = (id: string, bln: number, muat: number, plant = 'Suralaya', jetty = 'Bunati', mitra = 'BIB'): Ship => {
  const a = Date.UTC(2026, bln, 3); const ms = [a - 5 * D, a, a + 1 * D, a + 1.2 * D, a + (1.2 + muat) * D, a + (1.5 + muat) * D, a + (4 + muat) * D, a + (4.5 + muat) * D, a + (4.7 + muat) * D, a + (6 + muat) * D]
  return { id, plant, konf: 'bulan', jumlah: 10000, tbbg: 'TB ' + id, status: '', stage: 'unloading', si: id, mitraReal: mitra, sumber: '', jetty, transport: '', moda: '', konfRaw: '', eta: ms[6] - 3 * D, etaTxt: '', ms, anom: false, bl: 10000, ds: 10000, vol: 10000 }
}
describe('Analis Virtual Pasokan', () => {
  it('menemukan hambatan muat, kasus serupa, dan rekomendasi', () => {
    const months: Record<string, { ships: Ship[] }> = {}
    const B = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November']
    B.forEach((b, i) => { months[b] = { ships: Array.from({ length: 6 }, (_, k) => kapal(b + k, i, i === 7 ? 6 : 1.5)) } })
    const r = analisisPasokan({ bulan: 'November', months: { ...months, November: { ships: Array.from({ length: 6 }, (_, k) => kapal('N' + k, 10, 5)) } }, ref: t0 + 40 * D })
    const t = r.temuan.find(x => x.kat === 'tahap' && x.judul.includes('Durasi muat'))!
    expect(t).toBeTruthy(); expect(t.judul).toContain('Bunati'); expect(t.dampak.kapal).toBe(6)
    expect(t.kasusTeks).toContain('Agustus'); expect(t.rekom.length).toBeGreaterThan(0)
    expect(t.pola.join(' ')).toContain('BIB')
    expect(r.ringkasan.length).toBe(3)
  })
  it('tanpa masalah → tidak ada temuan tahap', () => {
    const months: Record<string, { ships: Ship[] }> = { Oktober: { ships: Array.from({ length: 6 }, (_, k) => kapal('O' + k, 9, 1.5)) }, November: { ships: Array.from({ length: 6 }, (_, k) => kapal('N' + k, 10, 1.5)) } }
    const r = analisisPasokan({ bulan: 'November', months, ref: t0 + 40 * D })
    expect(r.temuan.filter(x => x.kat === 'tahap')).toHaveLength(0)
  })
})
