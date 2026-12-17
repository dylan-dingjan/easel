import { Link } from "react-router-dom";
import { Page } from "../ui/page";

export function NotFound() {
  return <Page label="Not found" title="This page doesn't exist"><p className="cm-dim">The link may be out of date. <Link to="/designs">Back to your projects</Link>.</p></Page>;
}
