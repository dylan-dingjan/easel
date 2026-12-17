import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

export function Chip({
  children, active, className, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={["ez-chip", className].filter(Boolean).join(" ")} aria-pressed={active} {...rest}>
      {children}
    </button>
  );
}

/** Loading placeholder. */
export function Skeleton({
  width = "100%", height = "1em", ratio, className, style,
}: { width?: string | number; height?: string | number; ratio?: string; className?: string; style?: CSSProperties }) {
  return (
    <span
      className={["ez-skeleton", className].filter(Boolean).join(" ")}
      style={{ width, height: ratio ? undefined : height, aspectRatio: ratio, ...style }}
      aria-hidden
    />
  );
}
