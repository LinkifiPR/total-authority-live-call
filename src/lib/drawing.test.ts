import { describe, expect, it } from "vitest";
import {
  createShape,
  createStroke,
  extendShape,
  extendStroke,
  getCanvasPoint
} from "./drawing";

describe("drawing helpers", () => {
  it("captures color, width, and ordered points for a freehand stroke", () => {
    const stroke = createStroke({ x: 12, y: 24 }, "#F97315", 4);
    const next = extendStroke(stroke, { x: 20, y: 36 });

    expect(next).toEqual({
      type: "pen",
      color: "#F97315",
      width: 4,
      points: [
        { x: 12, y: 24 },
        { x: 20, y: 36 }
      ]
    });
  });

  it("maps pointer coordinates to visible canvas coordinates, not retina backing pixels", () => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 400;
    canvas.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 200,
        width: 300,
        height: 200,
        right: 400,
        bottom: 400,
        x: 100,
        y: 200,
        toJSON: () => ({})
      }) as DOMRect;

    expect(
      getCanvasPoint({ clientX: 150, clientY: 260 } as PointerEvent, canvas)
    ).toEqual({ x: 50, y: 60 });
  });

  it("captures a drawable shape with start and end points", () => {
    const shape = createShape("rectangle", { x: 10, y: 14 }, "#2563EB", 3);
    const next = extendShape(shape, { x: 90, y: 54 });

    expect(next).toEqual({
      type: "rectangle",
      color: "#2563EB",
      width: 3,
      start: { x: 10, y: 14 },
      end: { x: 90, y: 54 }
    });
  });
});
