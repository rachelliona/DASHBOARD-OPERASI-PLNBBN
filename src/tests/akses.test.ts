import { describe, it, expect } from 'vitest'
import { boleh, setAkses } from '../config/akses'
import { isAdmin, bisaKoreksiBesar, navFor } from '../config/nav'
describe('Hak akses terpusat', () => {
  it('bawaan sama dengan daftar lama', () => { expect(isAdmin({ id: 'racel' })).toBe(true); expect(isAdmin({ id: 'billy' })).toBe(false); expect(bisaKoreksiBesar({ id: 'x', nama: 'Andi Pratama' })).toBe(true); expect(boleh('bukaSheetOds', { id: 'tsani' })).toBe(true) })
  it('bisa diubah; racel tetap admin; * = semua', () => {
    setAkses({ admin: [], odsBatubara: ['andara'], koreksiBesar: ['*'] })
    expect(isAdmin({ id: 'racel' })).toBe(true); expect(boleh('odsBatubara', { id: 'billy' })).toBe(false); expect(boleh('koreksiBesar', { id: 'siapa' })).toBe(true)
    const semua = navFor(false, false, { id: 'billy' }).flatMap(n => [n, ...(n.children ?? [])]); expect(semua.some(n => n.label === 'ODS Batubara')).toBe(false)
    expect(navFor(false, false, { id: 'andara' }).flatMap(n => [n, ...(n.children ?? [])]).some(n => n.label === 'ODS Batubara')).toBe(true)
    setAkses({})
  })
})
