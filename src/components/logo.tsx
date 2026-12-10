import Link from "next/link";

/** Five bars sized by the exam's domain weights (27/18/20/20/15) — the same motif as the progress strip. */
export function LogoMark({ size = 28 }: { size?: number }) {
  const weights = [27, 18, 20, 20, 15];
  const fills = [0.92, 0.55, 0.72, 0.4, 0.28];
  const gap = 1;
  const usable = 32 - gap * 4;
  let x = 0;
  return (
    <svg width={size} height={(size * 20) / 32} viewBox="0 0 32 20" aria-hidden="true" focusable="false">
      {weights.map((w, i) => {
        const width = (w / 100) * usable;
        const el = (
          <g key={i} transform={`translate(${x} 0)`}>
            <rect width={width} height="20" rx="1.2" fill="var(--line-strong)" />
            <rect y={20 - fills[i] * 20} width={width} height={fills[i] * 20} rx="1.2" fill="var(--accent-fill)" />
          </g>
        );
        x += width + gap;
        return el;
      })}
    </svg>
  );
}

export function Logo({ href }: { href?: string }) {
  const inner = (
    <>
      <LogoMark />
      <span className="logo__text">Architect Prep</span>
    </>
  );
  return href ? (
    <Link href={href} className="logo" aria-label="Architect Prep — home">
      {inner}
    </Link>
  ) : (
    <span className="logo">{inner}</span>
  );
}
