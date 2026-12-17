import { useState } from 'react'
import { Eye, EyeOff, KeyRound, LogOut, Moon, Sun, UserRound } from 'lucide-react'
import { Card, PageHead } from '../components/ui'
import { useAuth } from '../auth'
import { isAdmin, bisaBuatSI } from '../config/nav'
import { boleh } from '../config/akses'
import { setTheme, useTheme } from '../theme'
import { AUTH_WRITE_URL } from '../config/auth'
import { cekKekuatan, gantiPassword } from '../domain/gantiPassword'

/** Halaman akun untuk semua user: profil, ganti password (tersimpan ke sheet akun), tampilan. */
export default function Akun() {
  const { user, logout } = useAuth(); const tema = useTheme()
  const [lama, setLama] = useState(''), [baru, setBaru] = useState(''), [ulang, setUlang] = useState(''), [lihat, setLihat] = useState(false)
  const [busy, setBusy] = useState(false), [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null)
  if (!user) return null
  const k = cekKekuatan(baru), aktif = !!AUTH_WRITE_URL
  const hak = [['Admin', isAdmin(user)], ['Buat & revisi SI', bisaBuatSI(user)], ['ODS Transport', boleh('odsTransport', user)], ['ODS Batubara', boleh('odsBatubara', user)], ['Marine Tracking', boleh('marine', user)]] as [string, boolean][]
  const kirim = async (e: React.FormEvent) => { e.preventDefault(); setPesan(null)
    if (baru !== ulang) return setPesan({ ok: false, t: 'Ulangi password baru belum sama.' })
    setBusy(true); const err = await gantiPassword(user.id, lama, baru); setBusy(false)
    if (err) return setPesan({ ok: false, t: err })
    setLama(''); setBaru(''); setUlang(''); setPesan({ ok: true, t: 'Password berhasil diganti dan tersimpan di sheet akun. Pakai password baru saat masuk berikutnya.' }) }
  const inp = (v: string, f: (s: string) => void, ph: string, ac: string) => <input type={lihat ? 'text' : 'password'} value={v} onChange={e => f(e.target.value)} placeholder={ph} autoComplete={ac} required className="w-full" disabled={!aktif || busy} />
  return <>
    <PageHead title="Akun Saya" month={false} sub="Profil, ganti password, dan tampilan dashboard" />
    <div className="grid lg:grid-cols-2 gap-3">
      <Card title="Profil"><div className="flex items-center gap-3 mb-3"><div className="avatar" style={{ width: 44, height: 44, fontSize: 18 }} aria-hidden>{(user.nama || '?').trim().charAt(0).toUpperCase()}</div><div><b className="text-[15px]">{user.nama}</b><div className="text-[12px] text-slate-400 flex items-center gap-1"><UserRound size={12} /> User ID: {user.id}</div></div></div>
        <div className="text-[12px] text-slate-400 mb-1">Hak akses</div><div className="flex flex-wrap gap-1.5">{hak.map(([l, on]) => <span key={l} className="text-[11px] font-semibold rounded-full px-2.5 py-1" style={on ? { background: 'rgba(52,211,153,.15)', color: '#34d399', border: '1px solid rgba(52,211,153,.4)' } : { opacity: .55, border: '1px solid rgba(148,163,184,.35)' }}>{on ? '✓' : '–'} {l}</span>)}</div>
        <p className="text-[11px] text-slate-500 mt-2">Hak akses diatur admin di menu Data → Hak Akses.</p></Card>
      <Card title="Ganti password" right={<button type="button" className="text-[11px] text-slate-400 inline-flex items-center gap-1" onClick={() => setLihat(v => !v)} title={lihat ? 'Sembunyikan password' : 'Tampilkan password'}>{lihat ? <EyeOff size={13} /> : <Eye size={13} />}{lihat ? 'Sembunyikan' : 'Tampilkan'}</button>}>
        {!aktif && <p className="text-[12px] text-amber-300 mb-2">Fitur ini belum aktif. Admin perlu memasang server akun dulu.</p>}
        <form onSubmit={kirim} className="space-y-2">
          <label className="block text-[12px]">Password lama{inp(lama, setLama, 'Password sekarang', 'current-password')}</label>
          <label className="block text-[12px]">Password baru{inp(baru, setBaru, 'Minimal 8 karakter', 'new-password')}</label>
          {baru && <div className="flex items-center gap-2 text-[11px]"><div className="h-1.5 flex-1 rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: k.skor * 20 + '%', background: k.warna }} /></div><span style={{ color: k.warna }}>{k.label}</span></div>}
          <label className="block text-[12px]">Ulangi password baru{inp(ulang, setUlang, 'Ketik ulang', 'new-password')}</label>
          {pesan && <p className={'text-[12px] ' + (pesan.ok ? 'text-emerald-300' : 'text-red-300')} role="status">{pesan.t}</p>}
          <button type="submit" className="pbtn" disabled={!aktif || busy || !lama || !baru || !ulang}><KeyRound size={13} /> {busy ? 'Menyimpan…' : 'Simpan password baru'}</button>
          <p className="text-[11px] text-slate-500">Password disimpan dalam bentuk acak (hash), tidak bisa dibaca orang lain. Perubahan di sheet butuh ±5 menit untuk sampai ke perangkat lain.</p>
        </form></Card>
      <Card title="Tampilan"><div className="flex gap-2"><button className="pbtn" style={tema === 'dark' ? { borderColor: '#e6b457', color: '#f2c76b' } : undefined} onClick={() => setTheme('dark')}><Moon size={13} /> Gelap</button><button className="pbtn" style={tema === 'light' ? { borderColor: '#c28610', color: '#a16207' } : undefined} onClick={() => setTheme('light')}><Sun size={13} /> Terang</button></div>
        <p className="text-[11px] text-slate-500 mt-2">Pilihan tersimpan di perangkat ini.</p></Card>
      <Card title="Sesi"><p className="text-[12px] text-slate-400 mb-2">Keluar dari dashboard di perangkat ini.</p><button className="pbtn" onClick={logout}><LogOut size={13} /> Keluar</button></Card>
    </div></>
}
