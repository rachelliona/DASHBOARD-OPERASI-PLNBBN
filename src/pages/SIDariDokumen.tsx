import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileScan, Upload, ClipboardPaste, Wand2, ArrowRight, RotateCcw } from 'lucide-react'
import { Card, PageHead } from '../components/ui'
import { Form, wajib } from './SI'
import { kosong, type SI } from '../si/types'
import { ekstrakSI, type Ref, type Temuan } from '../si/ekstrak'
import { bacaDokumen } from '../si/bacaDokumen'
import { useAuth } from '../auth'
import { bisaBuatSI, isAdmin } from '../config/nav'

const KD = 'pln-si-draft-v1'
const B = import.meta.env.BASE_URL
const WARNA = { tinggi: '#22c55e', sedang: '#f59e0b', rendah: '#ef4444' }

/** Upload B/L / foto / PDF / teks → isian SI terisi otomatis → lanjut ke editor SI (preview & terbitkan). */
export default function SIDariDokumen() {
  const nav = useNavigate(); const { user } = useAuth(); const bisa = isAdmin(user) || bisaBuatSI(user)
  const nama = user?.nama || user?.id || ''; const pemohon = /andi|billy|racel|rendi|popi|rully|catur|pras/i.exec(nama)?.[0].replace(/^./, c => c.toUpperCase()) ?? ''
  const [ref, setRef] = useState<Ref | null>(null); const [teks, setTeks] = useState(''); const [file, setFile] = useState(''); const [prog, setProg] = useState<{ m: string; p?: number } | null>(null); const [err, setErr] = useState('')
  const [v, setV] = useState<SI | null>(null); const [temuan, setTemuan] = useState<Temuan[]>([]); const [img, setImg] = useState(''); const inp = useRef<HTMLInputElement>(null)
  useEffect(() => { fetch(B + 'si/ref.json', { cache: 'no-cache' }).then(r => r.json()).then(setRef).catch(() => setErr('Database referensi SI gagal dimuat — hasil tidak dicocokkan ke daftar mitra/PLTU.')) }, [])
  const proses = (t: string) => { const { isi, temuan } = ekstrakSI(t, ref); setTemuan(temuan); setV({ ...kosong(), pemohon, ...isi }) }
  const ambil = async (f: File) => { setErr(''); setFile(f.name); setV(null); setImg(f.type.startsWith('image/') ? URL.createObjectURL(f) : ''); try { const t = await bacaDokumen(f, (m, p) => setProg({ m, p })); setTeks(t); proses(t) } catch (e: any) { setErr('Gagal membaca file: ' + (e?.message ?? e) + '. Coba foto lebih jelas, atau tempel teksnya.') } finally { setProg(null) } }
  const onPaste = (e: React.ClipboardEvent) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); ambil(f) } }
  const lanjut = () => { if (!v) return; try { const j = JSON.parse(localStorage.getItem(KD) || '{}'); j.new = v; localStorage.setItem(KD, JSON.stringify(j)) } catch { /* abaikan */ } nav('/si/baru') }
  const kurang = v ? wajib(v) : []
  if (!bisa) return <Card title="SI dari Dokumen"><p className="text-[13px] text-slate-400">Fitur ini untuk pembuat SI.</p></Card>
  return <div className="space-y-4" onPaste={onPaste}>
    <PageHead icon={FileScan} color="#e6b457" title="SI dari Dokumen" month={false} sub="Upload Bill of Lading, foto/scan, PDF, Word, atau tempel teks (WA/email) → isian SI terisi otomatis. Cek dulu, lalu lanjut ke preview & terbitkan." />
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="1 · Dokumen">
        <div className="si-drop" onClick={() => inp.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) ambil(f) }} role="button" tabIndex={0} aria-label="Upload dokumen">
          <Upload size={26} className="mx-auto text-amber-300" /><b className="block mt-2 text-[14px]">Klik / seret file ke sini</b>
          <span className="text-[11.5px] text-slate-400">Foto atau scan (JPG/PNG), PDF, Word (.docx), teks · bisa juga Ctrl+V gambar dari clipboard</span>
          {file && <span className="block mt-2 text-[12px] text-sky-300">{file}</span>}
        </div>
        <input ref={inp} type="file" hidden accept="image/*,.pdf,.docx,.txt,.eml,text/plain,application/pdf" onChange={e => { const f = e.target.files?.[0]; if (f) ambil(f); e.target.value = '' }} />
        {prog && <div className="mt-3 text-[12px] text-amber-300">{prog.m}{prog.p != null && ` ${prog.p}%`}<div className="h-1.5 mt-1 rounded bg-white/10 overflow-hidden"><div className="h-full bg-amber-400 transition-all" style={{ width: `${prog.p ?? 15}%` }} /></div></div>}
        {err && <p className="mt-3 text-[12px] text-rose-300">{err}</p>}
        <div className="mt-3"><div className="flex items-center justify-between text-[11px] text-slate-400"><span><ClipboardPaste size={12} className="inline" /> Teks dokumen (hasil baca / tempel manual — bisa diedit)</span>
          <button className="pbtn !py-1 whitespace-nowrap shrink-0" disabled={!teks.trim()} onClick={() => proses(teks)}><Wand2 size={13} /> Baca ulang</button></div>
          <textarea className="w-full mt-1 h-56 text-[12px] font-mono bg-black/30 border border-white/10 rounded-lg p-2" value={teks} onChange={e => setTeks(e.target.value)} placeholder={'Tempel di sini, contoh:\nShipper: PT Borneo Indobara\nVessel: TB Liberty 27 / BG Azamara 3\nQuantity: 7.500 MT\nPort of Loading: Jetty BIB\nPort of Discharge: PLTU Paiton\nLaycan 3-5 Des, ETA 10-11 Des'} /></div>
        {img && <img src={img} alt="Dokumen" className="mt-3 rounded-lg max-h-72 mx-auto border border-white/10" />}
      </Card>
      <Card title="2 · Yang ditemukan" right={v && <button className="pbtn ghost !py-1" onClick={() => { setV(null); setTemuan([]); setTeks(''); setFile(''); setImg('') }}><RotateCcw size={13} /> Ulang</button>}>
        {!v ? <p className="text-[12.5px] text-slate-400">Belum ada dokumen. Hasil baca akan muncul di sini dengan tingkat keyakinan (hijau = yakin, kuning = cek, merah = pasti cek).</p> : <>
          <table className="w-full text-[12px]"><thead><tr className="text-slate-400 text-left"><th className="py-1">Isian</th><th>Nilai</th><th>Dari teks</th></tr></thead><tbody>
            {temuan.map((t, i) => <tr key={i} className="border-t border-white/5 align-top"><td className="py-1 pr-2 whitespace-nowrap"><span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: WARNA[t.yakin] }} title={'keyakinan ' + t.yakin} />{t.label}</td><td className="pr-2 whitespace-pre-line font-medium">{t.nilai}</td><td className="text-slate-500 text-[11px]">{t.asal.slice(0, 60)}</td></tr>)}
          </tbody></table>
          {!temuan.length && <p className="text-[12px] text-rose-300">Tidak ada isian yang dikenali. Cek teks di kiri (foto buram?), atau isi manual di bawah.</p>}
          <p className={'mt-3 text-[12px] ' + (kurang.length ? 'text-amber-300' : 'text-emerald-300')}>{kurang.length ? 'Masih perlu diisi: ' + kurang.join(', ') + ' (isi di form bawah atau nanti di editor).' : 'Isian wajib sudah lengkap.'}</p>
          <button className="fchip on !px-5 !py-2.5 mt-3 !text-[14px] !font-bold" onClick={lanjut}>Buat SI dari data ini <ArrowRight size={15} className="inline" /></button>
          <p className="text-[11px] text-slate-500 mt-2">Belum ambil nomor. Di editor kamu cek preview, lalu Terbitkan seperti biasa.</p>
        </>}
      </Card>
    </div>
    {v && <Card title="3 · Cek & lengkapi isian SI"><Form v={v} set={setV} /></Card>}
  </div>
}
