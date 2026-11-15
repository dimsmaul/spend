import type { TranslationDictionary } from "@/i18n/types";

export const en: TranslationDictionary = {
  advisor: {
    title: "AI Financial Advisor",
    subtitle: "Consult on spending patterns, budget evaluation, and portfolio allocation analysis.",
    greeting: "Hi! I'm the Spend AI Financial Assistant. I can help analyze spending patterns, plan a 50/30/20 savings split and suggest investments. What would you like to discuss today?",
    prompt1: "Evaluate my spending this month",
    prompt2: "What is a safe daily spending limit?",
    prompt3: "Is my investment allocation balanced?",
    replyDaily: "Based on your remaining budget and the days left in the current period, your safe daily spending limit is around Rp 120,000 per day.",
    replyInvest: "Your portfolio currently has a multi-asset mix (Stocks, Crypto, Gold, Mutual Funds). Make sure high-risk instruments (crypto/speculative stocks) do not exceed 20% of your total net worth.",
    replyDefault: "Your cash book is currently in a healthy surplus. Keep your savings rate at no less than 20% of your monthly income.",
    typing: "Advisor is analyzing your financial data...",
    placeholder: "Ask for financial analysis or a daily spending limit...",
  },
};

export const id: TranslationDictionary = {
  advisor: {
    title: "AI Financial Advisor",
    subtitle: "Konsultasi pola belanja, evaluasi anggaran, dan analisis alokasi portofolio.",
    greeting: "Halo! Saya Asisten Keuangan AI Spend. Saya siap membantu menganalisis pola pengeluaran, menyusun strategi alokasi tabungan 50/30/20, hingga rekomendasi investasi. Ada yang ingin kamu diskusikan hari ini?",
    prompt1: "Evaluasi pengeluaran saya bulan ini",
    prompt2: "Berapa batas belanja harian yang aman?",
    prompt3: "Apakah alokasi investasi saya seimbang?",
    replyDaily: "Berdasarkan sisa budget dan hari tersisa di periode berjalan, batas pengeluaran harian aman Anda adalah sekitar Rp 120.000 per hari.",
    replyInvest: "Portofolio Anda saat ini memiliki komposisi multi-aset (Saham, Kripto, Emas, Reksadana). Pastikan alokasi instrumen berisiko tinggi (kripto/saham gorengan) tidak melebihi 20% dari total kekayaan bersih.",
    replyDefault: "Buku kas Anda saat ini berada dalam kondisi surplus sehat. Pertahankan rasio tabungan minimal 20% dari pendapatan bulanan Anda.",
    typing: "Advisor sedang menganalisis data keuangan Anda...",
    placeholder: "Tanyakan analisis keuangan atau batas belanja harian...",
  },
};
