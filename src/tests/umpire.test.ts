import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { parseUmpire, parseReject, grupParam } from '../domain/umpire'
const F = '/mnt/user-data/uploads/72e9b4b0-Monitoring_Kualitas_PLN_BBN_2026'
const sec = (name: string) => { try { const t = readFileSync(F, 'utf8'); const a = t.indexOf('## Sheet name: ' + name + '\n'); const b = t.indexOf('\n## Sheet name:', a + 5); return t.slice(a + name.length + 16, b < 0 ? undefined : b) } catch { return '' } }
describe('umpire', () => {
  const u = sec('MONITORING UMPIRE'), r = sec('Terkena Reject')
  it.skipIf(!u)('MONITORING UMPIRE', () => { const x = parseUmpire(u); expect(x.length).toBeGreaterThanOrEqual(20); expect(x.length).toBeLessThanOrEqual(40); const a = x[0]; expect(a.pltu).toBe('Jawa 7'); expect(a.selesai).toBe(true); expect(a.file.some(([, v]) => /^https:/.test(v))).toBe(true); expect(a.kol.find(([h]) => h === 'GCV (umpire)')?.[1]).toBe('3791') })
  it.skipIf(!r)('Terkena Reject', () => { const x = parseReject(r); expect(x.length).toBeGreaterThan(10); expect(x.length).toBeLessThan(30); expect(x[0].params).toContain('GCV') })
  it('grup', () => { expect(grupParam('Size 50 mm')).toBe('Ukuran'); expect(grupParam('Ash')).toBe('Ash'); expect(grupParam('GCV')).toBe('GCV') })
})
