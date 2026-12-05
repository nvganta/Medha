// Draws the shareable reading arc. The same PNG is shown on screen and shared,
// so what a friend receives is exactly what the reader saw.
import { buildRoute, along, type Point } from "@/lib/route";

export type Progress = { unit: "pages" | "chapters"; total: number | null };
export type CardData = {
  sessionId: number; bookId: number; bookTitle: string; chapterTitle: string;
  takeaway: string; date: string; lockedIn: string[]; hasCover: boolean;
  sessionNumber: number; pageFrom: number | null; pageTo: number | null;
  sessionCount: number; daysReading: number; earned?: string[];
  progress: Progress & { before: number; after: number; marks: number[] };
};
export type BookCardData = {
  bookId: number; title: string; author: string; hasCover: boolean; rating: number | null;
  daysReading: number; sessionCount: number; lastLabel: string | null;
  progress: Progress & { reached: number };
};

const W = 1080, H = 1350, PAD = 64;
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
function drawGround(ctx: CanvasRenderingContext2D, cover: HTMLImageElement | null, seed: number, MAP_H: number) {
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

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
const percent = (reached: number, total: number) => Math.max(reached > 0 ? 1 : 0, Math.min(100, Math.round((reached / total) * 100)));

/** Where a session sits in its book, in words: "Session 2, pages 21–40". */
export function sessionLabel(card: Pick<CardData, "sessionNumber" | "pageFrom" | "pageTo" | "chapterTitle" | "progress">) {
  if (card.progress.unit === "chapters") return card.chapterTitle;
  const pages = card.pageFrom && card.pageTo ? (card.pageFrom === card.pageTo ? `page ${card.pageFrom}` : `pages ${card.pageFrom}–${card.pageTo}`) : null;
  return `Session ${card.sessionNumber}${pages ? `, ${pages}` : ""}`;
}

export function progressStats(progress: Progress, reached: number, sessionCount: number, daysReading: number) {
  const unit = progress.unit === "pages" ? "pages" : "chapters";
  if (progress.total) {
    return [
      { value: `${percent(reached, progress.total)}%`, label: "of the book" },
      { value: `${reached}/${progress.total}`, label: unit },
      daysReading > 1 ? { value: String(daysReading), label: "days" } : { value: String(sessionCount), label: plural(sessionCount, "session") },
    ];
  }
  return [
    { value: String(reached), label: `${unit} so far` },
    { value: String(sessionCount), label: plural(sessionCount, "session") },
    ...(daysReading > 0 ? [{ value: String(daysReading), label: plural(daysReading, "day") }] : []),
  ];
}

type Leg = { before: number; after: number; marks: number[]; total: number | null };

/**
 * The route is the whole book, start to finish. Earlier sessions are the pale stretch,
 * this one the bright stretch, and everything still unread is dotted.
 */
function drawBookRoute(
  ctx: CanvasRenderingContext2D, seed: number, mapH: number, onPhoto: boolean, leg: Leg,
  here: { badge: string; lines: string[] } | null, ends: { start: string; finish: string | null },
) {
  // Without a known length the route stays open-ended: what is read fills about two thirds.
  const scale = leg.total ?? Math.max(leg.after * 1.5, leg.after + 1);
  const f = (value: number) => Math.max(0, Math.min(1, value / scale));
  const line = buildRoute(seed, W, mapH, 118);
  const cut = (value: number) => (f(value) >= 1 ? line.length - 1 : along(line, f(value)).index);
  const from = cut(leg.before), to = Math.max(cut(leg.after), leg.after > 0 ? 2 : 0);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  trace(ctx, line); ctx.strokeStyle = onPhoto ? "rgba(14,22,18,0.55)" : PAPER; ctx.lineWidth = 28; ctx.stroke();
  trace(ctx, line); ctx.setLineDash([2, 22]); ctx.strokeStyle = onPhoto ? "rgba(238,240,232,0.8)" : MUTED; ctx.lineWidth = 6; ctx.stroke(); ctx.setLineDash([]);
  if (from > 0) { trace(ctx, line, 0, from); ctx.strokeStyle = onPhoto ? "#F3A9C0" : "#E79AB3"; ctx.lineWidth = 13; ctx.stroke(); }
  if (to > from) { trace(ctx, line, from, to); ctx.strokeStyle = ROUTE; ctx.lineWidth = 15; ctx.stroke(); }

  const pill = (lines: string[], x: number, y: number, right: boolean, strong: boolean) => {
    ctx.font = `${strong ? 600 : 500} ${strong ? 30 : 24}px ${SANS}`;
    const rowH = strong ? 38 : 30;
    const shown = lines.map((row, i) => { ctx.font = `${i === 0 && lines.length > 1 ? 500 : strong ? 600 : 500} ${i === 0 && lines.length > 1 ? 22 : strong ? 30 : 24}px ${SANS}`; return clip(ctx, row, 420); });
    const widths = shown.map((row, i) => { ctx.font = `${i === 0 && lines.length > 1 ? 500 : strong ? 600 : 500} ${i === 0 && lines.length > 1 ? 22 : strong ? 30 : 24}px ${SANS}`; return ctx.measureText(row).width; });
    const width = Math.max(...widths) + 28, height = shown.length * rowH + 18;
    let bx = right ? x : x - width;
    bx = Math.max(PAD / 2, Math.min(W - PAD / 2 - width, bx));
    const by = Math.max(12, Math.min(mapH - height - 12, y - height / 2));
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.roundRect(bx, by, width, height, 8); ctx.fill();
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    shown.forEach((row, i) => {
      const lead = i === 0 && lines.length > 1;
      ctx.font = `${lead ? 500 : strong ? 600 : 500} ${lead ? 22 : strong ? 30 : 24}px ${SANS}`;
      ctx.fillStyle = lead ? MUTED : INK; ctx.fillText(row, bx + 14, by + 9 + rowH * (i + 1) - (strong ? 9 : 8));
    });
  };

  // Where earlier sessions ended.
  for (const mark of leg.marks) {
    if (f(mark) <= 0 || Math.abs(f(mark) - f(leg.after)) < 0.02) continue;
    const [x, y] = along(line, f(mark)).point;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = onPhoto ? "#F3A9C0" : "#E79AB3"; ctx.stroke();
  }
  const [sx, sy] = line[0], [ex, ey] = line[line.length - 1];
  ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  pill([ends.start], sx - 30, sy + 46, false, false);
  if (ends.finish) {
    ctx.fillStyle = INK; ctx.fillRect(ex - 15, ey - 15, 30, 30); ctx.fillStyle = PAPER;
    ctx.fillRect(ex - 15, ey - 15, 15, 15); ctx.fillRect(ex, ey, 15, 15);
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(ex - 15, ey - 15, 30, 30);
    pill([ends.finish], ex + 30, ey - 44, true, false);
  }
  if (here && leg.after > 0) {
    const [x, y] = to >= line.length - 1 ? line[line.length - 1] : line[to];
    ctx.beginPath(); ctx.arc(x, y, 25, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
    ctx.lineWidth = 9; ctx.strokeStyle = ROUTE; ctx.stroke();
    ctx.font = `700 26px ${SANS}`; ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(here.badge, x, y + 9);
    const right = x < W / 2;
    pill(here.lines, right ? x + 40 : x - 40, y, right, true);
  }
}

function drawStats(ctx: CanvasRenderingContext2D, stats: Array<{ value: string; label: string }>) {
  const statsTop = H - 208;
  ctx.fillStyle = "rgba(23,35,29,0.18)"; ctx.fillRect(PAD, statsTop, W - PAD * 2, 2);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  let x = PAD;
  for (const stat of stats) {
    ctx.font = `700 60px ${SANS}`; ctx.fillStyle = INK; ctx.fillText(stat.value, x, statsTop + 80);
    const valueWidth = ctx.measureText(stat.value).width;
    ctx.font = `500 24px ${SANS}`; ctx.fillStyle = MUTED; ctx.fillText(stat.label, x, statsTop + 114);
    x += Math.max(valueWidth, ctx.measureText(stat.label).width) + 60;
  }
}

async function canvasFor(hasCover: boolean, bookId: number) {
  await Promise.all([
    document.fonts.load(`700 40px 'Bricolage Grotesque'`), document.fonts.load(`500 40px Literata`),
  ]).catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const cover = hasCover ? await loadImage(bookCoverUrl(bookId)).catch(() => null) : null;
  return { canvas, ctx: canvas.getContext("2d")!, cover };
}
const finishLabel = (progress: Progress) => (progress.total ? (progress.unit === "pages" ? `Page ${progress.total}` : `Chapter ${progress.total}`) : null);
const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("render"))), "image/png"));

