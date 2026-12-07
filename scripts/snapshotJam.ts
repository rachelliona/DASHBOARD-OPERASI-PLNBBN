/** Snapshot per jam (ringan, gzip) untuk Laporan Harian: sheet bulan berjalan + sheet DASHBOARD. Simpan <out>/<tanggal>/<HH-MM>.json.gz, indeks <out>/index.json, buang yang > 35 hari. */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { parseCsv } from '../src/domain/csv'
import { SOURCES } from '../src/config/sources'
import { BULAN } from '../src/domain/monthly'
import { buildSnapshotJam } from '../src/domain/snapshot'
import { nowWib } from '../src/domain/format'
const out = process.argv[2] ?? 'jam'
const ambil = async (url: string) => { for (let k = 1; ; k++) { try { const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now()); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text() } catch (e) { if (k >= 3) throw e; await new Promise(r => setTimeout(r, 4000 * k)) } } }
async function main() {
  const now = new Date(), b = BULAN[new Date(now.getTime() + 7 * 36e5).getUTCMonth()]
  const src = SOURCES.find(x => x.name === b)!; const month = parseCsv(await ambil(src.url))
  const dsrc = SOURCES.find(x => x.name === 'Dashboard 1'); let dash: string | undefined; if (dsrc) { try { dash = await ambil(dsrc.url) } catch { /* opsional */ } }
  const s = buildSnapshotJam(month, dash, now, nowWib()); const m = s.months[b]
  if (m.missing.length || !m.ships.length) throw new Error(`Snapshot jam ditolak: sheet ${b} tidak lengkap (${m.missing.join(', ')})`)
  const dir = path.join(out, s.date); fs.mkdirSync(dir, { recursive: true }); const nama = s.jam.replace(':', '-') + '.json.gz'
  fs.writeFileSync(path.join(dir, nama), zlib.gzipSync(JSON.stringify(s)))
  const batas = new Date(now.getTime() + 7 * 36e5 - 35 * 864e5).toISOString().slice(0, 10)
  for (const d of fs.readdirSync(out)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < batas) fs.rmSync(path.join(out, d), { recursive: true, force: true })
  const idx: Record<string, string[]> = {}
  for (const d of fs.readdirSync(out).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()) idx[d] = fs.readdirSync(path.join(out, d)).filter(f => f.endsWith('.json.gz')).map(f => f.slice(0, 5).replace('-', ':')).sort()
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ jam: idx }))
  console.log(`Snapshot jam ${s.date} ${s.jam}: ${m.ships.length} shipment ${b}${dash ? ' + DASHBOARD' : ''}`)
}
main().catch(e => { console.error(e); process.exit(1) })
