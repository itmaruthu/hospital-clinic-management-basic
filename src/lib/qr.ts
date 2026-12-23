import { encode } from 'uqr'

/** An SVG path that draws the QR code for `text`, one unit per module, plus its size. */
export function qrPath(text: string): { path: string; size: number } {
  const { data, size } = encode(text, { ecc: 'M', border: 0 })
  let path = ''
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!data[y][x]) continue
      // Join runs of dark modules on a row into one rectangle.
      let run = 1
      while (x + run < size && data[y][x + run]) run++
      path += `M${x} ${y}h${run}v1h-${run}z`
      x += run - 1
    }
  }
  return { path, size }
}

/**
 * Reads the text of a QR code in a photo. Uses the browser's own reader where there is
 * one (Chrome on Android), otherwise a small decoder that is loaded only when needed.
 */
export async function readQrFromImage(file: Blob): Promise<string | null> {
  const bitmap = await createImageBitmap(file)
  try {
    const Detector = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: ImageBitmap) => Promise<{ rawValue: string }[]> } }).BarcodeDetector
    if (Detector) {
      const found = await new Detector({ formats: ['qr_code'] }).detect(bitmap).catch(() => [])
      if (found[0]?.rawValue) return found[0].rawValue
    }
    // Scale big camera photos down; QR codes stay readable and decoding is much faster.
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, w, h)
    const { default: jsQR } = await import('jsqr')
    return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null
  } finally {
    bitmap.close()
  }
}
