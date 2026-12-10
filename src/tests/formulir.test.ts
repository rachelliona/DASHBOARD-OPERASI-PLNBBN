import { it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { parseUmpire, parseReject, grupParam } from '../domain/umpire'
import { pdfNcr, pdfVerifikasi, ncrDefault } from '../kualitas/formulir'
import { STD_CADANGAN } from '../domain/reject'
it('formulir PDF', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('x')))
  let t = ''; try { t = readFileSync('/mnt/user-data/uploads/72e9b4b0-Monitoring_Kualitas_PLN_BBN_2026', 'utf8') } catch { return }
  const sec = (n: string) => { const a = t.indexOf('## Sheet name: ' + n + '\n'); const b = t.indexOf('\n## Sheet name:', a + 5); return t.slice(a + n.length + 16, b) }
  const rej = parseReject(sec('Terkena Reject')), ump = parseUmpire(sec('MONITORING UMPIRE'))
  const n = await pdfNcr(rej.flatMap(r => ncrDefault(r, 'Jetty BAR', grupParam))); expect(n.getNumberOfPages()).toBeGreaterThan(17)
  const v = await pdfVerifikasi(ump.map(u => ({ u, std: STD_CADANGAN.find(s => s.k === 'BIB') ?? null }))); expect(v.getNumberOfPages()).toBe(29)
  require('fs').writeFileSync('/home/claude/forms/ncr.pdf', Buffer.from(n.output('arraybuffer'))); require('fs').writeFileSync('/home/claude/forms/ver.pdf', Buffer.from(v.output('arraybuffer')))
})
