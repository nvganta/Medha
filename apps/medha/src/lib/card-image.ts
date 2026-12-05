// Draws the shareable card. The same PNG is shown on screen and shared, so
// what a friend receives is exactly what the reader saw.
export type CardData = {
  sessionId: number; bookTitle: string; chapterTitle: string;
  takeaway: string; date: string; hasImage: boolean;
};

const W = 1080, H = 1350, PAD = 72;
const BG = "#0e0f20", INK = "#efe9dc", SAFFRON = "#f6a431", MUTED = "#9a9cb5";
const DISPLAY = "Fraunces, Georgia, serif", SANS = "'Instrument Sans', system-ui, sans-serif";

export const cardImageUrl = (sessionId: number) =>
  `${import.meta.env.BASE_URL}api/sessions/${sessionId}/card/image`;
export const cardShareUrl = (sessionId: number) =>
  `${window.location.origin}${import.meta.env.BASE_URL}card/${sessionId}`;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img); img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = []; let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function fitLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export async function renderCard(card: CardData): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`500 48px Fraunces`), document.fonts.load(`600 24px 'Instrument Sans'`),
  ]).catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

  const art = card.hasImage ? await loadImage(cardImageUrl(card.sessionId)).catch(() => null) : null;
  if (art) {
    const side = Math.min(art.naturalWidth, art.naturalHeight);
    ctx.drawImage(art, (art.naturalWidth - side) / 2, (art.naturalHeight - side) / 2, side, side, 0, 0, W, W);
  } else {
    const glow = ctx.createRadialGradient(W / 2, 430, 20, W / 2, 430, 620);
    glow.addColorStop(0, "rgba(246,164,49,0.55)"); glow.addColorStop(0.35, "rgba(120,84,140,0.28)"); glow.addColorStop(1, "rgba(14,15,32,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, W);
  }

  // Takeaway: the largest size that fits beneath the illustration.
  const footerY = H - 78, labelGap = 58, maxWidth = W - PAD * 2;
  let size = 60, lines: string[] = [], lineHeight = 0;
  for (; size >= 30; size -= 2) {
    ctx.font = `500 ${size}px ${DISPLAY}`;
    lines = wrap(ctx, card.takeaway, maxWidth); lineHeight = Math.round(size * 1.22);
    if (lines.length * lineHeight <= 400) break;
  }
  if (lines.length * lineHeight > 400) {
    lines = lines.slice(0, Math.floor(400 / lineHeight));
    lines[lines.length - 1] = fitLine(ctx, `${lines[lines.length - 1]}…`, maxWidth);
  }
  const textHeight = lines.length * lineHeight;
  const textTop = footerY - 70 - textHeight;
  const labelY = textTop - labelGap + 22;

  // Fade the illustration into the page so the words always sit on a calm ground.
  const fadeTop = Math.min(labelY - 260, W - 420);
  const fade = ctx.createLinearGradient(0, fadeTop, 0, labelY - 30);
  fade.addColorStop(0, "rgba(14,15,32,0)"); fade.addColorStop(1, BG);
  ctx.fillStyle = fade; ctx.fillRect(0, fadeTop, W, labelY - 30 - fadeTop);
  ctx.fillStyle = BG; ctx.fillRect(0, labelY - 31, W, H - (labelY - 31));

  ctx.textBaseline = "alphabetic";
  ctx.font = `600 24px ${SANS}`; ctx.fillStyle = SAFFRON;
  try { (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "5px"; } catch { /* older browsers */ }
  ctx.fillText(fitLine(ctx, `${card.bookTitle} · ${card.chapterTitle}`.toUpperCase(), maxWidth), PAD, labelY);
  try { (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px"; } catch { /* older browsers */ }

  ctx.font = `500 ${size}px ${DISPLAY}`; ctx.fillStyle = INK;
  lines.forEach((line, i) => ctx.fillText(line, PAD, textTop + size + i * lineHeight));

  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(PAD, footerY - 44, maxWidth, 1);
  ctx.font = `500 34px ${DISPLAY}`; ctx.fillStyle = INK; ctx.fillText("Medha", PAD, footerY + 8);
  const wordmark = ctx.measureText("Medha").width;
  ctx.fillStyle = SAFFRON; ctx.beginPath(); ctx.arc(PAD + wordmark + 16, footerY, 6, 0, Math.PI * 2); ctx.fill();
  ctx.font = `400 24px ${SANS}`; ctx.fillStyle = MUTED; ctx.textAlign = "right";
  ctx.fillText(new Date(card.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }), W - PAD, footerY + 6);
  ctx.textAlign = "left";

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("render"))), "image/png"));
}
