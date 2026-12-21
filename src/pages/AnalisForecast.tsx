import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, Download, FlaskConical, ShieldAlert, CheckCircle2, CircleSlash, GitBranch, Lightbulb, Search, Ship as ShipIc, Timer, XCircle } from 'lucide-react'
import { useStore } from '../store'
import { useDetail } from '../components/Detail'
import { semuaForecast, nmKapal, tgl, simulasi, registerRisiko, SKENARIO_KOSONG, type HasilSim, type KasusGagal, type Prediksi, type Skenario } from '../domain/forecast'
import type { Ship } from '../domain/monthly'
import { regionOf } from '../domain/monthly'
import { useDashSheet } from './useDashSheet'

const n0 = (n: number) => Math.round(n).toLocaleString('id-ID')
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const RC: Record<string, string> = { tinggi: '#fb7185', sedang: '#fbbf24', rendah: '#34d399' }

/** Satu sumber forecast untuk ketiga tab (dihitung sekali per data). */
/** Satu hasil forecast dipakai bersama semua komponen (tab, Tanya SIGAP, ringkasan) — tidak dihitung berulang. */
let FC_KEY: unknown[] = [], FC_VAL: ReturnType<typeof semuaForecast> | null = null
function fcCache(m: Record<string, { ships: Ship[] } | undefined>, b: string, ref: number, keb?: number) {
  const key = [m[b], ...Object.values(m), b, ref, keb]
  if (FC_VAL && key.length === FC_KEY.length && key.every((x, i) => x === FC_KEY[i])) return FC_VAL
  FC_KEY = key; FC_VAL = semuaForecast({ bulan: b, months: m as any, ref, kebutuhan: keb }); return FC_VAL
}
export function useForecast(b: string, aktif = true) {
  const { months, monthly, bulanAktif, asOf } = useStore(); const { sheet } = useDashSheet()
  // waktu acuan dibulatkan per 15 menit agar perhitungan tidak diulang di setiap render
  const ref = asOf ? Date.parse(asOf + 'T12:00:00Z') : Math.floor(Date.now() / 9e5) * 9e5
  const keb = b === bulanAktif && sheet?.month && sheet.month.bulan === b.toLowerCase() ? sheet.month.konf + sheet.month.carry : undefined
  return useMemo(() => { if (!aktif) return null; const m: Record<string, { ships: Ship[] } | undefined> = { ...months } as any; if (monthly && b === bulanAktif) m[b] = monthly as any; if (!m[b]?.ships?.length) return null; return fcCache(m, b, ref, keb) }, [aktif, months, monthly, bulanAktif, b, ref, keb])
}

const Judul = ({ ic, t, d }: { ic: JSX.Element; t: string; d: string }) => <div className="fc-judul"><span>{ic}</span><div><h3>{t}</h3><p>{d}</p></div></div>
const Poin = ({ poin, rekom }: { poin: string[]; rekom: string[] }) => <div className="fc-pr"><div><h4><Search size={12} /> Hasil analisis</h4><ul>{poin.map(p => <li key={p}>{p}</li>)}</ul></div><div className="la-rek"><h4><Lightbulb size={12} /> Rekomendasi</h4><ol>{rekom.map(r => <li key={r}>{r}</li>)}</ol></div></div>

