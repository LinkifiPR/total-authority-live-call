import { mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = new URL("..", import.meta.url);
const proofDir = new URL("proof/", root);
const samplePdf = new URL("sample-audit-report.pdf", proofDir);
const desktopScreenshot = new URL("audit-review-app-desktop.png", proofDir);
const mobileScreenshot = new URL("audit-review-app-mobile.png", proofDir);
const exportedNotes = new URL("acme-roofing-notes-export.pdf", proofDir);
const appUrl = process.env.APP_URL || "http://127.0.0.1:5173/";
const samplePdfPath = fileURLToPath(samplePdf);
const desktopScreenshotPath = fileURLToPath(desktopScreenshot);
const mobileScreenshotPath = fileURLToPath(mobileScreenshot);
const exportedNotesPath = fileURLToPath(exportedNotes);

async function ensureSamplePdfExists() {
  await stat(samplePdfPath).catch(() => {
    throw new Error(
      `Missing sample PDF at ${samplePdfPath}. Generate it before running browser verification.`
    );
  });
}

await mkdir(proofDir, { recursive: true });
await ensureSamplePdfExists();

const browser = await chromium.launch();
const page = await browser.newPage({
  acceptDownloads: true,
  viewport: { width: 1440, height: 1000 }
});

try {
  await page.goto(appUrl);
  await page.setInputFiles("input[type='file']", samplePdfPath);
  await page.locator(".pdf-page").first().waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: /Show controls/i }).waitFor({ timeout: 30000 });
  await page.getByLabel("Client name").fill("ACME Roofing");
  await page.getByLabel("Client email").fill("owner@acme.example");
  await page.getByLabel("Client phone").fill("+44 7700 900123");
  await page.locator(".notes-editor").evaluate((editor) => {
    editor.innerHTML = `
      <h2>Call Notes</h2>
      <ul>
        <li>Audit finding: Authority signals are fragmented across the funnel.</li>
        <li>Client reaction: Wants a concise plan the team can explain internally.</li>
        <li>Recommended next step: Prioritise the highest-intent service page and proof section.</li>
      </ul>
    `;
  });
  await page.getByRole("button", { name: "Apply text colour #2563EB" }).click();
  await page.getByRole("button", { name: /Highlight selection/i }).click();

  const canvasCount = await page.locator("canvas").count();

  if (canvasCount !== 0) {
    throw new Error("Annotation canvas should not be rendered.");
  }

  await page.screenshot({ path: desktopScreenshotPath, fullPage: true });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.screenshot({ path: mobileScreenshotPath, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export notes PDF/i }).click();
  const download = await downloadPromise;
  await download.saveAs(exportedNotesPath);

  const result = {
    url: appUrl,
    pdfPagesRendered: await page.locator(".pdf-page").count(),
    annotationCanvasesRendered: canvasCount,
    desktopScreenshot: desktopScreenshotPath,
    mobileScreenshot: mobileScreenshotPath,
    exportedNotesPdf: exportedNotesPath,
    suggestedFilename: download.suggestedFilename()
  };

  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
