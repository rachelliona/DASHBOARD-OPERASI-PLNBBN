import { describe, it, expect } from 'vitest'
import { perubahan, tindakanHariIni, briefing } from '../domain/harian'
import type { Ship } from '../domain/monthly'
const D = 864e5, t = Date.UTC(2026, 11, 18)
const s = (id: string, ms: (number | null)[], extra: Partial<Ship> = {}): Ship => ({ id, plant: 'Suralaya', konf: 'bulan', jumlah: 8000, tbbg: 'TB ' + id, status: '', stage: '', si: id, mitraReal: 'BIB', sumber: '', jetty: 'Bunati', transport: '', moda: '', konfRaw: '', eta: null, etaTxt: '', ms: [...ms, ...Array(10 - ms.length).fill(null)], anom: false, bl: 8000, ds: null, vol: 8000, ...extra } as any)
describe('Sorotan harian', () => {
  it('mendeteksi kapal yang selesai muat & tiba sejak kemarin', () => {
    const kem = [s('a', [t - 9 * D, t - 8 * D, t - 7 * D, t - 6 * D]), s('b', [t - 9 * D, t - 8 * D, t - 7 * D, t - 6 * D, t - 4 * D, t - 3 * D])]
    const hari = [s('a', [t - 9 * D, t - 8 * D, t - 7 * D, t - 6 * D, t - D]), s('b', [t - 9 * D, t - 8 * D, t - 7 * D, t - 6 * D, t - 4 * D, t - 3 * D, t - 0.5 * D]), s('c', [t])]
    const ev = perubahan(hari, kem)!
    expect(ev.find(e => e.k === 'muat')!.kapal.map(x => x.s.id)).toEqual(['a'])
    expect(ev.find(e => e.k === 'tiba')!.kapal.map(x => x.s.id)).toEqual(['b'])
    expect(ev.find(e => e.k === 'si')!.kapal.map(x => x.s.id)).toEqual(['c'])
  })
  it('tindakan: antre bongkar lama jadi prioritas, briefing berbahasa manusia', () => {
    const hari = [1, 2, 3].map(i => s('q' + i, [t - 20 * D, t - 18 * D, t - 17 * D, t - 16 * D, t - 14 * D, t - 13 * D, t - 8 * D]))
    const tin = tindakanHariIni(hari, t, null)
    expect(tin[0].judul).toContain('antre bongkar di Suralaya'); expect(tin[0].pr).toBe(1)
    const b = briefing({ bulan: 'Desember', bulanIdx: 11, hariKe: 18, hari: 31, berjalan: true, pBl: 0.4, laju: 0.58, kebutuhan: 100000, bl: 40000, ev: null, tindakan: tin, va: null, jam: 8 })
    expect(b.salam).toBe('Selamat pagi, Tim.'); expect(b.paragraf.join(' ')).toContain('demurrage'); expect(b.paragraf.join(' ')).toContain('musim barat')
  })
})