// ───────────── Perencanaan ─────────────
export function TabPerencanaan({ b }: { b: string }) {
  const fc = useForecast(b); const det = useDetail(); const [fil, setFil] = useState<'semua' | 'tinggi' | 'sedang'>('tinggi'); const [wil, setWil] = useState('')
  if (!fc) return null
  const r = fc.rencana, pct = (v: number) => Math.round(v / Math.max(1, r.kebutuhan) * 100)
  const list = fc.pred.filter(p => (fil === 'semua' || p.risiko === fil) && (!wil || regionOf(p.s.plant) === wil)).sort((a, z) => (RANK[a.risiko] - RANK[z.risiko]) || ((z.telat50 ?? -99) - (a.telat50 ?? -99)))
  const wils = [...new Set(fc.pred.map(p => regionOf(p.s.plant) ?? 'Lainnya'))]
  return <div className="fc">
    <Judul ic={<CalendarClock size={18} />} t="Analisis untuk perencanaan shipment" d="Perkiraan kapan tiap kapal tiba & tuntas bongkar (dari durasi riil 2026 per pelabuhan, rute, PLTU, dan jenis kapal), kebutuhan kapal tambahan, dan potensi antrean." />
    <div className="fc-kpi">
      <div><span>Proyeksi akhir bulan (normal)</span><b style={{ color: pct(r.proyeksi50) >= 95 ? RC.rendah : pct(r.proyeksi50) >= 85 ? RC.sedang : RC.tinggi }}>{pct(r.proyeksi50)}%</b><i>{n0(r.proyeksi50)} MT</i></div>
      <div><span>Bila lebih lambat dari biasanya</span><b>{pct(r.proyeksi80)}%</b><i>{n0(r.proyeksi80)} MT</i></div>
      <div><span>Jadi carry over bulan depan</span><b>{r.kapalLewatBulan.length} kapal</b><i>{n0(r.mtLewatBulan)} MT</i></div>
      <div><span>Kapal berisiko telat (tinggi)</span><b style={{ color: RC.tinggi }}>{fc.pred.filter(p => p.risiko === 'tinggi').length}</b><i>dari {fc.pred.length} kapal berjalan</i></div>
    </div>
    <Poin poin={r.poin} rekom={r.rekom} />
    <section className="fc-sec"><div className="fc-h"><h4><ShipIc size={13} /> Perkiraan per kapal</h4>
      <div className="flex gap-2 flex-wrap">{(['tinggi', 'sedang', 'semua'] as const).map(k => <button key={k} className={'fchip' + (fil === k ? ' on' : '')} style={{ ['--c' as any]: RC[k] ?? '#94a3b8' }} onClick={() => setFil(k)}>{k === 'semua' ? 'Semua' : `Risiko ${k}`} <b>{k === 'semua' ? fc.pred.length : fc.pred.filter(p => p.risiko === k).length}</b></button>)}
        <select aria-label="Wilayah" value={wil} onChange={e => setWil(e.target.value)}><option value="">Semua wilayah</option>{wils.map(w => <option key={w}>{w}</option>)}</select></div></div>
      <div className="overflow-x-auto"><table className="dt fc-t"><thead><tr><th className="text-left">Kapal</th><th className="text-left">PLTU</th><th className="text-left">Posisi sekarang</th><th>ETA Rakor</th><th>Perkiraan tiba</th><th>Perkiraan tuntas</th><th>Risiko</th></tr></thead>
        <tbody>{list.slice(0, 80).map(p => <tr key={p.s.id} onClick={() => detKapal(det, p)} className="cursor-pointer">
          <td className="text-left font-semibold">{nmKapal(p.s)}<div className="text-[10.5px] opacity-60 font-normal">{p.s.mitraReal || '—'} · {n0(p.s.bl ?? p.s.jumlah ?? 0)} MT</div></td>
          <td className="text-left">{p.s.plant}</td><td className="text-left text-[11.5px]">{p.posisi}{p.tahapKini >= 0 && <div className="opacity-60">{f1(p.lamaKini)} hr (normal {f1(p.normalKini)})</div>}</td>
          <td>{tgl(p.eta)}</td><td>{tgl(p.tiba50)}{p.tiba80 && p.tiba50 && p.tiba80 - p.tiba50 > 864e5 ? <div className="text-[10.5px] opacity-60">s.d. {tgl(p.tiba80)}</div> : null}{p.telat50 != null && p.telat50 > 1 && <div className="text-[10.5px]" style={{ color: RC.tinggi }}>+{f1(p.telat50)} hr dari ETA</div>}</td>
          <td style={p.lewatBulan ? { color: RC.sedang } : undefined}>{tgl(p.tuntas50)}{p.lewatBulan && <div className="text-[10.5px]">lewat bulan</div>}</td>
          <td><span className="fc-r" style={{ ['--c' as any]: RC[p.risiko] }}>{p.risiko}</span></td></tr>)}</tbody></table></div>
      {list.length > 80 && <p className="text-[11px] opacity-60 mt-1">Menampilkan 80 dari {list.length} kapal — saring per wilayah untuk melihat sisanya.</p>}
    </section>
    <div className="fc-2">
      {r.batas.length > 0 && <section className="fc-sec"><h4><Timer size={13} /> Kebutuhan kapal tambahan per PLTU</h4><table className="dt fc-t"><thead><tr><th className="text-left">PLTU</th><th>Masih kurang</th><th>≈ Kapal</th><th>Selesai muat paling lambat</th></tr></thead>
        <tbody>{r.batas.slice(0, 12).map(x => <tr key={x.pltu}><td className="text-left font-semibold">{x.pltu}<div className="text-[10.5px] opacity-60 font-normal">{x.rute}</div></td><td>{n0(x.kurang)} MT</td><td>{x.kapalPerlu}</td><td style={{ color: x.batasSelesaiMuat ? undefined : RC.tinggi }}>{x.batasSelesaiMuat ? tgl(x.batasSelesaiMuat) : 'tidak terkejar'}</td></tr>)}</tbody></table></section>}
      {r.padat.length > 0 && <section className="fc-sec"><h4><AlertTriangle size={13} /> Potensi antrean 7 hari ke depan</h4><ul className="fc-pad">{r.padat.slice(0, 8).map(k => <li key={k.jenis + k.lokasi}><b>{k.lokasi}</b><span>{k.datang} kapal akan {k.jenis === 'muat' ? 'muat' : 'bongkar'} · biasanya maks. ±{Math.max(1, Math.round(k.kapasitas))}/minggu</span><div className="va-bar"><i style={{ width: Math.min(100, k.datang / Math.max(1, k.kapasitas) * 25) + '%', background: RC.tinggi }} /></div></li>)}</ul></section>}
    </div>
  </div>
}
const RANK: Record<string, number> = { tinggi: 0, sedang: 1, rendah: 2 }
function detKapal(det: ReturnType<typeof useDetail>, p: Prediksi) {
  det.open({ variant: 'drawer', title: nmKapal(p.s), sub: `${p.s.mitraReal || '—'} → ${p.s.plant}`, color: RC[p.risiko],
    stats: [{ l: 'Risiko', v: p.risiko }, { l: 'ETA Rakor', v: tgl(p.eta) }, { l: 'Perkiraan tiba', v: `${tgl(p.tiba50)} – ${tgl(p.tiba80)}` }, { l: 'Perkiraan tuntas', v: `${tgl(p.tuntas50)} – ${tgl(p.tuntas80)}` }] as any,
    note: `${p.alasan}. Perkiraan memakai durasi riil 2026 untuk lokasi dan jenis kapal yang sama: rentang pertama = kecepatan normal, kedua = bila lebih lambat dari biasanya.` })
}