/** One session: where it sits in the book, what the reader took from it, and how far they have got. `blind` hides the answers for recall. */
export async function renderCard(card: CardData, options: { blind?: boolean } = {}): Promise<Blob> {
  const MAP_H = 640;
  const { canvas, ctx, cover } = await canvasFor(card.hasCover, card.bookId);
  ctx.save();
  drawGround(ctx, cover, card.bookId, MAP_H);
  const pages = card.progress.unit === "pages"
    ? (card.pageFrom && card.pageTo ? (card.pageFrom === card.pageTo ? `Page ${card.pageFrom}` : `Pages ${card.pageFrom}–${card.pageTo}`) : `Session ${card.sessionNumber}`)
    : card.chapterTitle;
  drawBookRoute(ctx, card.bookId, MAP_H, !!cover, { ...card.progress },
    { badge: String(card.sessionNumber), lines: ["This session", pages] },
    { start: "Start", finish: finishLabel(card.progress) });
  // What this session earned, stamped on the map.
  const stamp = !options.blind && card.earned?.length ? (card.earned.find((e) => e.startsWith("Record: ")) ?? card.earned[0]).replace(/^Record: /, "New record: ") : null;
  if (stamp) {
    ctx.font = `700 26px ${SANS}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const text = clip(ctx, stamp, W - PAD * 2 - 40);
    const width = ctx.measureText(text).width + 44;
    ctx.fillStyle = ROUTE; ctx.beginPath(); ctx.roundRect(PAD, 34, width, 52, 26); ctx.fill();
    ctx.fillStyle = "#FFFFFF"; ctx.fillText(text, PAD + 22, 70);
  }
  ctx.restore();

  ctx.fillStyle = PAPER; ctx.fillRect(0, MAP_H, W, H - MAP_H);
  ctx.fillStyle = INK; ctx.fillRect(0, MAP_H, W, 5);
  const maxWidth = W - PAD * 2, statsTop = H - 208;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = `600 27px ${SANS}`; ctx.fillStyle = PINE;
  ctx.fillText(clip(ctx, card.bookTitle, maxWidth), PAD, MAP_H + 62);
  ctx.font = `700 46px ${SANS}`; ctx.fillStyle = INK;
  ctx.fillText(clip(ctx, sessionLabel(card), maxWidth), PAD, MAP_H + 118);

  // What stuck is listed in words; its height is reserved first, the takeaway gets the rest.
  const stuck = card.lockedIn.slice(0, 3);
  const listHeight = stuck.length ? 46 + stuck.length * 42 : 0;
  let y = MAP_H + 150;
  const space = statsTop - y - listHeight - 26;
  const quote = options.blind ? "What did you take from this session? Say it before you look." : card.takeaway;
  let size = 40, lines: string[] = [], lineHeight = 0;
  for (; size >= 26; size -= 2) {
    ctx.font = `500 ${size}px ${SERIF}`;
    lines = wrap(ctx, quote, maxWidth); lineHeight = Math.round(size * 1.3);
    if (lines.length * lineHeight <= space) break;
  }
  if (lines.length * lineHeight > space) {
    lines = lines.slice(0, Math.max(1, Math.floor(space / lineHeight)));
    lines[lines.length - 1] = clip(ctx, `${lines[lines.length - 1]}…`, maxWidth);
  }
  ctx.fillStyle = INK;
  for (const row of lines) { y += lineHeight; ctx.fillText(row, PAD, y); }
  if (stuck.length) {
    y += 52;
    ctx.font = `600 24px ${SANS}`; ctx.fillStyle = MUTED; ctx.fillText(options.blind ? `${stuck.length} ${plural(stuck.length, "thing")} stuck last time` : "What stuck", PAD, y);
    for (const idea of stuck) {
      y += 42;
      ctx.beginPath(); ctx.arc(PAD + 9, y - 10, 7, 0, Math.PI * 2); ctx.fillStyle = ROUTE; ctx.fill();
      ctx.font = `500 29px ${SANS}`; ctx.fillStyle = INK;
      ctx.fillText(options.blind ? "?" : clip(ctx, idea, maxWidth - 34), PAD + 34, y);
    }
  }
  drawStats(ctx, progressStats(card.progress, card.progress.after, card.sessionCount, card.daysReading));
  drawBrand(ctx, card.date);
  return toBlob(canvas);
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5, radius = i % 2 ? r * 0.44 : r;
    const x = cx + Math.cos(angle) * radius, y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** The whole book as one card: cover, how far the reader has got, days taken, and their rating. */
export async function renderBookCard(book: BookCardData): Promise<Blob> {
  const MAP_H = 830;
  const { canvas, ctx, cover } = await canvasFor(book.hasCover, book.bookId);
  ctx.save();
  drawGround(ctx, cover, book.bookId, MAP_H);
  const reached = book.progress.reached;
  const finished = !!book.progress.total && reached >= book.progress.total;
  const where = book.progress.unit === "pages" ? `Page ${reached}` : (book.lastLabel ?? `Chapter ${reached}`);
  drawBookRoute(ctx, book.bookId, MAP_H, !!cover,
    { before: 0, after: reached, marks: [], total: book.progress.total },
    reached > 0 ? { badge: "", lines: [finished ? "Finished" : "Read up to", where] } : null,
    { start: "Start", finish: finished ? null : finishLabel(book.progress) });
  ctx.restore();

  ctx.fillStyle = PAPER; ctx.fillRect(0, MAP_H, W, H - MAP_H);
  ctx.fillStyle = INK; ctx.fillRect(0, MAP_H, W, 5);
  const maxWidth = W - PAD * 2;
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
  drawStats(ctx, progressStats(book.progress, reached, book.sessionCount, book.daysReading));
  drawBrand(ctx, new Date().toISOString());
  return toBlob(canvas);
}
