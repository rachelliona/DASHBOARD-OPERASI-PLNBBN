import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Marker, Polyline, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Anchor, ExternalLink, Navigation, RefreshCw, Satellite } from 'lucide-react'
import { Card, Kpi, PageHead } from '../components/ui'
import { useDetail } from '../components/Detail'
import { TabelCari } from '../components/TabelCari'
import { useTheme } from '../theme'
import { useAuth } from '../auth'
import { isAdmin } from '../config/nav'
import { snapBase } from '../config/snapshots'
import { kunciNama, AIS_TIPE, AisData, AisTarget, GERAK_LABEL, GERAK_WARNA, Gerak, gerakDari, koordPltu, lamaDiam, linkMT, linkVF, perkiraanTiba } from '../domain/ais'
import { aisMapBaca, aisMapSimpan, cfgBaca, cfgSimpan } from '../si/store'

export const aisBase = () => snapBase().replace(/\/data\/snapshots$/, '/ais/ais')
const REPO_ACTIONS = 'https://github.com/rachelliona/DASHBOARD-OPERASI-PLNBBN/actions/workflows/ais.yml'
const nf = (v: number | null | undefined, d = 1) => v == null || !isFinite(v) ? '—' : v.toLocaleString('id-ID', { maximumFractionDigits: d })
const tgl = (t: number | null | undefined, jam = true) => t == null ? '—' : new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', ...(jam ? { hour: '2-digit', minute: '2-digit' } : {}), timeZone: 'Asia/Jakarta' })
const umur = (t: number | null | undefined, now: number) => { if (t == null) return '—'; const m = Math.round((now - t) / 6e4); return m < 60 ? `${m} mnt lalu` : m < 48 * 60 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu` }
const namaCari = (u: string) => encodeURIComponent(u.replace(/^(TB|TK|MV|KM|BG)\.?\s+/i, '').replace(/\(.*?\)/g, '').trim())
const cariMT = (u: string) => `https://www.marinetraffic.com/en/ais/index/search/all/keyword:${namaCari(u)}`
const cariVF = (u: string) => `https://www.vesselfinder.com/vessels?name=${namaCari(u)}`
/** Peta resmi VesselFinder (gratis, boleh disematkan). mmsi = tampilkan kapal itu + jejak 24 jam; tanpa mmsi = semua kapal di area. */
/** Peta resmi MarineTraffic (embed). mmsi = satu kapal dengan kartu info; fleet = email akun MarineTraffic pemilik "My Fleet" (semua kapal armada di satu peta). */
const mtSrc = (o: { mmsi?: number | null; fleet?: string; lat?: number; lon?: number; zoom?: number }) => `https://www.marinetraffic.com/en/ais/embed/zoom:${o.zoom ?? 5}/centery:${o.lat ?? -2.5}/centerx:${o.lon ?? 116}/maptype:4/shownames:${o.fleet ? 'true' : 'false'}/mmsi:${o.mmsi ?? 0}/shipid:0/fleet:${o.fleet ? encodeURIComponent(o.fleet) : ''}/fleet_id:/vtypes:/showmenu:false/remember:false`
function PetaMT({ rows }: { rows: Row[] }) {
  const { user } = useAuth(); const admin = isAdmin(user)
  const kapal = rows.filter(r => r.mmsi); const [mode, setMode] = useState<'kapal' | 'grid' | 'armada'>('kapal'); const [pilih, setPilih] = useState<number | null>(null)
  const [fleet, setFleet] = useState(''); const [isi, setIsi] = useState(''); const [msg, setMsg] = useState('')
  useEffect(() => { void cfgBaca<{ fleet?: string }>('mt').then(c => { if (c?.fleet) { setFleet(c.fleet); setIsi(c.fleet) } }) }, [])
  const cur = kapal.find(r => r.mmsi === pilih) ?? kapal[0]
  return <Card title="Peta MarineTraffic — kapal shipment saya" right={<div className="flex gap-1.5">{([['kapal', 'Per kapal'], ['grid', 'Galeri'], ['armada', 'Armada (fleet)']] as const).map(([k, l]) => <button key={k} className={'fchip' + (mode === k ? ' on' : '')} onClick={() => setMode(k)}>{l}</button>)}</div>}>
    {mode !== 'armada' && !kapal.length && <p className="text-[12.5px] text-slate-400">Belum ada kapal shipment yang punya MMSI. Isi MMSI di Pemetaan MMSI (atau aktifkan Datalastic), kapal langsung tampil di sini.</p>}
    {mode === 'kapal' && cur && <><div className="flex gap-2 items-center flex-wrap mb-2"><select value={cur.mmsi!} onChange={e => setPilih(+e.target.value)} className="max-w-full">{kapal.map(r => <option key={r.key} value={r.mmsi!}>{r.unit} · {r.pltu ? 'PLTU ' + r.pltu : '—'}{r.si ? ' · SI ' + r.si : ''}</option>)}</select><span className="text-[11px] text-slate-400">{kapal.length} kapal shipment ber-MMSI</span></div>
      <iframe key={cur.mmsi!} title="MarineTraffic" src={mtSrc({ mmsi: cur.mmsi, lat: cur.pos?.lat, lon: cur.pos?.lon, zoom: cur.pos ? 9 : 5 })} className="w-full rounded-xl border border-white/10" style={{ height: 460 }} loading="lazy" /></>}
    {mode === 'grid' && kapal.length > 0 && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{kapal.slice(0, 9).map(r => <div key={r.key}><div className="text-[12px] font-semibold mb-1 truncate">{r.unit} <span className="text-slate-400 font-normal">→ {r.pltu || '—'}</span></div><iframe title={r.unit} src={mtSrc({ mmsi: r.mmsi, lat: r.pos?.lat, lon: r.pos?.lon, zoom: r.pos ? 8 : 5 })} className="w-full rounded-xl border border-white/10" style={{ height: 260 }} loading="lazy" /></div>)}{kapal.length > 9 && <p className="text-[11px] text-slate-400">Menampilkan 9 dari {kapal.length} kapal (supaya halaman tidak berat). Pakai mode Per kapal untuk sisanya.</p>}</div>}
    {mode === 'armada' && <>{fleet ? <iframe key={fleet} title="MarineTraffic fleet" src={mtSrc({ fleet })} className="w-full rounded-xl border border-white/10" style={{ height: 480 }} loading="lazy" /> : <p className="text-[12.5px] text-slate-400 mb-2">Belum ada armada MarineTraffic yang disambungkan.</p>}
      {admin && <div className="mt-2 text-[12px]"><ol className="list-decimal ml-5 text-slate-300 space-y-0.5 mb-2"><li>Login di marinetraffic.com → menu <b>My Fleet</b> → tambahkan kapal-kapal shipment kamu.</li><li>Isi email akun MarineTraffic itu di bawah → Simpan. Peta armada tampil untuk semua pengguna dashboard.</li></ol>
        <div className="flex gap-2 items-center flex-wrap"><input className="!w-72" placeholder="email akun MarineTraffic (pemilik My Fleet)" value={isi} onChange={e => setIsi(e.target.value)} /><button className="fchip on" onClick={async () => { try { await cfgSimpan('mt', { fleet: isi.trim() }); setFleet(isi.trim()); setMsg('Tersimpan.') } catch (e: any) { setMsg(String(e?.message || e)) } }}>Simpan</button>{msg && <span className="text-amber-300">{msg}</span>}</div>
        <p className="text-[11px] text-slate-400 mt-1">Fitur fleet di peta sematan MarineTraffic tergantung paket/akun MarineTraffic; kalau peta tetap kosong, pakai mode Per kapal / Galeri.</p></div>}</>}
    <p className="text-[11px] text-slate-400 mt-2">Peta resmi MarineTraffic yang disematkan; hanya menampilkan kapal shipment kamu yang sudah punya MMSI. Klik kapal di peta untuk kartu info MarineTraffic.</p>
  </Card>
}
function PetaVF({ mmsi, lat = -2.5, lon = 116, zoom = 5, tinggi = 420 }: { mmsi?: number | null; lat?: number; lon?: number; zoom?: number; tinggi?: number }) {
  const doc = `<!doctype html><html><body style="margin:0;background:#0b1220"><script>var width="100%";var height="${tinggi}";var latitude="${lat}";var longitude="${lon}";var zoom="${zoom}";var names=true;${mmsi ? `var mmsi="${mmsi}";var show_track=true;` : ''}<\/script><script src="https://www.vesselfinder.com/aismap.js"><\/script></body></html>`
  return <iframe title="Peta VesselFinder" srcDoc={doc} className="w-full rounded-xl border border-white/10" style={{ height: tinggi + 4 }} loading="lazy" />
}
const STAGE: Record<string, string> = { carryOver: 'Carry over', loading: 'Loading', sailing: 'Sailing', tiba: 'Tiba / antri', bongkar: 'Proses bongkar' }

type Row = AisTarget & { g: Gerak; est: ReturnType<typeof perkiraanTiba>; selisih: number | null; diam: number; dest: ReturnType<typeof koordPltu> }
function ikonKapal(c: string, rot: number | null, sel: boolean) {
  const r = rot ?? 0; const bergerak = rot != null
  return L.divIcon({ className: 'ais-ico', iconSize: [26, 26], iconAnchor: [13, 13], html: bergerak
    ? `<svg viewBox="0 0 26 26" width="26" height="26" style="transform:rotate(${r}deg)"><path d="M13 2 L20 22 L13 18 L6 22 Z" fill="${c}" stroke="${sel ? '#fff' : '#0b1220'}" stroke-width="${sel ? 2.4 : 1.2}"/></svg>`
    : `<svg viewBox="0 0 26 26" width="26" height="26"><circle cx="13" cy="13" r="7" fill="${c}" stroke="${sel ? '#fff' : '#0b1220'}" stroke-width="${sel ? 2.4 : 1.2}"/><circle cx="13" cy="13" r="2.5" fill="#0b1220"/></svg>` })
}
function Ukur() { const m = useMap(); useEffect(() => { const f = () => { m.invalidateSize(); m.fitBounds([[-11.5, 94], [6.5, 141.5]]) }; const t = setTimeout(f, 250); return () => clearTimeout(t) }, [m]); return null }
function Fokus({ to }: { to: [number, number] | null }) { const m = useMap(); useEffect(() => { if (to) m.flyTo(to, Math.max(m.getZoom(), 8), { duration: 0.8 }) }, [to, m]); return null }

export default function Marine() {
  const dt = useDetail(); const theme = useTheme(); const { user } = useAuth(); const admin = isAdmin(user)
  const [d, setD] = useState<AisData | null>(null); const [err, setErr] = useState(''); const [load, setLoad] = useState(false); const [now, setNow] = useState(Date.now())
  const [fil, setFil] = useState<Gerak | 'semua'>('semua'); const [sel, setSel] = useState<string | null>(null); const [fly, setFly] = useState<[number, number] | null>(null)
  const [layer, setLayer] = useState<'peta' | 'satelit'>('peta'); const [jejak, setJejak] = useState(true); const [laut, setLaut] = useState(true)
  const muat = async () => { setLoad(true); setErr(''); try { const r = await fetch(aisBase() + '/data.json?t=' + Math.floor(Date.now() / 6e4)); if (!r.ok) throw new Error(r.status === 404 ? 'belum ada' : 'HTTP ' + r.status); setD(await r.json()) } catch (e: any) { setErr(String(e?.message || e)) } finally { setLoad(false); setNow(Date.now()) } }
  useEffect(() => { void muat(); const t = setInterval(() => void muat(), 5 * 6e4); return () => clearInterval(t) }, [])

  const rows: Row[] = useMemo(() => (d?.targets ?? []).map(t => { const g = gerakDari(t.pos, now); const est = g === 'basi' || g === 'hilang' ? { jarak: t.pos && koordPltu(t.pltu) ? perkiraanTiba(t, now).jarak : null, tiba: null, kec: null, sampai: false } : perkiraanTiba(t, now); return { ...t, g, est, selisih: est.tiba && t.etaRakor ? (est.tiba - t.etaRakor) / 36e5 : null, diam: g === 'basi' || g === 'hilang' ? 0 : lamaDiam(t), dest: koordPltu(t.pltu) } }), [d, now])
  const ada = rows.filter(r => r.pos); const segar = rows.filter(r => r.g !== 'hilang' && r.g !== 'basi')
  const tampil = rows.filter(r => r.pos && (fil === 'semua' || r.g === fil))
  const cur = rows.find(r => r.key === sel) ?? null
  const telat = rows.filter(r => r.selisih != null && r.selisih > 24), dekat = segar.filter(r => r.est.jarak != null && r.est.jarak < 30 && !r.est.sampai), tiba = segar.filter(r => r.est.sampai)
  const tanpa = rows.filter(r => !r.mmsi)

  const buka = (r: Row) => { setSel(r.key); if (r.pos) setFly([r.pos.lat, r.pos.lon])
    const j = r.jejak ?? []; const lab = j.map(x => tgl(x[0])); const st = r.st
    dt.open({ variant: 'drawer', wide: true, title: r.armada, sub: `${r.si ? 'SI ' + r.si + ' · ' : ''}${r.pltu ? 'PLTU ' + r.pltu : 'tujuan belum diketahui'}${r.mmsi ? ' · MMSI ' + r.mmsi : ''}`, color: GERAK_WARNA[r.g], icon: Navigation,
      stats: [{ l: 'Status AIS', v: GERAK_LABEL[r.g], c: GERAK_WARNA[r.g] }, { l: 'Kecepatan', v: r.pos?.sog != null ? nf(r.pos.sog) + ' knot' : '—' }, { l: 'Jarak ke PLTU', v: r.est.jarak != null ? nf(r.est.jarak, 0) + ' nm' : '—' }, { l: 'Perkiraan tiba', v: r.est.sampai ? 'Sudah di PLTU' : tgl(r.est.tiba) },
        { l: 'ETA rakor / SI', v: tgl(r.etaRakor, false) }, { l: 'Selisih', v: r.selisih == null ? '—' : (r.selisih > 0 ? '+' : '') + nf(r.selisih / 24) + ' hari', c: r.selisih != null && r.selisih > 24 ? '#f87171' : undefined }, { l: 'Diam terakhir', v: r.diam ? nf(r.diam) + ' jam' : '—' }, { l: 'Update AIS', v: umur(r.pos?.t, now) }],
      trend: j.length > 2 ? { title: 'Kecepatan 7 hari terakhir (knot)', labels: lab, data: j.map(x => x[3]), color: GERAK_WARNA[r.g], unit: 'kn' } : undefined,
      body: <div className="text-[12.5px] space-y-2">
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1">{[['Armada', r.armada], ['Unit dilacak', `${r.unit}${r.jenis ? ' (' + r.jenis + ')' : ''}`], ['Nama di AIS', r.namaAis || st?.n || '—'], ['Pencocokan', r.cocok === 'manual' ? 'Manual' : r.cocok === 'otomatis' ? 'Otomatis (nama sama)' : r.cocok === 'datalastic' ? 'Otomatis (database Datalastic)' : 'Belum'], ['Tipe AIS', AIS_TIPE(st?.tp)], ['Call sign / IMO', [st?.cs, st?.imo].filter(Boolean).join(' / ') || '—'], ['Panjang', st?.len ? st.len + ' m' : '—'], ['Tujuan di AIS', st?.dest || '—'], ['ETA di AIS', st?.eta || '—'], ['Tahap monitoring', r.stage ? STAGE[r.stage] ?? r.stage : r.status], ['Mitra / transportir', [r.mitra, r.transport].filter(Boolean).join(' · ') || '—'], ['Muat', r.jetty || '—'], ['Laycan', r.laycan || '—'], ['Posisi', r.pos ? `${r.pos.lat.toFixed(4)}, ${r.pos.lon.toFixed(4)} · haluan ${nf(r.pos.hdg ?? r.pos.cog, 0)}°` : '—']].map(([a, b]) => <div key={a} className="flex justify-between gap-3 border-b border-white/5 py-1"><span className="text-slate-400">{a}</span><b className="text-right">{b}</b></div>)}</div>
        {r.mmsi && <div className="pt-1"><div className="text-[11px] text-slate-400 mb-1">Posisi langsung dari VesselFinder (jejak 24 jam):</div><PetaVF mmsi={r.mmsi} lat={r.pos?.lat} lon={r.pos?.lon} zoom={r.pos ? 8 : 5} tinggi={340} /></div>}
        {r.mmsi && <div className="flex gap-2 flex-wrap pt-1"><a className="pbtn" href={linkMT(r.mmsi)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> MarineTraffic</a><a className="pbtn" href={linkVF(r.mmsi)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> VesselFinder</a></div>}
        {!r.mmsi && <div className="flex gap-2 flex-wrap"><a className="pbtn" href={cariMT(r.unit)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Cari di MarineTraffic</a><a className="pbtn" href={cariVF(r.unit)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Cari di VesselFinder</a></div>}
        {!r.mmsi && <p className="text-amber-300">Kapal ini belum terhubung ke MMSI. {r.kandidat?.length ? `Kandidat: ${r.kandidat.map(k => `${k.n} (${k.mmsi})`).join(', ')}.` : 'Belum ada nama mirip di registri AIS.'} Atur di bagian "Pemetaan MMSI".</p>}
      </div>,
      note: 'Perkiraan tiba = jarak garis lurus ke PLTU ÷ kecepatan rata-rata 6 jam terakhir (bukan rute pelayaran sebenarnya). Data AIS bisa telat atau bolong bila kapal di luar jangkauan stasiun.' })
  }
  const kpiPop = (title: string, xs: Row[], c: string, note?: string) => dt.open({ variant: 'modal', wide: true, title, sub: `${xs.length} kapal`, color: c, note,
    table: xs.length ? { head: ['Armada', 'PLTU', 'Status AIS', 'Kecepatan', 'Jarak', 'Perkiraan tiba', 'ETA rakor'], align: ['l', 'l', 'l', 'r', 'r', 'l', 'l'], rows: xs.map(r => [<button className="underline decoration-dotted text-left" onClick={() => buka(r)}>{r.armada}</button>, r.pltu || '—', <span style={{ color: GERAK_WARNA[r.g] }}>{GERAK_LABEL[r.g]}</span>, r.pos?.sog != null ? nf(r.pos.sog) + ' kn' : '—', r.est.jarak != null ? nf(r.est.jarak, 0) + ' nm' : '—', r.est.sampai ? 'Sudah di PLTU' : tgl(r.est.tiba), tgl(r.etaRakor, false)]) } : undefined, body: xs.length ? undefined : <p className="text-sm text-slate-400">Tidak ada kapal.</p> })

  const hit = (Object.keys(GERAK_LABEL) as Gerak[]).map(g => ({ g, n: rows.filter(r => r.g === g).length })).filter(x => x.n)
  const kec = [[0, 1], [1, 3], [3, 6], [6, 9], [9, 99]].map(([a, b]) => ({ l: b === 99 ? `≥ ${a} kn` : `${a}–${b} kn`, n: segar.filter(r => (r.pos?.sog ?? -1) >= a && (r.pos?.sog ?? -1) < b).length }))
  const tujuan = useMemo(() => { const m = new Map<string, Row[]>(); for (const r of rows.filter(r => r.pltu)) m.set(r.pltu, [...(m.get(r.pltu) ?? []), r]); return [...m].sort((a, b) => b[1].length - a[1].length) }, [rows])
  const hari7 = Array.from({ length: 8 }, (_, i) => { const a = new Date(now + 7 * 36e5); a.setUTCHours(0, 0, 0, 0); const s = a.getTime() - 7 * 36e5 + i * 864e5; return { s, l: i === 0 ? 'Hari ini' : new Date(s + 7 * 36e5).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }), xs: rows.filter(r => r.est.tiba && !r.est.sampai && r.est.tiba >= s && r.est.tiba < s + 864e5) } })
  const tabel = useMemo(() => ({ head: ['Armada', 'MMSI', 'SI', 'PLTU tujuan', 'Tahap', 'Status AIS', 'Kecepatan (kn)', 'Jarak (nm)', 'Perkiraan tiba', 'ETA rakor', 'Selisih (hari)', 'Diam (jam)', 'Update AIS', 'Tujuan di AIS'], align: ['l', 'r', 'l', 'l', 'l', 'l', 'r', 'r', 'l', 'l', 'r', 'r', 'l', 'l'] as ('l' | 'r')[],
    rows: rows.map(r => [<b className="whitespace-nowrap">{r.armada}</b>, r.mmsi ?? '—', r.si || '—', r.pltu || '—', r.stage ? STAGE[r.stage] ?? r.stage : r.status || '—', <span className="ais-chip" style={{ ['--c' as any]: GERAK_WARNA[r.g] }}>{GERAK_LABEL[r.g]}</span>, nf(r.pos?.sog), r.est.jarak != null ? nf(r.est.jarak, 0) : '—', r.est.sampai ? 'Di PLTU' : tgl(r.est.tiba), tgl(r.etaRakor, false), r.selisih == null ? '—' : <span style={{ color: r.selisih > 24 ? '#f87171' : r.selisih < -24 ? '#22c55e' : undefined }}>{(r.selisih > 0 ? '+' : '') + nf(r.selisih / 24)}</span>, r.diam ? nf(r.diam) : '—', umur(r.pos?.t, now), r.st?.dest || '—']) }), [rows, now])

  return <div className="space-y-4">
    <PageHead icon={Anchor} color="#38bdf8" title="Marine Tracking" sub={<>Posisi kapal batubara dari sinyal AIS ({d?.sumber ?? 'aisstream.io'}) · robot memperbarui tiap ±30 menit · kapal diambil otomatis dari shipment yang belum bongkar dan SI aktif</>}
      right={<div className="flex items-center gap-2"><span className="text-[11px] text-slate-400">{d ? 'Data ' + tgl(d.at) + ' WIB' : ''}</span><button className="pbtn" onClick={() => void muat()} disabled={load}><RefreshCw size={13} className={load ? 'animate-spin' : ''} /> Muat ulang</button>{admin && <a className="pbtn ghost" href={REPO_ACTIONS} target="_blank" rel="noreferrer"><Satellite size={13} /> Robot AIS ↗</a>}</div>} />
    {(err || d?.catatan) && <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px]">
      {err === 'belum ada' ? <><b>Data AIS belum ada.</b> Robot belum pernah jalan.</> : err ? <><b>Data AIS gagal dimuat:</b> {err}</> : <><b>Catatan robot:</b> {d?.catatan}</>}
      {admin && <ol className="list-decimal ml-5 mt-1.5 text-slate-300 space-y-0.5"><li>Daftar gratis di <a className="underline" href="https://aisstream.io" target="_blank" rel="noreferrer">aisstream.io</a> (login pakai GitHub) → menu API Keys → buat key.</li><li>GitHub repo → Settings → Secrets and variables → Actions → New repository secret: nama <code>AISSTREAM_API_KEY</code>, isi key tadi.</li><li>Tab Actions → "Marine Tracking (AIS)" → Run workflow. Selanjutnya jalan sendiri tiap ±30 menit.</li></ol>}</div>}

    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
      <Kpi label="Kapal dipantau" value={String(rows.length)} accent="#38bdf8" note="shipment belum bongkar + SI" onClick={() => kpiPop('Kapal dipantau', rows, '#38bdf8')} />
      <Kpi label="Terlacak AIS" value={String(segar.length)} accent="#22c55e" note={`${ada.length} pernah terdeteksi`} onClick={() => kpiPop('Terlacak AIS (data < 12 jam)', segar, '#22c55e')} />
      <Kpi label="Berlayar" value={String(rows.filter(r => r.g === 'berlayar').length)} accent={GERAK_WARNA.berlayar} note="≥ 3 knot" onClick={() => kpiPop('Berlayar', rows.filter(r => r.g === 'berlayar'), GERAK_WARNA.berlayar)} />
      <Kpi label="Jangkar / diam" value={String(rows.filter(r => r.g === 'jangkar' || r.g === 'diam' || r.g === 'sandar').length)} accent={GERAK_WARNA.jangkar} note="lego jangkar, sandar, diam" onClick={() => kpiPop('Lego jangkar / sandar / diam', rows.filter(r => r.g === 'jangkar' || r.g === 'diam' || r.g === 'sandar').sort((a, b) => b.diam - a.diam), GERAK_WARNA.jangkar)} />
      <Kpi label="Mendekati PLTU" value={String(dekat.length)} accent="#a855f7" note={`< 30 nm · ${tiba.length} sudah di PLTU`} onClick={() => kpiPop('Mendekati / di PLTU', [...dekat, ...tiba], '#a855f7')} />
      <Kpi label="Perkiraan telat" value={String(telat.length)} accent="#f87171" note="> 1 hari dari ETA rakor" onClick={() => kpiPop('Perkiraan telat dari ETA rakor', telat.sort((a, b) => (b.selisih ?? 0) - (a.selisih ?? 0)), '#f87171', 'Selisih = perkiraan tiba (jarak ÷ kecepatan) dikurangi ETA rakor/SI.')} />
      <Kpi label="Data lama" value={String(rows.filter(r => r.g === 'basi').length)} accent={GERAK_WARNA.basi} note="> 12 jam tanpa sinyal" onClick={() => kpiPop('Data AIS lama (> 12 jam)', rows.filter(r => r.g === 'basi'), GERAK_WARNA.basi)} />
      <Kpi label="Belum terpetakan" value={String(tanpa.length)} accent="#64748b" note="belum ada MMSI" onClick={() => kpiPop('Belum terhubung ke MMSI', tanpa, '#64748b', 'Nama armada belum ketemu di registri AIS. Atur manual di bagian Pemetaan MMSI.')} />
    </div>

    <div className="grid xl:grid-cols-[minmax(0,1fr)_330px] gap-3">
      <Card title="Peta posisi kapal" right={<div className="flex gap-1.5 flex-wrap items-center text-[11px]">
        {(['peta', 'satelit'] as const).map(x => <button key={x} className={'fchip' + (layer === x ? ' on' : '')} onClick={() => setLayer(x)}>{x === 'peta' ? 'Peta' : 'Satelit'}</button>)}
        <button className={'fchip' + (laut ? ' on' : '')} onClick={() => setLaut(!laut)}>Rambu laut</button><button className={'fchip' + (jejak ? ' on' : '')} onClick={() => setJejak(!jejak)}>Jejak</button></div>}>
        <div className="flex gap-1.5 flex-wrap mb-2"><button className={'fchip' + (fil === 'semua' ? ' on' : '')} onClick={() => setFil('semua')}>Semua ({ada.length})</button>{hit.filter(x => x.g !== 'hilang').map(x => <button key={x.g} className={'fchip' + (fil === x.g ? ' on' : '')} onClick={() => setFil(x.g)}><i className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: GERAK_WARNA[x.g] }} />{GERAK_LABEL[x.g]} ({x.n})</button>)}</div>
        <div className="h-[60vh] min-h-[380px] rounded-xl overflow-hidden border border-white/10">
          <MapContainer bounds={[[-11.5, 94], [6.5, 141.5]]} className={layer === 'peta' && theme !== 'light' ? 'dark-tiles' : ''} style={{ height: "100%", width: "100%" }} zoomSnap={0.25} preferCanvas>
            {layer === 'peta' ? <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" /> : <TileLayer attribution="Esri World Imagery" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />}
            {laut && <TileLayer attribution="OpenSeaMap" url="https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png" />}
            <Ukur /><Fokus to={fly} />
            {tujuan.map(([p, xs]) => { const k = koordPltu(p); return k ? <CircleMarker key={p} center={[k.lat, k.lon]} radius={5 + Math.min(8, xs.length)} pathOptions={{ color: '#e6b457', weight: 1.5, fillColor: '#e6b457', fillOpacity: 0.25 }}><Tooltip>PLTU {k.nama} · {xs.length} kapal menuju</Tooltip></CircleMarker> : null })}
            {jejak && tampil.map(r => (r.jejak?.length ?? 0) > 1 ? <Polyline key={'j' + r.key} positions={r.jejak!.map(x => [x[1], x[2]] as [number, number])} pathOptions={{ color: GERAK_WARNA[r.g], weight: r.key === sel ? 3 : 1.6, opacity: r.key === sel ? 0.95 : 0.5 }} /> : null)}
            {cur?.pos && cur.dest && <Polyline positions={[[cur.pos.lat, cur.pos.lon], [cur.dest.lat, cur.dest.lon]]} pathOptions={{ color: '#e6b457', weight: 1.5, dashArray: '6 6' }} />}
            {tampil.map(r => <Marker key={r.key} position={[r.pos!.lat, r.pos!.lon]} icon={ikonKapal(GERAK_WARNA[r.g], (r.pos!.sog ?? 0) >= 0.6 ? (r.pos!.hdg ?? r.pos!.cog) : null, r.key === sel)} eventHandlers={{ click: () => buka(r) }}>
              <Tooltip direction="top" offset={[0, -10]}><b>{r.unit}</b><br />{GERAK_LABEL[r.g]} · {nf(r.pos!.sog)} kn{r.pltu ? <><br />→ PLTU {r.pltu}{r.est.jarak != null ? ` · ${nf(r.est.jarak, 0)} nm` : ''}</> : null}<br /><span style={{ opacity: .7 }}>{umur(r.pos!.t, now)}</span></Tooltip></Marker>)}
          </MapContainer></div>
        <p className="text-[11px] text-slate-400 mt-2">Panah = kapal bergerak (arah haluan), bulatan = diam. Kuning = PLTU tujuan. Klik kapal untuk detail; garis putus-putus = arah ke PLTU tujuan.</p>
      </Card>
      <Card title="Daftar kapal" right={<span className="text-[11px] text-slate-400">{rows.length}</span>}>
        <div className="max-h-[66vh] overflow-y-auto -mx-1 px-1 space-y-1.5">{[...rows].sort((a, b) => Object.keys(GERAK_LABEL).indexOf(a.g) - Object.keys(GERAK_LABEL).indexOf(b.g)).map(r => <button key={r.key} onClick={() => buka(r)} className={'ais-li' + (r.key === sel ? ' on' : '')} style={{ ['--c' as any]: GERAK_WARNA[r.g] }}>
          <div className="flex justify-between gap-2"><b className="truncate">{r.unit}</b><span className="ais-chip">{GERAK_LABEL[r.g]}</span></div>
          <div className="text-[11px] text-slate-400 flex justify-between gap-2"><span className="truncate">{r.pltu ? '→ ' + r.pltu : '—'}{r.si ? ' · SI ' + r.si : ''}</span><span className="num whitespace-nowrap">{r.pos?.sog != null ? nf(r.pos.sog) + ' kn' : ''}{r.est.jarak != null ? ' · ' + nf(r.est.jarak, 0) + ' nm' : ''}</span></div></button>)}
          {!rows.length && <p className="text-xs text-slate-400">Belum ada kapal dipantau.</p>}</div></Card>
    </div>

    <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
      <Card title="Status gerak (pie)">{(() => { const T = rows.length || 1; let a0 = -Math.PI / 2; const arc = (f: number) => { const a1 = a0 + f * 2 * Math.PI, r = 62, c = 70; const p = f >= .9999 ? `M${c} ${c - r}A${r} ${r} 0 1 1 ${c - .01} ${c - r}Z` : `M${c} ${c}L${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)}A${r} ${r} 0 ${f > .5 ? 1 : 0} 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}Z`; a0 = a1; return p }
        return <div className="flex items-center gap-3"><svg viewBox="0 0 140 140" className="w-32 h-32 flex-none">{hit.map(x => <path key={x.g} d={arc(x.n / T)} fill={GERAK_WARNA[x.g]} stroke="var(--s1)" strokeWidth="2" className="cursor-pointer" onClick={() => kpiPop(GERAK_LABEL[x.g], rows.filter(r => r.g === x.g), GERAK_WARNA[x.g])}><title>{GERAK_LABEL[x.g]}: {x.n}</title></path>)}</svg>
          <div className="flex-1 text-[11.5px] space-y-1">{hit.map(x => <button key={x.g} className="flex w-full justify-between gap-2 hover:opacity-80" onClick={() => kpiPop(GERAK_LABEL[x.g], rows.filter(r => r.g === x.g), GERAK_WARNA[x.g])}><span><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5" style={{ background: GERAK_WARNA[x.g] }} />{GERAK_LABEL[x.g]}</span><b className="num">{x.n}</b></button>)}</div></div> })()}</Card>
      <Card title="Sebaran kecepatan (histogram)"><div className="grid grid-cols-5 gap-2 items-end h-40">{(() => { const mx = Math.max(1, ...kec.map(k => k.n)); return kec.map((k, i) => <button key={k.l} className="flex flex-col items-center justify-end h-full gap-1" onClick={() => kpiPop('Kecepatan ' + k.l, segar.filter(r => { const v = r.pos?.sog ?? -1; const [a, b] = [[0, 1], [1, 3], [3, 6], [6, 9], [9, 99]][i]; return v >= a && v < b }), '#38bdf8')}><span className="text-[11px] font-bold num">{k.n}</span><i className="w-full max-w-[44px] rounded-t-md block" style={{ height: Math.max(3, k.n / mx * 100) + '%', background: ['#94a3b8', '#38bdf8', '#22c55e', '#16a34a', '#15803d'][i] }} /><span className="text-[10px] opacity-70 text-center">{k.l}</span></button>) })()}</div></Card>
      <Card title="Perkiraan tiba 7 hari (bar)"><div className="flex items-end gap-1.5 h-40">{(() => { const mx = Math.max(1, ...hari7.map(h => h.xs.length)); return hari7.map(h => <button key={h.s} className="flex-1 flex flex-col items-center justify-end h-full gap-1" onClick={() => kpiPop('Perkiraan tiba · ' + h.l, h.xs, '#a855f7')}><span className="text-[11px] font-bold num">{h.xs.length || ''}</span><i className="w-full rounded-t-md block" style={{ height: Math.max(2, h.xs.length / mx * 100) + '%', background: '#a855f7' }} /><span className="text-[9.5px] opacity-70 text-center leading-tight">{h.l}</span></button>) })()}</div></Card>
      <Card title="Paling lama diam (jam)">{(() => { const xs = rows.filter(r => r.diam > 0).sort((a, b) => b.diam - a.diam).slice(0, 7); const mx = Math.max(1, ...xs.map(x => x.diam)); return xs.length ? <div className="space-y-1.5">{xs.map(r => <button key={r.key} onClick={() => buka(r)} className="block w-full text-left"><div className="flex justify-between text-[11.5px]"><span className="truncate">{r.unit}</span><b className="num">{nf(r.diam)} j</b></div><div className="h-1.5 rounded-full bg-white/10 overflow-hidden"><i className="block h-full rounded-full" style={{ width: r.diam / mx * 100 + '%', background: GERAK_WARNA[r.g] }} /></div></button>)}</div> : <p className="text-xs text-slate-400">Belum ada data diam.</p> })()}</Card>
    </div>

    <PetaMT rows={rows} />
    <Card title="Peta langsung VesselFinder (semua kapal)" right={<span className="text-[11px] text-slate-400">data langsung dari VesselFinder · zoom & klik kapal di peta</span>}>
      <PetaVF tinggi={460} /><p className="text-[11px] text-slate-400 mt-2">Peta resmi VesselFinder yang disematkan (gratis). Menampilkan semua kapal yang terdeteksi VesselFinder, termasuk yang belum ada di robot. Klik kapal di peta untuk nama & MMSI, lalu isi di Pemetaan MMSI supaya ikut dianalisis.</p></Card>
    <Card title="Kapal per PLTU tujuan" right={<span className="text-[11px] text-slate-400">klik baris</span>}>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">{tujuan.map(([p, xs]) => <button key={p} className="ais-pl" onClick={() => kpiPop('Menuju PLTU ' + p, xs, '#e6b457')}><div className="flex justify-between"><b>{p}</b><span className="num">{xs.length} kapal</span></div>
        <div className="flex h-2 rounded-full overflow-hidden mt-1.5 bg-white/10">{(Object.keys(GERAK_LABEL) as Gerak[]).map(g => { const n = xs.filter(x => x.g === g).length; return n ? <i key={g} style={{ flex: n, background: GERAK_WARNA[g] }} title={`${GERAK_LABEL[g]}: ${n}`} /> : null })}</div>
        <div className="text-[11px] text-slate-400 mt-1">{xs.filter(x => x.est.tiba && !x.est.sampai).length ? 'tiba terdekat ' + tgl(Math.min(...xs.filter(x => x.est.tiba && !x.est.sampai).map(x => x.est.tiba!))) : xs.some(x => x.est.sampai) ? 'ada kapal di PLTU' : 'belum ada perkiraan'}</div></button>)}</div></Card>

    <Card title="Semua kapal dipantau" right={<span className="text-[11px] text-slate-400">cari, pilih kolom, klik judul untuk urutkan, klik baris untuk detail</span>}>
      <div className="overflow-x-auto"><TabelCari head={tabel.head} rows={tabel.rows} align={tabel.align} className="tbl-si tbl-grid w-full text-xs min-w-[1300px]" onRow={i => buka(rows[i])} /></div></Card>

    {admin && <Pemetaan rows={rows} />}
  </div>
}

function Pemetaan({ rows }: { rows: Row[] }) {
  const [map, setMap] = useState<Record<string, number>>({}); const [ubah, setUbah] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [semua, setSemua] = useState(false)
  useEffect(() => { void aisMapBaca().then(setMap) }, [])
  const xs = rows.filter(r => semua || !r.mmsi)
  const [tempel, setTempel] = useState('')
  const terapkan = () => { const u = { ...ubah }; let n = 0, gagal: string[] = []
    for (const l of tempel.split(/\n+/).map(x => x.trim()).filter(Boolean)) { const m = l.match(/(\d{9})/); if (!m) { gagal.push(l); continue } const nama = l.replace(m[1], '').replace(/[;,\t|:-]+/g, ' ').trim(); const k = kunciNama(nama)
      const r = rows.find(x => x.key === k) ?? rows.find(x => k && (x.key.includes(k) || k.includes(x.key))); if (r) { u[r.key] = m[1]; n++ } else gagal.push(l) }
    setUbah(u); setMsg(`${n} kapal terisi dari tempelan${gagal.length ? `, ${gagal.length} baris tidak cocok: ${gagal.slice(0, 3).join(' | ')}${gagal.length > 3 ? '…' : ''}` : ''}. Klik Simpan pemetaan.`) }
  const simpan = async () => { const m = { ...map }; for (const [k, v] of Object.entries(ubah)) { const n = parseInt(v.replace(/\D/g, ''), 10); if (!v.trim()) delete m[k]; else if (n >= 1e8 && n < 1e9) m[k] = n; else { setMsg(`MMSI ${v} tidak valid (harus 9 digit).`); return } }
    setBusy(true); try { await aisMapSimpan(m); setMap(m); setUbah({}); setMsg('Tersimpan. Berlaku di putaran robot berikutnya (±30 menit).') } catch (e: any) { setMsg(String(e?.message || e)) } finally { setBusy(false) } }
  return <Card title="Pemetaan MMSI (khusus Racel)" right={<label className="text-[11px] flex items-center gap-1.5"><input type="checkbox" checked={semua} onChange={e => setSemua(e.target.checked)} />tampilkan semua</label>}>
    <p className="text-[11.5px] text-slate-400 mb-2">Robot mencocokkan nama TB/MV ke MMSI otomatis bila namanya sama persis di AIS. Kalau belum ketemu atau salah, isi MMSI (9 digit, lihat di MarineTraffic/VesselFinder) atau klik kandidat. Kosongkan untuk kembali ke otomatis.</p>
    <details className="mb-3"><summary className="text-[12px] cursor-pointer text-[#e6b457]">Tempel banyak sekaligus (nama kapal + MMSI per baris)</summary>
      <textarea className="w-full mt-2 text-xs min-h-[90px]" value={tempel} onChange={e => setTempel(e.target.value)} placeholder={'TB Liberty 27 ; 525012345\nTB Bomas Star 525019876'} />
      <button className="fchip on mt-1" disabled={!tempel.trim()} onClick={terapkan}>Terapkan ke tabel</button></details>
    <div className="overflow-x-auto"><table className="tbl-si tbl-grid w-full text-xs min-w-[760px]"><thead><tr><th>Armada</th><th>Unit dilacak</th><th>MMSI sekarang</th><th>Kandidat dari AIS</th><th>Cari</th><th>MMSI manual</th></tr></thead>
      <tbody>{xs.map(r => <tr key={r.key}><td>{r.armada}</td><td>{r.unit}</td><td className="num">{r.mmsi ? `${r.mmsi} (${r.cocok})` : '—'}</td><td>{r.kandidat?.length ? r.kandidat.map(k => <button key={k.mmsi} className="fchip mr-1 mb-1" onClick={() => setUbah({ ...ubah, [r.key]: String(k.mmsi) })}>{k.n} · {k.mmsi} · {Math.round(k.skor * 100)}%</button>) : <span className="text-slate-500">—</span>}</td>
        <td className="whitespace-nowrap"><a className="underline mr-2" href={cariMT(r.unit)} target="_blank" rel="noreferrer">MT</a><a className="underline" href={cariVF(r.unit)} target="_blank" rel="noreferrer">VF</a></td>
        <td><input className="!w-32" inputMode="numeric" placeholder={map[r.key] ? String(map[r.key]) : '9 digit'} value={ubah[r.key] ?? (map[r.key] ? String(map[r.key]) : '')} onChange={e => setUbah({ ...ubah, [r.key]: e.target.value })} /></td></tr>)}
        {!xs.length && <tr><td colSpan={6} className="text-center text-slate-400 py-3">Semua kapal sudah punya MMSI.</td></tr>}</tbody></table></div>
    <div className="flex items-center gap-2 mt-2"><button className="fchip on" disabled={busy || !Object.keys(ubah).length} onClick={simpan}>{busy ? 'Menyimpan…' : 'Simpan pemetaan'}</button>{msg && <span className="text-[11.5px] text-amber-300">{msg}</span>}</div>
  </Card>
}

