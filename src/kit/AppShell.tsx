import type { ReactNode } from "react";
import { Link, NavLink, Outlet, ScrollRestoration } from "react-router-dom";
import { Icon, type IconName } from "./Icon";
import { Logo, LogoMark } from "./Logo";

export interface ShellNavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  /** Shown in the bottom tab bar on phones. */
  primary?: boolean;
}

export interface AppShellProps {
  /** Accessible name of the navigation. */
  brand: string;
  home: string;
  nav: ShellNavItem[];
  /** Destinations behind "More" on phones; passed to the outlet context. */
  secondary: ShellNavItem[];
  more: ShellNavItem;
  version?: string;
  footer?: ReactNode;
  /** Extra content at the bottom of the sidebar. */
  sideFooter?: ReactNode;
}

export function AppShell({ brand, home, nav, secondary, more, version, footer, sideFooter }: AppShellProps) {
  const bottom = [...nav.filter((n) => n.primary), more].slice(0, 5);
  return (
    <div className="ez-shell">
      <a className="ez-shell__skip" href="#main">Skip to content</a>

      <nav className="ez-shell__side" aria-label={brand}>
        <Link className="ez-shell__brand" to={home} viewTransition aria-label={brand}>
          <Logo size={28} className="ez-shell__brand-wide" />
          <LogoMark size={30} className="ez-shell__brand-mark" />
        </Link>
        <div className="ez-shell__list">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} viewTransition className="ez-shell__link" title={item.label}>
              <Icon name={item.icon} size={20} className="ez-shell__ico" />
              <span className="ez-shell__label">{item.label}</span>
            </NavLink>
          ))}
        </div>
        <div className="ez-shell__foot">
          {sideFooter}
          {version && <span className="ez-shell__version">{version}</span>}
        </div>
      </nav>

      <header className="ez-shell__top">
        <Link className="ez-shell__brand" to={home} viewTransition aria-label={brand}>
          <Logo size={26} />
        </Link>
      </header>

      <div className="ez-shell__content">
        <main className="ez-shell__main" id="main">
          <Outlet context={{ overflow: secondary }} />
        </main>
        {footer && <footer className="ez-shell__footer">{footer}</footer>}
      </div>

      <nav className="ez-shell__bottom" aria-label="Main navigation">
        {bottom.map((item) => (
          <NavLink key={item.to} className="ez-shell__bottom-link" to={item.to} end={item.end} viewTransition>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <ScrollRestoration />
    </div>
  );
}
