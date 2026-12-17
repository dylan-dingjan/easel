import { useCallback } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import Editor from "@/components/editor/Editor";
import { WithDesign } from "./loading";

export function Design() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // "default" is the first entry in the history: then there is nothing to go back to.
  const close = useCallback(() => { if (location.key === "default") navigate("/designs"); else navigate(-1); }, [navigate, location.key]);
  return <WithDesign key={id} id={id}>{(g) => <Editor opened={g} onClose={close} />}</WithDesign>;
}
