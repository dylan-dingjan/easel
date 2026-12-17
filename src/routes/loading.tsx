import { useEffect, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "../kit";
import { openDesign, type OpenedDesign } from "../data/open";
import "../ui/pages.css";

/** Loads a design and handles loading, not found and errors. */
export function WithDesign({ id, children }: { id: string; children: (g: OpenedDesign) => ReactNode }) {
  const [state, setState] = useState<OpenedDesign | "gone" | Error | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(null);
    openDesign(id).then((g) => { if (alive) setState(g ?? "gone"); }).catch((e: unknown) => { if (alive) setState(e instanceof Error ? e : new Error(String(e))); });
    return () => { alive = false; };
  }, [id, attempt]);

  if (state && state !== "gone" && !(state instanceof Error)) return children(state);
  return (
    <div className="cm-center on-ink">
      {!state && <p className="t-meta">Opening design…</p>}
      {state === "gone" && <><h1>This design no longer exists</h1><ButtonLink to="/designs">Go to your projects</ButtonLink></>}
      {state instanceof Error && <><h1>Couldn't open the design</h1><p className="t-meta">{state.message}</p><Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button><ButtonLink to="/designs">Go to your projects</ButtonLink></>}
    </div>
  );
}
