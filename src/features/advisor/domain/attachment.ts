// A file attached to an advisor message. It is read on the device: documents become text that is
// added to the data block, photos are shrunk and sent as a picture. The file itself never leaves.
import type * as XLSXModule from "xlsx";
import { linesOf, type PdfTextItem } from "@/features/inbox/import/bca-statement";
// Loads PDF.js only when a PDF is read.
import { readPdfText } from "@/features/inbox/import/pdf-text";
import { redactLongDigits } from "@/features/transactions/receipt/server-parser";

export interface Attachment {
  name: string;
  /** The file as text, already redacted. Absent for a photo. */
  text?: string;
  /** A photo as a JPEG data URL. */
  image?: string;
  /** What the chip shows next to the name. */
  size: { unit: "pages" | "rows" | "chars" | "photo"; count: number };
}

export const ACCEPT = ".csv,.txt,.pdf,.xlsx,.xls,image/*";

/** Longest edge of a photo sent to the model; larger ones are shrunk on the device. */
const PHOTO_EDGE = 1568;
/** The server refuses longer pictures (the whole data URL). */
export const MAX_IMAGE = 1_500_000;

/** Errors are translation keys. */
const fail = (code: string): never => {
  throw new Error(`advisor.attach.${code}`);
};

/** A file name on one line, without account numbers (statement names often carry one). */
const cleanName = (name: string) => redactLongDigits(name.replace(/[\r\n|]+/g, " ").trim());

/** Neither the name nor the text may add lines to the header, and both drop account numbers. */
export const attachedSection = (attachment: Attachment) =>
  `## Attached file: ${cleanName(attachment.name)}\n${attachment.text ?? ""}`;

/**
 * The saved question starts with this line when a file went with it. Only the name is saved, never
 * the file; the bubble shows the line as a card, and other apps show it as plain text.
 */
const FILE_MARK = "📎 ";
export const withFile = (name: string, text: string) => `${FILE_MARK}${cleanName(name)}\n${text}`;

export function splitFile(text: string): { file: string | null; text: string } {
  if (!text.startsWith(FILE_MARK)) return { file: null, text };
  const end = text.indexOf("\n");
  return end < 0
    ? { file: text.slice(FILE_MARK.length), text: "" }
    : { file: text.slice(FILE_MARK.length, end), text: text.slice(end + 1) };
}

/** PDF text items as printed lines, cells kept apart by " | " so amounts never join into one number. */
export function pdfToText(items: PdfTextItem[]): string {
  const out: string[] = [];
  let page = 0;
  for (const line of linesOf(items)) {
    if (line.page !== page) out.push(`### Page ${(page = line.page)}`);
    out.push(line.items.map((item) => item.str.trim()).join(" | "));
  }
  return out.join("\n");
}

/** Every sheet as CSV, dates written as YYYY-MM-DD so the day and month cannot swap. */
export function sheetsToText(XLSX: typeof XLSXModule, workbook: XLSXModule.WorkBook): string {
  return workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    for (const cell of Object.values(sheet)) {
      if (cell?.t === "d") {
        cell.z = "yyyy-mm-dd";
        delete cell.w;
      }
    }
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    return csv ? `### Sheet: ${name}\n${csv}` : "";
  })
    .filter(Boolean)
    .join("\n\n");
}

const extension = (name: string) => name.toLowerCase().split(".").pop() ?? "";
const rows = (text: string) => text.split("\n").filter((line) => line.trim() && !line.startsWith("### Sheet: ")).length;

async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => fail("photoUnreadable"));
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Always JPEG: the server takes only jpeg, png and webp.
  const url = canvas.toDataURL("image/jpeg", 0.85);
  return url.length > MAX_IMAGE ? fail("photoTooLarge") : url;
}

/** Reads a picked file. Throws an `advisor.attach.*` (or `inbox.pdfErrors.*`) translation key. */
export async function readAttachment(file: File): Promise<Attachment> {
  // By extension: Windows often reports a .csv as an Excel file.
  const type = extension(file.name);
  const name = file.name;
  if (file.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "heic", "gif", "bmp"].includes(type)) {
    return { name, image: await shrinkPhoto(file), size: { unit: "photo", count: 1 } };
  }

  let text: string;
  let size: Attachment["size"];
  if (type === "csv" || type === "txt") {
    text = await file.text();
    size = type === "csv" ? { unit: "rows", count: rows(text) } : { unit: "chars", count: text.length };
  } else if (type === "pdf") {
    const items = await readPdfText(file);
    text = pdfToText(items);
    size = { unit: "pages", count: items.at(-1)?.page ?? 0 };
  } else if (type === "xlsx" || type === "xls") {
    // SheetJS is loaded only when a spreadsheet is picked.
    const XLSX = await import("xlsx");
    let book: XLSXModule.WorkBook;
    try {
      book = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    } catch {
      return fail("unreadable");
    }
    text = sheetsToText(XLSX, book);
    size = { unit: "rows", count: rows(text) };
  } else {
    return fail("unsupported");
  }

  // A scanned PDF has no text layer.
  if (!text.trim()) fail(type === "pdf" ? "noText" : "empty");
  return { name, text: redactLongDigits(text.trim()), size };
}
