export const MAX_EDGE = 2000;
export const JPEG_QUALITY = 0.82;
export const MAX_DECODED_BYTES = 2_000_000;
const JPEG_PREFIX = "data:image/jpeg;base64,";
/** base64 of 2,000,000 bytes is 2,666,668 chars, plus the data URL prefix. */
export const MAX_DATAURL_CHARS = 2_666_668 + JPEG_PREFIX.length;
export const MAX_PER_EXTRACT = 6;
export const MAX_PAGES_TOTAL = 12;
export const MAX_TOTAL_CHARS = 50_000;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const HEIF_TYPES = ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"];
export const ACCEPT_ATTR = [...ACCEPTED, ...HEIF_TYPES, ".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"].join(",");

export type PreparedPhoto = { id: string; name: string; dataUrl: string };

export class PhotoError extends Error {}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}

async function decodeNative(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoError(`"${file.name}" could not be opened. Try another photo or export it as JPEG.`);
  }
}

async function decode(file: File, heif: boolean) {
  // Safari can open HEIC natively. Other browsers get the lazily loaded,
  // worker-backed decoder; ordinary JPEG/PNG uploads never load that bundle.
  try {
    return await decodeNative(file);
  } catch (error) {
    if (!heif) throw error;
  }
  try {
    const { heicTo } = await import("heic-to/csp");
    const bitmap = await heicTo({ blob: file, type: "bitmap" });
    return { src: bitmap, w: bitmap.width, h: bitmap.height, close: () => bitmap.close() };
  } catch {
    throw new PhotoError(`"${file.name}" could not be converted from HEIC/HEIF. Try another photo, or export this one as JPEG.`);
  }
}

/** Downsizes (max edge 2000), applies EXIF orientation, and encodes JPEG under the size cap. Memory only. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const lower = file.name.toLowerCase();
  const heif = HEIF_TYPES.includes(file.type.toLowerCase()) || /\.(heic|heif)$/.test(lower);
  const ordinary = ACCEPTED.includes(file.type.toLowerCase())
    || ((!file.type || file.type === "application/octet-stream") && /\.(jpe?g|png|webp)$/.test(lower));
  if (!ordinary && !heif) {
    throw new PhotoError(`"${file.name}" is not a supported photo. Choose JPEG, PNG, WebP, HEIC or HEIF.`);
  }
  if (file.size > 40_000_000) {
    throw new PhotoError(`"${file.name}" is too large to prepare on this device. Choose a photo smaller than 40 MB.`);
  }
  const img = await decode(file, heif);
  try {
    let edge = MAX_EDGE;
    let quality = JPEG_QUALITY;
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, edge / Math.max(img.w, img.h));
      const w = Math.max(1, Math.round(img.w * scale));
      const h = Math.max(1, Math.round(img.h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new PhotoError("This browser cannot prepare photos.");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img.src, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
      if (blob && blob.size <= MAX_DECODED_BYTES) {
        const dataUrl = await blobToDataUrl(blob);
        if (dataUrl.length <= MAX_DATAURL_CHARS && dataUrl.startsWith(JPEG_PREFIX)) {
          return { id: newId(), name: file.name.slice(0, 200) || "page.jpg", dataUrl };
        }
      }
      edge = Math.round(edge * 0.85);
      quality = Math.max(0.6, quality - 0.06);
    }
    throw new PhotoError(`"${file.name}" is too large to send even after shrinking.`);
  } finally {
    img.close();
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new PhotoError("A photo could not be encoded."));
    r.readAsDataURL(blob);
  });
}
