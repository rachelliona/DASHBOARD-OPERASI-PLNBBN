import { describe, it, expect } from 'vitest'
import { shipperTeks } from '../si/logic'
describe('Shipper QQ', () => {
  it('Trungtum: Tebo Prima QQ Trungtum QQ PLN BBN', () => expect(shipperTeks({ mitra: 'PT Trungtum Bebatuan Cemerlang', tambang: 'PT Tebo Prima' })).toBe('PT Tebo Prima QQ PT Trungtum Bebatuan Cemerlang QQ PT PLN Batubara Niaga'))
  it('ABM: tambang QQ mitra QQ PLN BBN (sesuai SI 3594)', () => expect(shipperTeks({ mitra: 'PT Arcadia Bhumi Mineral', tambang: 'PT Energi Batubara Perkasa' })).toBe('PT Energi Batubara Perkasa QQ PT Arcadia Bhumi Mineral QQ PT PLN Batubara Niaga'))
  it('mitra lain tetap: mitra QQ PLN BBN', () => expect(shipperTeks({ mitra: 'PT Borneo Indobara', tambang: 'PT Borneo Indobara' })).toBe('PT Borneo Indobara QQ PT PLN Batubara Niaga'))
})
