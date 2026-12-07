import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { ekstrakSI, angka, rentang } from '../si/ekstrak'
const ref = JSON.parse(readFileSync(new URL('../../public/si/ref.json', import.meta.url), 'utf8'))
const BL = `BILL OF LADING
Shipper : PT BARASENTOSA LESTARI
Consignee : TO ORDER OF PT PLN BATUBARA NIAGA
Notify Party : PT PLN Nusantara Power
Name of Vessel : TB. ENTEBE STAR 57 / BG. FINACIA 95
Port of Loading : Jetty SBL Port, Sungai Lalan
Port of Discharge : PLTU Indramayu, Jawa Barat
Description of Goods : Indonesian Steam Coal in Bulk
Quantity : 7.512,350 MT
Place and Date of Issue : Sungai Lalan, 28 November 2026`
describe('Ekstrak SI dari dokumen', () => {
  it('angka & tanggal', () => { expect(angka('7.512,350')).toBe(7512.35); expect(angka('7,353.292')).toBe(7353.292); expect(angka('7500')).toBe(7500); expect(rentang('25-27 Nov 2026', 2026)).toEqual(['2026-11-25', '2026-11-27']); expect(rentang('06/12/2026', 2026)).toEqual(['2026-12-06', '2026-12-06']); expect(rentang('3-5', 2026, 12)).toEqual(['2026-12-03', '2026-12-05']) })
  it('Bill of Lading', () => {
    const { isi } = ekstrakSI(BL, ref, new Date('2026-11-30'))
    expect(isi.kapal).toBe('TB ENTEBE STAR 57 / BG FINACIA 95'); expect(isi.volume).toBe(7512.35); expect(isi.mitra).toBe('PT Barasentosa Lestari')
    expect(isi.muat).toMatch(/SBL Port/); expect(isi.pltu).toMatch(/Indramayu/); expect(isi.bongkar).toMatch(/^PLTU Indramayu/)
  })
  it('pesan WA', () => {
    const wa = `Mohon dibuatkan SI\nMitra: PT Borneo Indobara\nKapal TB Liberty 27 / BG Azamara 3 (300 ft)\nVol 7.500 MT\nLaycan 3-5 Des\nETA 10-11 Des\nTujuan PLTU Paiton\nTransportir PT Pelayaran Bahtera Adhiguna\nFOB`
    const { isi } = ekstrakSI(wa, ref, new Date('2026-12-01'))
    expect(isi.kapal).toBe('TB Liberty 27 / BG Azamara 3'); expect(isi.laycanMulai).toBe('2026-12-03'); expect(isi.laycanSelesai).toBe('2026-12-05'); expect(isi.etaMulai).toBe('2026-12-10'); expect(isi.pltu).toMatch(/Paiton/); expect(isi.mitra).toBe('PT Borneo Indobara'); expect(isi.transporter).toMatch(/Bahtera Adhiguna/); expect(isi.moda).toMatch(/^300/); expect(isi.skema).toBe('FOB')
  })
})
describe('B/L Bhumi Jati (OCR)', () => {
  it('Tanjung Jati B 5&6', () => {
    const t = `CODE NAME : "CONGENBILL".EDITION 1994 BILL OF LADING B/L No.\nShipper 25/BJM-TGJ/XI/26\nPT. PRIMA MULTI MINERAL\nJL. RAWAGELAM I NO. 9\nConsignee\nPT. BHUMI JATI POWER\nSUMMITMAS I, 15TH FLOOR\nNotify Party\nPT. BHUMI JATI POWER\nVessel Port of loading\nMV. LUMOSO SAYANG TABONEO, INDONESIA\nPort of discharge\nJETTY PLTU TANJUNG JATI B UNIT 5&6, CENTRAL JAVA\nShipper's description of goods Gross weight\nINDONESIAN STEAM COAL 78,000 MT`
    const { isi } = ekstrakSI(t, ref, new Date('2026-12-01'))
    expect(isi.mitra).toMatch(/PRIMA MULTI MINERAL/i); expect(isi.kapal).toBe('MV LUMOSO SAYANG'); expect(isi.muat).toMatch(/Taboneo/); expect(isi.pltu).toMatch(/Tanjung Jati B/); expect(isi.volume).toBe(78000)
  })
})
import { pilihJam } from '../domain/snapshot'
describe('pilihJam', () => { it('terdekat tidak melewati', () => { const d = ['07:20', '08:21', '09:20', '10:22']; expect(pilihJam(d, '09:47')).toBe('09:20'); expect(pilihJam(d, '08:21')).toBe('08:21'); expect(pilihJam(d, '06:00')).toBe(null); expect(pilihJam([], '10:00')).toBe(null) }) })
