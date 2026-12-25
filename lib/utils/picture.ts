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
