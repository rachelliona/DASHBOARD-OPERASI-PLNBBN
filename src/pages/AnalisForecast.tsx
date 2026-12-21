import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, CircleSlash, GitBranch, Lightbulb, Search, Ship as ShipIc, Timer, XCircle } from 'lucide-react'
import { useStore } from '../store'
import { useDetail } from '../components/Detail'
import { semuaForecast, nmKapal, tgl, type KasusGagal, type Prediksi } from '../domain/forecast'
import type { Ship } from '../domain/monthly'
import { regionOf } from '../domain/monthly'
import { useDashSheet } from './useDashSheet'

const n0 = (n: number) => Math.round(n).toLocaleString('id-ID')
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const RC: Record<string, string> = { tinggi: '#fb7185', sedang: '#fbbf24', rendah: '#34d399' }

/** Satu sumber forecast untuk ketiga tab (dihitung sekali per data). */
export function useForecast(b: string) {
  const { months, monthly, bulanAktif, asOf } = useStore(); const { sheet } = useDashSheet()
  const ref = asOf ? Date.parse(asOf + 'T12:00:00Z') : Date.now()
  const keb = b === bulanAktif && sheet?.month && sheet.month.bulan === b.toLowerCase() ? sheet.month.konf + sheet.month.carry : undefined
  return useMemo(() => { const m: Record<string, { ships: Ship[] } | undefined> = { ...months } as any; if (monthly && b === bulanAktif) m[b] = monthly as any; if (!m[b]?.ships?.length) return null; return semuaForecast({ bulan: b, months: m, ref, kebutuhan: keb }) }, [months, monthly, bulanAktif, b, ref, keb])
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
