/** Riwayat perubahan (audit log): dikirim ke server SI (sheet LOG). Dibaca di halaman Riwayat Perubahan. */
let remote = '', pengguna = ''
export const setRiwayatCtx = (r: string, u: string) => { remote = r; pengguna = u }
export type Log = { t: string; oleh: string; aksi: string; objek: string; detail: string }
const antre: object[] = []
export function catat(aksi: string, objek: string, detail?: unknown) {
  const body = { action: 'log', oleh: pengguna || '(tanpa login)', aksi, objek, detail: typeof detail === 'string' ? detail : JSON.stringify(detail ?? '') }
  if (!remote) { antre.push(body); return }
  void fetch(remote, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).catch(() => undefined)
}
export async function bacaRiwayat(n = 1000): Promise<Log[]> {
  if (!remote) throw new Error('Server SI belum tersambung')
  const j = await (await fetch(remote + (remote.includes('?') ? '&' : '?') + 'action=log&n=' + n)).json()
  if (!j?.ok) throw new Error(j?.error === 'aksi tidak dikenal' ? 'Apps Script SI belum versi baru (butuh aksi log).' : j?.error || 'gagal'); return j.log ?? []
}
/** Ringkas perbedaan dua objek (field yang berubah). */
export function beda(a: Record<string, any> | null | undefined, b: Record<string, any> | null | undefined, abaikan = ['diubah', 'dibuat', 'koreksi', 'perubahan']) {
  const out: Record<string, [unknown, unknown]> = {}; const ks = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])
  for (const k of ks) { if (abaikan.includes(k)) continue; const x = a?.[k], y = b?.[k]; if (JSON.stringify(x ?? '') !== JSON.stringify(y ?? '')) out[k] = [x ?? '', y ?? ''] }
  return out
}
