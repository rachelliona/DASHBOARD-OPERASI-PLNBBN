import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Send, Sparkles, X } from 'lucide-react'
import { useStore } from '../store'
import { useForecast } from '../pages/AnalisForecast'
import { CONTOH, jawab, type Jawaban } from '../domain/tanya'
import type { Ship } from '../domain/monthly'

type Pesan = { dari: 'aku' | 'sigap'; teks: string; j?: Jawaban }
const KUNCI = 'sigap-tanya'
/** Asisten tanya-jawab SIGAP: tombol melayang di semua halaman. */
export default function TanyaSigap() {
  const { months, monthly, bulanAktif } = useStore(); const nav = useNavigate()
  const [buka, setBuka] = useState(false); const fc = useForecast(bulanAktif, buka); const [q, setQ] = useState(''); const [log, setLog] = useState<Pesan[]>(() => { try { return JSON.parse(sessionStorage.getItem(KUNCI) ?? '[]') } catch { return [] } })
  const bawah = useRef<HTMLDivElement>(null); const inp = useRef<HTMLInputElement>(null)
  const semua = useMemo(() => !buka ? [] : Object.values(months ?? {}).flatMap((m: any) => m?.ships ?? []) as Ship[], [months, buka])
  useEffect(() => { try { sessionStorage.setItem(KUNCI, JSON.stringify(log.slice(-30))) } catch { /* abaikan */ } bawah.current?.scrollIntoView?.({ block: 'end' }) }, [log, buka])
  useEffect(() => { if (buka) setTimeout(() => inp.current?.focus(), 50) }, [buka])
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); setBuka(b => !b) } if (e.key === 'Escape') setBuka(false) }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [])
  const tanya = (t: string) => { const s = t.trim(); if (!s) return; const j = jawab(s, { bulan: bulanAktif, ships: (monthly?.ships ?? []) as Ship[], fc, semua }); setLog(l => [...l, { dari: 'aku', teks: s }, { dari: 'sigap', teks: j.teks, j }]); setQ('') }
  return <>
    <button className="ts-fab no-print" onClick={() => setBuka(!buka)} aria-label="Tanya SIGAP" title="Tanya SIGAP (Ctrl+J)"><Sparkles size={18} /><span>Tanya SIGAP</span></button>
    {buka && <section className="ts-panel" role="dialog" aria-label="Tanya SIGAP">
      <header><img src={import.meta.env.BASE_URL + 'sigap2-192.png'} alt="" /><div><b>Tanya SIGAP</b><span>Jawaban langsung dari data {bulanAktif} 2026</span></div><button onClick={() => setBuka(false)} aria-label="Tutup" title="Tutup"><X size={16} /></button></header>
      <div className="ts-log">
        {!log.length && <div className="ts-halo"><p>Halo! Aku bisa jawab pertanyaan tentang pasokan, kapal, PLTU, mitra, dan rekomendasi tindakan. Coba salah satu:</p></div>}
        {log.map((m, i) => <div key={i} className={'ts-m ' + m.dari}>{m.dari === 'aku' ? <p>{m.teks}</p> : <Balas j={m.j!} pergi={to => { nav(to); setBuka(false) }} tanya={tanya} />}</div>)}
        {(!log.length || log[log.length - 1].j?.saran) && <div className="ts-sar">{(log[log.length - 1]?.j?.saran ?? CONTOH).map(c => <button key={c} onClick={() => tanya(c)}>{c}</button>)}</div>}
        <div ref={bawah} />
      </div>
      <form onSubmit={e => { e.preventDefault(); tanya(q) }}><input ref={inp} value={q} onChange={e => setQ(e.target.value)} placeholder="Tanya apa saja… mis. kapal mana yang telat ke Jawa 7?" aria-label="Pertanyaan" /><button type="submit" aria-label="Kirim" title="Kirim" disabled={!q.trim()}><Send size={15} /></button></form>
      {log.length > 0 && <button className="ts-clear" onClick={() => setLog([])}>Hapus percakapan</button>}
    </section>}
  </>
}
function Balas({ j, pergi }: { j: Jawaban; pergi: (to: string) => void; tanya: (t: string) => void }) {
  return <div className="ts-b"><p>{j.teks}</p>
    {j.poin && j.poin.length > 0 && <ul>{j.poin.map(p => <li key={p}>{p}</li>)}</ul>}
    {j.tabel && <div className="ts-t"><table><thead><tr>{j.tabel.head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{j.tabel.rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>}
    {j.link && <button className="ts-go" onClick={() => pergi(j.link!.to)}>{j.link.label} <ArrowRight size={13} /></button>}
  </div>
}