// ───────────── Penyebab terlambat ─────────────
export function TabPenyebab({ b }: { b: string }) {
  const fc = useForecast(b); const det = useDetail()
  if (!fc) return null
  const s = fc.sebab, maks = Math.max(0.01, ...s.pareto.map(x => x.pct))
  return <div className="fc">
    <Judul ic={<GitBranch size={18} />} t="Analisis penyebab keterlambatan shipment" d="Setiap kapal yang (akan) tiba > 1 hari setelah ETA Rakor diurai per tahap: berapa hari lebih lama dari normal di tiap tahap, lalu dijumlahkan menjadi pareto penyebab." />
    <Poin poin={s.poin.length ? s.poin : ['Tidak ada kapal yang terlambat lebih dari 1 hari dari ETA Rakor.']} rekom={s.rekom.length ? s.rekom : ['Pertahankan pola operasi saat ini.']} />
    <div className="fc-2">
      <section className="fc-sec"><h4>Pareto penyebab (porsi hari keterlambatan)</h4>{s.pareto.map(x => <div key={x.tahap} className="fc-par"><div className="fc-par-h"><b>{x.nama}</b><span>{Math.round(x.pct * 100)}% · {x.kapal} kapal · ±{n0(x.hari)} hari</span></div><div className="va-bar" style={{ width: '100%' }}><i style={{ width: x.pct / maks * 100 + '%', background: '#a78bfa' }} /></div>{(x.lokasi || x.mitra) && <div className="text-[10.5px] opacity-65">{x.lokasi ? `Terbanyak di ${x.lokasi}` : ''}{x.lokasi && x.mitra ? ' · ' : ''}{x.mitra ? `mitra ${x.mitra}` : ''}</div>}</div>)}</section>
      {s.perMitra.length > 0 && <section className="fc-sec"><h4>Mitra dengan keterlambatan terbanyak</h4><table className="dt fc-t"><thead><tr><th className="text-left">Mitra</th><th>Kapal terlambat</th><th>Rata-rata</th></tr></thead><tbody>{s.perMitra.map(m => <tr key={m.mitra}><td className="text-left font-semibold">{m.mitra}</td><td>{m.kapal}</td><td>+{f1(m.rata)} hari</td></tr>)}</tbody></table></section>}
    </div>
    {s.uraian.length > 0 && <section className="fc-sec"><h4>Uraian per kapal</h4><div className="overflow-x-auto"><table className="dt fc-t"><thead><tr><th className="text-left">Kapal</th><th className="text-left">PLTU</th><th>Terlambat</th><th className="text-left">Penyebab utama</th><th className="text-left">Rincian hari lebih lama dari normal</th></tr></thead>
      <tbody>{s.uraian.slice(0, 60).map(u => <tr key={u.s.id} className="cursor-pointer" onClick={() => det.open({ variant: 'drawer', title: nmKapal(u.s), sub: `${u.s.mitraReal || '—'} → ${u.s.plant}`, note: `Terlambat ${f1(u.telat)} hari ${u.aktual ? '(sudah tiba)' : '(perkiraan)'}. ` + (u.porsi.map(x => `${fcNama(x.tahap)}: +${f1(x.lebih)} hari`).join('; ') || 'Tidak ada tahap yang menonjol — kemungkinan ETA Rakor terlalu optimistis.') + (u.catatan.length ? ` Catatan sheet: ${u.catatan.join(', ')}.` : '') })}>
        <td className="text-left font-semibold">{nmKapal(u.s)}<div className="text-[10.5px] opacity-60 font-normal">{u.s.mitraReal || '—'}</div></td><td className="text-left">{u.s.plant}</td>
        <td style={{ color: RC.tinggi }}>+{f1(u.telat)} hr{!u.aktual && <div className="text-[10px] opacity-70">perkiraan</div>}</td>
        <td className="text-left">{u.utama >= 0 ? fcNama(u.utama) : 'ETA terlalu optimistis'}</td>
        <td className="text-left text-[11.5px]">{u.porsi.slice(0, 3).map(x => `${fcNama(x.tahap)} +${f1(x.lebih)}h`).join(' · ') || '—'}{u.catatan.length ? <span className="opacity-60"> · {u.catatan.join(', ')}</span> : null}</td></tr>)}</tbody></table></div></section>}
  </div>
}
const fcNama = (t: number) => ['Kapal lambat tiba di POL', 'Antre sandar muat', 'Persiapan muat', 'Muat lambat', 'Dokumen/izin berlayar', 'Pelayaran lama', 'Antre sandar PLTU', 'Persiapan bongkar', 'Bongkar lambat'][t] ?? '—'

