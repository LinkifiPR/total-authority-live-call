import type { PointerEvent as ReactPointerEvent } from "react";

export type Point = {
  x: number;
  y: number;
};

export type ShapeKind = "rectangle" | "ellipse" | "arrow";

export type Stroke = {
  type: "pen";
  color: string;
  width: number;
  points: Point[];
};

export type Shape = {
  type: ShapeKind;
  color: string;
  width: number;
  start: Point;
  end: Point;
};

export type DrawingElement = Stroke | Shape;

export function createStroke(point: Point, color: string, width: number): Stroke {
  return {
    type: "pen",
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

export function createShape(
  type: ShapeKind,
  point: Point,
  color: string,
  width: number
): Shape {
  return {
    type,
    color,
    width,
    start: point,
    end: point
  };
}

export function extendShape(shape: Shape, point: Point): Shape {
  return {
    ...shape,
    end: point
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

export function drawShape(context: CanvasRenderingContext2D, shape: Shape) {
  const x = Math.min(shape.start.x, shape.end.x);
  const y = Math.min(shape.start.y, shape.end.y);
  const width = Math.abs(shape.end.x - shape.start.x);
  const height = Math.abs(shape.end.y - shape.start.y);

  context.strokeStyle = shape.color;
  context.lineWidth = shape.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();

  if (shape.type === "rectangle") {
    context.rect(x, y, width, height);
  }

  if (shape.type === "ellipse") {
    context.ellipse(
      x + width / 2,
      y + height / 2,
      Math.max(width / 2, 1),
      Math.max(height / 2, 1),
      0,
      0,
      Math.PI * 2
    );
  }

  if (shape.type === "arrow") {
    context.moveTo(shape.start.x, shape.start.y);
    context.lineTo(shape.end.x, shape.end.y);
    drawArrowHead(context, shape.start, shape.end, shape.width);
  }

  context.stroke();
}

export function drawElement(context: CanvasRenderingContext2D, element: DrawingElement) {
  if (element.type === "pen") {
    drawStroke(context, element);
    return;
  }

  drawShape(context, element);
}

function drawArrowHead(
  context: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  strokeWidth: number
) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const size = Math.max(12, strokeWidth * 4);

  context.moveTo(end.x, end.y);
  context.lineTo(
    end.x - size * Math.cos(angle - Math.PI / 6),
    end.y - size * Math.sin(angle - Math.PI / 6)
  );
  context.moveTo(end.x, end.y);
  context.lineTo(
    end.x - size * Math.cos(angle + Math.PI / 6),
    end.y - size * Math.sin(angle + Math.PI / 6)
  );
}

export function getCanvasPoint(
  event: PointerEvent | ReactPointerEvent<HTMLCanvasElement>,
  canvas: HTMLCanvasElement
): Point {
  const rect = canvas.getBoundingClientRect();

  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}
