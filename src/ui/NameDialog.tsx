import { useEffect, useState } from "react";
import { Button, Dialog, Field } from "../kit";

/** Asks for a single name: for a folder, a design or a brand kit. */
export function NameDialog({ open, title, label, initial = "", submitLabel = "Save", onDone, onClose }: {
  open: boolean; title: string; label: string; initial?: string; submitLabel?: string;
  onDone: (name: string) => void; onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  useEffect(() => { if (open) setName(initial); }, [open, initial]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={title}>
      <form className="cm-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onDone(name.trim()); onClose(); } }}>
        <Field label={label} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} required />
        <div className="cm-form__buttons">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!name.trim()}>{submitLabel}</Button>
        </div>
      </form>
    </Dialog>
  );
}
