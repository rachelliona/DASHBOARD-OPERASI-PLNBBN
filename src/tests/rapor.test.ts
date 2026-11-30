import { describe, it, expect } from 'vitest'
import { hitungRapor, BOBOT_AWAL, gradeDari } from '../domain/rapor'
const D = 864e5, now = Date.UTC(2026, 6, 2) // ±setengah tahun
const ship = (k: string, si: string, tiba: number, bl = 7000) => ({ id: si, mitraReal: k, sumber: 'PT ' + k + ' Jaya', si, tbbg: 'TB ' + si, bl, ds: null, vol: bl, ms: [null, tiba, null, null, tiba + D, null, null, null, null, null] }) as any
const si = (n: number, mulai: string, selesai: string) => ({ nomor: n, tahun: 2026, laycanMulai: mulai, laycanSelesai: selesai }) as any
describe('Rapor mitra', () => {
  it('skor gabungan + grade', () => {
    const t = (d: string) => Date.parse(d)
    const ships = [ship('AAA', '1', t('2026-03-05')), ship('AAA', '2', t('2026-04-05')), ship('AAA', '3', t('2026-05-10')), ship('BBB', '4', t('2026-03-01'))]
    const sis = [si(1, '2026-03-04', '2026-03-06'), si(2, '2026-04-04', '2026-04-06'), si(3, '2026-05-01', '2026-05-03')]
    const q = [{ s: { mitra: 'AAA', turun: 40 } as any, reject: false }, { s: { mitra: 'AAA', turun: 60 } as any, reject: true }]
    const r = hitungRapor({ ships, si: sis, kualitas: q, ods: [{ m: 'AAA', t: 100, o1: 10, o2: 10 } as any], kontrak: [{ tambang: 'PT AAA Jaya', vol: 42000, status: 1, mulai: '1 Januari 2026', akhir: '31 Desember 2026' } as any], bobot: BOBOT_AWAL, now })
    const a = r.find(x => x.kode === 'AAA')!
    expect(a.laycan).toMatchObject({ tepat: 2, telat: 1, skor: 67 }); expect(a.kualitas.dinilai).toBe(2); expect(a.realisasi.real).toBe(21000); expect(a.realisasi.skor).toBe(100); expect(a.hutang.skor).toBe(80)
    expect(a.skor).not.toBeNull(); expect(r.find(x => x.kode === 'BBB')!.skor).toBeNull()
  })
  it('grade', () => { expect(gradeDari(90)).toBe('A'); expect(gradeDari(72)).toBe('B'); expect(gradeDari(60)).toBe('C'); expect(gradeDari(10)).toBe('D') })
})
