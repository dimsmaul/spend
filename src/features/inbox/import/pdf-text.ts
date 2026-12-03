// Reads the positioned text of a PDF in the browser with PDF.js. The file never leaves the device.
// PDF.js is loaded only when a PDF is picked.
import type { PdfTextItem } from "./bca-statement";

export async function readPdfText(file: Blob): Promise<PdfTextItem[]> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    throw new Error(
      (error as { name?: string }).name === "PasswordException" ? "inbox.pdfErrors.password" : "inbox.pdfErrors.unreadable",
    );
  }

  const items: PdfTextItem[] = [];
  for (let page = 1; page <= doc.numPages; page++) {
    const { items: pageItems } = await (await doc.getPage(page)).getTextContent();
    for (const item of pageItems) {
      if ("str" in item) items.push({ page, x: item.transform[4], y: item.transform[5], width: item.width, str: item.str });
    }
  }
  await task.destroy();
  return items;
}