// ───────────── Jika shipment gagal ─────────────
export function TabGagal({ b }: { b: string }) {
  const fc = useForecast(b)
  if (!fc) return null
  const g = fc.gagal
  return <div className="fc">
    <Judul ic={<CircleSlash size={18} />} t="Analisis pengambilan keputusan jika shipment gagal" d="Kapal berisiko tinggi gagal memenuhi bulan ini (tertahan jauh melebihi normal, atau diperkirakan tuntas setelah akhir bulan). Untuk tiap kapal dihitung dampaknya ke PLTU dan dibandingkan opsi penanganannya." />
    {!g.length ? <div className="va-data">Tidak ada kapal berisiko gagal saat ini.</div> : <div className="fc-gagal">{g.map(k => <KartuGagal key={k.p.s.id} k={k} />)}</div>}
    <p className="text-[10.5px] opacity-60 mt-3">Urutan pertimbangan: (1) alihkan kapal dari PLTU yang sudah surplus di wilayah yang sama, (2) percepat kapal lain tujuan PLTU yang sama, (3) jadikan carry over bila pemenuhan PLTU tanpa kapal ini masih ≥ 90%, (4) minta tambahan dari mitra dengan rekam jejak tepat waktu terbaik bila waktu masih cukup. Keputusan akhir tetap perlu konfirmasi stok PLTU.</p>
  </div>
}
function KartuGagal({ k }: { k: KasusGagal }) {
  const ic = { alihkan: '⇄', percepat: '⏩', geser: '↪', pengganti: '＋' }
  return <article className="fc-g">
    <header><div><b>{nmKapal(k.p.s)}</b><span>{k.p.s.mitraReal || '—'} → {k.dampak.pltu} · {n0(k.dampak.mt)} MT</span></div><span className="fc-r" style={{ ['--c' as any]: RC.tinggi }}>risiko tinggi</span></header>
    <p className="fc-g-why"><AlertTriangle size={13} /> {k.alasanRisiko}</p>
    <div className="fc-g-imp"><div><span>Porsi kapal ini dari rencana {k.dampak.pltu}</span><b>{Math.round(k.dampak.pctPltu * 100)}%</b></div><div><span>Pemenuhan {k.dampak.pltu} tanpa kapal ini</span><b style={{ color: k.dampak.cukupTanpa >= 0.9 ? RC.rendah : RC.tinggi }}>{Math.round(k.dampak.cukupTanpa * 100)}%</b></div></div>
    <ul className="fc-opsi">{k.opsi.map(o => <li key={o.judul} className={o.layak ? 'ok' : 'no'}>{o.layak ? <CheckCircle2 size={14} /> : <XCircle size={14} />}<div><b>{ic[o.jenis]} {o.judul}</b><span>{o.detail}</span></div></li>)}</ul>
    {k.rekomendasi && <div className="fc-rek"><Lightbulb size={14} /><div><b>Rekomendasi: {k.rekomendasi.judul}</b><span>{k.rekomendasi.detail}</span></div></div>}
  </article>
}

