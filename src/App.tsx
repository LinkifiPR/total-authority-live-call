import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Highlighter,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  Upload,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { formatAppointmentOption } from "./lib/appointments";
import type { Appointment } from "./lib/appointments";
import { exportElementAsPdf } from "./lib/notesExport";

type PdfPage = {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
};

const colors = ["#F97315", "#111827", "#2563EB", "#16A34A", "#DC2626", "#9333EA"];

const starterNotes = `<h2>Call Notes</h2><ul><li>Audit finding:</li><li>Client reaction:</li><li>Recommended next step:</li></ul>`;

export default function App() {
  const [clientName, setClientName] = useState("Client");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [callDateTime, setCallDateTime] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState("");
  const [appointmentsStatus, setAppointmentsStatus] = useState("Loading booked calls...");
  const [pdfName, setPdfName] = useState("");
  const [pages, setPages] = useState<PdfPage[]>([]);
  const [pdfStatus, setPdfStatus] = useState("Upload an audit PDF to begin.");
  const [scale, setScale] = useState(1.2);
  const [activeTextColor, setActiveTextColor] = useState("#F97315");
  const [isExporting, setIsExporting] = useState(false);
  const [isPdfChromeCollapsed, setIsPdfChromeCollapsed] = useState(false);
  const notesRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const totalPages = pages.length;

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML.trim() === "") {
      editorRef.current.innerHTML = starterNotes;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const start = new Date();
    const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);

    async function loadAppointments() {
      try {
        const response = await fetch(
          `/.netlify/functions/ghl-appointments?start=${encodeURIComponent(
            start.toISOString()
          )}&end=${encodeURIComponent(end.toISOString())}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Booked calls could not be loaded.");
        }

        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error("HighLevel calendar is available after Netlify Functions are enabled.");
        }

        const data = (await response.json()) as {
          configured?: boolean;
          appointments?: Appointment[];
          message?: string;
          error?: string;
        };

        if (data.configured === false) {
          setAppointments([]);
          setAppointmentsStatus(data.message || "HighLevel calendar is not configured yet.");
          return;
        }

        const upcomingAppointments = data.appointments || [];
        setAppointments(upcomingAppointments);
        setAppointmentsStatus(
          upcomingAppointments.length
            ? `${upcomingAppointments.length} booked call${
                upcomingAppointments.length === 1 ? "" : "s"
              } loaded.`
            : "No booked calls found for the next 30 days."
        );
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setAppointments([]);
        setAppointmentsStatus(
          error instanceof Error ? error.message : "Booked calls could not be loaded."
        );
      }
    }

    loadAppointments();
    return () => controller.abort();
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
        renderedPages.push({
          pageNumber,
          dataUrl: canvas.toDataURL("image/png"),
          width: viewport.width,
          height: viewport.height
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

  const insertBullet = () => {
    editorRef.current?.focus();
    window.document.execCommand("insertUnorderedList");
  };

  const insertHighlight = () => {
    editorRef.current?.focus();
    window.document.execCommand("backColor", false, "#FFEDD5");
  };

  const applyTextColor = (color: string) => {
    setActiveTextColor(color);
    editorRef.current?.focus();
    window.document.execCommand("foreColor", false, color);
  };

  const selectAppointment = (appointmentId: string) => {
    setSelectedAppointmentId(appointmentId);
    const appointment = appointments.find((item) => item.id === appointmentId);

    if (!appointment) {
      return;
    }

    setClientName(appointment.clientName || appointment.title || "Client");
    setClientEmail(appointment.email || "");
    setClientPhone(appointment.phone || "");
    setCallDateTime(appointment.startTime);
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
          <img
            className="brand-logo"
            src="/total-authority-logo.png"
            alt="Total Authority AI Visibility"
          />
          <div>
            <h1>Live Audit Review</h1>
          </div>
        </div>

        <div className="call-details">
          <label className="call-picker">
            Booked sales call
            <select
              value={selectedAppointmentId}
              onChange={(event) => selectAppointment(event.target.value)}
              aria-label="Booked sales call"
            >
              <option value="">Select booked call</option>
              {appointments.map((appointment) => (
                <option key={appointment.id} value={appointment.id}>
                  {formatAppointmentOption(appointment)}
                </option>
              ))}
            </select>
            <span>{appointmentsStatus}</span>
          </label>
          <label>
            Client
            <input
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              aria-label="Client name"
            />
          </label>
          <label>
            Email
            <input
              value={clientEmail}
              onChange={(event) => setClientEmail(event.target.value)}
              aria-label="Client email"
              type="email"
              placeholder="client@example.com"
            />
          </label>
          <label>
            Phone
            <input
              value={clientPhone}
              onChange={(event) => setClientPhone(event.target.value)}
              aria-label="Client phone"
              type="tel"
              placeholder="+44..."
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

        <section className="notes-panel" aria-label="Client-facing notes">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Client Workspace</p>
              <h2>Call Notes</h2>
            </div>
            <span className="status-pill orange">
              <CalendarDays size={16} />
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
            <div className="swatches" aria-label="Text colours">
              <Palette size={17} />
              {colors.map((color) => (
                <button
                  key={color}
                  className={color === activeTextColor ? "active" : ""}
                  onClick={() => applyTextColor(color)}
                  style={{ "--swatch": color } as React.CSSProperties}
                  aria-label={`Apply text colour ${color}`}
                />
              ))}
            </div>
          </div>

          <div className="export-surface" ref={notesRef}>
            <div className="client-summary" aria-label="Selected client details">
              <div>
                <p className="eyebrow">Selected Call</p>
                <h3>{clientName || "Client"}</h3>
              </div>
              <dl>
                <div>
                  <dt>Date</dt>
                  <dd>{callDateTime ? formatAppointmentOption({ id: "selected", startTime: callDateTime }) : "Manual call"}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{clientEmail || "Not added"}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{clientPhone || "Not added"}</dd>
                </div>
              </dl>
            </div>
            <div
              className="notes-editor"
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              aria-label="Editable call notes"
            />
          </div>
        </section>
      </main>
    </div>
  );
}
