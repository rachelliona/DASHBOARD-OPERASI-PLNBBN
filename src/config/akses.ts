/** Hak akses terpusat. Default = daftar lama di kode; Racel bisa mengubahnya di halaman Hak Akses (disimpan di server SI, baris cfg-akses). */
import { useSyncExternalStore } from 'react'

export type Peran = 'admin' | 'kualitas' | 'buatSI' | 'koreksiBesar' | 'bukaSheetOds' | 'odsTransport' | 'odsBatubara' | 'marine' | 'riwayat'
export const PERAN: { k: Peran; label: string; ket: string; awal: string[] }[] = [
  { k: 'admin', label: 'Admin (menu Data, Pengaturan, Hak Akses)', ket: 'Sumber data, pengaturan, sheet mentah, Hak Akses, pemetaan MMSI, alat SI admin.', awal: ['racel'] },
  { k: 'riwayat', label: 'Lihat Riwayat Perubahan', ket: 'Siapa mengubah SI, kontrak, pemetaan, hak akses, dan kapan.', awal: ['racel'] },
  { k: 'kualitas', label: 'Menu Kualitas', ket: 'Sekarang terbuka untuk semua user (pengaturan ini tidak dipakai).', awal: ['racel', 'rendi'] },
  { k: 'buatSI', label: 'Buat / terbitkan SI', ket: 'Terbit, revisi, koreksi penulisan SI.', awal: ['racel', 'popi', 'billy', 'andi', 'rendi', 'rully', 'catur', 'pras'] },
  { k: 'koreksiBesar', label: 'Koreksi besar & ganti nomor SI', ket: 'Ubah tanggal/nomor SI, tombol Ganti nomor.', awal: ['racel', 'andi', 'billy'] },
  { k: 'bukaSheetOds', label: 'Tombol "Buka sheet" di ODS', ket: 'Membuka spreadsheet sumber ODS Transport/Batubara.', awal: ['racel', 'andara', 'tsani'] },
  { k: 'odsTransport', label: 'Menu ODS Transport', ket: '"*" = semua pengguna.', awal: ['*'] },
  { k: 'odsBatubara', label: 'Menu ODS Batubara', ket: '"*" = semua pengguna.', awal: ['*'] },
  { k: 'marine', label: 'Menu Marine Tracking', ket: '"*" = semua pengguna.', awal: ['*'] },
]
export type Akses = Partial<Record<Peran, string[]>>
const KL = 'pln-akses-v1'
let akses: Akses = (() => { try { return JSON.parse(localStorage.getItem(KL) ?? '{}') } catch { return {} } })()
const subs = new Set<() => void>(); let versi = 0
export const setAkses = (a: Akses) => { akses = { ...a, admin: Array.from(new Set(['racel', ...(a.admin ?? [])])) }; versi++; try { localStorage.setItem(KL, JSON.stringify(akses)) } catch { /* abaikan */ } subs.forEach(f => f()) }
export const getAkses = (): Required<Akses> => Object.fromEntries(PERAN.map(p => [p.k, akses[p.k] ?? p.awal])) as Required<Akses>
export const useAksesVersi = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => versi, () => versi)
const token = (u: { id: string; nama?: string }) => ((u.id ?? '') + ' ' + (u.nama ?? '')).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** Cocok bila daftar memuat "*", User ID persis, atau salah satu kata dari ID/nama depan akun. */
export function boleh(peran: Peran, u?: { id: string; nama?: string } | null): boolean {
  if (!u) return false; const d = (akses[peran] ?? PERAN.find(p => p.k === peran)!.awal).map(x => x.trim().toLowerCase()).filter(Boolean)
  if (peran === 'admin' && u.id.trim().toLowerCase() === 'racel') return true // Racel tidak bisa terkunci
  if (d.includes('*')) return true; const id = u.id.trim().toLowerCase(); if (d.includes(id)) return true
  const t = token(u); return d.some(x => t.includes(x))
}
/** Ambil pengaturan dari server SI (aksi cfg cepat; cadangan: list). */
export async function muatAkses(remote: string) {
  if (!remote) return
  const q = (a: string) => remote + (remote.includes('?') ? '&' : '?') + 'action=' + a
  try { const j = await (await fetch(q('cfg'))).json(); if (j?.ok && j.cfg) { const r = j.cfg['cfg-akses']; if (r?.isi) setAkses(r.isi); return } } catch { /* coba list */ }
  try { const j = await (await fetch(q('list'))).json(); const r = (j.rows ?? []).find((x: any) => x.id === 'cfg-akses'); if (r?.isi) setAkses(r.isi) } catch { /* pakai cache */ }
}