/** Ringkasan 3 jenis analisis di tab Hari ini — klik untuk membuka analisis lengkapnya. */
export function RingkasTiga({ b, buka }: { b: string; buka: (t: 'rencana' | 'sebab' | 'gagal') => void }) {
  const fc = useForecast(b); if (!fc) return null
  const r = fc.rencana, pr = Math.round(r.proyeksi50 / Math.max(1, r.kebutuhan) * 100), top = fc.sebab.pareto[0], tg = fc.pred.filter(p => p.risiko === 'tinggi').length
  const K = ({ k, ic, t, v, d, c }: { k: 'rencana' | 'sebab' | 'gagal'; ic: JSX.Element; t: string; v: string; d: string; c: string }) => <button className="fc-3" style={{ ['--c' as any]: c }} onClick={() => buka(k)}><span className="fc-3h">{ic}{t}</span><b>{v}</b><span className="fc-3d">{d}</span><span className="fc-3a">Lihat analisis →</span></button>
  return <div className="fc-3w">
    <K k="rencana" ic={<CalendarClock size={14} />} t="Perencanaan shipment" v={`${pr}% proyeksi akhir bulan`} d={`${tg} kapal berisiko telat · ${r.kapalLewatBulan.length} kapal jadi carry over (${n0(r.mtLewatBulan)} MT)`} c={pr >= 95 ? RC.rendah : pr >= 85 ? RC.sedang : RC.tinggi} />
    <K k="sebab" ic={<GitBranch size={14} />} t="Penyebab terlambat" v={top ? `${Math.round(top.pct * 100)}% karena ${top.nama.toLowerCase()}` : 'Tidak ada keterlambatan berarti'} d={`${fc.sebab.uraian.length} kapal terlambat > 1 hari dari ETA Rakor`} c="#a78bfa" />
    <K k="gagal" ic={<CircleSlash size={14} />} t="Jika shipment gagal" v={`${fc.gagal.length} kapal berisiko gagal`} d={fc.gagal[0] ? `Terbesar: ${nmKapal(fc.gagal[0].p.s)} → ${fc.gagal[0].dampak.pltu} (${n0(fc.gagal[0].dampak.mt)} MT)` : 'Tidak ada kapal berisiko gagal'} c={fc.gagal.length ? RC.tinggi : RC.rendah} />
  </div>
}

