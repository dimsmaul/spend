import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import * as XLSX from "xlsx";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import * as cutoffQueries from "@/features/cutoff/query/queries";
import * as advisorApi from "../query/advisor";
import * as askApi from "../query/ask-advisor";
import * as attachmentMod from "../domain/attachment";
import { attachedSection, pdfToText, readAttachment, sheetsToText } from "../domain/attachment";
import { MAX_CONTEXT } from "../domain/context";
import { AdvisorPage } from "../view/advisor-page";

afterEach(() => {
  cleanup();
  mock.restore();
});

describe("reading files on the device", () => {
  test("a PDF becomes lines by page and height, cells kept apart", () => {
    const item = (page: number, x: number, y: number, str: string) => ({ page, x, y, width: 10, str });
    const text = pdfToText([
      item(1, 200, 700.5, "150,000.00"),
      item(1, 10, 701, "02/11"),
      item(1, 60, 699.5, "TRSF E-BANKING"),
      item(1, 10, 680, "03/11"),
      item(1, 10, 690, " "),
      item(2, 10, 700, "SALDO AKHIR"),
    ]);
    expect(text).toBe(
      ["### Page 1", "02/11 | TRSF E-BANKING | 150,000.00", "03/11", "### Page 2", "SALDO AKHIR"].join("\n"),
    );
  });

  test("every sheet of a workbook becomes CSV with ISO dates", () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet(
        [
          ["Tanggal", "Keterangan", "Jumlah"],
          [new Date(Date.UTC(2026, 10, 2)), "Kopi, susu", 27500],
        ],
        { cellDates: true },
      ),
      "Nov",
    );
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "Kosong");
    const read = XLSX.read(XLSX.write(book, { type: "array", bookType: "xlsx" }), { type: "array", cellDates: true });
    expect(sheetsToText(XLSX, read)).toBe('### Sheet: Nov\nTanggal,Keterangan,Jumlah\n2026-11-02,"Kopi, susu",27500');
  });

  test("a date saved by Excel (a serial with its own format) comes out as ISO, in .xlsx and .xls", () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, { "!ref": "A1:A1", A1: { t: "n", v: 46328, z: "dd/mm/yyyy" } }, "S");
    for (const bookType of ["xlsx", "biff8"] as const) {
      const read = XLSX.read(XLSX.write(book, { type: "array", bookType }), { type: "array", cellDates: true });
      expect(sheetsToText(XLSX, read)).toBe("### Sheet: S\n2026-11-02");
    }
  });

  test("a CSV is read as text with account numbers removed, dates and amounts kept", async () => {
    const csv = "date,desc,amount\n2026-11-02 10:30:00,TRSF 0123456789,150000\n";
    const read = await readAttachment(new File([csv], "mutasi 0123456789.csv", { type: "application/vnd.ms-excel" }));
    expect(read.text).toBe("date,desc,amount\n2026-11-02 10:30:00,TRSF […],150000");
    expect(read.size).toEqual({ unit: "rows", count: 2 });
    // the name carries the account number too
    expect(attachedSection(read)).toStartWith("## Attached file: mutasi […].csv\n");
  });

  test("an unknown or empty file is refused", async () => {
    await expect(readAttachment(new File(["x"], "a.docx"))).rejects.toThrow("advisor.attach.unsupported");
    await expect(readAttachment(new File(["  \n"], "a.txt"))).rejects.toThrow("advisor.attach.empty");
  });
});

function renderPage() {
  localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  spyOn(advisorApi, "fetchAdvisorMessages").mockResolvedValue([]);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;

async function pick(file: File) {
  const input = screen.getByTestId("advisor-file") as HTMLInputElement;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    fireEvent.change(input);
  });
}

async function ask(text: string) {
  act(() => {
    fireEvent.change(box(), { target: { value: text } });
  });
  await act(async () => {
    fireEvent.keyDown(box(), { key: "Enter" });
  });
}

describe("sending an attached file", () => {
  test("the file goes into the data block, never into the question, and stays attached", async () => {
    renderPage();
    spyOn(askApi, "loadContextData").mockResolvedValue({});
    const askSpy = spyOn(askApi, "askAdvisor").mockResolvedValue("ok");
    spyOn(advisorApi, "createSession").mockResolvedValue("s1");
    spyOn(advisorApi, "saveAdvisorMessage").mockImplementation(async (m) => ({ id: "m", created_at: "", ...m }) as any);

    await pick(new File(["date,amount\n2026-11-02,150000"], "mutasi.csv"));
    await waitFor(() => expect(screen.getByText("mutasi.csv")).toBeDefined());
    expect(screen.getByText("2 rows")).toBeDefined();

    await ask("import this");
    await waitFor(() => expect(askSpy).toHaveBeenCalled());
    const sent = askSpy.mock.calls[0][0];
    expect(sent.message).toBe("import this");
    // a statement often has no year, so today's date leads even without a mention
    expect(sent.context).toMatch(
      /^Today: \d{4}-\d{2}-\d{2}\. Currency: IDR\.\n\n## Attached file: mutasi\.csv\ndate,amount\n2026-11-02,150000$/,
    );
    expect(sent.images).toBeUndefined();
    // still there for "the next 100 rows"
    expect(screen.getByText("mutasi.csv")).toBeDefined();
  });

  test("a file too long with the mentioned data is refused before anything is sent", async () => {
    renderPage();
    spyOn(attachmentMod, "readAttachment").mockResolvedValue({
      name: "big.txt",
      text: "x".repeat(MAX_CONTEXT - 100),
      size: { unit: "chars", count: MAX_CONTEXT - 100 },
    });
    spyOn(askApi, "loadContextData").mockResolvedValue({
      wallets: [{ id: "w1", name: "BCA", type: "BANK", balance: 1 } as any],
    });
    const askSpy = spyOn(askApi, "askAdvisor").mockResolvedValue("ok");

    await pick(new File(["x"], "big.txt"));
    await waitFor(() => expect(screen.getByText("big.txt")).toBeDefined());
    await ask("import this @wallets");

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("too long to send at once"));
    expect(askSpy).not.toHaveBeenCalled();
    expect(box().value).toBe("import this @wallets");
    expect(screen.getByText("big.txt")).toBeDefined();
  });

  test("a file too long on its own is refused when picked", async () => {
    renderPage();
    await pick(new File(["y".repeat(MAX_CONTEXT)], "huge.txt"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("too long to send at once"));
    expect(screen.queryByText("huge.txt")).toBeNull();
  });
});
