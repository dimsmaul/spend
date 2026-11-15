import type { Transaction, Wallet } from "@/types";

const today = () => new Date().toISOString().split("T")[0];

export function exportJson(data: {
  user: { name: string; email: string; currency: string };
  wallets: Wallet[];
  transactions: Transaction[];
}) {
  const payload = {
    appName: "Spend",
    exportedAt: new Date().toISOString(),
    ...data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `spend-backup-${today()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCsv(header: string, transactions: Transaction[]) {
  let csvContent = `data:text/csv;charset=utf-8,${header}\n`;
  transactions.forEach((tx) => {
    csvContent += `${tx.date},"${tx.description.replace(/"/g, '""')}",${tx.category},${tx.type},${tx.amount},${tx.wallet_name || ""}\n`;
  });
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `spend-transactions-${today()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
