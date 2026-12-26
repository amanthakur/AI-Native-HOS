/** Cuts a picture to a small square. Nothing is uploaded: the result is a data address of about 10 KB. */
export async function smallPicture(file: File, size = 192) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const side = Math.min(image.width, image.height);
  const draw = canvas.getContext("2d")!;
  // A see-through PNG would turn black as a JPG.
  draw.fillStyle = "#ffffff";
  draw.fillRect(0, 0, size, size);
  draw.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Gets a logo ready: cuts off empty space around it, makes it small, and gives a white logo a dark ground so that it can be seen on white.
 *  An SVG is drawn into pixels, so no code from the file is kept. */
export async function logoPicture(file: File) {
  if (file.size > 5 * 1024 * 1024 || !file.type.startsWith("image/")) throw new Error("Not a logo");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const [w, h] = [image.naturalWidth || 300, image.naturalHeight || 150];
    const k = Math.min(4, 640 / Math.max(w, h));
    const all = canvasOf(w * k, h * k);
    all.draw.drawImage(image, 0, 0, all.canvas.width, all.canvas.height);
    const { data, width, height } = all.draw.getImageData(0, 0, all.canvas.width, all.canvas.height);
    // The ground is what lies in the first corner: clear, or one flat colour.
    const clear = data[3] < 16;
    let [left, top, right, bottom, seen, light] = [width, height, -1, -1, 0, 0];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (clear ? data[i + 3] < 16 : Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) < 30) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      seen++;
      if (Math.min(data[i], data[i + 1], data[i + 2]) > 215) light++;
    }
    if (!seen) throw new Error("Empty picture");
    const [cw, ch] = [right - left + 1, bottom - top + 1];
    const pale = clear && light / seen > 0.9;
    // A coloured ground belongs to the logo, so some of it stays around the edge.
    const edge = pale || (!clear && Math.min(data[0], data[1], data[2]) < 240) ? Math.round(Math.max(cw, ch) * 0.14) : 0;
    const s = Math.min(1, 360 / (cw + edge * 2), 180 / (ch + edge * 2));
    const out = canvasOf((cw + edge * 2) * s, (ch + edge * 2) * s);
    if (edge) {
      out.draw.fillStyle = pale ? "#123b50" : `rgb(${data[0]} ${data[1]} ${data[2]})`;
      out.draw.fillRect(0, 0, out.canvas.width, out.canvas.height);
    }
    out.draw.imageSmoothingQuality = "high";
    out.draw.drawImage(all.canvas, left, top, cw, ch, edge * s, edge * s, cw * s, ch * s);
    return out.canvas.toDataURL("image/webp", 0.92);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function canvasOf(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return { canvas, draw: canvas.getContext("2d")! };
}
