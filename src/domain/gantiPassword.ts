import { AUTH_WRITE_URL } from '../config/auth'
import { hashPassword } from './auth'
const K = 'pln-pw-baru'
/** Password baru disimpan sementara di perangkat ini (hash saja), karena CSV publikasi Google butuh ±5 menit untuk ikut berubah. */
export function pwSementara(id: string): string | null { try { const m = JSON.parse(localStorage.getItem(K) ?? '{}')[id.toLowerCase()]; return m && Date.now() - m.at < 60 * 60e3 ? m.h : null } catch { return null } }
export const cekKekuatan = (pw: string) => { const s = [pw.length >= 8, /[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^\w]/.test(pw), pw.length >= 12].filter(Boolean).length; return { skor: s, label: s <= 1 ? 'Lemah' : s <= 3 ? 'Cukup' : 'Kuat', warna: s <= 1 ? '#f87171' : s <= 3 ? '#fbbf24' : '#34d399' } }
export async function gantiPassword(id: string, lama: string, baru: string, url = AUTH_WRITE_URL): Promise<string | null> {
  if (!url) return 'Fitur ganti password belum diaktifkan admin.'
  if (baru.length < 8) return 'Password baru minimal 8 karakter.'
  if (baru === lama) return 'Password baru harus beda dengan yang lama.'
  const [lamaHash, baruHash] = await Promise.all([hashPassword(id, lama), hashPassword(id, baru)])
  let j: any
  try { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'gantiPassword', id, lama, lamaHash, baruHash }), redirect: 'follow' }); j = await r.json() } catch { return 'Gagal tersambung ke server akun. Periksa koneksi, lalu coba lagi.' }
  if (!j?.ok) return j?.pesan || 'Gagal mengganti password.'
  try { const m = JSON.parse(localStorage.getItem(K) ?? '{}'); m[id.toLowerCase()] = { h: baruHash, at: Date.now() }; localStorage.setItem(K, JSON.stringify(m)) } catch { /* abaikan */ }
  return null
}
