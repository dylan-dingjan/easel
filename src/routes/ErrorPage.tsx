import { useEffect } from "react";
import { useRouteError } from "react-router-dom";
import { Button, ButtonLink } from "../kit";
import "../ui/pages.css";

/** Catches anything that goes wrong on a screen. Usually it's a part of the app that
 *  got a new file name after an update; reloading fixes that. */
export function ErrorPage() {
  const error = useRouteError();
  useEffect(() => { console.error("Screen failed", error); }, [error]);
  return (
    <div className="cm-center on-ink">
      <h1>This screen didn't load</h1>
      <p className="t-meta">Your work is saved, also on this device. Reload the app to continue.</p>
      <Button variant="primary" onClick={() => window.location.reload()}>Reload</Button>
      <ButtonLink to="/designs">Go to your projects</ButtonLink>
    </div>
  );
}
