import type { ReactNode } from "react";

export function Container({ children, width = "page", className }: { children: ReactNode; width?: "page" | "text"; className?: string }) {
  return <div className={["ez-container", className].filter(Boolean).join(" ")} data-width={width}>{children}</div>;
}

export function Section({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return <section id={id} className={["ez-section", className].filter(Boolean).join(" ")}>{children}</section>;
}

export function SectionHead({ label }: { label: string }) {
  return (
    <div className="ez-section-head">
      <span className="ez-section-head__label t-micro">{label}</span>
    </div>
  );
}
