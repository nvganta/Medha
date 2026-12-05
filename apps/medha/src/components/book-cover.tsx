import { bookCoverUrl } from "@/lib/card-image";

type Props = { id: number; title: string; author: string; hasCover?: boolean; className?: string; version?: number };

const grounds = ["#1F4A3A", "#2C4257", "#4A2F3A", "#3D4630", "#5A3B24"];

/** The reader's own cover photo when they have added one, otherwise a plain cloth-bound cover. */
export function BookCover({ id, title, author, hasCover, className, version }: Props) {
  if (hasCover) {
    return <img src={`${bookCoverUrl(id)}${version ? `?v=${version}` : ""}`} alt={`Cover of ${title}`} className={`object-cover ${className ?? ""}`} loading="lazy" />;
  }
  const words = title.replace(/^The /, "").split(" ");
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length <= 12) lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  const shown = lines.slice(0, 4);
  return (
    <svg viewBox="0 0 200 300" className={className} role="img" aria-label={`${title} cover`} preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="300" fill={grounds[(id + 4) % grounds.length]} />
      <rect x="0" y="0" width="11" height="300" fill="#000" opacity=".18" />
      {shown.map((l, i) => (
        <text key={i} x="24" y={52 + i * 27} fill="#E9EEF2" fontFamily="'Bricolage Grotesque', sans-serif" fontSize={shown.length > 3 ? 20 : 23} fontWeight="700">{l}</text>
      ))}
      <text x="24" y="278" fill="#E9EEF2" opacity=".75" fontFamily="'Bricolage Grotesque', sans-serif" fontSize="11">{author.slice(0, 26)}</text>
    </svg>
  );
}