// ───────────── Simulasi what-if ─────────────
export function TabSimulasi({ b }: { b: string }) {
  const fc = useForecast(b); const { months, monthly, bulanAktif } = useStore()
  const [sk, setSk] = useState<Skenario>(SKENARIO_KOSONG); const [kapal, setKapal] = useState(''); const [ke, setKe] = useState('')
  const [tbPl, setTbPl] = useState(''); const [tbMt, setTbMt] = useState(7500); const [tbHari, setTbHari] = useState(7)
  const ships = (b === bulanAktif ? monthly?.ships : (months as any)[b]?.ships) as Ship[] | undefined
  const jetties = useMemo(() => [...new Set((fc?.pred ?? []).filter(p => p.tahapKini < 4).map(p => (p.s.jetty || '').replace(/['"`]+/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean))].sort(), [fc])
  const plants = useMemo(() => [...new Set((ships ?? []).map(s => s.plant).filter(Boolean))].sort(), [ships])
  const h = useMemo(() => fc && ships ? simulasi(ships, fc.pred, fc.akhir, sk) : null, [fc, ships, sk])
  if (!fc || !h) return null
  const pc = (a: number, r: number) => r ? Math.round(a / r * 100) : 0
  const ubah = h.baris.filter(x => Math.abs(x.sim - x.awal) > 1).sort((a, z) => (a.sim - a.awal) - (z.sim - z.awal))
  const d = h.total.sim - h.total.awal, aktif = !!(sk.pelabuhan?.hari || sk.pltu?.hari || sk.cuaca || sk.alih.length || sk.batal.length || sk.tambahan.length)
  const kp = fc.pred.filter(p => (p.tuntas50 ?? 0) > 0).sort((a, z) => nmKapal(a.s).localeCompare(nmKapal(z.s)))
  const set = (p: Partial<Skenario>) => setSk(s => ({ ...s, ...p }))
  return <div className="fc">
    <Judul ic={<FlaskConical size={18} />} t="Simulasi what-if (digital twin pasokan)" d="Ubah kondisi di bawah, SIGAP langsung menghitung ulang perkiraan tuntas bongkar setiap kapal dan dampaknya ke realisasi tiap PLTU bulan ini." />
    <div className="sim-g">
      <section className="fc-sec sim-c"><h4>Skenario</h4>
        <label>Pelabuhan muat terganggu<div className="sim-r"><select value={sk.pelabuhan?.nama ?? ''} onChange={e => set({ pelabuhan: e.target.value ? { nama: e.target.value, hari: sk.pelabuhan?.hari || 3 } : null })}><option value="">— pilih pelabuhan —</option>{jetties.map(j => <option key={j}>{j}</option>)}</select>{sk.pelabuhan && <><input type="range" min={0} max={10} value={sk.pelabuhan.hari} onChange={e => set({ pelabuhan: { ...sk.pelabuhan!, hari: +e.target.value } })} /><b>+{sk.pelabuhan.hari} hr</b></>}</div></label>
        <label>Antrean / gangguan di PLTU<div className="sim-r"><select value={sk.pltu?.nama ?? ''} onChange={e => set({ pltu: e.target.value ? { nama: e.target.value, hari: sk.pltu?.hari || 3 } : null })}><option value="">— pilih PLTU —</option>{plants.map(j => <option key={j}>{j}</option>)}</select>{sk.pltu && <><input type="range" min={0} max={10} value={sk.pltu.hari} onChange={e => set({ pltu: { ...sk.pltu!, hari: +e.target.value } })} /><b>+{sk.pltu.hari} hr</b></>}</div></label>
        <label>Cuaca buruk — semua pelayaran tertunda<div className="sim-r"><input type="range" min={0} max={7} value={sk.cuaca} onChange={e => set({ cuaca: +e.target.value })} /><b>+{sk.cuaca} hr</b></div></label>
        <label>Alihkan kapal<div className="sim-r"><select value={kapal} onChange={e => setKapal(e.target.value)}><option value="">— kapal —</option>{kp.map(p => <option key={p.s.id} value={p.s.id}>{nmKapal(p.s)} → {p.s.plant}</option>)}</select><select value={ke} onChange={e => setKe(e.target.value)}><option value="">— ke PLTU —</option>{plants.map(j => <option key={j}>{j}</option>)}</select><button className="pbtn" disabled={!kapal || !ke} onClick={() => { set({ alih: [...sk.alih.filter(a => a.id !== kapal), { id: kapal, ke }] }); setKapal('') }}>Tambah</button><button className="pbtn" disabled={!kapal} onClick={() => { set({ batal: [...new Set([...sk.batal, kapal])] }); setKapal('') }}>Batalkan kapal</button></div></label>
        <label>Tambah kapal baru<div className="sim-r"><select value={tbPl} onChange={e => setTbPl(e.target.value)}><option value="">— PLTU —</option>{plants.map(j => <option key={j}>{j}</option>)}</select><input type="number" min={1000} step={500} value={tbMt} onChange={e => setTbMt(+e.target.value)} style={{ width: 90 }} aria-label="Volume MT" /><span className="text-[11px] opacity-70">MT, tuntas dalam</span><input type="number" min={1} max={40} value={tbHari} onChange={e => setTbHari(+e.target.value)} style={{ width: 56 }} aria-label="Hari" /><span className="text-[11px] opacity-70">hari</span><button className="pbtn" disabled={!tbPl} onClick={() => set({ tambahan: [...sk.tambahan, { pltu: tbPl, mt: tbMt, tuntas: Date.now() + tbHari * 864e5 }] })}>Tambah</button></div></label>
        {(sk.alih.length > 0 || sk.batal.length > 0 || sk.tambahan.length > 0) && <ul className="sim-l">
          {sk.alih.map(a => { const p = fc.pred.find(x => x.s.id === a.id); return <li key={'a' + a.id}>⇄ {p ? nmKapal(p.s) : a.id}: {p?.s.plant} → <b>{a.ke}</b><button onClick={() => set({ alih: sk.alih.filter(x => x.id !== a.id) })} aria-label="Hapus">×</button></li> })}
          {sk.batal.map(id => { const p = fc.pred.find(x => x.s.id === id); return <li key={'b' + id}>✕ Batal: {p ? nmKapal(p.s) : id}<button onClick={() => set({ batal: sk.batal.filter(x => x !== id) })} aria-label="Hapus">×</button></li> })}
          {sk.tambahan.map((t, i) => <li key={'t' + i}>＋ Kapal baru {n0(t.mt)} MT → <b>{t.pltu}</b>, tuntas {tgl(t.tuntas)}<button onClick={() => set({ tambahan: sk.tambahan.filter((_, k) => k !== i) })} aria-label="Hapus">×</button></li>)}
        </ul>}
        <button className="va-link mt-2" onClick={() => setSk(SKENARIO_KOSONG)}>Reset skenario</button>
      </section>
      <section className="fc-sec"><h4>Hasil simulasi</h4>
        <div className="fc-kpi" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
          <div><span>Proyeksi tanpa skenario</span><b>{pc(h.total.awal, h.total.rencana)}%</b><i>{n0(h.total.awal)} MT</i></div>
          <div><span>Proyeksi dengan skenario</span><b style={{ color: d < 0 ? RC.tinggi : d > 0 ? RC.rendah : undefined }}>{pc(h.total.sim, h.total.rencana)}%</b><i>{n0(h.total.sim)} MT</i></div>
          <div><span>Perubahan</span><b style={{ color: d < 0 ? RC.tinggi : d > 0 ? RC.rendah : undefined }}>{d > 0 ? '+' : d < 0 ? '−' : '±'}{n0(Math.abs(d))}</b><i>MT bulan ini</i></div>
        </div>
        {!aktif ? <p className="text-[12.5px] opacity-70 mt-3">Pilih satu atau beberapa skenario di kiri untuk melihat dampaknya.</p> : <>
          <p className="sim-kes">{kesimpulan(h, ubah, d)}</p>
          {ubah.length > 0 && <table className="dt fc-t mt-2"><thead><tr><th className="text-left">PLTU</th><th>Rencana</th><th>Tanpa skenario</th><th>Dengan skenario</th><th>Selisih</th></tr></thead>
            <tbody>{ubah.slice(0, 15).map(x => <tr key={x.pltu}><td className="text-left font-semibold">{x.pltu}<div className="text-[10.5px] opacity-60 font-normal">{x.wilayah}</div></td><td>{n0(x.rencana)}</td><td>{x.rencana ? pc(x.awal, x.rencana) + '%' : n0(x.awal)}</td><td style={{ color: x.sim < x.awal ? RC.tinggi : RC.rendah }}>{x.rencana ? pc(x.sim, x.rencana) + '%' : n0(x.sim)}</td><td style={{ color: x.sim < x.awal ? RC.tinggi : RC.rendah }}>{x.sim > x.awal ? '+' : '−'}{n0(Math.abs(x.sim - x.awal))}</td></tr>)}</tbody></table>}
          {h.geser.length > 0 && <div className="mt-3"><h4 className="text-[11px] font-extrabold uppercase opacity-70 mb-1">Kapal yang bergeser ke bulan depan ({h.geser.length})</h4><ul className="sim-l">{h.geser.slice(0, 10).map(g => <li key={g.s.id}>{nmKapal(g.s)} → {g.s.plant} · {n0(g.s.bl ?? g.s.jumlah ?? 0)} MT{g.ke ? ` · tuntas ${tgl(g.ke)}` : ' · batal'}</li>)}</ul></div>}
          {h.masuk.length > 0 && <div className="mt-3"><h4 className="text-[11px] font-extrabold uppercase opacity-70 mb-1">Kapal yang jadi masuk bulan ini ({h.masuk.length})</h4><ul className="sim-l">{h.masuk.slice(0, 10).map(g => <li key={g.s.id}>{nmKapal(g.s)} · tuntas {tgl(g.ke)}</li>)}</ul></div>}
        </>}
      </section>
    </div>
  </div>
}
function kesimpulan(h: HasilSim, ubah: HasilSim['baris'], d: number) {
  if (!ubah.length && !d) return 'Skenario ini tidak mengubah realisasi bulan ini — kapal yang terdampak tetap tuntas sebelum akhir bulan, atau memang sudah diperkirakan lewat bulan.'
  const turun = ubah.filter(x => x.sim < x.awal), naik = ubah.filter(x => x.sim > x.awal)
  let t = `Dengan skenario ini realisasi bulan ini ${d < 0 ? 'turun' : 'naik'} ${n0(Math.abs(d))} MT.`
  if (turun.length) t += ` Paling terdampak: ${turun.slice(0, 3).map(x => x.rencana > 0 ? `${x.pltu} (${Math.round(x.awal / x.rencana * 100)}% → ${Math.round(x.sim / x.rencana * 100)}%)` : `${x.pltu} (−${n0(x.awal - x.sim)} MT)`).join(', ')}.`
  if (naik.length) t += ` Bertambah: ${naik.slice(-3).map(x => x.pltu).join(', ')}.`
  if (h.geser.length) t += ` ${h.geser.length} kapal bergeser ke bulan depan.`
  return t
}

// ───────────── Register risiko & penanganan ─────────────
type St = { st: 'belum' | 'proses' | 'selesai'; cat: string; t: number }
const KR = 'sigap-risiko-status'
const bacaSt = (): Record<string, St> => { try { return JSON.parse(localStorage.getItem(KR) ?? '{}') } catch { return {} } }
export function TabRisiko({ b }: { b: string }) {
  const fc = useForecast(b); const det = useDetail()
  const [st, setSt] = useState<Record<string, St>>(bacaSt); const [kat, setKat] = useState(''); const [wil, setWil] = useState(''); const [fSt, setFSt] = useState('')
  const reg = useMemo(() => fc ? registerRisiko(fc) : [], [fc])
  if (!fc) return null
  const simpan = (id: string, p: Partial<St>) => setSt(o => { const n = { ...o, [id]: { ...{ st: 'belum', cat: '' }, ...o[id], ...p, t: Date.now() } as St }; try { localStorage.setItem(KR, JSON.stringify(n)) } catch { /* abaikan */ } return n })
  const KAT = ['Berisiko gagal', 'Terlambat', 'Carry over', 'Data perlu diperbarui']
  const wils = [...new Set(reg.map(r => regionOf(r.s.plant) ?? 'Lainnya'))]
  const list = reg.filter(r => (!kat || r.kategori.includes(kat)) && (!wil || (regionOf(r.s.plant) ?? 'Lainnya') === wil) && (!fSt || (st[r.id]?.st ?? 'belum') === fSt))
  const jml = (k: string) => reg.filter(r => r.kategori.includes(k)).length, stj = (x: string) => reg.filter(r => (st[r.id]?.st ?? 'belum') === x).length
  const unduh = () => { const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`; const head = ['Risiko', 'Kategori', 'Kapal', 'Mitra', 'PLTU', 'Wilayah', 'MT', 'Masalah', 'Penyebab', 'Antisipasi', 'Penanggulangan', 'PIC', 'Perkiraan tiba', 'Perkiraan tuntas', 'Status', 'Catatan']
    const rows = reg.map(r => [r.risiko, r.kategori.join(', '), nmKapal(r.s), r.s.mitraReal, r.s.plant, regionOf(r.s.plant) ?? '', Math.round(r.mt), r.masalah, r.penyebab, r.antisipasi, r.tanggulangi, r.pic, tgl(r.tiba), tgl(r.tuntas), st[r.id]?.st ?? 'belum', st[r.id]?.cat ?? ''])
    const blob = new Blob(['\ufeff' + [head, ...rows].map(r => r.map(esc).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Register-Risiko-${b}-2026.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000) }
  return <div className="fc">
    <Judul ic={<ShieldAlert size={18} />} t="Register risiko & penanganan" d="Gabungan ketiga analisis dalam satu daftar kerja: setiap kapal berisiko punya masalah, penyebab, langkah antisipasi (sebelum terjadi), langkah penanggulangan (bila terjadi), PIC, dan status tindak lanjut." />
    <div className="fc-kpi" style={{ gridTemplateColumns: 'repeat(5,minmax(0,1fr))' }}>
      <div><span>Kapal berisiko</span><b>{reg.length}</b><i>{reg.filter(r => r.risiko === 'tinggi').length} tinggi · {reg.filter(r => r.risiko === 'sedang').length} sedang</i></div>
      <div><span>Berisiko gagal</span><b style={{ color: RC.tinggi }}>{jml('Berisiko gagal')}</b><i>perlu keputusan</i></div>
      <div><span>Terlambat dari ETA</span><b style={{ color: RC.sedang }}>{jml('Terlambat')}</b><i>perlu penanggulangan</i></div>
      <div><span>Data perlu diperbarui</span><b>{jml('Data perlu diperbarui')}</b><i>milestone belum diisi</i></div>
      <div><span>Tindak lanjut</span><b style={{ color: RC.rendah }}>{stj('selesai')}/{reg.length}</b><i>{stj('proses')} sedang ditangani</i></div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {KAT.map(k => <button key={k} className={'fchip' + (kat === k ? ' on' : '')} style={{ ['--c' as any]: k === 'Berisiko gagal' ? RC.tinggi : k === 'Terlambat' ? RC.sedang : '#94a3b8' }} onClick={() => setKat(kat === k ? '' : k)}>{k} <b>{jml(k)}</b></button>)}
      <select aria-label="Wilayah" value={wil} onChange={e => setWil(e.target.value)}><option value="">Semua wilayah</option>{wils.map(w => <option key={w}>{w}</option>)}</select>
      <select aria-label="Status" value={fSt} onChange={e => setFSt(e.target.value)}><option value="">Semua status</option><option value="belum">Belum ditangani</option><option value="proses">Sedang ditangani</option><option value="selesai">Selesai</option></select>
      <span className="flex-1" /><button className="pbtn" onClick={unduh}><Download size={14} /> Unduh register (Excel/CSV)</button>
    </div>
    <div className="rk-list">{list.slice(0, 120).map(r => { const s = st[r.id]?.st ?? 'belum'
      return <article key={r.id} className={'rk ' + s} style={{ ['--c' as any]: RC[r.risiko] }}>
        <div className="rk-h"><span className="fc-r">{r.risiko}</span><button className="rk-k" onClick={() => { const p = fc.pred.find(x => x.s.id === r.id); if (p) detKapal(det, p) }}><b>{nmKapal(r.s)}</b><i>{r.s.mitraReal || '—'} → {r.s.plant} · {n0(r.mt)} MT</i></button><span className="rk-kat">{r.kategori.map(k => <em key={k}>{k}</em>)}</span>
          <select aria-label="Status tindak lanjut" value={s} onChange={e => simpan(r.id, { st: e.target.value as St['st'] })} className={'rk-st ' + s}><option value="belum">Belum ditangani</option><option value="proses">Sedang ditangani</option><option value="selesai">Selesai</option></select></div>
        <div className="rk-g">
          <div><h5>Masalah</h5><p>{r.masalah}</p><h5>Penyebab</h5><p>{r.penyebab}</p></div>
          <div className="rk-a"><h5>Antisipasi</h5><p>{r.antisipasi}</p></div>
          <div className="rk-t"><h5>Penanggulangan</h5><p>{r.tanggulangi}</p><h5>PIC</h5><p>{r.pic}</p></div>
        </div>
        <input className="rk-cat" placeholder="Catatan tindak lanjut (mis. sudah konfirmasi ke mitra jam 10.00)…" defaultValue={st[r.id]?.cat ?? ''} onBlur={e => e.target.value !== (st[r.id]?.cat ?? '') && simpan(r.id, { cat: e.target.value, st: s === 'belum' && e.target.value ? 'proses' : s })} aria-label="Catatan tindak lanjut" />
      </article> })}</div>
    {list.length > 120 && <p className="text-[11px] opacity-60">Menampilkan 120 dari {list.length} — gunakan saringan.</p>}
    <p className="text-[10.5px] opacity-60">Status & catatan tersimpan di perangkat ini. Unduh register untuk dibagikan ke tim atau dibahas di rapat.</p>
  </div>
}
