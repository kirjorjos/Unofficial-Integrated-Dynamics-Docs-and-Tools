import { tintFluidTexture } from "lib/registry/fluidTint";

interface CanvasOptions {
  width?: number;
  height?: number;
  hasContext?: boolean;
  output?: Blob | null;
  hasClose?: boolean;
}

const installBrowserMocks = (options: CanvasOptions = {}) => {
  const output =
    options.output === undefined ? new Blob(["tinted"]) : options.output;
  const context = {
    imageSmoothingEnabled: true,
    globalCompositeOperation: "source-over",
    fillStyle: "",
    drawImage: jest.fn(),
    fillRect: jest.fn(),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: jest.fn(() => (options.hasContext === false ? null : context)),
    toBlob: jest.fn((callback: (blob: Blob | null) => void) =>
      callback(output)
    ),
  };
  const close = jest.fn();
  const bitmap: {
    width: number;
    height: number;
    close?: jest.Mock;
  } = {
    width: options.width ?? 8,
    height: options.height ?? 8,
  };
  if (options.hasClose !== false) bitmap.close = close;
  const createElement = jest.fn(() => canvas);
  const createImageBitmap = jest.fn(async () => bitmap);
  Object.defineProperty(globalThis, "document", {
    value: { createElement },
    configurable: true,
  });
  Object.defineProperty(globalThis, "createImageBitmap", {
    value: createImageBitmap,
    configurable: true,
  });
  return { output, context, canvas, close, createElement, createImageBitmap };
};

describe("tintFluidTexture", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "createImageBitmap");
  });

  it("testReturnsOriginalTextureWithoutBrowserApis", async () => {
    const texture = new Blob(["original"]);
    await expect(tintFluidTexture(texture, "#3F76E4")).resolves.toBe(texture);
  });

  it("testReturnsOriginalTextureWithoutTint", async () => {
    const texture = new Blob(["original"]);
    const { createImageBitmap } = installBrowserMocks();
    await expect(tintFluidTexture(texture, null)).resolves.toBe(texture);
    await expect(tintFluidTexture(texture, "")).resolves.toBe(texture);
    await expect(tintFluidTexture(texture, undefined)).resolves.toBe(texture);
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it("testCompositesTintOntoStillFrameAndClosesBitmap", async () => {
    const texture = new Blob(["original"]);
    const { output, context, canvas, close, createImageBitmap } =
      installBrowserMocks({ width: 8, height: 4 });
    await expect(tintFluidTexture(texture, "#3F76E4")).resolves.toBe(output);
    expect(createImageBitmap).toHaveBeenCalledWith(texture);
    expect(canvas.width).toBe(4);
    expect(canvas.height).toBe(4);
    expect(context.drawImage).toHaveBeenCalledTimes(2);
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 4, 4);
    expect(context.fillStyle).toBe("rgb(63, 118, 228)");
    expect(context.globalCompositeOperation).toBe("destination-in");
    expect(close).toHaveBeenCalled();
  });

  it("testFallsBackToSixteenPixelCanvasForEmptyBitmap", async () => {
    const texture = new Blob(["original"]);
    const { canvas, close } = installBrowserMocks({
      width: 0,
      height: 0,
      hasClose: false,
    });
    await tintFluidTexture(texture, "#FFFFFF");
    expect(canvas.width).toBe(16);
    expect(canvas.height).toBe(16);
    expect(close).not.toHaveBeenCalled();
  });

  it("testReturnsOriginalTextureWhenCanvasContextIsUnavailable", async () => {
    const texture = new Blob(["original"]);
    const { close } = installBrowserMocks({ hasContext: false });
    await expect(tintFluidTexture(texture, "#FFFFFF")).resolves.toBe(texture);
    expect(close).toHaveBeenCalled();
  });

  it("testReturnsOriginalTextureWhenToBlobReturnsNull", async () => {
    const texture = new Blob(["original"]);
    const { output } = installBrowserMocks({ output: null });
    await expect(tintFluidTexture(texture, "#FFFFFF")).resolves.toBe(texture);
    expect(output).toBeNull();
  });
});
