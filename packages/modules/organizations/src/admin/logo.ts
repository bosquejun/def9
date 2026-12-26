import { newLogo } from "../contract/schemas.ts"

/** The last one always fits, whatever the image and the browser's format. */
const sizes = [256, 192, 128, 96, 64]

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** Draws the whole image in the middle of a square. */
function draw(image: HTMLImageElement, size: number) {
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const scale = size / Math.max(image.naturalWidth, image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  const context = canvas.getContext("2d")!
  context.imageSmoothingQuality = "high"
  context.drawImage(
    image,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height
  )
  // Safari can't write WebP, and gives a PNG instead.
  return canvas.toDataURL("image/webp", 0.9)
}

/**
 * Turns a picture of any size into a logo small enough to store. Throws when
 * the browser can't read the file as an image.
 */
export async function logoFrom(file: File) {
  const image = new Image()
  image.src = await readFile(file)
  await image.decode()
  // Firefox gives an SVG no size when the file doesn't say one.
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("The image has no size")
  }
  for (const size of sizes) {
    const logo = newLogo.safeParse(draw(image, size))
    if (logo.success) return logo.data
  }
  throw new Error("The image doesn't fit at any size")
}
