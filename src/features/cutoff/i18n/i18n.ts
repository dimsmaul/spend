import type { TranslationDictionary } from "@/i18n/types";

export const en: TranslationDictionary = {
  cutoff: {
    title: "Budget Cut-off",
    desc: "Decides which budget month a transaction belongs to. The cut-off day itself opens the next month, so a salary received on it counts for the new month.",
    modeLabel: "Month starts on",
    modeFixed: "A fixed day of the previous month",
    modeLastDay: "The last day of the previous month (28th, 29th, 30th or 31st)",
    modeWorkday: "The last working day (Mon-Fri) of the previous month",
    dayLabel: "Cut-off day",
    dayHint: "1 = normal calendar months. 30 = the month starts on the 30th of the month before (short months use their last day).",
    customTitle: "Special months",
    customDesc: "Override the start of a single month, e.g. a public holiday moved the last working day.",
    customPeriod: "Budget month",
    customStart: "Starts on",
    customAdd: "Add special month",
    customRemove: "Remove",
    preview: "Now: month {period} runs {start} to {end}.",
    save: "Save Cut-off",
    saved: "Cut-off saved.",
    errors: {
      day: "Enter a day between 1 and 31.",
      period: "Pick a month.",
      date: "Pick a start date.",
    },
  },
};

export const id: TranslationDictionary = {
  cutoff: {
    title: "Cut-off Budget",
    desc: "Menentukan transaksi masuk ke bulan budget yang mana. Tanggal cut-off itu sendiri sudah masuk bulan berikutnya, jadi gaji yang masuk di tanggal itu dihitung untuk bulan baru.",
    modeLabel: "Bulan dimulai pada",
    modeFixed: "Tanggal tetap di bulan sebelumnya",
    modeLastDay: "Hari terakhir di bulan sebelumnya (tanggal 28, 29, 30, atau 31)",
    modeWorkday: "Hari kerja terakhir (Sen-Jum) di bulan sebelumnya",
    dayLabel: "Tanggal cut-off",
    dayHint: "1 = bulan kalender biasa. 30 = bulan dimulai tanggal 30 bulan sebelumnya (bulan pendek memakai hari terakhirnya).",
    customTitle: "Bulan khusus",
    customDesc: "Timpa awal satu bulan tertentu, misalnya hari kerja terakhir bergeser karena libur nasional.",
    customPeriod: "Bulan budget",
    customStart: "Mulai tanggal",
    customAdd: "Tambah bulan khusus",
    customRemove: "Hapus",
    preview: "Sekarang: bulan {period} berjalan {start} sampai {end}.",
    save: "Simpan Cut-off",
    saved: "Cut-off tersimpan.",
    errors: {
      day: "Isi tanggal antara 1 dan 31.",
      period: "Pilih bulan.",
      date: "Pilih tanggal mulai.",
    },
  },
};
