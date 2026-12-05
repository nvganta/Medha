type Props = { id: number; title: string; author: string; className?: string };

const palettes = [
  { bg: "#1d1f4a", ink: "#f2a93b", soft: "#e9dcc4" },
  { bg: "#2a1a3d", ink: "#f08a3c", soft: "#efe1cb" },
  { bg: "#14254a", ink: "#f4b860", soft: "#e6dcc8" },
];

function motif(kind: number, ink: string) {
  if (kind === 0)
    return (
      <g fill="none" stroke={ink} strokeWidth="1">
        {[14, 24, 34, 44, 54].map((r, i) => (
          <circle key={r} cx="100" cy="92" r={r} opacity={1 - i * 0.16} />
        ))}
        <circle cx="100" cy="92" r="5" fill={ink} stroke="none" />
      </g>
    );
  if (kind === 1)
    return (
      <g stroke={ink} strokeWidth="1.2">
        {Array.from({ length: 9 }).map((_, i) => (
          <line key={i} x1={40 + i * 15} y1="150" x2={70 + i * 15} y2="40" opacity={0.25 + (i % 3) * 0.3} />
        ))}
        <path d="M60 140 L100 48 L140 140 Z" fill="none" strokeWidth="1.6" />
      </g>
    );
  return (
    <g fill="none" stroke={ink} strokeWidth="1">
      {Array.from({ length: 5 }).map((_, r) =>
        Array.from({ length: 5 }).map((__, c) => (
          <rect key={`${r}-${c}`} x={56 + c * 18} y={48 + r * 18} width="12" height="12"
            fill={(r + c) % 4 === 0 ? ink : "none"} opacity={(r * c) % 3 === 0 ? 1 : 0.45} />
        )),
      )}
    </g>
  );
}

export function BookCover({ id, title, author, className }: Props) {
  const p = palettes[(id - 1 + 300) % 3];
  const kind = /war/i.test(title) ? 1 : /franklin|autobiograph/i.test(title) ? 2 : /meditation/i.test(title) ? 0 : id % 3;
  const words = title.replace(/^The /, "").split(" ");
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length <= 13) lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  const shown = lines.slice(0, 3);
  return (
    <svg viewBox="0 0 200 300" className={className} role="img" aria-label={`${title} cover`}>
      <rect width="200" height="300" rx="6" fill={p.bg} />
      <rect x="8" y="0" width="2" height="300" fill="#000" opacity=".25" />
      <rect x="16" y="16" width="168" height="268" rx="3" fill="none" stroke={p.soft} strokeOpacity=".18" />
      {motif(kind, p.ink)}
      {shown.map((l, i) => (
        <text key={i} x="100" y={196 + i * 24} textAnchor="middle" fill={p.soft}
          fontFamily="Fraunces, serif" fontSize={shown.length > 2 ? 17 : 21} fontWeight="500">{l}</text>
      ))}
      <text x="100" y="268" textAnchor="middle" fill={p.ink} fontFamily="Instrument Sans, sans-serif"
        fontSize="8.5" letterSpacing="2.2">{author.toUpperCase().slice(0, 28)}</text>
    </svg>
  );
}
