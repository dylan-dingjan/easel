import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";

type Variant = "primary" | "secondary" | "text" | "danger";

export function Button({
  children, variant = "secondary", className, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; children: ReactNode }) {
  return (
    <button type="button" className={["ez-btn", className].filter(Boolean).join(" ")} data-variant={variant} {...rest}>
      {children}
    </button>
  );
}

/** An internal link that looks like a button. */
export function ButtonLink({
  children, variant = "secondary", className, ...rest
}: LinkProps & { variant?: Variant; children: ReactNode }) {
  return (
    <Link className={["ez-btn", className].filter(Boolean).join(" ")} data-variant={variant} viewTransition {...rest}>
      {children}
    </Link>
  );
}
