import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Brush,
  CheckCircle2,
  Circle,
  Download,
  Eraser,
  FileText,
  Highlighter,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Pencil,
  Plus,
  Square,
  Upload,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import {
  createShape,
  createStroke,
  drawElement,
  extendShape,
  extendStroke,
  getCanvasPoint
} from "./lib/drawing";
import type { DrawingElement, ShapeKind } from "./lib/drawing";
import { cropCanvasBottomWhitespace } from "./lib/canvasCrop";
import { exportElementAsPdf } from "./lib/notesExport";

type PdfPage = {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
};

const colors = ["#F97315", "#111827", "#2563EB", "#16A34A", "#DC2626", "#9333EA"];

const starterNotes = `<h2>Call Notes</h2><ul><li>Audit finding:</li><li>Client reaction:</li><li>Recommended next step:</li></ul>`;
type AnnotationTool = "pen" | ShapeKind;

const annotationTools: Array<{
  tool: AnnotationTool;
  label: string;
  Icon: typeof Pencil;
}> = [
  { tool: "pen", label: "Pen", Icon: Pencil },
  { tool: "rectangle", label: "Rectangle", Icon: Square },
  { tool: "ellipse", label: "Ellipse", Icon: Circle },
  { tool: "arrow", label: "Arrow", Icon: ArrowRight }
];

