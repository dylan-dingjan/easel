import * as RT from "@radix-ui/react-toast";
import { Icon } from "../kit";
import { useToast } from "@/hooks/use-toast";
import "./toasts.css";

/** One toast list for the overview and the editor, so a message stays when you switch screens. */
export function Toasts() {
  const { toasts, dismiss } = useToast();
  return (
    <RT.Provider swipeDirection="right">
      {toasts.map(({ id, title, description, action, variant, ...rest }) => (
        <RT.Root key={id} {...rest} duration={variant === "destructive" ? 10_000 : 5_000} className="cm-toast" data-tone={variant === "destructive" ? "error" : "ok"}>
          <div className="cm-toast__text">
            {title && <RT.Title className="cm-toast__title">{title}</RT.Title>}
            {description && <RT.Description className="cm-toast__detail">{description}</RT.Description>}
            {action}
          </div>
          <button type="button" className="cm-toast__close" aria-label="Dismiss notification" onClick={() => dismiss(id)}><Icon name="close" size={16} /></button>
        </RT.Root>
      ))}
      <RT.Viewport className="cm-toasts" />
    </RT.Provider>
  );
}
