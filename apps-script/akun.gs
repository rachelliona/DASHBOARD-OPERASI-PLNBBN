/**
 * Server ganti password Dashboard Operasi PLN BBN.
 * Pasang di spreadsheet AKUN (yang tab-nya berisi User ID & Password):
 *   Extensions → Apps Script → tempel file ini → Deploy → New deployment → Web app
 *   Execute as: Me · Who has access: Anyone → Deploy → salin URL /exec.
 * Password baru selalu disimpan sebagai hash PBKDF2 (64 huruf heksa), bukan teks biasa.
 */
const TAB = ''            // nama tab akun; kosong = tab pertama
const MAKS_GAGAL = 5      // percobaan salah per User ID sebelum dikunci 15 menit

function doPost(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
  let b; try { b = JSON.parse(e.postData.contents) } catch (x) { return out({ ok: false, pesan: 'Permintaan tidak valid.' }) }
  if (b.action !== 'gantiPassword') return out({ ok: false, pesan: 'Aksi tidak dikenal.' })
  const id = String(b.id || '').trim().toLowerCase(), baru = String(b.baruHash || '').toLowerCase()
  if (!id || !/^[a-f0-9]{64}$/.test(baru)) return out({ ok: false, pesan: 'Data tidak lengkap.' })
  const cache = CacheService.getScriptCache(), kunci = 'gagal:' + id, gagal = Number(cache.get(kunci) || 0)
  if (gagal >= MAKS_GAGAL) return out({ ok: false, pesan: 'Terlalu banyak percobaan salah. Coba lagi 15 menit lagi.' })
  const lock = LockService.getScriptLock(); lock.waitLock(10000)
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = TAB ? ss.getSheetByName(TAB) : ss.getSheets()[0]
    const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim())
    const cari = re => h.findIndex(x => re.test(x))
    let iId = cari(/user\s*id|username/i); if (iId < 0) iId = cari(/^(user|id|email)$/i)
    const iPw = cari(/pass|sandi|hash/i)
    if (iId < 0 || iPw < 0) return out({ ok: false, pesan: 'Kolom User ID / Password tidak ditemukan di sheet.' })
    const r = v.findIndex((row, i) => i > 0 && String(row[iId]).trim().toLowerCase() === id)
    if (r < 0) return out({ ok: false, pesan: 'User ID tidak ditemukan.' })
    const simpan = String(v[r][iPw]).trim(), isHash = /^[a-f0-9]{64}$/i.test(simpan)
    const cocok = isHash ? simpan.toLowerCase() === String(b.lamaHash || '').toLowerCase() : simpan === String(b.lama || '')
    if (!cocok) { cache.put(kunci, String(gagal + 1), 900); return out({ ok: false, pesan: 'Password lama salah.' }) }
    sh.getRange(r + 1, iPw + 1).setNumberFormat('@').setValue(baru)
    cache.remove(kunci)
    return out({ ok: true })
  } finally { lock.releaseLock() }
}
function doGet() { return ContentService.createTextOutput(JSON.stringify({ ok: true, layanan: 'akun-pln-bbn' })).setMimeType(ContentService.MimeType.JSON) }