export default function App() {
  const [clientName, setClientName] = useState("Client");
  const [pdfName, setPdfName] = useState("");
  const [pages, setPages] = useState<PdfPage[]>([]);
  const [pdfStatus, setPdfStatus] = useState("Upload an audit PDF to begin.");
  const [scale, setScale] = useState(1.2);
  const [activeColor, setActiveColor] = useState("#F97315");
  const [brushSize, setBrushSize] = useState(4);
  const [activeTool, setActiveTool] = useState<AnnotationTool>("pen");
  const [drawingItems, setDrawingItems] = useState<DrawingElement[]>([]);
  const [draftItem, setDraftItem] = useState<DrawingElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isPdfChromeCollapsed, setIsPdfChromeCollapsed] = useState(false);
  const notesRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const totalPages = pages.length;

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML.trim() === "") {
      editorRef.current.innerHTML = starterNotes;
    }
  }, []);

  const renderPdf = useCallback(
    async (file: File) => {
      setPdfStatus("Rendering audit report...");
      setPages([]);
      setPdfName(file.name);

      const [pdfjsLib, { default: workerSrc }] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.mjs?url")
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

      const arrayBuffer = await file.arrayBuffer();
      const document = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const renderedPages: PdfPage[] = [];

      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const canvas = window.document.createElement("canvas");
        const context = canvas.getContext("2d");

        if (!context) {
          throw new Error("Canvas rendering is not supported in this browser.");
        }

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const croppedCanvas = cropCanvasBottomWhitespace(canvas);
        renderedPages.push({
          pageNumber,
          dataUrl: croppedCanvas.toDataURL("image/png"),
          width: croppedCanvas.width,
          height: croppedCanvas.height
        });
      }

      setPages(renderedPages);
      setIsPdfChromeCollapsed(true);
      setPdfStatus(`${file.name} rendered with ${document.numPages} page${document.numPages === 1 ? "" : "s"}.`);
    },
    [scale]
  );

  const handleFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    if (file.type !== "application/pdf") {
      setPdfStatus("Please upload a PDF audit report.");
      return;
    }

    try {
      await renderPdf(file);
    } catch (error) {
      setPdfStatus(error instanceof Error ? error.message : "The PDF could not be rendered.");
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * ratio));
      canvas.height = Math.max(1, Math.floor(rect.height * ratio));
      const context = canvas.getContext("2d");

      if (!context) {
        return;
      }

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      [...drawingItems, ...(draftItem ? [draftItem] : [])].forEach((item) => {
        drawElement(context, item);
      });
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [drawingItems, draftItem]);

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDrawing(true);
    const point = getCanvasPoint(event, canvas);
    setDraftItem(
      activeTool === "pen"
        ? createStroke(point, activeColor, brushSize)
        : createShape(activeTool, point, activeColor, brushSize)
    );
  };

  const continueDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;

    if (!canvas || !isDrawing) {
      return;
    }

    setDraftItem((current) => {
      if (!current) {
        return current;
      }

      const point = getCanvasPoint(event, canvas);
      return current.type === "pen" ? extendStroke(current, point) : extendShape(current, point);
    });
  };

  const finishDrawing = () => {
    setDraftItem((current) => {
      if (current) {
        setDrawingItems((items) => [...items, current]);
      }

      return null;
    });
    setIsDrawing(false);
  };

  const insertBullet = () => {
    editorRef.current?.focus();
    window.document.execCommand("insertUnorderedList");
  };

  const insertHighlight = () => {
    editorRef.current?.focus();
    window.document.execCommand("backColor", false, "#FFEDD5");
  };

  const exportNotes = async () => {
    if (!notesRef.current) {
      return;
    }

    setIsExporting(true);

    try {
      await exportElementAsPdf(notesRef.current, clientName);
    } finally {
      setIsExporting(false);
    }
  };

  const pdfMeta = useMemo(() => {
    if (!totalPages) {
      return "No audit loaded";
    }

    return `${totalPages} page${totalPages === 1 ? "" : "s"} ready`;
  }, [totalPages]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-lockup" aria-label="Total Authority">
          <div className="brand-mark">TA</div>
          <div>
            <p className="eyebrow">Total Authority</p>
            <h1>Live Audit Review</h1>
          </div>
        </div>

        <div className="call-details">
          <label>
            Client
            <input
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              aria-label="Client name"
            />
          </label>
          <button className="primary-action" onClick={exportNotes} disabled={isExporting}>
            {isExporting ? <Loader2 className="spin" size={18} /> : <Download size={18} />}
            Export notes PDF
          </button>
        </div>
      </header>

      <main className="workspace">
        <section
          className={`pdf-panel ${isPdfChromeCollapsed ? "is-compact" : ""}`}
          aria-label="PDF audit viewer"
        >
          <div className="panel-head">
            <div>
              <p className="eyebrow">Audit Report</p>
              <h2>{pdfName || "PDF Viewer"}</h2>
            </div>
            <div className="panel-actions">
              {pages.length > 0 ? (
                <button
                  className="tertiary-action"
                  onClick={() => setIsPdfChromeCollapsed((value) => !value)}
                >
                  {isPdfChromeCollapsed ? <Maximize2 size={16} /> : <Minimize2 size={16} />}
                  {isPdfChromeCollapsed ? "Show controls" : "Focus PDF"}
                </button>
              ) : null}
              <span className="status-pill">
                <FileText size={16} />
                {pdfMeta}
              </span>
            </div>
          </div>

          <div className="pdf-toolbar">
            <label className="upload-button">
              <Upload size={18} />
              Upload PDF
              <input
                type="file"
                accept="application/pdf"
                onChange={(event) => handleFile(event.target.files?.[0])}
              />
            </label>
            <div className="zoom-controls" aria-label="PDF zoom controls">
              <button onClick={() => setScale((value) => Math.max(0.8, value - 0.1))}>
                <ZoomOut size={17} />
              </button>
              <span>{Math.round(scale * 100)}%</span>
              <button onClick={() => setScale((value) => Math.min(1.8, value + 0.1))}>
                <ZoomIn size={17} />
              </button>
            </div>
          </div>

          <div className="pdf-status" role="status">
            {pages.length ? <CheckCircle2 size={17} /> : <Upload size={17} />}
            {pdfStatus}
          </div>

          <div className="pdf-scroll">
            {pages.length === 0 ? (
              <div className="empty-pdf">
                <FileText size={44} />
                <h3>Load the audit report</h3>
                <p>Upload a PDF and it will render page-by-page here for smooth sales-call review.</p>
              </div>
            ) : (
              pages.map((page) => (
                <article className="pdf-page" key={page.pageNumber}>
                  <img
                    src={page.dataUrl}
                    width={page.width}
                    height={page.height}
                    alt={`Audit report page ${page.pageNumber}`}
                  />
                  <span>Page {page.pageNumber}</span>
                </article>
              ))
            )}
          </div>
        </section>

        <section className="notes-panel" aria-label="Client-facing notes and annotations">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Client Workspace</p>
              <h2>Notes & Annotations</h2>
            </div>
            <span className="status-pill orange">
              <Brush size={16} />
              Export ready
            </span>
          </div>

          <div className="notes-toolbar" aria-label="Notes toolbar">
            <button onClick={insertBullet} title="Bullet list">
              <List size={17} />
            </button>
            <button onClick={insertHighlight} title="Highlight selection">
              <Highlighter size={17} />
            </button>
            <div className="tool-segment" aria-label="Annotation tools">
              {annotationTools.map(({ tool, label, Icon }) => (
                <button
                  key={tool}
                  className={activeTool === tool ? "active" : ""}
                  onClick={() => setActiveTool(tool)}
                  title={label}
                  aria-label={label}
                >
                  <Icon size={17} />
                </button>
              ))}
            </div>
            <label title="Brush size">
              <Minus size={14} />
              <input
                type="range"
                min="2"
                max="12"
                value={brushSize}
                onChange={(event) => setBrushSize(Number(event.target.value))}
              />
              <Plus size={14} />
            </label>
            <div className="swatches" aria-label="Drawing colours">
              <Palette size={17} />
              {colors.map((color) => (
                <button
                  key={color}
                  className={color === activeColor ? "active" : ""}
                  onClick={() => setActiveColor(color)}
                  style={{ "--swatch": color } as React.CSSProperties}
                  aria-label={`Select ${color}`}
                />
              ))}
            </div>
            <button onClick={() => setDrawingItems([])} title="Clear drawing">
              <Eraser size={17} />
            </button>
          </div>

          <div className="export-surface" ref={notesRef}>
            <div
              className="notes-editor"
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              aria-label="Editable call notes"
            />

            <div className="annotation-card">
              <div>
                <p className="eyebrow">Annotation Pad</p>
                <h3>Sketch objections, priorities, and action paths</h3>
              </div>
              <canvas
                ref={canvasRef}
                className="drawing-canvas"
                onPointerDown={startDrawing}
                onPointerMove={continueDrawing}
                onPointerUp={finishDrawing}
                onPointerCancel={finishDrawing}
                aria-label="Annotation drawing canvas"
              />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
