import { useEffect } from "react";
import { AppShell } from "./kit";
import { MORE, NAV, SECONDARY, type NavItem } from "./nav";
import { resendUnsaved } from "./data/open";

/** The frame around the overview pages. The editor itself is full screen. */
export function Shell() {
  // Work that was saved locally but never reached storage is sent again.
  useEffect(() => {
    const retry = () => void resendUnsaved().catch((e) => console.warn("Retrying unsaved work failed", e));
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  return (
    <AppShell
      brand="Easel"
      home="/designs"
      nav={NAV}
      secondary={SECONDARY}
      more={MORE}
      version={`v${__APP_VERSION__}`}
      sideFooter={<p className="ez-shell__note">Your work is stored in this browser.</p>}
    />
  );
}

export interface ShellOutletContext { overflow: NavItem[] }
