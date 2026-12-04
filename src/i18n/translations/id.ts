import type { TranslationDictionary } from "../types";
import { id as auth } from "@/features/auth/i18n/i18n";
import { id as members } from "@/features/members/i18n/i18n";
import { id as profile } from "@/features/profile/i18n/i18n";
import { id as transactions } from "@/features/transactions/i18n/i18n";
import { id as calendar } from "@/features/calendar/i18n/i18n";
import { id as dashboard } from "@/features/dashboard/i18n/i18n";
import { id as reports } from "@/features/reports/i18n/i18n";
import { id as advisor } from "@/features/advisor/i18n/i18n";
import { id as aiSettings } from "@/features/ai/i18n/i18n";
import { id as budgets } from "@/features/budgets/i18n/i18n";
import { id as cutoff } from "@/features/cutoff/i18n/i18n";
import { id as categoryRules } from "@/features/categories/i18n/i18n";
import { id as theme } from "@/features/theme/i18n/i18n";
import { id as wallets } from "@/features/wallets/i18n/i18n";
import { id as inbox } from "@/features/inbox/i18n/i18n";
import { id as recurring } from "@/features/recurring/i18n/i18n";
import { id as goals } from "@/features/goals/i18n/i18n";
import { id as debts } from "@/features/debts/i18n/i18n";

export const id: TranslationDictionary = {
  nav: {
    dashboard: "Dashboard",
    budget: "Budget",
    transactions: "Transaksi",
    calendar: "Kalender",
    inbox: "Inbox",
    wallets: "Dompet",
    debts: "Utang",
    goals: "Goals",
    recurring: "Rutin",
    reports: "Laporan",
    advisor: "Advisor",
    members: "Anggota",
    profile: "Profil",
    settings: "Pengaturan",
    quickAdd: "Transaksi Baru",
    groupMain: "Harian",
    groupMoney: "Keuangan",
    groupInsight: "Analisis",
  },
  common: {
    theme: "Tema",
    themeLight: "Terang",
    themeDark: "Gelap",
    themeSystem: "Sistem",
    save: "Simpan",
    cancel: "Batal",
    delete: "Hapus",
    edit: "Ubah",
    add: "Tambah",
    approve: "Setuju",
    pause: "Jeda",
    resume: "Lanjutkan",
    close: "Tutup",
    confirm: "Konfirmasi",
    back: "Kembali",
    loading: "Memuat...",
    actions: "Aksi",
    filter: "Filter",
    search: "Cari",
    language: "Bahasa",
    english: "English",
    indonesian: "Indonesia",
    switchLanguage: "Ganti Bahasa",
    saving: "Menyimpan...",
    deleting: "Menghapus...",
    create: "Buat",
    update: "Perbarui",
    apply: "Terapkan",
    reset: "Atur Ulang",
    retry: "Coba Lagi",
    next: "Berikutnya",
    previous: "Sebelumnya",
    yes: "Ya",
    no: "Tidak",
    all: "Semua",
    none: "Tidak Ada",
    optional: "Opsional",
    required: "Wajib",
    error: "Error",
    success: "Berhasil",
    active: "Aktif",
    inactive: "Nonaktif",
    paused: "Dijeda",
    name: "Nama",
    description: "Keterangan",
    amount: "Nominal",
    date: "Tanggal",
    category: "Kategori",
    wallet: "Dompet",
    type: "Tipe",
    income: "Pemasukan",
    expense: "Pengeluaran",
    total: "Total",
    status: "Status",
    note: "Catatan",
    selectDate: "Pilih tanggal",
    selectWallet: "Pilih dompet",
    noData: "Belum ada data",
    somethingWrong: "Terjadi kesalahan. Silakan coba lagi.",
    loadFailed: "Gagal memuat data. Silakan coba lagi.",
  },
  calculator: {
    title: "Kalkulator Cepat",
    useAmount: "Gunakan Nominal Ini",
  },
  ...auth,
  ...members,
  ...profile,
  ...transactions,
  ...calendar,
  ...dashboard,
  ...reports,
  ...advisor,
  ...aiSettings,
  ...budgets,
  ...cutoff,
  ...categoryRules,
  ...theme,
  ...wallets,
  ...inbox,
  ...recurring,
  ...goals,
  ...debts,
};
