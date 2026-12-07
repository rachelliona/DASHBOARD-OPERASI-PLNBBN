import { describe, it, expect } from 'vitest'
import { rentangSheet, nilaiSheet, muatSheet, singkatTransport } from '../si/sheet'
import { kosong } from '../si/types'
describe('format baris spreadsheet', () => {
  it('laycan/ETA', () => { expect(rentangSheet('2026-11-25', '2026-11-27', '2026-11-20')).toBe('25-27'); expect(rentangSheet('2026-12-05', '2026-12-06', '2026-11-20', true)).toBe('05-06/12'); expect(rentangSheet('2026-11-30', '2026-12-02', '2026-11-20')).toBe('30/11-02/12') })
  it('nilai', () => {
    const s = { ...kosong(), nomor: 3116, tanggal: '2026-11-20', pemohon: 'billy', mitra: 'PT Barasentosa Lestari', tambang: 'PT Barasentosa Lestari', transporter: 'PT Pelayaran Bahtera Adhiguna', skema: 'FOB' as const, muat: 'Tanah Merah Coal Terminal, Kalimantan Timur', pltu: 'Indramayu', laycanMulai: '2026-11-25', laycanSelesai: '2026-11-27', etaMulai: '2026-12-05', etaSelesai: '2026-12-06' }
    const n = nilaiSheet(s, [['Tanah Merah Coal Terminal', 'Kalimantan Timur', 'Kaltim']])
    expect(n).toMatchObject({ tanggal: '20/11/2026', pemohon: 'Billy', tambang: 'BSL', muat: 'Kaltim', laycan: '25-27', eta: '05-06/12', bongkar: 'PLTU Indramayu', kepada: 'BSL & BAG' })
  })
  it('helper', () => { expect(singkatTransport('PT Pelayaran Bahtera Adhiguna')).toBe('BAG'); expect(muatSheet('X', [])).toBe('X') })
})

import { bongkarSheet } from '../si/sheet'
describe('bongkarSheet', () => {
  it('pakai kata PLTU, tanpa DUKS & provinsi', () => {
    expect(bongkarSheet('DUKS PLTU Jeneponto, Sulawesi Selatan')).toBe('PLTU Jeneponto')
    expect(bongkarSheet('Celukan Bawang')).toBe('PLTU Celukan Bawang')
    expect(bongkarSheet('PLTU Tj. Awar-awar')).toBe('PLTU Tj. Awar-awar')
  })
})
import { pelabuhanBongkar } from '../si/logic'
describe('pelabuhan bongkar otomatis', () => {
  it('awalan PLTU + Kab/Kota', () => {
    expect(pelabuhanBongkar('Adipala. Kab. Cilacap')).toBe('PLTU Adipala, Kabupaten Cilacap')
    expect(pelabuhanBongkar('Suralaya')).toBe('PLTU Suralaya, Kota Cilegon')
    expect(pelabuhanBongkar('Tanjung Awar-Awar, Tuban')).toBe('PLTU Tanjung Awar-Awar, Kabupaten Tuban')
    expect(pelabuhanBongkar('Mamuju 2 x 25 MW')).toBe('PLTU Mamuju 2 x 25 MW, Kabupaten Mamuju')
    expect(pelabuhanBongkar('Jetty Maspion, Gresik, Jawa Timur')).toBe('Jetty Maspion, Kabupaten Gresik')
    expect(pelabuhanBongkar('PT Indonesia Energi Dinamika', 'Desa Tj. Batu, Kecamatan Tenggarong Seberang, Kabupaten Kutai Kartanegara, Kalimantan Timur 75572')).toBe('PLTU PT Indonesia Energi Dinamika, Kabupaten Kutai Kartanegara')
    expect(pelabuhanBongkar('PLTU Sulut 1')).toBe('PLTU Sulut 1, Kabupaten Bolaang Mongondow Utara')
    expect(bongkarSheet('PLTU Adipala, Kabupaten Cilacap')).toBe('PLTU Adipala')
  })
})
