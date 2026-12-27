const hexToRgb = (tint: string): [number, number, number] => {
  const normalized = tint.replace("#", "");
  const value = Number.parseInt(normalized, 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
};

export const tintFluidTexture = async (
  texture: Blob,
  tint: string | null | undefined
): Promise<Blob> => {
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return texture;
  }
  if (!tint) return texture;
  const bitmap = await createImageBitmap(texture);
  try {
    const frameSize = Math.min(bitmap.width, bitmap.height);
    const width = frameSize || bitmap.width || 16;
    const height = frameSize || bitmap.height || 16;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return texture;
    context.imageSmoothingEnabled = false;
    context.drawImage(bitmap, 0, 0, width, height, 0, 0, width, height);
    const [r, g, b] = hexToRgb(tint);
    context.globalCompositeOperation = "multiply";
    context.fillStyle = `rgb(${r}, ${g}, ${b})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(bitmap, 0, 0, width, height, 0, 0, width, height);
    const composited = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/png");
    });
    return composited ?? texture;
  } finally {
    bitmap.close?.();
  }
};
