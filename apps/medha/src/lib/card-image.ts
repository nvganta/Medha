// Draws the shareable reading arc. The same PNG is shown on screen and shared,
// so what a friend receives is exactly what the reader saw.
import { buildRoute, along, stopFractions, type Point } from "@/lib/route";

export type CardData = {
  sessionId: number; bookId: number; bookTitle: string; chapterTitle: string;
  takeaway: string; date: string; lockedIn: string[]; missedCount: number;
  wordCount: number; durationSeconds: number; hasCover: boolean;
};

const W = 1080, H = 1350, MAP_H = 830, PAD = 64;
export const PAPER = "#EEF0E8", INK = "#17231D", ROUTE = "#D9265E", PINE = "#1F4A3A", CONTOUR = "#B9C6B4", MUTED = "#5C6A61";
const SANS = "'Bricolage Grotesque', system-ui, sans-serif", SERIF = "Literata, Georgia, serif";

export const bookCoverUrl = (bookId: number) => `${import.meta.env.BASE_URL}api/books/${bookId}/cover`;
export const cardShareUrl = (sessionId: number) => `${window.location.origin}${import.meta.env.BASE_URL}card/${sessionId}`;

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
function clip(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}
function trace(ctx: CanvasRenderingContext2D, line: Point[], from = 0, to = line.length - 1) {
  ctx.beginPath();
  for (let i = from; i <= to; i++) if (i === from) ctx.moveTo(line[i][0], line[i][1]); else ctx.lineTo(line[i][0], line[i][1]);
}
const minutes = (seconds: number) => (seconds >= 3600 ? `${Math.floor(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m` : `${Math.max(1, Math.round(seconds / 60))} min`);

