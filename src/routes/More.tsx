import { Link, useOutletContext } from "react-router-dom";
import { Icon } from "../kit";
import { SECONDARY } from "../nav";
import type { ShellOutletContext } from "../Shell";
import { Page } from "../ui/page";

/** The hub behind "More": the destinations that do not fit in the tab bar. */
export function More() {
  const { overflow } = useOutletContext<ShellOutletContext>();
  const items = overflow.length > 0 ? overflow : SECONDARY;
  return (
    <Page label="More" title="More">
      <div className="cm-own">
        {items.map((c) => (
          <Link key={c.to} to={c.to} className="cm-panel" style={{ textDecoration: "none", color: "inherit" }}>
            <h2 style={{ display: "flex", gap: "var(--s3)", alignItems: "center" }}><Icon name={c.icon} size={18} />{c.label}</h2>
            <p className="cm-dim">{c.body}</p>
          </Link>
        ))}
      </div>
    </Page>
  );
}
