import { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, X } from 'lucide-react'
import { Card, PageHead } from '../components/ui'
import { PERAN, Peran, getAkses, setAkses, useAksesVersi } from '../config/akses'
import { cfgSimpan } from '../si/store'
import { cachedSheet } from '../domain/sheetCache'
import { parseCsv } from '../domain/csv'
import { readAccounts } from '../domain/auth'

/** Halaman Hak Akses (khusus admin/Racel): atur siapa boleh apa, berlaku untuk semua pengguna. */
export default function HakAkses() {
  useAksesVersi(); const [draf, setDraf] = useState<Record<Peran, string[]>>(() => getAkses()); const [akun, setAkun] = useState<{ id: string; nama: string }[]>([])
  const [isi, setIsi] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { void cachedSheet('AKUN').then(c => { if (c) setAkun(readAccounts(parseCsv(c.t)).accounts.map(a => ({ id: a.id, nama: a.nama }))) }).catch(() => undefined) }, [])
  const ubah = JSON.stringify(draf) !== JSON.stringify(getAkses())
  const tambah = (k: Peran, v: string) => { const x = v.trim().toLowerCase(); if (!x) return; setDraf(d => ({ ...d, [k]: Array.from(new Set([...d[k], x])) })); setIsi(i => ({ ...i, [k]: '' })) }
  const buang = (k: Peran, v: string) => setDraf(d => ({ ...d, [k]: d[k].filter(x => x !== v) }))
  const nama = useMemo(() => new Map(akun.map(a => [a.id.toLowerCase(), a.nama])), [akun])
  const simpan = async () => { setBusy(true); setMsg(''); try { await cfgSimpan('akses', draf); setAkses(draf); setMsg('Tersimpan. Berlaku untuk semua pengguna saat mereka membuka/refresh dashboard.') } catch (e: any) { setMsg('Gagal menyimpan: ' + String(e?.message || e)) } finally { setBusy(false) } }
  return <div className="space-y-4">
    <PageHead icon={ShieldCheck} color="#22c55e" title="Hak Akses" sub={<>Atur siapa boleh membuka menu dan memakai fitur tertentu · isi User ID atau nama depan akun · <b>*</b> = semua pengguna · khusus admin</>}
      right={<div className="flex gap-2 items-center">{msg && <span className="text-[11.5px] text-amber-300 max-w-[360px]">{msg}</span>}<button className="pbtn ghost" disabled={!ubah || busy} onClick={() => setDraf(getAkses())}>Batal</button><button className="pbtn" disabled={!ubah || busy} onClick={simpan}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>} />
    <div className="grid lg:grid-cols-2 gap-3">{PERAN.map(p => <Card key={p.k} title={p.label}>
      <p className="text-[11.5px] text-slate-400 mb-2">{p.ket}{p.k === 'admin' ? ' Racel selalu admin (tidak bisa dihapus) supaya tidak terkunci.' : ''}</p>
      <div className="flex flex-wrap gap-1.5 mb-2">{draf[p.k].map(v => <span key={v} className="ak-chip">{v === '*' ? 'Semua pengguna' : v}{nama.get(v) && nama.get(v)!.toLowerCase() !== v ? <em className="opacity-60 not-italic"> · {nama.get(v)}</em> : null}{!(p.k === 'admin' && v === 'racel') && <button onClick={() => buang(p.k, v)} aria-label={'Hapus ' + v}><X size={12} /></button>}</span>)}{!draf[p.k].length && <span className="text-[11.5px] text-slate-500">Belum ada (tidak ada yang bisa).</span>}</div>
      <div className="flex gap-1.5 flex-wrap"><input list="dl-akun" className="!w-56" placeholder="User ID / nama depan" value={isi[p.k] ?? ''} onChange={e => setIsi(i => ({ ...i, [p.k]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') tambah(p.k, isi[p.k] ?? '') }} /><button className="fchip on" onClick={() => tambah(p.k, isi[p.k] ?? '')}>Tambah</button>{!draf[p.k].includes('*') ? <button className="fchip" onClick={() => tambah(p.k, '*')}>Semua pengguna</button> : null}{JSON.stringify(draf[p.k]) !== JSON.stringify(p.awal) && <button className="fchip" onClick={() => setDraf(d => ({ ...d, [p.k]: p.awal }))}>Kembali ke bawaan</button>}</div>
    </Card>)}</div>
    <datalist id="dl-akun">{akun.map(a => <option key={a.id} value={a.id.toLowerCase()}>{a.nama}</option>)}</datalist>
    <p className="text-[11px] text-slate-400">Catatan: pembatasan ini mengatur tampilan dashboard. Data sumber (Google Sheet) tetap mengikuti izin berbagi di Google Drive.</p>
  </div>
}
