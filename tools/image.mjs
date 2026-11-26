// Small image helpers shared by the tools (Jimp images, RGBA bitmaps).

/** the box of the non-transparent pixels: {x0, y0, x1, y1}, inclusive */
export function opaqueBox({width, height, data}) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  return {x0, y0, x1, y1};
}

/** cuts the transparent margin off the image (in place) and returns it */
export function trimToContent(img) {
  const {x0, y0, x1, y1} = opaqueBox(img.bitmap);
  return img.crop({x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1});
}
