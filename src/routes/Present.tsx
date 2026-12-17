import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Presentation } from "@/components/editor/Presentation";
import { WithDesign } from "./loading";

/** Presenting without opening the editor, plus the separate audience window. */
export function Present() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const audience = params.get("audience") === "1";
  return (
    <WithDesign id={id}>
      {({ design: o }) => (
        <Presentation id={o.id} name={o.name} pages={o.pages} width={o.width} height={o.height} audience={audience}
          onClose={() => { if (audience) window.close(); else navigate("/designs"); }} />
      )}
    </WithDesign>
  );
}