/** The map area: the reader's own cover under a pine wash, or survey paper with contour lines. Leaves the map clipped. */
function drawGround(ctx: CanvasRenderingContext2D, cover: HTMLImageElement | null, seed: number) {
  // The map: the reader's own cover under a pine wash, or survey paper with contour lines.
  ctx.beginPath(); ctx.rect(0, 0, W, MAP_H); ctx.clip();
  if (cover) {
    const scale = Math.max(W / cover.naturalWidth, MAP_H / cover.naturalHeight);
    const cw = cover.naturalWidth * scale, ch = cover.naturalHeight * scale;
    ctx.drawImage(cover, (W - cw) / 2, (MAP_H - ch) / 2, cw, ch);
    ctx.fillStyle = "rgba(23,35,29,0.62)"; ctx.fillRect(0, 0, W, MAP_H);
  } else {
    ctx.fillStyle = "#E3E8DC"; ctx.fillRect(0, 0, W, MAP_H);
    ctx.strokeStyle = CONTOUR; ctx.lineWidth = 2;
    const cx = W * (0.3 + ((seed * 37) % 40) / 100), cy = MAP_H * 0.42;
    for (let ring = 1; ring <= 11; ring++) {
      ctx.beginPath();
      for (let a = 0; a <= 64; a++) {
        const angle = (a / 64) * Math.PI * 2;
        const wobble = 1 + 0.13 * Math.sin(angle * 3 + seed) + 0.07 * Math.sin(angle * 5 + ring * 0.6);
        const x = cx + Math.cos(angle) * ring * 78 * wobble, y = cy + Math.sin(angle) * ring * 58 * wobble;
        if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = ring % 4 === 0 ? 0.9 : 0.5; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawBrand(ctx: CanvasRenderingContext2D, date: string) {
  // The mark (an open book under a magnifying glass), then the name.
  ctx.save();
  ctx.translate(PAD, H - 82); ctx.scale(2, 2);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = INK; ctx.lineWidth = 1.7;
  ctx.stroke(new Path2D("M2.5 6.2C5.6 4.7 8.8 4.7 12 6.2c3.2-1.5 6.4-1.5 9.5 0V18c-3.1-1.5-6.3-1.5-9.5 0-3.2-1.5-6.4-1.5-9.5 0Z"));
  ctx.stroke(new Path2D("M12 6.2V18"));
  ctx.beginPath(); ctx.arc(15.2, 12.6, 4.3, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
  ctx.strokeStyle = ROUTE; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(18.4, 15.9); ctx.lineTo(21.8, 19.4); ctx.stroke();
  ctx.restore();
  ctx.font = `700 34px ${SANS}`; ctx.fillStyle = INK; ctx.fillText("Medha", PAD + 58, H - 44);
  ctx.font = `500 23px ${SANS}`; ctx.fillStyle = MUTED; ctx.textAlign = "right";
  ctx.fillText(new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }), W - PAD, H - 46);
  ctx.textAlign = "left";
}

export function cardStats(card: CardData) {
  const stats = [{ value: String(card.lockedIn.length), label: card.lockedIn.length === 1 ? "idea locked in" : "ideas locked in" }];
  if (card.missedCount > 0) stats.push({ value: String(card.missedCount), label: "still to get" });
  if (card.durationSeconds >= 30) stats.push({ value: minutes(card.durationSeconds), label: "reading" });
  else if (card.wordCount > 0) stats.push({ value: card.wordCount.toLocaleString(), label: "words read" });
  return stats;
}

/** `blind` hides what was locked in: the recall cue shows the route but not the answers. */
export async function renderCard(card: CardData, options: { blind?: boolean } = {}): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`700 40px 'Bricolage Grotesque'`), document.fonts.load(`500 40px Literata`),
  ]).catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const cover = card.hasCover ? await loadImage(bookCoverUrl(card.bookId)).catch(() => null) : null;
  const onPhoto = !!cover;

  ctx.save();
  drawGround(ctx, cover, card.sessionId);

  const line = buildRoute(card.sessionId, W, MAP_H, 120);
  const shown = card.lockedIn.slice(0, 5);
  const stops = stopFractions(shown.length).map((f) => along(line, f));
  const reached = shown.length ? line.length - 1 : 0;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  // Casing, then the route. With nothing locked in, the whole way is still dashed.
  trace(ctx, line); ctx.strokeStyle = onPhoto ? "rgba(14,22,18,0.55)" : PAPER; ctx.lineWidth = 26; ctx.stroke();
  if (reached) { trace(ctx, line, 0, reached); ctx.strokeStyle = ROUTE; ctx.lineWidth = 12; ctx.stroke(); }
  else { trace(ctx, line); ctx.setLineDash([4, 26]); ctx.strokeStyle = ROUTE; ctx.lineWidth = 10; ctx.stroke(); ctx.setLineDash([]); }

  // Ideas still to get sit just off the route as open markers.
  const light = onPhoto ? PAPER : INK;
  for (let m = 0; m < Math.min(card.missedCount, 4); m++) {
    const spot = along(line, (m + 0.5) / (Math.min(card.missedCount, 4) + 0.5) * 0.86 + 0.07);
    const side = m % 2 ? 1 : -1;
    const x = spot.point[0] + spot.normal[0] * 74 * side, y = spot.point[1] + spot.normal[1] * 74 * side;
    ctx.setLineDash([3, 9]); ctx.strokeStyle = light; ctx.globalAlpha = 0.6; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(spot.point[0], spot.point[1]); ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = onPhoto ? "rgba(23,35,29,0.9)" : "#E3E8DC"; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = light; ctx.stroke();
  }

  // Start and finish.
  const [sx, sy] = line[0], [ex, ey] = line[line.length - 1];
  ctx.beginPath(); ctx.arc(sx, sy, 14, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = INK; ctx.fillRect(ex - 15, ey - 15, 30, 30); ctx.fillStyle = PAPER;
  ctx.fillRect(ex - 15, ey - 15, 15, 15); ctx.fillRect(ex, ey, 15, 15);
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(ex - 15, ey - 15, 30, 30);

  // Each locked-in idea is a stop on the route, labelled on whichever side has room.
  ctx.textBaseline = "alphabetic";
  stops.forEach((stop, i) => {
    const [x, y] = stop.point;
    ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = ROUTE; ctx.stroke();
    ctx.font = `700 24px ${SANS}`; ctx.fillStyle = INK; ctx.textAlign = "center";
    ctx.fillText(options.blind ? "?" : String(i + 1), x, y + 8.5);
    if (options.blind) return;
    const right = x < W / 2;
    const room = (right ? W - PAD - (x + 40) : x - 40 - PAD);
    ctx.font = `600 31px ${SANS}`;
    const rows = wrap(ctx, shown[i], Math.min(room, 430)).slice(0, 2);
    if (wrap(ctx, shown[i], Math.min(room, 430)).length > 2) rows[1] = clip(ctx, `${rows[1]}…`, Math.min(room, 430));
    const width = Math.max(...rows.map((r) => ctx.measureText(r).width));
    const bx = right ? x + 38 : x - 38 - width - 28, by = y - (rows.length * 38 + 20) / 2;
    ctx.fillStyle = PAPER; ctx.beginPath();
    ctx.roundRect(bx, by, width + 28, rows.length * 38 + 20, 8); ctx.fill();
    ctx.fillStyle = INK; ctx.textAlign = "left";
    rows.forEach((row, r) => ctx.fillText(row, bx + 14, by + 42 + r * 38));
  });
  ctx.restore();

  // The legend strip under the map.
  ctx.fillStyle = PAPER; ctx.fillRect(0, MAP_H, W, H - MAP_H);
  ctx.fillStyle = INK; ctx.fillRect(0, MAP_H, W, 5);
  const maxWidth = W - PAD * 2;
  ctx.textAlign = "left";
  ctx.font = `600 27px ${SANS}`; ctx.fillStyle = PINE;
  ctx.fillText(clip(ctx, `${card.bookTitle}, ${card.chapterTitle}`, maxWidth), PAD, MAP_H + 66);

  const statsTop = H - 208;
  let size = 46, lines: string[] = [], lineHeight = 0;
  const space = statsTop - (MAP_H + 96) - 20;
  const quote = options.blind ? "What was this reading about? Say it before you look." : card.takeaway;
  for (; size >= 28; size -= 2) {
    ctx.font = `500 ${size}px ${SERIF}`;
    lines = wrap(ctx, quote, maxWidth); lineHeight = Math.round(size * 1.3);
    if (lines.length * lineHeight <= space) break;
  }
  if (lines.length * lineHeight > space) {
    lines = lines.slice(0, Math.max(1, Math.floor(space / lineHeight)));
    lines[lines.length - 1] = clip(ctx, `${lines[lines.length - 1]}…`, maxWidth);
  }
  ctx.fillStyle = INK;
  lines.forEach((row, i) => ctx.fillText(row, PAD, MAP_H + 96 + size + i * lineHeight));

  ctx.fillStyle = "rgba(23,35,29,0.18)"; ctx.fillRect(PAD, statsTop, maxWidth, 2);
  let x = PAD;
  for (const stat of cardStats(card)) {
    ctx.font = `700 58px ${SANS}`; ctx.fillStyle = INK; ctx.fillText(stat.value, x, statsTop + 78);
    const valueWidth = ctx.measureText(stat.value).width;
    ctx.font = `500 23px ${SANS}`; ctx.fillStyle = MUTED; ctx.fillText(stat.label, x, statsTop + 112);
    x += Math.max(valueWidth, ctx.measureText(stat.label).width) + 56;
  }
  drawBrand(ctx, card.date);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("render"))), "image/png"));
}

