import { describe, it, expect } from 'vitest'
import { kontrakTerbaru, shipperTeks } from '../si/logic'
describe('Shipper QQ', () => {
  it('Trungtum: Tebo Prima QQ Trungtum QQ PLN BBN', () => expect(shipperTeks({ mitra: 'PT Trungtum Bebatuan Cemerlang', tambang: 'PT Tebo Prima' })).toBe('PT Tebo Prima QQ PT Trungtum Bebatuan Cemerlang QQ PT PLN Batubara Niaga'))
  it('ABM: tambang QQ mitra QQ PLN BBN (sesuai SI 3594)', () => expect(shipperTeks({ mitra: 'PT Arcadia Bhumi Mineral', tambang: 'PT Energi Batubara Perkasa' })).toBe('PT Energi Batubara Perkasa QQ PT Arcadia Bhumi Mineral QQ PT PLN Batubara Niaga'))
  it('mitra lain tetap: mitra QQ PLN BBN', () => expect(shipperTeks({ mitra: 'PT Borneo Indobara', tambang: 'PT Borneo Indobara' })).toBe('PT Borneo Indobara QQ PT PLN Batubara Niaga'))
})

describe('kontrak terbaru', () => {
  const M = [['PT Mandiri Inti Perkasa', '011.PJ/EPI.01.01/DIRPLNBBN/2024'], ['PT Bumi Alam Raya', '007A.PJ.K/EPI.01.01/DIRPLNBBN/2023'], ['PT Mandiri Inti Perkasa', '025A.PJ/EPI.01.01/DIRPLNBBN/2026'], ['PT Bumi Alam Raya', '009A.PJ/EPI.01.01/DIRPLNBBN/2026'], ['PT Jhonlin Group.', '018.PJ/EPI.01.01/DIRPLNBBN/2025'], ['PT Jhonlin Group', '009.PJ/EPI.01.01/DIRPLNBBN/2026'], ['PT X', '025.PJ/A/2026'], ['PT X', '025A.PJ/A/2026'], ['PT X', '030.PJ/A/2025']]
  it('tahun terbaru, lalu nomor terbaru', () => {
    expect(kontrakTerbaru(M, 'PT Mandiri Inti Perkasa')).toBe('025A.PJ/EPI.01.01/DIRPLNBBN/2026')
    expect(kontrakTerbaru(M, 'pt bumi alam raya')).toBe('009A.PJ/EPI.01.01/DIRPLNBBN/2026')
    expect(kontrakTerbaru(M, 'PT Jhonlin Group')).toBe('009.PJ/EPI.01.01/DIRPLNBBN/2026')
    expect(kontrakTerbaru(M, 'PT X')).toBe('025A.PJ/A/2026')
  })
})
