/**
 * The Easel mark: an easel (two legs and a cross bar) holding a canvas, drawn on a
 * 32×32 grid. `Logo` adds the word mark next to it.
 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--accent, #FF5A1F)" />
      <rect x="8" y="6.5" width="16" height="12" rx="2" fill="#1A0A03" />
      <path d="M11.5 14.5c1.6-2.6 3.2-2.6 4.5-1 1.3 1.6 2.9 1.4 4.5-2" stroke="var(--accent, #FF5A1F)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M11.5 18.5 9 26.5M20.5 18.5 23 26.5M16 18.5v4" stroke="#1A0A03" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span className={["ez-logo", className].filter(Boolean).join(" ")} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <LogoMark size={size} />
      <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: size * 0.72, letterSpacing: "-0.02em", lineHeight: 1 }}>
        Easel
      </span>
    </span>
  );
}
