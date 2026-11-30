/**
 * Robot Marine Tracking: kumpulkan posisi AIS kapal yang sedang dipantau dari aisstream.io (gratis, WebSocket).
 * Dijalankan GitHub Actions tiap ±30 menit. Hasil: <out>/data.json (kapal dipantau + posisi + jejak) dan <out>/registry.json (nama AIS -> MMSI).
 * Env: AISSTREAM_API_KEY (wajib untuk posisi), AIS_DETIK (lama mendengar, default 480), AIS_MOCK (berkas JSONL pesan contoh untuk uji).
 */
import fs from 'node:fs'
import path from 'node:path'
import { parseCsv, Parsed } from '../src/domain/csv'
import { SOURCES, SI_REMOTE_URL } from '../src/config/sources'
import { buildSnapshot, sheetsNeeded } from '../src/domain/snapshot'
import { nowWib } from '../src/domain/format'
import { AisData, AisPos, AisStatic, AisTarget, cocokkan, gabungJejak, kunciNama, posValid, unitPelacak } from '../src/domain/ais'

const out = process.argv[2] ?? 'ais-out'
const KEY = process.env.AISSTREAM_API_KEY ?? ''
const DETIK = +(process.env.AIS_DETIK ?? 480)
const BBOX = [[[-12.5, 92.0], [9.5, 142.0]]] // Indonesia + perairan sekitar
const baca = <T,>(f: string, d: T): T => { try { return JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')) } catch { return d } }

async function ambil(url: string) { for (let k = 1; ; k++) { try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text() } catch (e) { if (k >= 3) throw e; await new Promise(r => setTimeout(r, 2000 * k)) } } }

async function targetDariMonitoring(): Promise<AisTarget[]> {
  const now = new Date(), tables: Record<string, Parsed> = {}
  for (const n of sheetsNeeded(now)) { const s = SOURCES.find(x => x.name === n); if (!s) continue; try { tables[n] = parseCsv(await ambil(s.url)) } catch (e) { console.warn('lewati sheet', n, String(e)) } }
  const snap = buildSnapshot(n => tables[n] ?? { headers: [], rows: [] } as any, now, nowWib())
  const ships = Object.values(snap.months).flatMap(m => m.ships).filter(s => s.stage && s.stage !== 'unloading' && s.tbbg)
  return ships.map(s => { const u = unitPelacak(s.tbbg); return u && { key: kunciNama(u.nama), armada: s.tbbg, unit: u.nama, jenis: u.jenis, si: s.si, pltu: s.plant, stage: s.stage, status: s.status, mitra: s.sumber || s.mitraReal, transport: s.transport, jetty: s.jetty, etaRakor: s.eta, laycan: '', sumber: 'shipment' as const, mmsi: null, cocok: null } }).filter(Boolean) as AisTarget[]
}
async function targetDariSI(): Promise<{ t: AisTarget[]; manual: Record<string, number> }> {
  try {
    const j = JSON.parse(await ambil(SI_REMOTE_URL + '?action=list')); const rows: any[] = j.rows ?? []
    const cfg = rows.find(r => r.id === 'cfg-ais-map'); const manual: Record<string, number> = cfg?.map ?? {}
    const now = Date.now(), lo = now - 15 * 864e5, hi = now + 25 * 864e5
    const t = rows.filter(r => r.sumber === 'sistem' && r.tahap === 'terbit' && r.kapal && r.laycanMulai && Date.parse(r.laycanMulai) >= lo && Date.parse(r.laycanMulai) <= hi).map(r => { const u = unitPelacak(r.kapal); return u && { key: kunciNama(u.nama), armada: r.kapal, unit: u.nama, jenis: u.jenis, si: String(r.nomor ?? ''), pltu: String(r.pltu || r.bongkar || '').replace(/^PLTU\s*/i, '').split(/[.,]/)[0].trim(), stage: null, status: 'SI terbit', mitra: r.tambang || r.mitra || '', transport: r.transporter || '', jetty: r.muat || '', etaRakor: r.etaMulai ? Date.parse(r.etaMulai) : null, laycan: [r.laycanMulai, r.laycanSelesai].filter(Boolean).join(' s/d '), sumber: 'si' as const, mmsi: null, cocok: null } }).filter(Boolean) as AisTarget[]
    return { t, manual }
  } catch (e) { console.warn('SI tidak terbaca', String(e)); return { t: [], manual: {} } }
}

type Kumpul = { pos: Map<number, AisPos[]>; st: Map<number, AisStatic>; pesan: number }
function olah(m: any, k: Kumpul) {
  const md = m.MetaData ?? {}; const mmsi = +(md.MMSI ?? 0); if (!mmsi) return; k.pesan++
  const t = Date.parse(String(md.time_utc ?? '').replace(' +0000 UTC', 'Z').replace(/\.\d+/, '')) || Date.now()
  const nm = String(md.ShipName ?? '').trim(); const s0 = k.st.get(mmsi) ?? { n: nm, t }
  if (nm) s0.n = nm; s0.t = t
  const isi = m.Message?.[m.MessageType] ?? {}
  if (m.MessageType === 'ShipStaticData') { if (isi.Name?.trim()) s0.n = isi.Name.trim(); s0.cs = isi.CallSign?.trim() || s0.cs; s0.imo = isi.ImoNumber || s0.imo; s0.tp = isi.Type ?? s0.tp; const d = isi.Dimension; if (d) s0.len = (d.A ?? 0) + (d.B ?? 0) || s0.len; s0.dest = isi.Destination?.trim() || s0.dest; const e = isi.Eta; if (e?.Month) s0.eta = `${String(e.Day).padStart(2, '0')}/${String(e.Month).padStart(2, '0')} ${String(e.Hour).padStart(2, '0')}:${String(e.Minute).padStart(2, '0')}` }
  if (m.MessageType === 'StaticDataReport') { if (isi.ReportA?.Name?.trim()) s0.n = isi.ReportA.Name.trim(); if (isi.ReportB?.ShipType) s0.tp = isi.ReportB.ShipType; if (isi.ReportB?.CallSign) s0.cs = isi.ReportB.CallSign.trim() }
  if (s0.n) k.st.set(mmsi, s0)
  if (/PositionReport/.test(m.MessageType)) { const lat = isi.Latitude ?? md.latitude, lon = isi.Longitude ?? md.longitude; if (!posValid(lat, lon)) return
    const p: AisPos = { lat, lon, sog: isi.Sog != null && isi.Sog < 102.3 ? isi.Sog : null, cog: isi.Cog != null && isi.Cog < 360 ? isi.Cog : null, hdg: isi.TrueHeading != null && isi.TrueHeading < 360 ? isi.TrueHeading : null, nav: isi.NavigationalStatus ?? null, t }
    const a = k.pos.get(mmsi) ?? []; a.push(p); k.pos.set(mmsi, a) }
}
async function dengar(k: Kumpul) {
  if (process.env.AIS_MOCK) { for (const l of fs.readFileSync(process.env.AIS_MOCK, 'utf8').split('\n')) if (l.trim()) olah(JSON.parse(l), k); return 'mock' }
  if (!KEY) return 'API key aisstream belum diisi (GitHub Secrets AISSTREAM_API_KEY). Daftar kapal tetap diperbarui, posisi belum.'
  return await new Promise<string>(res => {
    const ws = new WebSocket('wss://stream.aisstream.io/v0/stream'); let selesai = false; const akhir = (c: string) => { if (selesai) return; selesai = true; try { ws.close() } catch { /* */ } res(c) }
    ws.onopen = () => ws.send(JSON.stringify({ APIKey: KEY, BoundingBoxes: BBOX, FilterMessageTypes: ['PositionReport', 'StandardClassBPositionReport', 'ExtendedClassBPositionReport', 'ShipStaticData', 'StaticDataReport'] }))
    ws.onmessage = async ev => { try { const d = typeof ev.data === 'string' ? ev.data : await (ev.data as Blob).text?.() ?? Buffer.from(ev.data as ArrayBuffer).toString(); const m = JSON.parse(d); if (m.error) return akhir('aisstream: ' + m.error); olah(m, k) } catch { /* abaikan */ } }
    ws.onerror = () => akhir('koneksi aisstream gagal'); ws.onclose = () => akhir('')
    setTimeout(() => akhir(''), DETIK * 1000)
  })
}

async function main() {
  fs.mkdirSync(out, { recursive: true }); const mulai = Date.now()
  const prev = baca<AisData | null>('data.json', null); const reg = baca<Record<string, AisStatic>>('registry.json', {})
  const [mon, si] = process.env.AIS_TARGET_MOCK ? [JSON.parse(fs.readFileSync(process.env.AIS_TARGET_MOCK, 'utf8')) as AisTarget[], { t: [] as AisTarget[], manual: { HASNUR19: 525002 } as Record<string, number> }] : await Promise.all([targetDariMonitoring().catch(e => { console.warn('monitoring gagal', String(e)); return [] as AisTarget[] }), targetDariSI()])
  // satu armada = satu target; data shipment didahulukan, SI melengkapi
  const by = new Map<string, AisTarget>(); for (const t of [...mon, ...si.t]) { if (!t.key) continue; const o = by.get(t.key); if (!o) by.set(t.key, t); else if (o.sumber === 'si' && t.sumber === 'shipment') by.set(t.key, { ...t, laycan: o.laycan || t.laycan }); else if (!o.si && t.si) o.si = t.si }
  const k: Kumpul = { pos: new Map(), st: new Map(), pesan: 0 }; const cat = await dengar(k)
  for (const [m, s] of k.st) reg[m] = { ...reg[m], ...s }
  const batas = Date.now() - 90 * 864e5; for (const m of Object.keys(reg)) if (reg[m].t < batas) delete reg[m]
  const lama = new Map((prev?.targets ?? []).filter(t => t.mmsi).map(t => [t.mmsi!, t]))
  const targets = [...by.values()].map(t => {
    const c = cocokkan(t.unit, reg, si.manual[t.key] ?? null); const x: AisTarget = { ...t, ...c }
    if (x.mmsi) { const o = lama.get(x.mmsi); const baru = (k.pos.get(x.mmsi) ?? []).sort((a, b) => a.t - b.t); x.jejak = gabungJejak(o?.jejak, baru, 7); x.pos = baru[baru.length - 1] ?? o?.pos ?? null; x.st = reg[x.mmsi] ?? o?.st ?? null }
    return x
  }).sort((a, b) => (a.pltu || '').localeCompare(b.pltu || ''))
  const data: AisData = { at: Date.now(), mulai, durasi: Math.round((Date.now() - mulai) / 1000), pesan: k.pesan, kapalTerlihat: k.st.size, targets, catatan: cat || undefined }
  fs.writeFileSync(path.join(out, 'data.json'), JSON.stringify(data)); fs.writeFileSync(path.join(out, 'registry.json'), JSON.stringify(reg))
  console.log(`AIS: ${targets.length} kapal dipantau, ${targets.filter(t => t.mmsi).length} punya MMSI, ${targets.filter(t => t.pos).length} punya posisi; ${k.pesan} pesan, ${k.st.size} kapal terlihat, registri ${Object.keys(reg).length}. ${cat}`)
}
main().catch(e => { console.error(e); process.exit(1) })
