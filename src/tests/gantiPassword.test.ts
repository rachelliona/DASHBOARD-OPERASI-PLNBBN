import { describe, it, expect, vi } from 'vitest'
import { gantiPassword, cekKekuatan } from '../domain/gantiPassword'
import { hashPassword } from '../domain/auth'
describe('ganti password', () => {
  it('menolak bila server belum dipasang / password pendek', async () => {
    expect(await gantiPassword('racel', 'lama', 'barubaru1', '')).toMatch(/belum diaktifkan/)
    expect(await gantiPassword('racel', 'lama', 'pendek', 'https://x')).toMatch(/minimal 8/)
  })
  it('mengirim hash, bukan password baru teks biasa', async () => {
    const f = vi.fn(async (_u: string, o: any) => ({ json: async () => ({ ok: true, body: o.body }) }))
    vi.stubGlobal('fetch', f); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
    expect(await gantiPassword('Racel', 'lama123', 'BaruSekali9!', 'https://x')).toBeNull()
    const b = JSON.parse(f.mock.calls[0][1].body)
    expect(b.baruHash).toBe(await hashPassword('Racel', 'BaruSekali9!')); expect(JSON.stringify(b)).not.toContain('BaruSekali9!')
    vi.unstubAllGlobals()
  })
  it('kekuatan', () => { expect(cekKekuatan('abc').label).toBe('Lemah'); expect(cekKekuatan('BaruSekali9!').label).toBe('Kuat') })
})
