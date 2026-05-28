import { describe, expect, it } from "vitest";
import { createStroke, extendStroke } from "./drawing";

describe("drawing helpers", () => {
  it("captures color, width, and ordered points for a freehand stroke", () => {
    const stroke = createStroke({ x: 12, y: 24 }, "#F97315", 4);
    const next = extendStroke(stroke, { x: 20, y: 36 });

    expect(next).toEqual({
      color: "#F97315",
      width: 4,
      points: [
        { x: 12, y: 24 },
        { x: 20, y: 36 }
      ]
    });
  });
});
