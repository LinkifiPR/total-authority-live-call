import { describe, expect, it } from "vitest";
import { findContentBottom } from "./canvasCrop";

function imageDataForRows(rows: Array<[number, number, number, number]>) {
  return {
    data: new Uint8ClampedArray(rows.flat()),
    width: 1,
    height: rows.length
  } as ImageData;
}

describe("canvas crop helpers", () => {
  it("keeps a small padding after the last non-white row", () => {
    const data = imageDataForRows([
      [255, 255, 255, 255],
      [24, 30, 40, 255],
      [255, 255, 255, 255],
      [255, 255, 255, 255],
      [255, 255, 255, 255]
    ]);

    expect(findContentBottom(data, 1)).toBe(3);
  });

  it("does not crop a page that has no detectable content", () => {
    const data = imageDataForRows([
      [255, 255, 255, 255],
      [255, 255, 255, 255],
      [255, 255, 255, 255]
    ]);

    expect(findContentBottom(data, 1)).toBe(3);
  });
});
