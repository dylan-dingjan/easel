import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog } from "./Dialog";
import { Button } from "./Button";
import { Field } from "./Field";

/**
 * A styled replacement for window.confirm.
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: "Delete design?", danger: true }))) return;
 */
export interface ConfirmOptions {
  title: string;
  text?: string;
  /** Label of the confirm button. Defaults to "Delete" when `danger`, otherwise "Continue". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for something that cannot be undone. */
  danger?: boolean;
  /** Text the user has to type before they can confirm. */
  typeToConfirm?: string;
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [typed, setTyped] = useState("");
  const decide = useRef<(ok: boolean) => void>(() => {});

  const ask = useCallback<Ask>((o) => {
    setOptions(o);
    setTyped("");
    return new Promise<boolean>((resolve) => { decide.current = resolve; });
  }, []);

  const close = (ok: boolean) => {
    decide.current(ok);
    decide.current = () => {};
    setOptions(null);
    setTyped("");
  };

  const canConfirm = !options?.typeToConfirm || typed.trim() === options.typeToConfirm;

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Dialog
        open={options !== null}
        onOpenChange={(open) => { if (!open) close(false); }}
        title={options?.title ?? ""}
        description={options?.text}
        footer={
          <>
            <Button onClick={() => close(false)}>{options?.cancelLabel ?? "Cancel"}</Button>
            <Button variant={options?.danger ? "danger" : "primary"} disabled={!canConfirm} onClick={() => close(true)}>
              {options?.confirmLabel ?? (options?.danger ? "Delete" : "Continue")}
            </Button>
          </>
        }
      >
        {options?.typeToConfirm && (
          <Field
            label={`Type "${options.typeToConfirm}" to confirm`}
            value={typed}
            autoFocus
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && canConfirm) close(true); }}
          />
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}

/** Resolves to true when the user confirms, false when they cancel or dismiss. */
export function useConfirm(): Ask {
  return useContext(ConfirmContext);
}
