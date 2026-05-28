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

  const canvas = page.locator("canvas[aria-label='Annotation drawing canvas']");
  const box = await canvas.boundingBox();

  if (!box) {
    throw new Error("Drawing canvas was not visible.");
  }

  await page.mouse.move(box.x + 40, box.y + 90);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 135, { steps: 8 });
  await page.mouse.move(box.x + 285, box.y + 72, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Rectangle" }).click();
  await page.mouse.move(box.x + 330, box.y + 54);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 142, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Arrow" }).click();
  await page.mouse.move(box.x + 95, box.y + 220);
  await page.mouse.down();
  await page.mouse.move(box.x + 280, box.y + 178, { steps: 6 });
  await page.mouse.up();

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
    desktopScreenshot: desktopScreenshotPath,
    mobileScreenshot: mobileScreenshotPath,
    exportedNotesPdf: exportedNotesPath,
    suggestedFilename: download.suggestedFilename()
  };

  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
