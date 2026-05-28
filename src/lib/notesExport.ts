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

export type PdfImageSliceInput = {
  canvasWidth: number;
  canvasHeight: number;
  renderedWidth: number;
  availablePageHeight: number;
};

export type PdfImageSlice = {
  sourceY: number;
  sourceHeight: number;
  renderedHeight: number;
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
  const scale = usableWidth / input.imageWidth;
  const width = input.imageWidth * scale;
  const height = input.imageHeight * scale;

  return {
    width,
    height,
    x: (input.pageWidth - width) / 2,
    y: input.margin
  };
}

export function getPdfImageSlices(input: PdfImageSliceInput): PdfImageSlice[] {
  const renderedScale = input.renderedWidth / input.canvasWidth;
  const maxSourceHeight = input.availablePageHeight / renderedScale;
  const slices: PdfImageSlice[] = [];
  let sourceY = 0;

  while (sourceY < input.canvasHeight) {
    const sourceHeight = Math.min(maxSourceHeight, input.canvasHeight - sourceY);
    slices.push({
      sourceY,
      sourceHeight,
      renderedHeight: sourceHeight * renderedScale
    });
    sourceY += sourceHeight;
  }

  return slices;
}

export async function exportElementAsPdf(element: HTMLElement, clientName: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf")
  ]);

  const exportTarget = createFullHeightExportClone(element);
  document.body.appendChild(exportTarget);
  copyCanvasPixels(element, exportTarget);
  const captureWidth = Math.ceil(element.getBoundingClientRect().width);
  const captureHeight = exportTarget.scrollHeight;
  exportTarget.style.height = `${captureHeight}px`;

  const canvas = await html2canvas(exportTarget, {
    backgroundColor: "#ffffff",
    width: captureWidth,
    height: captureHeight,
    windowWidth: captureWidth,
    windowHeight: captureHeight,
    scale: Math.min(window.devicePixelRatio || 1, 2),
    useCORS: true,
    logging: false
  }).finally(() => {
    exportTarget.remove();
  });

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 32;
  const fit = fitImageToPdfPage({
    imageWidth: canvas.width,
    imageHeight: canvas.height,
    pageWidth,
    pageHeight,
    margin
  });
  const slices = getPdfImageSlices({
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    renderedWidth: fit.width,
    availablePageHeight: pageHeight - margin * 2
  });

  slices.forEach((slice, index) => {
    if (index > 0) {
      pdf.addPage();
    }

    const sliceCanvas = document.createElement("canvas");
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = slice.sourceHeight;
    const sliceContext = sliceCanvas.getContext("2d");

    if (!sliceContext) {
      throw new Error("Canvas rendering is not supported in this browser.");
    }

    sliceContext.drawImage(
      canvas,
      0,
      slice.sourceY,
      canvas.width,
      slice.sourceHeight,
      0,
      0,
      canvas.width,
      slice.sourceHeight
    );

    pdf.addImage(
      sliceCanvas.toDataURL("image/png"),
      "PNG",
      fit.x,
      margin,
      fit.width,
      slice.renderedHeight
    );
  });
  pdf.save(createExportFilename(clientName));
}

function createFullHeightExportClone(element: HTMLElement) {
  const clone = element.cloneNode(true) as HTMLElement;
  const width = Math.ceil(element.getBoundingClientRect().width);

  clone.style.position = "fixed";
  clone.style.left = "0";
  clone.style.top = "0";
  clone.style.zIndex = "-1";
  clone.style.width = `${width}px`;
  clone.style.height = "auto";
  clone.style.maxHeight = "none";
  clone.style.overflow = "visible";
  clone.style.background = "#ffffff";
  clone.style.pointerEvents = "none";

  return clone;
}

function copyCanvasPixels(sourceElement: HTMLElement, cloneElement: HTMLElement) {
  const sourceCanvases = Array.from(sourceElement.querySelectorAll("canvas"));
  const clonedCanvases = Array.from(cloneElement.querySelectorAll("canvas"));

  sourceCanvases.forEach((sourceCanvas, index) => {
    const clonedCanvas = clonedCanvases[index];

    if (!clonedCanvas) {
      return;
    }

    clonedCanvas.width = sourceCanvas.width;
    clonedCanvas.height = sourceCanvas.height;
    const context = clonedCanvas.getContext("2d");
    context?.drawImage(sourceCanvas, 0, 0);
  });
}
