export type Point = {
  x: number;
  y: number;
};

export type Stroke = {
  color: string;
  width: number;
  points: Point[];
};

export function createStroke(point: Point, color: string, width: number): Stroke {
  return {
    color,
    width,
    points: [point]
  };
}

export function extendStroke(stroke: Stroke, point: Point): Stroke {
  return {
    ...stroke,
    points: [...stroke.points, point]
  };
}

export function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  if (stroke.points.length === 0) {
    return;
  }

  context.strokeStyle = stroke.color;
  context.lineWidth = stroke.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(stroke.points[0].x, stroke.points[0].y);

  for (const point of stroke.points.slice(1)) {
    context.lineTo(point.x, point.y);
  }

  if (stroke.points.length === 1) {
    const point = stroke.points[0];
    context.lineTo(point.x + 0.1, point.y + 0.1);
  }

  context.stroke();
}

export function getCanvasPoint(
  event: PointerEvent | ReactPointerEvent<HTMLCanvasElement>,
  canvas: HTMLCanvasElement
): Point {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY
  };
}
import type { PointerEvent as ReactPointerEvent } from "react";
