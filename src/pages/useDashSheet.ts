import { useEffect, useState } from 'react'
import { SOURCES } from '../config/sources'
import { useStore } from '../store'
import { csvGrid, ytdFromGrid } from '../domain/view'
/** Angka resmi dari sheet DASHBOARD (Konfirmasi, Carry Over, Complete Loading/Unloading bulan berjalan, YTD, umpire). Dipakai Ringkasan & Laporan supaya sinkron. Diperbarui tiap 60 detik. */
export function useDashSheet() {
  const { asOf, snapDashCsv } = useStore(); const [y, setY] = useState<ReturnType<typeof ytdFromGrid>>(null); const [at, setAt] = useState('')
  useEffect(() => { if (asOf) { setY(snapDashCsv ? ytdFromGrid(csvGrid(snapDashCsv)) : null); return } const u = SOURCES.find(x => x.name === 'Dashboard 1')?.url; if (!u) return; let alive = true; const c = new AbortController()
    const load = () => fetch(u + (u.includes('?') ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store', signal: c.signal }).then(r => r.ok ? r.text() : Promise.reject()).then(t => { if (alive) { setY(ytdFromGrid(csvGrid(t))); setAt(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/:/g, '.')) } }).catch(() => { /* pertahankan angka terakhir */ })
    load(); const t = setInterval(load, 60000); window.addEventListener('pln-refresh', load); return () => { alive = false; c.abort(); clearInterval(t); window.removeEventListener('pln-refresh', load) } }, [asOf, snapDashCsv])
  return { sheet: y, at }
}
