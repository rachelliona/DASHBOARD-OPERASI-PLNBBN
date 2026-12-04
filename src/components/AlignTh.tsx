import { useEffect } from 'react'
/** Samakan perataan kepala tabel dengan isi kolomnya (angka kanan, teks kiri, status tengah). */
export function AlignTh() {
  useEffect(() => {
    let t = 0
    const run = () => { document.querySelectorAll('main table').forEach(tb => {
      const ths = tb.querySelectorAll(':scope > thead > tr:last-child > th'); const tr = tb.querySelector(':scope > tbody > tr'); if (!ths.length || !tr) return
      const tds = tr.querySelectorAll(':scope > td'); if (tds.length !== ths.length) return
      ths.forEach((th, i) => { const a = getComputedStyle(tds[i]).textAlign; const al = /right|end/.test(a) ? 'right' : a === 'center' ? 'center' : 'left'; if ((th as HTMLElement).dataset.al !== al) (th as HTMLElement).dataset.al = al })
    }) }
    const mo = new MutationObserver(() => { clearTimeout(t); t = window.setTimeout(run, 120) })
    const m = document.querySelector('main'); if (m) mo.observe(m, { childList: true, subtree: true })
    run(); return () => { mo.disconnect(); clearTimeout(t) }
  }, [])
  return null
}
