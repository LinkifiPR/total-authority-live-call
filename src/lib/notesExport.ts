export type ImageFitInput = {
  imageWidth: number;
  imageHeight: number;
  pageWidth: number;
  pageHeight: number;
  margin: number;
};

export type ImageFit = {
  width: number;
  height: number;
  x: number;
  y: number;
};

export function createExportFilename(clientName: string, date = new Date()) {
  const datePart = date.toISOString().slice(0, 10);
  const safeName =
    clientName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "client";

  return `${safeName}-notes-${datePart}.pdf`;
}

export function fitImageToPdfPage(input: ImageFitInput): ImageFit {
  const usableWidth = input.pageWidth - input.margin * 2;
  const usableHeight = input.pageHeight - input.margin * 2;
  const scale = Math.min(
    usableWidth / input.imageWidth,
    usableHeight / input.imageHeight
  );
  const width = input.imageWidth * scale;
  const height = input.imageHeight * scale;

  return {
    width,
    height,
    x: (input.pageWidth - width) / 2,
    y: (input.pageHeight - height) / 2
  };
}

export async function exportElementAsPdf(element: HTMLElement, clientName: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf")
  ]);
  const canvas = await html2canvas(element, {
    backgroundColor: "#ffffff",
    scale: Math.min(window.devicePixelRatio || 1, 2),
    useCORS: true,
    logging: false
  });

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const fit = fitImageToPdfPage({
    imageWidth: canvas.width,
    imageHeight: canvas.height,
    pageWidth,
    pageHeight,
    margin: 32
  });

  pdf.addImage(canvas.toDataURL("image/png"), "PNG", fit.x, fit.y, fit.width, fit.height);
  pdf.save(createExportFilename(clientName));
}
