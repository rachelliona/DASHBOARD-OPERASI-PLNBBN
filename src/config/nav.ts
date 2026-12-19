import { boleh, type Peran } from './akses'
export type NavItem = { label: string; to?: string; soon?: boolean; children?: NavItem[]; icon?: string }
const sheet = (name: string, label = name): NavItem => ({ label, to: '/sheet/' + encodeURIComponent(name) })
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export const NAV: NavItem[] = [
  { label: 'Ringkasan', to: '/', icon: 'dash' },
  { label: 'Analis Operasi', to: '/analis-operasi', icon: 'brain' },
  { label: 'Peta Shipment', to: '/peta', icon: 'map' },
  { label: 'Laporan Harian', to: '/laporan/harian', icon: 'report' },
  { label: 'Shipping Instruction', icon: 'ship', children: [{ label: 'Daftar & Buat SI', to: '/si' }, { label: 'SI dari Dokumen (upload B/L)', to: '/si/dari-dokumen' }, { label: 'Dashboard SI', to: '/si/dashboard' }, { label: 'Rekap SI', to: '/si/rekap' }, { label: 'Plot SI', to: '/si/plot' }, { label: 'Peta SI', to: '/si/peta' },
    { label: 'Data sheet SI', children: [sheet('ALL Shipment'), sheet('Nomor SI'), sheet('Realisasi Penugasan Mitra'), sheet('Pengalihan Shipment')] }] },
  { label: 'Kualitas', icon: 'lab', children: [{ label: 'Home Kualitas', to: '/kualitas/home' }, { label: 'All Shipment', to: '/kualitas/shipment' }, { label: 'Umpire and Rejection', to: '/kualitas/umpire' }, { label: 'Evaluasi Mitra (PDF)', to: '/kualitas/evaluasi' }] },
  { label: 'ODS', icon: 'wallet', children: [{ label: 'ODS Transport', to: '/ods-transport' }, { label: 'ODS Batubara', to: '/ods-batubara' }] },
  { label: 'Marine Tracking', to: '/marine', icon: 'anchor' },
  { label: 'Monitoring', icon: 'activity', children: [
    { label: 'Analisis per Kapal', to: '/analisis' }, { label: 'Pemantau Demurrage', to: '/demurrage' }, { label: 'Gantt Pasokan', to: '/gantt' }, { label: 'Simulasi ETA Shipment', to: '/simulasi' }, { label: 'Dashboard Interaktif (grafik bebas)', to: '/dashboard' }, { label: 'Shipment', to: '/shipment' }, { label: 'ETA Rakor & Keterlambatan', to: '/eta' }, { label: 'Linimasa Tahap', to: '/linimasa' }, { label: 'Pasokan PLTU', to: '/pltu' },
    { label: 'Realisasi', children: [{ label: 'Ringkasan Realisasi', to: '/realisasi' }, { label: 'Per Bulan', children: BULAN.map(b => ({ label: b, to: '/realisasi/' + b })) },
      sheet('Realisasi PLTU'), sheet('Realisasi Mitra Tambang'), sheet('Realisasi Mitra Transport'),
      { label: 'Rekap (data mentah)', children: [sheet('Per PLTU Rekap'), sheet('Per IPP Rekap'), sheet('Data running (SUM)'), sheet('Data running (QTY)')] }] } ] },
  { label: 'Kontrak', icon: 'contract', children: [{ label: 'Portofolio Kontrak', to: '/kontrak' }, { label: 'Kontrak vs Realisasi', to: '/kontrak/banding' }, { label: 'Data Kontrak', to: '/kontrak/data' }] },
  { label: 'Mitra dan Kepatuhan', icon: 'users', children: [{ label: 'Rapor Mitra', to: '/rapor-mitra' }, { label: 'Kinerja Mitra', to: '/kinerja-mitra' }, sheet('List Izin Mitra'), sheet('Jetty'), sheet('Standar Rejection')] },
  { label: 'Data', icon: 'db', children: [{ label: 'Sumber Data dan Kualitas Data', to: '/sumber-data' }, { label: 'Pengaturan Data & KPI', to: '/pengaturan' },
    { label: 'Sheet Bulanan (mentah)', children: BULAN.map(b => sheet(b)) }, { label: 'Sheet lain (mentah)', children: [sheet('Dashboard 1', 'Dashboard 1 (angka resmi)'), sheet('Data Sheet'), sheet('Pivot Table 2'), sheet('MINI DAHSBOARD', 'Mini Dashboard'), sheet('Sheet13', 'Sheet13 (lainnya)')] }] },
]

/** Menu Data (sumber data, pengaturan, sheet mentah) hanya untuk akun admin; pengguna lain berhenti di "Mitra dan Kepatuhan". */
export const ADMIN_IDS = ['racel']
/** Yang boleh membuat SI (terbit, revisi, koreksi). Dicocokkan dengan User ID atau nama depan akun. */
export const SI_PEMBUAT = ['racel', 'popi', 'billy', 'andi', 'rendi', 'rully', 'catur', 'pras']
export const bisaBuatSI = (u?: { id: string; nama?: string } | null) => boleh('buatSI', u)
export const bisaKoreksiBesar = (u?: { id: string; nama?: string } | null) => boleh('koreksiBesar', u)
export const isAdmin = (u?: { id: string; nama?: string } | null) => boleh('admin', u)
export const DATA_SHEETS = new Set(['Dashboard 1', 'Data Sheet', 'Pivot Table 2', 'MINI DAHSBOARD', 'Sheet13', ...BULAN])
/** Menu Kualitas hanya untuk akun ini. */
/** Boleh tombol "Buka sheet" di ODS Transport/Batubara. */
export const bisaBukaSheetOds = (u?: { id: string; nama?: string } | null) => boleh('bukaSheetOds', u)
export const KUALITAS_IDS = ['racel', 'rendi']
export const bisaKualitas = (_u?: { id: string; nama?: string } | null) => true // Kualitas terbuka untuk semua user
export const bisaRiwayat = (u?: { id: string; nama?: string } | null) => boleh('riwayat', u)
const MENU_PERAN: Record<string, Peran> = { 'ODS Transport': 'odsTransport', 'ODS Batubara': 'odsBatubara', 'Marine Tracking': 'marine' }
export const navFor = (admin: boolean, kualitas = false, u?: { id: string; nama?: string } | null) => NAV.filter(n => (admin || n.label !== 'Data') && (kualitas || n.label !== 'Kualitas') && (!MENU_PERAN[n.label] || !u || boleh(MENU_PERAN[n.label], u)))
  .map(n => n.label === 'ODS' ? { ...n, children: n.children?.filter(c => !MENU_PERAN[c.label] || !u || boleh(MENU_PERAN[c.label], u)) } : n).filter(n => !n.children || n.children.length > 0)
  .map(n => n.label === 'Shipping Instruction' && u && !boleh('buatSI', u) ? { ...n, children: n.children?.filter(c => c.to !== '/si/dari-dokumen') } : n)
  .map(n => n.label === 'Data' ? { ...n, children: [{ label: 'Setelan', to: '/setelan' }, ...(n.children ?? []).slice(0, 2), { label: 'Hak Akses', to: '/hak-akses' }, ...(u && boleh('riwayat', u) ? [{ label: 'Riwayat Perubahan', to: '/riwayat' }] : []), ...(n.children ?? []).slice(2)] } : n)
