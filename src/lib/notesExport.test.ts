import { describe, expect, it } from "vitest";
import { createExportFilename, fitImageToPdfPage } from "./notesExport";

describe("notes export helpers", () => {
  it("creates a dated, filesystem-safe PDF filename from the client name", () => {
    expect(
      createExportFilename("ACME Roofing / Q2 Audit", new Date("2026-05-28T09:30:00Z"))
    ).toBe("acme-roofing-q2-audit-notes-2026-05-28.pdf");
  });

  it("fits a captured notes image inside a portrait PDF page with margins", () => {
    expect(
      fitImageToPdfPage({
        imageWidth: 1600,
        imageHeight: 2200,
        pageWidth: 595,
        pageHeight: 842,
        margin: 32
      })
    ).toEqual({
      width: 531,
      height: 730.125,
      x: 32,
      y: 55.9375
    });
  });
});
