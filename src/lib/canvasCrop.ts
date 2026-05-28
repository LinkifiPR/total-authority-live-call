export function findContentBottom(
  imageData: ImageData,
  padding = 28,
  whiteThreshold = 246
) {
  const { data, width, height } = imageData;

  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const alpha = data[index + 3];
      const isVisible = alpha > 8;
      const isWhite =
        data[index] >= whiteThreshold &&
        data[index + 1] >= whiteThreshold &&
        data[index + 2] >= whiteThreshold;

      if (isVisible && !isWhite) {
        return Math.min(height, y + 1 + padding);
      }
    }
  }

  return height;
}

export function cropCanvasBottomWhitespace(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    return canvas;
  }

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const croppedHeight = findContentBottom(imageData);

  if (croppedHeight >= canvas.height - 4) {
    return canvas;
  }

  const croppedCanvas = document.createElement("canvas");
  croppedCanvas.width = canvas.width;
  croppedCanvas.height = croppedHeight;
  const croppedContext = croppedCanvas.getContext("2d");

  if (!croppedContext) {
    return canvas;
  }

  croppedContext.drawImage(
    canvas,
    0,
    0,
    canvas.width,
    croppedHeight,
    0,
    0,
    canvas.width,
    croppedHeight
  );

  return croppedCanvas;
}