export type BookCardData = {
  bookId: number; title: string; author: string; hasCover: boolean; rating: number | null;
  daysReading: number; lockedCount: number; unit: "chapters" | "readings";
  stops: Array<{ label: string; done: boolean }>;
};

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5, radius = i % 2 ? r * 0.44 : r;
    const x = cx + Math.cos(angle) * radius, y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function bookCardStats(book: BookCardData) {
  const done = book.stops.filter((s) => s.done).length;
  const stats = [];
  if (book.daysReading > 0) stats.push({ value: String(book.daysReading), label: `${book.daysReading === 1 ? "day" : "days"} ${book.unit === "chapters" && done === book.stops.length ? "start to finish" : "so far"}` });
  stats.push(book.unit === "chapters"
    ? { value: `${done}/${book.stops.length}`, label: "chapters read" }
    : { value: String(done), label: done === 1 ? "reading" : "readings" });
  stats.push({ value: String(book.lockedCount), label: "ideas locked in" });
  return stats;
}

/** The whole book as one card: cover, the route travelled so far, days taken, and the reader's rating. */
export async function renderBookCard(book: BookCardData): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`700 40px 'Bricolage Grotesque'`), document.fonts.load(`500 40px Literata`),
  ]).catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const cover = book.hasCover ? await loadImage(bookCoverUrl(book.bookId)).catch(() => null) : null;
  const onPhoto = !!cover;
  ctx.save();
  drawGround(ctx, cover, book.bookId);

  const all = book.stops.length ? book.stops : [{ label: "", done: false }];
  const line = buildRoute(book.bookId, W, MAP_H, 110, Math.max(3, Math.min(6, Math.round(all.length / 3))));
  const spots = stopFractions(all.length).map((f) => along(line, f));
  const lastDone = all.reduce((last, stop, i) => (stop.done ? i : last), -1);
  const finished = lastDone === all.length - 1 && all.every((s) => s.done);
  const reached = lastDone < 0 ? 0 : finished ? line.length - 1 : spots[lastDone].index;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  trace(ctx, line); ctx.strokeStyle = onPhoto ? "rgba(14,22,18,0.55)" : PAPER; ctx.lineWidth = 26; ctx.stroke();
  trace(ctx, line); ctx.setLineDash([3, 22]); ctx.strokeStyle = onPhoto ? "rgba(238,240,232,0.75)" : MUTED; ctx.lineWidth = 6; ctx.stroke(); ctx.setLineDash([]);
  if (reached) { trace(ctx, line, 0, reached); ctx.strokeStyle = ROUTE; ctx.lineWidth = 12; ctx.stroke(); }

  const dense = all.length > 14;
  spots.forEach((spot, i) => {
    const [x, y] = spot.point, done = all[i].done;
    ctx.beginPath(); ctx.arc(x, y, done ? (dense ? 12 : 16) : (dense ? 8 : 11), 0, Math.PI * 2);
    ctx.fillStyle = done ? PAPER : (onPhoto ? "rgba(23,35,29,0.9)" : "#E3E8DC"); ctx.fill();
    ctx.lineWidth = done ? 7 : 4; ctx.strokeStyle = done ? ROUTE : (onPhoto ? PAPER : MUTED); ctx.stroke();
  });
  const [sx, sy] = line[0], [ex, ey] = line[line.length - 1];
  ctx.beginPath(); ctx.arc(sx, sy, 14, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = INK; ctx.fillRect(ex - 15, ey - 15, 30, 30); ctx.fillStyle = PAPER;
  ctx.fillRect(ex - 15, ey - 15, 15, 15); ctx.fillRect(ex, ey, 15, 15);
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(ex - 15, ey - 15, 30, 30);

  // One label: where the reader has got to.
  if (lastDone >= 0 && all[lastDone].label) {
    const [x, y] = spots[lastDone].point;
    const right = x < W / 2, room = Math.min(right ? W - PAD - (x + 40) : x - 40 - PAD, 470);
    ctx.font = `500 23px ${SANS}`;
    const lead = finished ? "Finished with" : "Read up to";
    ctx.font = `600 31px ${SANS}`;
    const name = clip(ctx, all[lastDone].label, room - 28);
    const width = Math.max(ctx.measureText(name).width, 150);
    const bx = right ? x + 36 : x - 36 - width - 28, by = y - 46;
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.roundRect(bx, by, width + 28, 92, 8); ctx.fill();
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = `500 22px ${SANS}`; ctx.fillStyle = MUTED; ctx.fillText(lead, bx + 14, by + 34);
    ctx.font = `600 31px ${SANS}`; ctx.fillStyle = INK; ctx.fillText(name, bx + 14, by + 72);
  }
  ctx.restore();

  ctx.fillStyle = PAPER; ctx.fillRect(0, MAP_H, W, H - MAP_H);
  ctx.fillStyle = INK; ctx.fillRect(0, MAP_H, W, 5);
  const maxWidth = W - PAD * 2, statsTop = H - 208;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  let size = 64, lines: string[] = [];
  for (; size >= 40; size -= 4) { ctx.font = `700 ${size}px ${SANS}`; lines = wrap(ctx, book.title, maxWidth); if (lines.length <= 2) break; }
  lines = lines.slice(0, 2);
  if (lines.length === 2) lines[1] = clip(ctx, lines[1], maxWidth);
  let y = MAP_H + 34;
  ctx.fillStyle = INK;
  for (const row of lines) { y += Math.round(size * 1.06); ctx.fillText(row, PAD, y); }
  if (book.author) { ctx.font = `500 28px ${SANS}`; ctx.fillStyle = MUTED; y += 44; ctx.fillText(clip(ctx, book.author, maxWidth), PAD, y); }
  if (book.rating) {
    y += 22;
    for (let i = 0; i < 5; i++) {
      star(ctx, PAD + 20 + i * 48, y + 20, 20);
      if (i < book.rating) { ctx.fillStyle = ROUTE; ctx.fill(); }
      else { ctx.lineWidth = 2.5; ctx.strokeStyle = MUTED; ctx.stroke(); }
    }
  }

  ctx.fillStyle = "rgba(23,35,29,0.18)"; ctx.fillRect(PAD, statsTop, maxWidth, 2);
  let x = PAD;
  for (const stat of bookCardStats(book)) {
    ctx.font = `700 58px ${SANS}`; ctx.fillStyle = INK; ctx.fillText(stat.value, x, statsTop + 78);
    const valueWidth = ctx.measureText(stat.value).width;
    ctx.font = `500 23px ${SANS}`; ctx.fillStyle = MUTED; ctx.fillText(stat.label, x, statsTop + 112);
    x += Math.max(valueWidth, ctx.measureText(stat.label).width) + 56;
  }
  drawBrand(ctx, new Date().toISOString());

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("render"))), "image/png"));
}
