const asDataUrl = (type: string, bytes: readonly number[], size = 64) =>
  `data:image/${type};base64,${Buffer.concat([
    Buffer.from(bytes),
    Buffer.alloc(size - bytes.length, 1),
  ]).toString("base64")}`

const ascii = (text: string) => [...Buffer.from(text, "latin1")]

/** Files that start the way each kind of image does. */
export const images = {
  png: (size?: number) =>
    asDataUrl("png", [0x89, ...ascii("PNG\r\n"), 0x1a, 0x0a], size),
  jpeg: (size?: number) => asDataUrl("jpeg", [0xff, 0xd8, 0xff, 0xe0], size),
  webp: (size?: number) =>
    asDataUrl("webp", [...ascii("RIFF"), 0, 1, 2, 3, ...ascii("WEBP")], size),
}
