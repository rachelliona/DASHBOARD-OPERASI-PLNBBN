import { describe, it, expect } from 'vitest'
import { kunciNama, unitArmada, unitPelacak, cocokkan, jarakNm, koordPltu, gerakDari, perkiraanTiba, gabungJejak, mirip, lamaDiam } from '../domain/ais'

describe('AIS: nama & armada', () => {
  it('kunci nama', () => { expect(kunciNama('TB. Hasnur 09')).toBe('HASNUR9'); expect(kunciNama('HASNUR 9')).toBe('HASNUR9'); expect(kunciNama('MV. ABC JAYA')).toBe('ABCJAYA'); expect(kunciNama('BG BARUNA POWER (300 ft)')).toBe('BARUNAPOWER') })
  it('unit armada & pelacak', () => {
    expect(unitArmada('TB HASNUR 09 / BG HASNUR 308').map(u => u.jenis)).toEqual(['TB', 'BG'])
    expect(unitPelacak('TB Entebe Star 57/BG Finacia 95')?.nama).toBe('TB Entebe Star 57')
    expect(unitPelacak('MV Sea Dragon')?.jenis).toBe('MV')
  })
  it('cocok otomatis hanya bila unik; kandidat bila mirip', () => {
    const reg = { 525001: { n: 'HASNUR 9', t: 0 }, 525002: { n: 'HASNUR 19', t: 0 }, 525003: { n: 'ENTEBE STAR 57', t: 0 } }
    expect(cocokkan('TB HASNUR 09', reg).mmsi).toBe(525001)
    expect(cocokkan('TB ENTEBE STAR 57', reg)).toMatchObject({ mmsi: 525003, cocok: 'otomatis' })
    const c = cocokkan('TB ENTEBESTAR 5', reg); expect(c.mmsi).toBeNull()
    expect(cocokkan('TB X', reg, 525002)).toMatchObject({ mmsi: 525002, cocok: 'manual' })
    expect(mirip('HASNUR9', 'HASNUR19')).toBeLessThan(0.7)
  })
})
describe('AIS: posisi', () => {
  it('jarak & koordinat PLTU', () => { const p = koordPltu('PLTU Indramayu')!; expect(p.nama).toBe('Indramayu'); expect(jarakNm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(60, 0) })
  it('status gerak', () => {
    const now = Date.UTC(2026, 10, 30); const p = (sog: number, nav: number | null = 0, jam = 1) => ({ lat: 0, lon: 0, sog, cog: 0, hdg: 0, nav, t: now - jam * 36e5 })
    expect(gerakDari(p(8), now)).toBe('berlayar'); expect(gerakDari(p(0, 1), now)).toBe('jangkar'); expect(gerakDari(p(0, 5), now)).toBe('sandar'); expect(gerakDari(p(8, 0, 20), now)).toBe('basi'); expect(gerakDari(null, now)).toBe('hilang')
  })
  it('perkiraan tiba + jejak + lama diam', () => {
    const now = Date.UTC(2026, 10, 30, 0); const d = koordPltu('Indramayu')!
    const t: any = { pltu: 'Indramayu', pos: { lat: d.lat + 1, lon: d.lon, sog: 6, cog: 0, hdg: 0, nav: 0, t: now }, jejak: [] }
    const e = perkiraanTiba(t, now); expect(e.jarak).toBeCloseTo(60, 0); expect((e.tiba! - now) / 36e5).toBeCloseTo(10, 0)
    const j = gabungJejak([], [{ lat: 1, lon: 1, sog: 5, cog: 0, hdg: 0, nav: 0, t: now }, { lat: 1, lon: 1, sog: 0, cog: 0, hdg: 0, nav: 0, t: now + 5 * 6e4 }, { lat: 1, lon: 1, sog: 0, cog: 0, hdg: 0, nav: 0, t: now + 3 * 36e5 }])
    expect(j.length).toBe(2); expect(lamaDiam({ jejak: [[now, 0, 0, 0], [now + 4 * 36e5, 0, 0, 0.1]] } as any)).toBe(4)
  })
})
describe('AIS: pencocokan lebih pintar', () => {
  it('tahun & angka romawi', () => { expect(kunciNama('TB Nusa VII 2022')).toBe('NUSA7'); expect(kunciNama('TB Lintas Samudera XXX')).toBe('LINTASSAMUDERA30'); expect(kunciNama('TB. AH 98 2022')).toBe('AH98'); expect(kunciNama('KM.LINTANG SAMUDERA')).toBe('LINTANGSAMUDERA') })
  it('kandidat sangat mirip & nomor sama -> otomatis', () => {
    const reg = { 525010: { n: 'BOMAS POTENZA 1', t: 0 }, 525011: { n: 'LINTAS SAMUDRA 30', t: 0 } }
    expect(cocokkan('TB Lintas Samudera XXX', reg)).toMatchObject({ mmsi: 525011, cocok: 'otomatis' })
  })
})
describe('AIS: nomor lambung mirip tahun tidak dibuang', () => {
  it('SRIKANDI BARUNA 2003 != 2001', () => { expect(kunciNama('TB Srikandi Baruna 2003')).toBe('SRIKANDIBARUNA2003'); expect(cocokkan('TB Srikandi Baruna 2003', { 1: { n: 'SRIKANDI BARUNA 2001', t: 0 } }).mmsi).toBeNull() })
})
